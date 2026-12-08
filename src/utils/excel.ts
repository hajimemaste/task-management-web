import dayjs from "dayjs";
import type { Workbook, Worksheet } from "exceljs";
import logoUrl from "@/assets/logo.png";

export const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export type ExcelValue = string | number | Date | null | undefined;

export interface ExcelColumn<T> {
  key: string;
  header: string;
  width?: number;
  align?: "left" | "center" | "right";
  /** Định dạng số của Excel, VD "#,##0" hoặc "dd/mm/yyyy" */
  numFmt?: string;
  value: (row: T, index: number) => ExcelValue;
  /** Dòng "Tổng cộng" cuối bảng: cộng dồn cột số */
  total?: "sum";
}

export interface ExcelReport<T> {
  filename: string;
  sheetName: string;
  /** Tiêu đề lớn, VD "BÁO CÁO CHUYÊN MÔN" */
  title: string;
  /** Dòng phụ dưới tiêu đề, VD "Từ tháng 10/2026 đến tháng 12/2026" */
  subtitle?: string;
  /** Các điều kiện lọc đã chọn (hiện dưới tiêu đề) */
  filters?: { label: string; value: string }[];
  /** Khối số liệu tổng hợp phía trên bảng */
  summary?: { label: string; value: string | number }[];
  columns: ExcelColumn<T>[];
  rows: T[];
  /** Người xuất báo cáo (ghi ở phần đầu & chữ ký) */
  author?: string;
  /** Có khối chữ ký "Người lập biểu" cuối trang */
  signature?: boolean;
}

/** Ngày cho ô Excel: Excel không có múi giờ → lấy đúng ngày theo giờ VN */
export const xlDate = (v?: string | Date | null) => {
  if (!v) return null;
  const d = dayjs(v);
  return new Date(Date.UTC(d.year(), d.month(), d.date()));
};

export const DATE_FMT = "dd/mm/yyyy";
export const MONEY_FMT = '#,##0" ₫"';

const BRAND = "Đ1 - KNHT";
const SYSTEM = "Hệ thống quản lý nhiệm vụ";
const FONT = "Segoe UI";

const C = {
  primary: "FF1F5EFF",
  navy: "FF0F172A",
  text: "FF1E293B",
  muted: "FF64748B",
  line: "FFE2E8F0",
  zebra: "FFF6F8FC",
  soft: "FFEEF3FF",
  white: "FFFFFFFF",
};

const thin = (argb = C.line) => ({ style: "thin" as const, color: { argb } });
const allBorders = (argb = C.line) => ({ top: thin(argb), left: thin(argb), bottom: thin(argb), right: thin(argb) });

let logoCache: string | null = null;
const loadLogo = async () => {
  if (logoCache) return logoCache;
  try {
    const blob = await (await fetch(logoUrl)).blob();
    logoCache = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
    return logoCache;
  } catch {
    return null;
  }
};

/** Gộp ô + gán giá trị/định dạng cho ô đầu */
const put = (
  ws: Worksheet,
  row: number,
  c1: number,
  c2: number,
  value: string | number,
  style: { size?: number; bold?: boolean; italic?: boolean; color?: string; align?: "left" | "center" | "right"; fill?: string; wrap?: boolean },
) => {
  if (c2 > c1) ws.mergeCells(row, c1, row, c2);
  const cell = ws.getCell(row, c1);
  cell.value = value;
  cell.font = { name: FONT, size: style.size ?? 10, bold: style.bold, italic: style.italic, color: { argb: style.color ?? C.text } };
  cell.alignment = { horizontal: style.align ?? "left", vertical: "middle", wrapText: style.wrap };
  if (style.fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: style.fill } };
  return cell;
};

/**
 * Xuất báo cáo Excel phía trình duyệt (exceljs tải lười để không làm nặng trang):
 * logo + tên đơn vị, thời gian/người xuất, tiêu đề, điều kiện lọc, khối tổng hợp,
 * bảng dữ liệu (tô xen kẽ, lọc nhanh, cố định tiêu đề), dòng tổng cộng và chữ ký.
 */
