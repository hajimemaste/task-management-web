/**
 * Báo cáo tổng hợp (trang Thống kê) và gói dữ liệu cuối năm (Cài đặt → Chốt sổ):
 * - theo cán bộ: mỗi tab 1 sheet
 * - theo địa bàn (phường/xã): chỉ tab Chuyên môn
 * - danh sách chi tiết: mỗi tab 1 sheet (hoặc mỗi tháng 1 sheet trong gói cuối năm)
 */
import dayjs from "dayjs";
import { autopsyApi, professionalApi, taskApi } from "@/api";
import { CASE_TYPE, DONE_PROGRESS, WARDS, docsComplete } from "@/constants";
import { buildWorkbook, slugFile, MONEY_FMT, XLSX_MIME, downloadBlob, type ExcelColumn, type ExcelSheet } from "@/utils/excel";
import { refId } from "@/utils/format";
import { autopsyColumns, professionalColumns, taskColumns } from "@/utils/reportColumns";
import type { CaseType, IAutopsyItem, IProfessionalItem, ITask, TaskModule } from "@/types";

export type ReportTab = "CM" | "PY" | "TM" | "GD";

export const REPORT_TABS: { value: ReportTab; label: string; file: string }[] = [
  { value: "CM", label: "Chuyên môn", file: "ChuyenMon" },
  { value: "PY", label: "Pháp y", file: "PhapY" },
  { value: "TM", label: "Tham mưu, tổng hợp", file: "ThamMuu" },
  { value: "GD", label: "Trợ lý giám định", file: "TroLyGiamDinh" },
];
const TAB_LABEL = Object.fromEntries(REPORT_TABS.map((t) => [t.value, t.label])) as Record<ReportTab, string>;

/** Kỳ báo cáo trong 1 năm: tháng bắt đầu / kết thúc (0–11) */
export interface ReportPeriod {
  year: number;
  from: number;
  to: number;
}

/** Các kỳ chọn nhanh: tháng / quý / 6 tháng / năm */
export const PERIOD_OPTIONS: { value: string; label: string; from: number; to: number }[] = [
  ...Array.from({ length: 12 }, (_, m) => ({ value: `m${m}`, label: `Tháng ${m + 1}`, from: m, to: m })),
  { value: "q1", label: "Quý I", from: 0, to: 2 },
  { value: "q2", label: "Quý II", from: 3, to: 5 },
  { value: "q3", label: "Quý III", from: 6, to: 8 },
  { value: "q4", label: "Quý IV", from: 9, to: 11 },
  { value: "h1", label: "6 tháng đầu năm", from: 0, to: 5 },
  { value: "h2", label: "6 tháng cuối năm", from: 6, to: 11 },
  { value: "y", label: "Cả năm", from: 0, to: 11 },
];

export const describePeriod = (p: ReportPeriod) => {
  const opt = PERIOD_OPTIONS.find((o) => o.from === p.from && o.to === p.to);
  return opt ? `${opt.label} năm ${p.year}` : `Từ tháng ${p.from + 1} đến tháng ${p.to + 1} năm ${p.year}`;
};

// ======================= Tải dữ liệu =======================

export interface ReportData {
  CM: IProfessionalItem[];
  PY: IAutopsyItem[];
  TM: ITask[];
  GD: ITask[];
}

const monthsOf = (p: ReportPeriod) => Array.from({ length: p.to - p.from + 1 }, (_, i) => ({ m: p.from + i + 1, y: p.year }));

/** Nhiệm vụ: tính theo HẠN hoàn thành nằm trong kỳ (giống thống kê của app) */
const loadTasks = (module: TaskModule, p: ReportPeriod) => {
  const start = dayjs().year(p.year).month(p.from).startOf("month");
  const end = dayjs().year(p.year).month(p.to).endOf("month");
  return taskApi.filter({ module, fromDate: start.format("YYYY-MM-DD"), toDate: end.format("YYYY-MM-DD") });
};

