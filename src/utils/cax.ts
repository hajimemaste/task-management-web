/**
 * SỐ LIỆU CAX — file mẫu Excel theo năm (mỗi tháng 1 sheet "T1".."T12", giống file các xã đang nhập):
 *   hàng 1: tiêu đề · hàng 2: "Loại hiện trường/Phường, xã" + tên phường/xã + "TC" · hàng 3: (1)..(n)
 *   các hàng tiếp: mỗi loại vụ 1 hàng · hàng "TC" · bên dưới: "Ghi chú:" (ghi tự do)
 * Đọc file: tìm hàng tiêu đề và so khớp tên (không phân biệt hoa thường / dấu / viết tắt TS, TP, HT, TN),
 * nên đọc được cả file cũ "SO LIEU KHAM NGHIEM HIEN TRUONG 2026.xlsx".
 */
import type { CellValue, Worksheet } from "exceljs";
import { XLSX_MIME, downloadBlob, slugFile } from "@/utils/excel";
import type { ICaxCell, ICaxReport } from "@/types";

export interface CaxType {
  code: string;
  label: string;
}

/** Ô số liệu: key = `${loại vụ}|${phường/xã}` */
export type CaxGrid = Map<string, number>;
export const cellKey = (t: string, w: string) => `${t}|${w}`;
export const NO_WARD = "(Chưa ghi địa bàn)";

// ======================= So khớp tên =======================

const strip = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

/** Tên phường/xã: bỏ dấu, khoảng trắng, gạch nối ("Chân Mây- Lăng Cô" = "Chân Mây - Lăng Cô") */
export const normWard = (s: string) => strip(s).replace(/[^a-z0-9]+/g, "");

/** Viết tắt hay gặp trong file: TS, TP, HT, TN; "hoặc" ≈ dấu phẩy */
const ABBR: [RegExp, string][] = [
  [/\bts\b/g, "tai san"],
  [/\btp\b/g, "toi pham"],
  [/\bht\b/g, "hien truong"],
  [/\btn\b/g, "tai nan"],
  [/\bhoac\b/g, " "],
];
export const normType = (s: string) => {
  let x = strip(s).replace(/[^a-z0-9]+/g, " ").trim();
  for (const [re, to] of ABBR) x = x.replace(re, to);
  return x.replace(/\s+/g, "");
};

const TOTAL_LABELS = new Set(["tc", "tong", "tongcong", "cong"]);
const isTotal = (s: string) => TOTAL_LABELS.has(normWard(s));

// ======================= Cộng số liệu =======================

/** Cộng các tháng [from..to] (0–11) của số liệu CAX; truyền week (1–4) để lọc riêng tuần đó */
export const caxGrid = (report: ICaxReport | undefined, from: number, to: number, week?: number) => {
  const g: CaxGrid = new Map();
  for (const m of report?.months || []) {
    if (m.month - 1 < from || m.month - 1 > to) continue;
    if (week && week >= 1 && week <= 4 && (m.week || 0) !== week) continue;
    for (const c of m.cells) g.set(cellKey(c.t, c.w), (g.get(cellKey(c.t, c.w)) || 0) + c.n);
  }
  return g;
};

/** Cộng số liệu CAX theo danh sách tháng (1–12) và tuần (1–4, rỗng = mọi tuần) được tích chọn */
export const caxGridForSelection = (report: ICaxReport | undefined, months: number[], weeks?: number[]) => {
  const mSet = new Set(months);
  const wSet = weeks && weeks.length ? new Set(weeks) : null;
  const g: CaxGrid = new Map();
  for (const m of report?.months || []) {
    if (!mSet.has(m.month)) continue;
    if (wSet && !wSet.has(m.week || 0)) continue;
    for (const c of m.cells) g.set(cellKey(c.t, c.w), (g.get(cellKey(c.t, c.w)) || 0) + c.n);
  }
  return g;
};