export const exportReport = async <T,>(r: ExcelReport<T>) => {
  const wb = await newWorkbook(r.title, r.author);
  await addReportSheet(wb, r);
  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(new Blob([buf], { type: XLSX_MIME }), r.filename);
};

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const newWorkbook = async (title: string, author?: string) => {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = author || BRAND;
  wb.company = BRAND;
  wb.title = title;
  wb.created = new Date();
  return wb;
};

/** 1 sheet của file nhiều sheet (VD: mỗi tháng 1 sheet, mỗi tab 1 sheet) */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ExcelSheet = Omit<ExcelReport<any>, "filename">;

/** Tên sheet hợp lệ của Excel: ≤ 31 ký tự, không chứa : \ / ? * [ ], không trùng */
const safeSheetName = (wb: Workbook, name: string) => {
  const base = name.replace(/[:\\/?*[\]]/g, "-").slice(0, 31) || "Sheet";
  let out = base;
  for (let i = 2; wb.getWorksheet(out); i++) out = `${base.slice(0, 27)} (${i})`;
  return out;
};

/** File Excel nhiều sheet → ArrayBuffer (để tải về hoặc đóng gói zip) */
export const buildWorkbook = async (title: string, sheets: ExcelSheet[], author?: string) => {
  const wb = await newWorkbook(title, author);
  for (const sh of sheets) await addReportSheet(wb, sh);
  if (!sheets.length) wb.addWorksheet("Trống");
  return wb.xlsx.writeBuffer();
};

export const exportWorkbook = async (filename: string, title: string, sheets: ExcelSheet[], author?: string) => {
  const buf = await buildWorkbook(title, sheets, author);
  downloadBlob(new Blob([buf], { type: XLSX_MIME }), filename);
};