export const loadReportData = async (p: ReportPeriod, tabs: ReportTab[]): Promise<ReportData> => {
  const months = monthsOf(p);
  const [cm, py, tm, gd] = await Promise.all([
    tabs.includes("CM") ? Promise.all(months.map(({ m, y }) => professionalApi.filter({ month: m, year: y }))).then((l) => l.flat()) : [],
    tabs.includes("PY") ? Promise.all(months.map(({ m, y }) => autopsyApi.filter({ month: m, year: y }))).then((l) => l.flat()) : [],
    tabs.includes("TM") ? loadTasks("TM", p) : [],
    tabs.includes("GD") ? loadTasks("GD", p) : [],
  ]);
  const byDate = <T,>(get: (x: T) => string) => (a: T, b: T) => dayjs(get(a)).valueOf() - dayjs(get(b)).valueOf();
  return {
    CM: cm.sort(byDate((i) => i.workDate)),
    PY: py.sort(byDate((i) => i.executionDate)),
    TM: tm.sort(byDate((t) => t.deadline)),
    GD: gd.sort(byDate((t) => t.deadline)),
  };
};

// ======================= Tổng hợp theo cán bộ =======================

type Row = Record<string, string | number>;

const num = (key: string, header: string, width = 12, total = true): ExcelColumn<Row> => ({
  key,
  header,
  width,
  align: "center",
  numFmt: "#,##0",
  total: total ? "sum" : undefined,
  value: (r) => Number(r[key]) || 0,
});
const text = (key: string, header: string, width = 28): ExcelColumn<Row> => ({ key, header, width, value: (r) => r[key] as string });

const sortRows = (rows: Row[], key: string) => rows.sort((a, b) => Number(b[key]) - Number(a[key]) || String(a.name).localeCompare(String(b.name), "vi"));

/** Bảng đếm theo người: tạo dòng khi gặp lần đầu */
const counter = (nameMap: Map<string, string>, keys: string[]) => {
  const map = new Map<string, Row>();
  const get = (id: string, fallback?: string) => {
    let r = map.get(id);
    if (!r) {
      r = { name: nameMap.get(id) || fallback || "(Không rõ)" };
      keys.forEach((k) => (r![k] = 0));
      map.set(id, r);
    }
    return r;
  };
  return { get, rows: () => [...map.values()] };
};

const isLateCase = (i: IProfessionalItem) => {
  if (!i.submissionDeadline) return false;
  const deadline = dayjs(i.submissionDeadline).startOf("day");
  if (i.progress === "PENDING") return deadline.isBefore(dayjs().startOf("day"));
  return !!i.completedAt && dayjs(i.completedAt).startOf("day").isAfter(deadline);
};

const cmByOfficer = (items: IProfessionalItem[], nameMap: Map<string, string>): ExcelSheet => {
  const keys = ["cases", "direct", "support", "done", "pending", "late", "report", "diagram", "photos"];
  const c = counter(nameMap, keys);
  items.forEach((i) => {
    const done = DONE_PROGRESS.includes(i.progress);
    const late = isLateCase(i);
    (i.officers || []).forEach((o) => {
      const r = c.get(refId(o), o?.name);
      (r.cases as number)++;
      if (i.involvement === "DIRECT") (r.direct as number)++;
      if (i.involvement === "SUPPORT") (r.support as number)++;
      if (done) (r.done as number)++;
      else (r.pending as number)++;
      if (late) (r.late as number)++;
    });
    (["report", "diagram", "photos"] as const).forEach((part) =>
      (i.recordOfficers?.[part] || []).forEach((o) => (c.get(refId(o), typeof o === "string" ? undefined : o?.name)[part] as number)++),
    );
  });
  return {
    sheetName: "CM theo cán bộ",
    title: "Kết quả công tác chuyên môn theo cán bộ",
    summary: [
      { label: "Số vụ việc", value: items.length },
      { label: "Đã hoàn thành", value: items.filter((i) => DONE_PROGRESS.includes(i.progress)).length },
      { label: "Trễ hạn nộp", value: items.filter(isLateCase).length },
    ],
    columns: [
      text("name", "Cán bộ"),
      num("cases", "Số vụ tham gia"),
      num("direct", "Trực tiếp"),
      num("support", "Hỗ trợ"),
      num("done", "Hồ sơ KNHT đã hoàn thành"),
      num("pending", "Đang chờ"),
      num("late", "Trễ hạn"),
      num("report", "Làm biên bản KNHT"),
      num("diagram", "Làm sơ đồ HT"),
      num("photos", "Làm bản ảnh"),
    ],
    rows: sortRows(c.rows(), "cases"),
  };
};