/** Ghép ghi chú của các tháng & tuần được tích chọn */
export const caxNotesForSelection = (report: ICaxReport | undefined, months: number[], weeks?: number[]) => {
  const mSet = new Set(months);
  const wSet = weeks && weeks.length ? new Set(weeks) : null;
  return (report?.months || [])
    .filter((m) => mSet.has(m.month) && (!wSet || wSet.has(m.week || 0)) && m.notes?.trim())
    .sort((a, b) => a.month - b.month || (a.week || 0) - (b.week || 0))
    .map((m) => `Tháng ${m.month}${m.week ? ` · Tuần ${m.week}` : ""}: ${m.notes.trim()}`)
    .join("\n");
};

/** Số liệu 1 tháng (1–12), cộng tất cả các tuần của tháng đó */
export const monthGrid = (report: ICaxReport | undefined, month: number) => caxGrid(report, month - 1, month - 1);

/** Số liệu riêng 1 tuần (1–4) trong tháng (0 = bản ghi cũ không chia tuần) */
export const weekGrid = (report: ICaxReport | undefined, month: number, week: number) => {
  const g: CaxGrid = new Map();
  const entry = (report?.months || []).find((m) => m.month === month && (m.week || 0) === week);
  if (!entry) return g;
  for (const c of entry.cells) g.set(cellKey(c.t, c.w), (g.get(cellKey(c.t, c.w)) || 0) + c.n);
  return g;
};

/** Ghép ghi chú của các tuần trong 1 tháng */
export const monthNotes = (report: ICaxReport | undefined, month: number) =>
  (report?.months || [])
    .filter((m) => m.month === month && m.notes?.trim())
    .sort((a, b) => (a.week || 0) - (b.week || 0))
    .map((m) => (m.week ? `Tuần ${m.week}: ${m.notes.trim()}` : m.notes.trim()))
    .join("\n");

export const weekNotes = (report: ICaxReport | undefined, month: number, week: number) =>
  (report?.months || []).find((m) => m.month === month && (m.week || 0) === week)?.notes || "";

export const CAX_WEEK_OPTIONS = [
  { value: 0, label: "Cả tháng (4 tuần)" },
  { value: 1, label: "Tuần 1" },
  { value: 2, label: "Tuần 2" },
  { value: 3, label: "Tuần 3" },
  { value: 4, label: "Tuần 4" },
];

/** Dòng CM (từ API danh sách tháng) tối thiểu cần để đếm */
export interface CmLite {
  caseType: string;
  ward?: string;
}

/** Đếm vụ tab Chuyên môn theo loại vụ × địa bàn (tên địa bàn khớp danh mục, còn lại → NO_WARD) */
export const cmGrid = (items: CmLite[], wards: string[]) => {
  const byNorm = new Map(wards.map((w) => [normWard(w), w]));
  const g: CaxGrid = new Map();
  for (const i of items) {
    const w = (i.ward && byNorm.get(normWard(i.ward))) || NO_WARD;
    g.set(cellKey(i.caseType, w), (g.get(cellKey(i.caseType, w)) || 0) + 1);
  }
  return g;
};

export const gridTotal = (g: CaxGrid) => [...g.values()].reduce((a, b) => a + b, 0);

// ======================= Tạo file Excel =======================

const FONT = "Times New Roman";
const thin = (argb = "FFCBD5E1") => ({ style: "thin" as const, color: { argb } });
const BORDER = { top: thin(), left: thin(), bottom: thin(), right: thin() };
const BANNER_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFF3EFFD" } };
const HEAD_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFEDE9FE" } };
const HEAD_KT_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFFEE2E2" } };
const HEAD_TC_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FF5B2EC4" } };
const SUBHEAD_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFF8F7FF" } };
const SUBHEAD_KT_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFFEF2F2" } };
const ZEBRA_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFFAF9FE" } };
const TC_COL_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFF3EFFD" } };
const TOTAL_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFFEF3C7" } };
const GRAND_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFFDE68A" } };