const addReportSheet = async <T,>(wb: Workbook, r: Omit<ExcelReport<T>, "filename">) => {
  const cols = [{ key: "__stt", header: "STT", width: 6, align: "center" as const, value: (_: T, i: number) => i + 1 }, ...r.columns];
  const N = Math.max(cols.length, 6);
  const ws = wb.addWorksheet(safeSheetName(wb, r.sheetName), {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.2, footer: 0.25 },
    },
    headerFooter: {
      oddFooter: `&L&"${FONT}"&8${BRAND} · ${SYSTEM}&R&"${FONT}"&8Trang &P / &N`,
    },
  });
  cols.forEach((c, i) => (ws.getColumn(i + 1).width = c.width ?? 18));
  for (let i = cols.length + 1; i <= N; i++) ws.getColumn(i).width = 14;

  // ---------- Đầu trang: logo · tên đơn vị · thời gian xuất ----------
  const now = dayjs();
  const logo = await loadLogo();
  if (logo) {
    const id = wb.addImage({ base64: logo, extension: "png" });
    ws.addImage(id, { tl: { col: 0.15, row: 0.15 }, ext: { width: 46, height: 56 }, editAs: "oneCell" });
  }
  const rightW = Math.min(3, Math.max(2, Math.floor(N / 3)));
  const leftEnd = N - rightW;
  [24, 18, 18].forEach((h, i) => (ws.getRow(i + 1).height = h));
  put(ws, 1, 2, leftEnd, BRAND, { size: 15, bold: true, color: C.primary });
  put(ws, 2, 2, leftEnd, SYSTEM.toUpperCase(), { size: 9, bold: true, color: C.navy });
  put(ws, 3, 2, leftEnd, "Báo cáo được xuất tự động từ hệ thống", { size: 8, italic: true, color: C.muted });
  put(ws, 1, leftEnd + 1, N, `Ngày xuất: ${now.format("DD/MM/YYYY")}`, { size: 9, color: C.muted, align: "right" });
  put(ws, 2, leftEnd + 1, N, `Lúc: ${now.format("HH:mm:ss")}`, { size: 9, color: C.muted, align: "right" });
  if (r.author) put(ws, 3, leftEnd + 1, N, `Người xuất: ${r.author}`, { size: 9, bold: true, color: C.text, align: "right" });
  // Vạch màu thương hiệu
  ws.getRow(4).height = 6;
  for (let c = 1; c <= N; c++) ws.getCell(4, c).border = { bottom: { style: "medium", color: { argb: C.primary } } };

  // ---------- Tiêu đề ----------
  let row = 6;
  ws.getRow(row).height = 30;
  put(ws, row, 1, N, r.title.toUpperCase(), { size: 17, bold: true, color: C.navy, align: "center" });
  row++;
  if (r.subtitle) {
    ws.getRow(row).height = 18;
    put(ws, row, 1, N, r.subtitle, { size: 10, italic: true, color: C.muted, align: "center" });
    row++;
  }
  if (r.filters?.length) {
    const text = r.filters.map((f) => `${f.label}: ${f.value}`).join("   •   ");
    ws.getRow(row).height = Math.min(60, 16 * Math.ceil(text.length / 160));
    put(ws, row, 1, N, `Điều kiện lọc — ${text}`, { size: 9, color: C.muted, align: "center", wrap: true });
    row++;
  }
  row++;

  // ---------- Khối tổng hợp ----------
  const summary = (r.summary || []).slice(0, N);
  if (summary.length) {
    // Chia các thẻ theo độ rộng thực của cột để các khối rộng gần bằng nhau
    const widths = Array.from({ length: N }, (_, i) => ws.getColumn(i + 1).width || 14);
    const totalW = widths.reduce((a, b) => a + b, 0);
    const bounds: [number, number][] = [];
    let start = 1;
    let acc = 0;
    summary.forEach((_, i) => {
      const left = summary.length - i - 1; // số thẻ còn lại cần ít nhất 1 cột
      const target = (totalW * (i + 1)) / summary.length;
      let end = start;
      acc += widths[start - 1];
      while (end < N - left && Math.abs(acc + widths[end] - target) < Math.abs(acc - target)) {
        acc += widths[end];
        end++;
      }
      if (i === summary.length - 1) end = N;
      bounds.push([start, end]);
      start = end + 1;
    });
    ws.getRow(row).height = 30;
    ws.getRow(row + 1).height = 20;
    summary.forEach((s, i) => {
      const [c, c2] = bounds[i];
      const v = put(ws, row, c, c2, s.value, { size: 16, bold: true, color: i === 0 ? C.primary : C.navy, align: "center", fill: C.soft });
      if (typeof s.value === "number") v.numFmt = "#,##0";
      put(ws, row + 1, c, c2, s.label.toUpperCase(), { size: 8, bold: true, color: C.muted, align: "center", fill: C.soft, wrap: true });
      // Đường kẻ trắng ngăn cách các thẻ
      for (let k = c; k <= c2; k++) {
        const side = { style: "thick" as const, color: { argb: C.white } };
        ws.getCell(row, k).border = { left: k === c ? side : undefined, right: k === c2 ? side : undefined, top: side };
        ws.getCell(row + 1, k).border = { left: k === c ? side : undefined, right: k === c2 ? side : undefined, bottom: side };
      }
    });
    row += 3;
  }

  // ---------- Bảng dữ liệu ----------
  const headerRow = row;
  ws.getRow(headerRow).height = 34;
  cols.forEach((c, i) => {
    const cell = ws.getCell(headerRow, i + 1);
    cell.value = c.header.toUpperCase();
    cell.font = { name: FONT, size: 9, bold: true, color: { argb: C.white } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.primary } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = allBorders(C.primary);
  });

  r.rows.forEach((item, idx) => {
    const rr = ws.getRow(headerRow + 1 + idx);
    cols.forEach((c, i) => {
      const cell = rr.getCell(i + 1);
      const v = c.value(item, idx);
      cell.value = v === undefined || v === null || v === "" ? (c.numFmt ? null : "") : v;
      if (c.numFmt) cell.numFmt = c.numFmt;
      cell.font = { name: FONT, size: 10, color: { argb: C.text } };
      cell.alignment = { vertical: "middle", horizontal: c.align ?? (c.numFmt ? "right" : "left"), wrapText: true, indent: c.align === "center" ? 0 : 1 };
      cell.border = allBorders();
      if (idx % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.zebra } };
    });
    rr.getCell(1).font = { name: FONT, size: 9, color: { argb: C.muted } };
    // Excel không tự giãn dòng khi mở file → ước lượng số dòng chữ của ô dài nhất
    const lines = Math.max(
      1,
      ...cols.map((c, i) => {
        const v = rr.getCell(i + 1).value;
        if (typeof v !== "string" || !v) return 1;
        const perLine = Math.max(4, ((c.width ?? 18) - 2.5) * 1.02);
        return v.split(/\r?\n/).reduce((n, part) => n + Math.max(1, Math.ceil(part.length / perLine)), 0);
      }),
    );
    rr.height = Math.min(409, Math.max(24, (lines > 2 ? Math.ceil(lines * 1.08) + 1 : lines) * 14.5 + 10));
  });

  let last = headerRow + r.rows.length;
  if (!r.rows.length) {
    last++;
    ws.getRow(last).height = 28;
    put(ws, last, 1, cols.length, "Không có dữ liệu phù hợp với điều kiện lọc", { italic: true, color: C.muted, align: "center" });
  }

  // Dòng tổng cộng
  if (r.rows.length && cols.some((c) => c.total)) {
    last++;
    const tr = ws.getRow(last);
    tr.height = 24;
    cols.forEach((c, i) => {
      const cell = tr.getCell(i + 1);
      if (c.total === "sum") {
        cell.value = r.rows.reduce((s, item, idx) => s + (Number(c.value(item, idx)) || 0), 0);
        if (c.numFmt) cell.numFmt = c.numFmt;
      }
      cell.font = { name: FONT, size: 10, bold: true, color: { argb: C.navy } };
      cell.alignment = { vertical: "middle", horizontal: c.total ? (c.align ?? "right") : "left" };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: C.soft } };
      cell.border = { ...allBorders(), top: { style: "medium", color: { argb: C.primary } } };
    });
    tr.getCell(2).value = "TỔNG CỘNG";
  }

  if (r.rows.length) ws.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: headerRow + r.rows.length, column: cols.length } };
  ws.views = [{ state: "frozen", ySplit: headerRow, xSplit: 0, showGridLines: false, activeCell: `A${headerRow + 1}` }];
  ws.pageSetup.printTitlesRow = `${headerRow}:${headerRow}`;

  // ---------- Ghi chú & chữ ký ----------
  row = last + 2;
  put(ws, row, 1, Math.max(1, leftEnd - 1), `Tổng số: ${r.rows.length} dòng dữ liệu`, { size: 9, italic: true, color: C.muted });
  if (r.signature !== false) {
    const sc = Math.max(1, N - 2);
    put(ws, row, sc, N, `Ngày ${now.format("DD")} tháng ${now.format("MM")} năm ${now.format("YYYY")}`, { size: 10, italic: true, align: "center" });
    put(ws, row + 1, sc, N, "NGƯỜI LẬP BIỂU", { size: 10, bold: true, align: "center", color: C.navy });
    put(ws, row + 2, sc, N, "(Ký, ghi rõ họ tên)", { size: 8, italic: true, align: "center", color: C.muted });
    if (r.author) put(ws, row + 6, sc, N, r.author, { size: 10, bold: true, align: "center", color: C.navy });
  }

};

/** Tên file an toàn: bỏ dấu & ký tự lạ */
export const slugFile = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