const pyByOfficer = (items: IAutopsyItem[], nameMap: Map<string, string>): ExcelSheet => {
  const c = counter(nameMap, ["cases", "external", "internal", "missing", "amount"]);
  items.forEach((i) => {
    const share = (i.paymentAmount || 0) / Math.max(1, i.officers?.length || 0);
    (i.officers || []).forEach((o) => {
      const r = c.get(refId(o), o?.name);
      (r.cases as number)++;
      if (i.form === "INTERNAL") (r.internal as number)++;
      else (r.external as number)++;
      if (!docsComplete(i)) (r.missing as number)++;
      (r.amount as number) += share;
    });
  });
  return {
    sheetName: "PY theo cán bộ",
    title: "Kết quả công tác pháp y theo cán bộ",
    subtitle: "Chỉ tính cán bộ được chọn trong danh sách ở ô “Người ký biên bản” (tên tự nhập không tính). Số tiền mỗi vụ chia đều cho các cán bộ.",
    summary: [
      { label: "Số vụ", value: items.length },
      { label: "Khám trong", value: items.filter((i) => i.form === "INTERNAL").length },
      { label: "Thiếu hồ sơ TT", value: items.filter((i) => !docsComplete(i)).length },
    ],
    columns: [
      text("name", "Cán bộ"),
      num("cases", "Số vụ ký biên bản"),
      num("external", "Khám ngoài"),
      num("internal", "Khám trong"),
      num("missing", "Thiếu hồ sơ TT"),
      { key: "amount", header: "Số tiền (chia đều)", width: 18, numFmt: MONEY_FMT, total: "sum", value: (r) => Math.round(Number(r.amount) || 0) },
    ],
    rows: sortRows(c.rows(), "cases"),
  };
};

const taskByOfficer = (module: TaskModule, tasks: ITask[], nameMap: Map<string, string>): ExcelSheet => {
  const c = counter(nameMap, ["assigned", "done", "waiting", "doing", "late"]);
  const today = dayjs().startOf("day");
  tasks.forEach((t) => {
    const done = t.status === "COMPLETED";
    const cancelled = t.status === "CANCELLED";
    const finishedAt = t.approvedAt || t.completedAt;
    const late = done
      ? !!finishedAt && dayjs(finishedAt).startOf("day").isAfter(dayjs(t.deadline).startOf("day"))
      : !cancelled && dayjs(t.deadline).startOf("day").isBefore(today);
    t.assignments.forEach((a) => {
      const r = c.get(refId(a.userId), typeof a.userId === "string" ? undefined : a.userId?.name);
      (r.assigned as number)++;
      if (done) (r.done as number)++;
      else if (t.status === "PENDING_APPROVAL") (r.waiting as number)++;
      else (r.doing as number)++;
      if (late) (r.late as number)++;
    });
  });
  const label = TAB_LABEL[module];
  return {
    sheetName: `${module} theo cán bộ`,
    title: `Kết quả ${label.toLowerCase()} theo cán bộ`,
    subtitle: "Tính theo hạn hoàn thành nằm trong kỳ báo cáo",
    summary: [
      { label: module === "GD" ? "Số việc giám định" : "Số nhiệm vụ", value: tasks.length },
      { label: "Đã hoàn thành", value: tasks.filter((t) => t.status === "COMPLETED").length },
      { label: "Chờ duyệt", value: tasks.filter((t) => t.status === "PENDING_APPROVAL").length },
    ],
    columns: [
      text("name", "Cán bộ"),
      num("assigned", "Được giao"),
      num("done", "Hoàn thành"),
      num("waiting", "Chờ duyệt"),
      num("doing", "Đang làm / quá hạn"),
      num("late", "Chậm / không hoàn thành"),
    ],
    rows: sortRows(c.rows(), "assigned"),
  };
};

// ======================= Tổng hợp theo địa bàn (Chuyên môn) =======================

const NO_WARD = "(Chưa ghi địa bàn)";