/** Tên cột Excel: 1 → A, 27 → AA */
const colName = (n: number) => {
  let s = "";
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

export interface CaxBookInput {
  year: number;
  title: string;
  types: CaxType[];
  wards: string[];
  /** Phường/xã đã có cán bộ KTHS — tiêu đề cột chữ đỏ */
  ktWards?: string[];
  /** Số liệu từng tháng (1–12); không truyền → file mẫu trống */
  month?: (m: number) => CaxGrid | undefined;
  notes?: (m: number) => string | undefined;
}

const fillSheet = (
  ws: Worksheet,
  heading: string,
  input: CaxBookInput,
  cell: (r: number, c: number, t: CaxType, w: string) => CellValue,
  editable: boolean,
  noteText?: string,
) => {
  const { types, wards } = input;
  const lastCol = wards.length + 2; // A + wards + TC
  const headRowIdx = 3;
  const numRowIdx = 4;
  const firstRow = 5;
  const lastRow = firstRow + types.length - 1;
  const totalRow = lastRow + 1;

  ws.pageSetup = {
    paperSize: 9,
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.5, header: 0.2, footer: 0.2 },
    printTitlesRow: `${headRowIdx}:${numRowIdx}`,
  };
  ws.headerFooter = {
    oddFooter: `&L&"${FONT}"&8Đ1 - KNHT · Số liệu CAX&R&"${FONT}"&8Trang &P / &N`,
  };

  // Hàng 1: Tiêu đề nổi bật
  ws.mergeCells(1, 1, 1, lastCol);
  const t = ws.getCell(1, 1);
  t.value = heading;
  t.font = { name: FONT, size: 14, bold: true, color: { argb: "FF1E1B4B" } };
  t.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 34;
  for (let c = 1; c <= lastCol; c++) {
    ws.getCell(1, c).fill = BANNER_FILL;
    ws.getCell(1, c).border = { bottom: { style: "medium", color: { argb: "FF5B2EC4" } } };
  }

  // Hàng 2: Phụ đề ngày xuất & chú thích KTHS
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const hasKt = !!input.ktWards?.some((w) => wards.includes(w));
  ws.mergeCells(2, 1, 2, lastCol);
  const sub = ws.getCell(2, 1);
  sub.value = `Ngày xuất: ${dd}/${mm}/${now.getFullYear()}${hasKt ? "   •   Cột tiêu đề đỏ: phường/xã đã có cán bộ KTHS" : ""}`;
  sub.font = { name: FONT, size: 9.5, italic: true, color: { argb: "FF64748B" } };
  sub.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(2).height = 20;

  // Hàng 3: Tiêu đề cột
  const head = ws.getRow(headRowIdx);
  head.getCell(1).value = "Loại hiện trường / Phường, xã";
  wards.forEach((w, i) => (head.getCell(i + 2).value = w));
  head.getCell(lastCol).value = "TC";
  head.height = 50;

  // Hàng 4: Đánh số cột (1)..(n)
  const num = ws.getRow(numRowIdx);
  wards.forEach((_, i) => (num.getCell(i + 2).value = `(${i + 1})`));
  num.height = 19;

  // Các hàng dữ liệu
  types.forEach((tp, i) => {
    const r = firstRow + i;
    const row = ws.getRow(r);
    row.getCell(1).value = tp.label;
    wards.forEach((w, j) => {
      const c = row.getCell(j + 2);
      c.value = cell(r, j + 2, tp, w);
      c.numFmt = "#,##0";
      if (editable) {
        c.dataValidation = {
          type: "whole",
          operator: "greaterThanOrEqual",
          formulae: [0],
          allowBlank: true,
          showErrorMessage: true,
          errorTitle: "Số vụ",
          error: "Chỉ nhập số nguyên ≥ 0",
        };
      }
    });
    const sum = `SUM(B${r}:${colName(lastCol - 1)}${r})`;
    const tcCell = row.getCell(lastCol);
    tcCell.value = { formula: sum };
    tcCell.numFmt = "#,##0";
    const lines = Math.max(1, Math.ceil(tp.label.length / 32));
    row.height = Math.max(24, lines * 15 + 8);
  });

  // Hàng tổng cộng TC
  const tr = ws.getRow(totalRow);
  tr.height = 27;
  tr.getCell(1).value = "TC";
  for (let c = 2; c <= lastCol; c++) {
    const tc = tr.getCell(c);
    tc.value = { formula: `SUM(${colName(c)}${firstRow}:${colName(c)}${lastRow})` };
    tc.numFmt = "#,##0";
  }

  // Định dạng toàn bảng
  for (let r = headRowIdx; r <= totalRow; r++) {
    const row = ws.getRow(r);
    const isZebra = r >= firstRow && r <= lastRow && (r - firstRow) % 2 === 1;
    for (let c = 1; c <= lastCol; c++) {
      const x = row.getCell(c);
      x.border = BORDER;
      const isHead = r === headRowIdx;
      const isNum = r === numRowIdx;
      const isTot = r === totalRow;
      const isTcCol = c === lastCol;
      const kt = (isHead || isNum) && c > 1 && c < lastCol && !!input.ktWards?.includes(wards[c - 2]);

      if (isHead) {
        x.fill = isTcCol ? HEAD_TC_FILL : kt ? HEAD_KT_FILL : HEAD_FILL;
        x.font = {
          name: FONT,
          size: 10.5,
          bold: true,
          color: { argb: isTcCol ? "FFFFFFFF" : kt ? "FFB91C1C" : "FF1E1B4B" },
        };
        x.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        x.border = { ...BORDER, top: { style: "thin", color: { argb: "FF5B2EC4" } } };
      } else if (isNum) {
        x.fill = isTcCol ? HEAD_TC_FILL : kt ? SUBHEAD_KT_FILL : SUBHEAD_FILL;
        x.font = {
          name: FONT,
          size: 9,
          italic: true,
          color: { argb: isTcCol ? "FFE9D5FF" : kt ? "FFB91C1C" : "FF64748B" },
        };
        x.alignment = { horizontal: "center", vertical: "middle" };
        x.border = { ...BORDER, bottom: { style: "medium", color: { argb: "FF5B2EC4" } } };
      } else if (isTot) {
        x.fill = isTcCol ? GRAND_FILL : TOTAL_FILL;
        x.font = {
          name: FONT,
          size: isTcCol ? 11.5 : 11,
          bold: true,
          color: { argb: isTcCol ? "FF78350F" : "FF1E1B4B" },
        };
        x.alignment = { horizontal: c === 1 ? "left" : "center", vertical: "middle", indent: c === 1 ? 1 : 0 };
        x.border = {
          left: thin(),
          right: thin(),
          top: { style: "medium", color: { argb: "FF5B2EC4" } },
          bottom: { style: "double", color: { argb: "FF5B2EC4" } },
        };
      } else {
        if (isTcCol) x.fill = TC_COL_FILL;
        else if (isZebra) x.fill = ZEBRA_FILL;
        const hasVal = typeof x.value === "number" && x.value > 0;
        x.font = {
          name: FONT,
          size: 10.5,
          bold: isTcCol || hasVal,
          color: { argb: isTcCol ? "FF3B1A8C" : "FF1E293B" },
        };
        x.alignment = {
          horizontal: c === 1 ? "left" : "center",
          vertical: "middle",
          wrapText: c === 1,
          indent: c === 1 ? 1 : 0,
        };
      }
    }
  }

  ws.getColumn(1).width = 36;
  for (let c = 2; c < lastCol; c++) ws.getColumn(c).width = 10.5;
  ws.getColumn(lastCol).width = 9.5;
  ws.views = [{ state: "frozen", xSplit: 1, ySplit: numRowIdx, showGridLines: false }];

  // Ghi chú dưới bảng
  const nr = totalRow + 2;
  ws.mergeCells(nr, 1, nr, Math.min(lastCol, 6));
  const label = ws.getCell(nr, 1);
  label.value = "Ghi chú:";
  label.font = { name: FONT, size: 10.5, bold: true, italic: true, color: { argb: "FF1E1B4B" } };
  (noteText || "")
    .split("\n")
    .filter((l) => l.trim())
    .forEach((l, i) => {
      const rr = nr + 1 + i;
      ws.mergeCells(rr, 1, rr, lastCol);
      const c = ws.getCell(rr, 1);
      c.value = l;
      c.font = { name: FONT, size: 10.5, color: { argb: "FF334155" } };
      c.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
      ws.getRow(rr).height = 20;
    });
};

