import type {
  AccountStatus,
  AssignmentStatus,
  AutopsyForm,
  CaseProgress,
  CaseType,
  NotificationType,
  PaymentStatus,
  TaskCategory,
  TaskStatus,
  TimeCategory,
} from "./types";

type Meta = { label: string; color: string };

const toOptions = <K extends string>(map: Record<K, Meta | string>) =>
  (Object.keys(map) as K[]).map((value) => {
    const m = map[value];
    return { value, label: typeof m === "string" ? m : m.label };
  });

// Các nhãn giữ đúng như app mobile để người dùng quen thuộc
export const ACCOUNT_STATUS: Record<AccountStatus, Meta> = {
  pending: { label: "Chờ duyệt", color: "gold" },
  approved: { label: "Đang hoạt động", color: "green" },
  rejected: { label: "Đã từ chối", color: "red" },
  disabled: { label: "Đã khoá", color: "default" },
};

export const TASK_CATEGORY: Record<TaskCategory, Meta> = {
  PARTY: { label: "Công tác đảng", color: "red" },
  MASS: { label: "Công tác dân vận, phong trào", color: "purple" },
  DISCIPLINE: { label: "Công tác điều lệnh", color: "blue" },
  LOGISTICS: { label: "Công tác hậu cần", color: "orange" },
  OTHER: { label: "Công tác khác", color: "default" },
};

export const TASK_STATUS: Record<TaskStatus, Meta & { hex: string }> = {
  ACTIVE: { label: "Đang thực hiện", color: "processing", hex: "#3B82F6" },
  PENDING_APPROVAL: { label: "Chờ phê duyệt", color: "warning", hex: "#F59E0B" },
  COMPLETED: { label: "Hoàn thành", color: "success", hex: "#10B981" },
  CANCELLED: { label: "Đã huỷ", color: "default", hex: "#6B7280" },
  OVERDUE: { label: "Quá hạn", color: "error", hex: "#EF4444" },
};

export const ASSIGNMENT_STATUS: Record<AssignmentStatus, Meta> = {
  PENDING: { label: "Chưa nhận", color: "default" },
  ACCEPTED: { label: "Đã nhận", color: "processing" },
  DONE: { label: "Đã xong", color: "success" },
};

export const CASE_TYPE: Record<CaseType, Meta> = {
  TNGT: { label: "TNGT", color: "volcano" },
  TNLĐ: { label: "TNLĐ", color: "orange" },
  CYGTT: { label: "CYGTT", color: "gold" },
  OTHER_DEATH: { label: "Chết do NN khác", color: "magenta" },
  DRUG: { label: "Ma tuý", color: "purple" },
  RAPE: { label: "Hiếp dâm", color: "red" },
  MURDER: { label: "Giết người", color: "red" },
  THEFT: { label: "TCTS", color: "blue" },
  OTHER: { label: "Hiện trường khác", color: "default" },
};

export const CASE_PROGRESS: Record<CaseProgress, Meta> = {
  DONE_HANDOVER: { label: "Đã hoàn thành và bàn giao", color: "success" },
  DONE_CONTACTED: { label: "Đã hoàn thành và liên hệ với ĐTV", color: "cyan" },
  DONE_NOT_CONTACTED: { label: "Đã hoàn thành, chưa liên hệ được ĐTV", color: "lime" },
  PENDING: { label: "Đang chờ", color: "warning" },
};

export const DONE_PROGRESS: CaseProgress[] = ["DONE_HANDOVER", "DONE_CONTACTED", "DONE_NOT_CONTACTED"];

export const AUTOPSY_FORM: Record<AutopsyForm, Meta> = {
  EXTERNAL: { label: "Khám ngoài", color: "blue" },
  INTERNAL: { label: "Khám trong", color: "purple" },
};

export const TIME_CATEGORY: Record<TimeCategory, Meta> = {
  UNDER_48H: { label: "Dưới 48h", color: "green" },
  FROM_48H_TO_7D: { label: "Từ 48h đến 7 ngày", color: "orange" },
  OVER_7D: { label: "Trên 7 ngày", color: "red" },
};

export const PAYMENT_STATUS: Record<PaymentStatus, Meta> = {
  PAID: { label: "Đã thanh toán", color: "success" },
  UNPAID: { label: "Chưa thanh toán", color: "error" },
};

export const NOTIFICATION_TYPE: Record<NotificationType, Meta> = {
  SYSTEM: { label: "Hệ thống", color: "default" },
  PROFESSIONAL_CREATED: { label: "Tạo hồ sơ", color: "green" },
  PROFESSIONAL_UPDATED: { label: "Cập nhật hồ sơ", color: "blue" },
  PROFESSIONAL_DELETED: { label: "Xoá hồ sơ", color: "red" },
  PROFESSIONAL_DEADLINE_SET: { label: "Hạn nộp hồ sơ", color: "orange" },
  AUTOPSY_CREATED: { label: "Tạo biên bản khám nghiệm", color: "green" },
  AUTOPSY_UPDATED: { label: "Cập nhật khám nghiệm", color: "blue" },
  AUTOPSY_DELETED: { label: "Xoá khám nghiệm", color: "red" },
  TASK_ASSIGNED: { label: "Giao nhiệm vụ", color: "purple" },
  TASK_REMINDER: { label: "Nhắc nhở", color: "gold" },
  TASK_OVERDUE: { label: "Quá hạn", color: "red" },
  TASK_ACCEPTED: { label: "Nhận nhiệm vụ", color: "green" },
  TASK_DONE: { label: "Hoàn thành", color: "cyan" },
  TASK_APPROVED: { label: "Đã duyệt", color: "green" },
  TASK_CANCELLED: { label: "Huỷ nhiệm vụ", color: "red" },
  TASK_NEED_APPROVAL: { label: "Chờ duyệt", color: "orange" },
  TASK_UPDATED: { label: "Cập nhật nhiệm vụ", color: "blue" },
};

export const OPTIONS = {
  accountStatus: toOptions(ACCOUNT_STATUS),
  taskCategory: toOptions(TASK_CATEGORY),
  taskStatus: toOptions(TASK_STATUS),
  caseType: toOptions(CASE_TYPE),
  caseProgress: toOptions(CASE_PROGRESS),
  autopsyForm: toOptions(AUTOPSY_FORM),
  timeCategory: toOptions(TIME_CATEGORY),
  paymentStatus: toOptions(PAYMENT_STATUS),
  notificationType: toOptions(NOTIFICATION_TYPE),
};

// Theo app mobile: 1 = Nam, 0 = Nữ
export const GENDER: Record<number, string> = { 1: "Nam", 0: "Nữ" };