const cmByWard = (items: IProfessionalItem[]): ExcelSheet => {
  const norm = (w?: string) => (w || "").trim();
  const known = new Map(WARDS.map((w) => [w.toLowerCase(), w]));
  const map = new Map<string, IProfessionalItem[]>();
  // Có danh sách 40 phường/xã → luôn đủ 40 dòng (kể cả 0 vụ)
  WARDS.forEach((w) => map.set(w, []));
  items.forEach((i) => {
    const raw = norm(i.ward);
    const key = raw ? known.get(raw.toLowerCase()) || raw : NO_WARD;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(i);
  });
  // Chỉ thêm cột cho loại vụ có phát sinh trong kỳ (20 loại → bảng quá rộng)
  const types = (Object.keys(CASE_TYPE) as CaseType[]).filter((t) => items.some((i) => i.caseType === t));
  const order = (w: string) => (w === NO_WARD ? 1e9 : WARDS.indexOf(w) >= 0 ? WARDS.indexOf(w) : 1e6);
  const rows: Row[] = [...map.entries()]
    .sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b, "vi"))
    .map(([name, list]) => {
      const r: Row = {
        name,
        cases: list.length,
        direct: list.filter((i) => i.involvement === "DIRECT").length,
        support: list.filter((i) => i.involvement === "SUPPORT").length,
        done: list.filter((i) => DONE_PROGRESS.includes(i.progress)).length,
      };
      types.forEach((t) => (r[`t_${t}`] = list.filter((i) => i.caseType === t).length));
      return r;
    });
  return {
    sheetName: "CM theo địa bàn",
    title: "Số liệu chuyên môn theo địa bàn",
    subtitle: WARDS.length ? undefined : "Danh sách 40 phường/xã chưa được nạp — đang nhóm theo tên địa bàn đã nhập",
    summary: [
      { label: "Số vụ việc", value: items.length },
      { label: "Số địa bàn có vụ việc", value: rows.filter((r) => r.name !== NO_WARD && Number(r.cases) > 0).length },
      { label: "Chưa ghi địa bàn", value: map.get(NO_WARD)?.length || 0 },
    ],
    columns: [
      text("name", "Địa bàn", 26),
      num("cases", "Tổng số vụ", 10),
      num("direct", "Trực tiếp", 10),
      num("support", "Hỗ trợ", 10),
      num("done", "Hoàn thành", 11),
      ...types.map((t) => num(`t_${t}`, CASE_TYPE[t].label, 13)),
    ],
    rows,
  };
};

// ======================= Danh sách chi tiết =======================

const detailSheet = (tab: ReportTab, data: ReportData, nameMap: Map<string, string>, sheetName?: string, title?: string): ExcelSheet => {
  const label = TAB_LABEL[tab];
  const base = { sheetName: sheetName || `DS ${label}`, title: title || `Danh sách ${label.toLowerCase()}` };
  if (tab === "CM") return { ...base, columns: professionalColumns(nameMap), rows: data.CM };
  if (tab === "PY") return { ...base, columns: autopsyColumns, rows: data.PY };
  return { ...base, columns: [...taskColumns(tab, nameMap), attachmentColumn], rows: data[tab] };
};

/** Thư mục tệp đính kèm trên Dropbox (để tra lại tệp sau khi chốt sổ) */
const attachmentColumn: ExcelColumn<ITask> = { key: "attachments", header: "Thư mục tệp (Dropbox)", width: 30, value: (t) => t.attachments || "" };

// ======================= Ghép file =======================

export interface ReportOptions {
  period: ReportPeriod;
  tabs: ReportTab[];
  byOfficer: boolean;
  byWard: boolean;
  detail: boolean;
}

const withPeriod = (sheets: ExcelSheet[], period: string): ExcelSheet[] =>
  sheets.map((s) => ({ ...s, subtitle: s.subtitle ? `${period} — ${s.subtitle}` : period }));

export const buildReportSheets = (o: ReportOptions, data: ReportData, nameMap: Map<string, string>, author?: string): ExcelSheet[] => {
  const sheets: ExcelSheet[] = [];
  const tabs = REPORT_TABS.map((t) => t.value).filter((t) => o.tabs.includes(t));
  if (o.byOfficer)
    tabs.forEach((t) => {
      if (t === "CM") sheets.push(cmByOfficer(data.CM, nameMap));
      else if (t === "PY") sheets.push(pyByOfficer(data.PY, nameMap));
      else sheets.push(taskByOfficer(t, data[t], nameMap));
    });
  if (o.byWard && tabs.includes("CM")) sheets.push(cmByWard(data.CM));
  if (o.detail) tabs.forEach((t) => sheets.push(detailSheet(t, data, nameMap)));
  return withPeriod(sheets, `Kỳ báo cáo: ${describePeriod(o.period)}`).map((s) => ({ ...s, author, signature: true }));
};