/** File Excel cả năm: T1..T12 (nhập liệu) + Quý I–IV + 6 tháng + Cả năm (công thức cộng, mở bằng Google Sheets cũng đúng) */
export const buildCaxWorkbook = async (input: CaxBookInput) => {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Đ1 - KNHT";
  wb.created = new Date();
  wb.title = input.title;

  for (let m = 1; m <= 12; m++) {
    const g = input.month?.(m);
    const ws = wb.addWorksheet(`T${m}`, { properties: { tabColor: { argb: g && g.size ? "FF10B981" : "FF9CA3AF" } } });
    fillSheet(ws, `${input.title} — THÁNG ${m}`, input, (_r, _c, t, w) => g?.get(cellKey(t.code, w)) ?? null, true, input.notes?.(m));
  }

  const sums: [string, number[]][] = [
    ["Quý I", [1, 2, 3]],
    ["Quý II", [4, 5, 6]],
    ["Quý III", [7, 8, 9]],
    ["Quý IV", [10, 11, 12]],
    ["6 tháng đầu", [1, 2, 3, 4, 5, 6]],
    ["6 tháng cuối", [7, 8, 9, 10, 11, 12]],
    ["Cả năm", Array.from({ length: 12 }, (_, i) => i + 1)],
  ];
  for (const [name, months] of sums) {
    const ws = wb.addWorksheet(name, { properties: { tabColor: { argb: "FF3B82F6" } } });
    fillSheet(
      ws,
      `${input.title} — ${name.toUpperCase()}`,
      input,
      (r, c) => ({ formula: `SUM(${months.map((m) => `T${m}!${colName(c)}${r}`).join(",")})` }),
      false,
    );
  }
  return wb.xlsx.writeBuffer();
};

