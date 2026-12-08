/**
 * Cột Excel dùng chung cho: xuất Excel ở từng trang, báo cáo ở trang Thống kê, gói dữ liệu cuối năm (Cài đặt).
 */
import {
  AUTOPSY_FORM,
  CASE_INVOLVEMENT,
  CASE_PROGRESS,
  CASE_TYPE,
  COORDINATING_UNIT,
  DONE_PROGRESS,
  PAYMENT_DOCS,
  PROCEDURE,
  RECORD_PARTS,
  TASK_CATEGORY,
  TASK_LEVEL,
  TASK_STATUS,
  TIME_CATEGORY,
  paymentDocsOf,
} from "@/constants";
import { DATE_FMT, MONEY_FMT, xlDate, type ExcelColumn } from "@/utils/excel";
import { refName } from "@/utils/format";
import type { IAutopsyItem, IProfessionalItem, ITask, TaskModule } from "@/types";

export type RecordPart = (typeof RECORD_PARTS)[number]["key"];

/** Tên cán bộ làm hồ sơ của 1 mục */
export const recordNames = (i: IProfessionalItem, part: RecordPart, nameMap: Map<string, string>) =>
  (i.recordOfficers?.[part] || []).map((o) => refName(o, nameMap)).filter(Boolean);

export const professionalColumns = (nameMap: Map<string, string>): ExcelColumn<IProfessionalItem>[] => [
  { key: "workDate", header: "Ngày làm", width: 13, align: "center", numFmt: DATE_FMT, value: (i) => xlDate(i.workDate) },
  { key: "involvement", header: "Hỗ trợ / Trực tiếp", width: 12, align: "center", value: (i) => (i.involvement ? CASE_INVOLVEMENT[i.involvement]?.label : "") },
  { key: "content", header: "Nội dung vụ việc", width: 54, value: (i) => i.content },
  { key: "traces", header: "Dấu vết", width: 28, value: (i) => i.traces },
  { key: "caseType", header: "Loại vụ việc", width: 16, align: "center", value: (i) => CASE_TYPE[i.caseType]?.label ?? i.caseType },
  { key: "procedures", header: "Thủ tục thực hiện", width: 26, value: (i) => (i.procedures || []).map((p) => PROCEDURE[p]?.label ?? p).join(", ") },
  { key: "officers", header: "Cán bộ thực hiện", width: 26, value: (i) => (i.officers || []).map((o) => o?.name).filter(Boolean).join(", ") },
  { key: "participants", header: "Cán bộ tham gia", width: 24, value: (i) => i.participants },
  ...RECORD_PARTS.map(
    (p): ExcelColumn<IProfessionalItem> => ({
      key: `rec_${p.key}`,
      header: p.label,
      width: 22,
      value: (i) => recordNames(i, p.key, nameMap).join(", "),
    }),
  ),
  { key: "unit", header: "Đơn vị", width: 18, align: "center", value: (i) => i.unit },
  { key: "ward", header: "Địa bàn", width: 18, align: "center", value: (i) => i.ward },
  { key: "progress", header: "Tiến độ", width: 24, value: (i) => CASE_PROGRESS[i.progress]?.label ?? i.progress },
  { key: "imageCount", header: "Số ảnh", width: 10, align: "center", numFmt: "#,##0", total: "sum", value: (i) => (i.hasImages ? i.imageCount || 0 : null) },
  { key: "deadline", header: "Hạn nộp", width: 13, align: "center", numFmt: DATE_FMT, value: (i) => xlDate(i.submissionDeadline) },
  { key: "completedAt", header: "Ngày hoàn thành", width: 14, align: "center", numFmt: DATE_FMT, value: (i) => (DONE_PROGRESS.includes(i.progress) ? xlDate(i.completedAt) : null) },
  { key: "note", header: "Ghi chú", width: 24, value: (i) => i.note },
];