export const exportReportFile = async (o: ReportOptions, nameMap: Map<string, string>, author?: string) => {
  const data = await loadReportData(o.period, o.tabs);
  const sheets = buildReportSheets(o, data, nameMap, author);
  const buf = await buildWorkbook("Báo cáo tổng hợp", sheets, author);
  downloadBlob(new Blob([buf], { type: XLSX_MIME }), `bao-cao-${slugFile(describePeriod(o.period))}-${dayjs().format("YYYYMMDD-HHmm")}.xlsx`);
  return sheets.length;
};

// ======================= Gói dữ liệu cả năm (chốt sổ) =======================

/**
 * File .zip gồm: mỗi tab 1 file Excel (mỗi tháng 1 sheet) + file thống kê cả năm
 * (theo cán bộ từng tab + theo địa bàn). Admin tải về rồi tải lên Google Drive.
 */
export const exportYearArchive = async (year: number, nameMap: Map<string, string>, author?: string, onProgress?: (text: string) => void) => {
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  const period: ReportPeriod = { year, from: 0, to: 11 };
  onProgress?.("Đang tải dữ liệu cả năm…");
  const tabs = REPORT_TABS.map((t) => t.value);
  const data = await loadReportData(period, tabs);
  const monthOf: Record<ReportTab, (x: never) => string> = {
    CM: (i: IProfessionalItem) => i.workDate,
    PY: (i: IAutopsyItem) => i.executionDate,
    TM: (t: ITask) => t.deadline,
    GD: (t: ITask) => t.deadline,
  } as never;

  for (const tab of REPORT_TABS) {
    onProgress?.(`Đang tạo file ${tab.label}…`);
    const list = data[tab.value] as never[];
    const sheets = Array.from({ length: 12 }, (_, m) => {
      const rows = list.filter((x) => dayjs(monthOf[tab.value](x)).month() === m);
      const monthData = { ...data, [tab.value]: rows } as ReportData;
      return {
        ...detailSheet(tab.value, monthData, nameMap, `Tháng ${String(m + 1).padStart(2, "0")}`, `${tab.label} tháng ${m + 1}/${year}`),
        subtitle: tab.value === "TM" || tab.value === "GD" ? "Theo hạn hoàn thành" : undefined,
        author,
        signature: false,
      };
    });
    zip.file(`${tab.file}-${year}.xlsx`, await buildWorkbook(`${tab.label} năm ${year}`, sheets, author));
  }

  onProgress?.("Đang tạo file thống kê cả năm…");
  const stats = buildReportSheets({ period, tabs, byOfficer: true, byWard: true, detail: false }, data, nameMap, author);
  zip.file(`ThongKe-${year}.xlsx`, await buildWorkbook(`Thống kê năm ${year}`, stats, author));
  zip.file(
    "DOC-TRUOC.txt",
    [
      `Dữ liệu năm ${year} — xuất ngày ${dayjs().format("DD/MM/YYYY HH:mm")}${author ? ` bởi ${author}` : ""}`,
      "",
      `- ${REPORT_TABS.map((t) => `${t.file}-${year}.xlsx: ${t.label}, mỗi tháng 1 sheet`).join("\n- ")}`,
      `- ThongKe-${year}.xlsx: thống kê cả năm theo cán bộ (từng tab) và theo địa bàn`,
      "",
      "Tệp đính kèm (ảnh, văn bản) vẫn nằm trên Dropbox — cột “Thư mục tệp (Dropbox)” ghi đường dẫn.",
      "Nhiệm vụ / giám định tính theo HẠN hoàn thành.",
    ].join("\r\n"),
  );

  onProgress?.("Đang nén file…");
  const blob = await zip.generateAsync({ type: "blob" });
  downloadBlob(blob, `du-lieu-nam-${year}-${dayjs().format("YYYYMMDD-HHmm")}.zip`);
  return { cm: data.CM.length, py: data.PY.length, tm: data.TM.length, gd: data.GD.length };
};