export const caxFileName = (title: string, suffix = "") => `${slugFile(title).toUpperCase()}${suffix}.xlsx`;

export const downloadCaxWorkbook = async (input: CaxBookInput, filename: string) => {
  const buf = await buildCaxWorkbook(input);
  downloadBlob(new Blob([buf], { type: XLSX_MIME }), filename);
};

/** Xuất 1 sheet đúng bảng CAX đang xem trước (các tháng/tuần/loại vụ/phường xã đã tích chọn) */
export const downloadCaxSingleSheet = async (
  input: CaxBookInput & { heading: string; sheetName?: string; grid: CaxGrid; noteText?: string },
  filename: string,
) => {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Đ1 - KNHT";
  wb.created = new Date();
  wb.title = input.heading;
  const ws = wb.addWorksheet((input.sheetName || "Tổng hợp").slice(0, 31));
  fillSheet(
    ws,
    input.heading,
    input,
    (_r, _c, t, w) => input.grid.get(cellKey(t.code, w)) ?? null,
    false,
    input.noteText,
  );
  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(new Blob([buf], { type: XLSX_MIME }), filename);
};

// ======================= Đọc file =======================

export interface ParsedMonth {
  month: number;
  sheet: string;
  cells: ICaxCell[];
  notes: string;
  total: number;
}

export interface CaxParseResult {
  months: ParsedMonth[];
  /** Tên trong file chưa có trong danh mục (kèm số vụ, để thêm mới) */
  unknownWards: { name: string; total: number }[];
  unknownTypes: { name: string; total: number }[];
  /** Sheet không phải tháng (bỏ qua) */
  skipped: string[];
  warnings: string[];
}

/** "T1", "T01", "Tháng 1", "THANG 12" → 1..12 */
export const sheetMonth = (name: string) => {
  const m = strip(name).replace(/\s+/g, "").match(/^(?:t|thang)0?(\d{1,2})$/);
  const n = m ? Number(m[1]) : NaN;
  return n >= 1 && n <= 12 ? n : null;
};

const textOf = (v: CellValue): string => {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v) return String(v.text);
    if ("result" in v) return v.result === undefined || v.result === null ? "" : String(v.result);
  }
  return "";
};