/** "Người ký biên bản" = cán bộ chọn trong danh sách (officers) + tên tự nhập (participants, cách nhau dấu phẩy) */
export const splitNames = (s?: string) =>
  (s || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
export const signerNames = (i: IAutopsyItem) => [...(i.officers || []).map((o) => o?.name).filter(Boolean), ...splitNames(i.participants)];

export const autopsyColumns: ExcelColumn<IAutopsyItem>[] = [
  { key: "executionDate", header: "Ngày", width: 13, align: "center", numFmt: DATE_FMT, value: (i) => xlDate(i.executionDate) },
  { key: "corpse", header: "Tử thi", width: 26, value: (i) => (i.birthYear ? `${i.corpseName} (${i.birthYear})` : i.corpseName) },
  { key: "form", header: "Hình thức", width: 14, align: "center", value: (i) => AUTOPSY_FORM[i.form]?.label ?? i.form },
  { key: "timeCategory", header: "Thời gian", width: 18, align: "center", value: (i) => TIME_CATEGORY[i.timeCategory]?.label ?? i.timeCategory },
  { key: "summary", header: "Nội dung", width: 40, value: (i) => i.summary },
  { key: "signers", header: "Người ký biên bản", width: 32, value: (i) => signerNames(i).join(", ") },
  { key: "unit", header: "Đơn vị", width: 18, align: "center", value: (i) => i.unit },
  {
    key: "coordinatingUnit",
    header: "Đơn vị phối hợp",
    width: 22,
    align: "center",
    value: (i) => (i.coordinatingUnit ? COORDINATING_UNIT[i.coordinatingUnit]?.label : ""),
  },
  ...PAYMENT_DOCS.map(
    (d): ExcelColumn<IAutopsyItem> => ({
      key: `doc_${d.key}`,
      header: d.label,
      width: 11,
      align: "center",
      value: (i) => (paymentDocsOf(i)[d.key] ? "X" : ""),
    }),
  ),
  { key: "paymentAmount", header: "Số tiền", width: 16, numFmt: MONEY_FMT, total: "sum", value: (i) => i.paymentAmount || 0 },
];

/** Cột Excel của Tham mưu, tổng hợp (TM) / Trợ lý giám định (GD) */
export const taskColumns = (module: TaskModule, nameMap: Map<string, string>): ExcelColumn<ITask>[] => {
  const isGd = module === "GD";
  const categoryLabel = isGd ? "Lĩnh vực" : "Loại công tác";
  return [
    { key: "title", header: isGd ? "Nội dung giám định" : "Tên nhiệm vụ", width: 42, value: (t) => t.title },
    { key: "category", header: categoryLabel, width: 24, value: (t) => TASK_CATEGORY[t.category]?.label },
    isGd
      ? { key: "requestingUnit", header: "Đơn vị trưng cầu", width: 28, value: (t) => t.requestingUnit }
      : { key: "level", header: "Cấp tham mưu", width: 14, align: "center", value: (t) => (t.level ? TASK_LEVEL[t.level]?.label : "") },
    { key: "assignees", header: "Người thực hiện", width: 32, value: (t) => t.assignments.map((a) => refName(a.userId, nameMap)).join(", ") },
    { key: "createdAt", header: "Ngày giao", width: 13, align: "center", numFmt: DATE_FMT, value: (t) => xlDate(t.createdAt) },
    { key: "deadline", header: "Hạn hoàn thành", width: 14, align: "center", numFmt: DATE_FMT, value: (t) => xlDate(t.deadline) },
    { key: "status", header: "Trạng thái", width: 17, align: "center", value: (t) => TASK_STATUS[t.status]?.label },
    { key: "approvedAt", header: "Ngày hoàn thành", width: 14, align: "center", numFmt: DATE_FMT, value: (t) => xlDate(t.approvedAt) },
    { key: "description", header: "Mô tả", width: 40, value: (t) => t.description },
  ];
};