/** Số trong ô: số / chuỗi số / kết quả công thức. Ô trống → null */
const numberOf = (v: CellValue): number | null | "bad" => {
  if (v === null || v === undefined) return null;
  let x: unknown = v;
  if (typeof v === "object" && !(v instanceof Date) && "result" in v) x = v.result;
  if (typeof x === "number") return Number.isInteger(x) && x >= 0 ? x : "bad";
  const s = textOf(x as CellValue).trim();
  if (!s) return null;
  const n = Number(s.replace(",", "."));
  return Number.isInteger(n) && n >= 0 ? n : "bad";
};

export const parseCaxFile = async (file: File | Blob, types: CaxType[], wards: string[]): Promise<CaxParseResult> => {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());

  const wardBy = new Map(wards.map((w) => [normWard(w), w]));
  const typeBy = new Map(types.map((t) => [normType(t.label), t.code]));
  const unknownW = new Map<string, number>();
  const unknownT = new Map<string, number>();
  const res: CaxParseResult = { months: [], unknownWards: [], unknownTypes: [], skipped: [], warnings: [] };
  const seen = new Set<number>();

  wb.eachSheet((ws) => {
    const month = sheetMonth(ws.name);
    if (!month) {
      res.skipped.push(ws.name);
      return;
    }
    if (seen.has(month)) {
      res.warnings.push(`Sheet "${ws.name}" trùng tháng ${month} — bỏ qua`);
      return;
    }

    // Hàng tiêu đề = hàng có nhiều tên phường/xã khớp nhất (trong 15 hàng đầu)
    let headRow = 0;
    let best = 0;
    for (let r = 1; r <= Math.min(15, ws.rowCount); r++) {
      let n = 0;
      ws.getRow(r).eachCell((c, col) => {
        if (col > 1 && wardBy.has(normWard(textOf(c.value)))) n++;
      });
      if (n > best) [best, headRow] = [n, r];
    }
    if (best < 2) {
      res.warnings.push(`Sheet "${ws.name}": không tìm thấy hàng tên phường/xã — bỏ qua`);
      return;
    }
    seen.add(month);

    const cols: { col: number; ward?: string; raw: string }[] = [];
    ws.getRow(headRow).eachCell((c, col) => {
      const raw = textOf(c.value).replace(/\s+/g, " ").trim();
      if (col === 1 || !raw || isTotal(raw)) return;
      cols.push({ col, ward: wardBy.get(normWard(raw)), raw });
    });

    const cells = new Map<string, ICaxCell>();
    const notes: string[] = [];
    let total = 0;
    let ended = false;

    for (let r = headRow + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const label = textOf(row.getCell(1).value).replace(/\s+/g, " ").trim();

      if (ended) {
        const line = row.values && Array.isArray(row.values)
          ? (row.values as CellValue[]).map((v) => textOf(v).trim()).filter(Boolean).join(" ")
          : "";
        const clean = line.replace(/^ghi chú\s*:?\s*/i, "").trim();
        if (clean) notes.push(clean);
        continue;
      }
      if (label && isTotal(label)) {
        ended = true;
        continue;
      }
      if (!label) continue; // hàng đánh số (1)..(n) / hàng trống

      const code = typeBy.get(normType(label));
      let rowSum = 0;
      for (const c of cols) {
        const n = numberOf(row.getCell(c.col).value);
        if (n === null) continue;
        if (n === "bad") {
          res.warnings.push(`${ws.name}!${colName(c.col)}${r}: "${textOf(row.getCell(c.col).value)}" không phải số nguyên ≥ 0 — bỏ qua`);
          continue;
        }
        rowSum += n;
        if (!c.ward) {
          if (n > 0) unknownW.set(c.raw, (unknownW.get(c.raw) || 0) + n);
          continue;
        }
        if (!code) continue;
        cells.set(cellKey(code, c.ward), { t: code, w: c.ward, n });
        total += n;
      }
      if (!code && rowSum > 0) unknownT.set(label, (unknownT.get(label) || 0) + rowSum);
    }

    if (cells.size || notes.length) {
      res.months.push({ month, sheet: ws.name, cells: [...cells.values()], notes: notes.join("\n"), total });
    }
  });

  res.months.sort((a, b) => a.month - b.month);
  res.unknownWards = [...unknownW].map(([name, total]) => ({ name, total }));
  res.unknownTypes = [...unknownT].map(([name, total]) => ({ name, total }));
  return res;
};
