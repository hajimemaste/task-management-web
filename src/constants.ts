import type {
  AccountStatus,
  AssignmentStatus,
  AutopsyForm,
  CaseProgress,
  CaseInvolvement,
  CaseType,
  CoordinatingUnit,
  IAutopsyItem,
  IPaymentDocs,
  NotificationType,
  PaymentStatus,
  GdField,
  TaskCategory,
  TaskLevel,
  TaskModule,
  TaskStatus,
  TmCategory,
  TimeCategory,
  ICatalog,
  Procedure,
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

/** Loại công tác — tab Công tác tham mưu, tổng hợp */
export const TM_CATEGORY: Record<TmCategory, Meta> = {
  PARTY: { label: "Công tác đảng", color: "red" },
  MASS: { label: "Công tác dân vận, phong trào", color: "purple" },
  DISCIPLINE: { label: "Công tác điều lệnh", color: "blue" },
  LOGISTICS: { label: "Công tác hậu cần", color: "orange" },
  PROPAGANDA: { label: "Tuyên truyền và chuyển đổi số", color: "cyan" },
  OTHER: { label: "Công tác khác", color: "default" },
};

/** Lĩnh vực — tab Trợ lý giám định */
export const GD_FIELD: Record<GdField, Meta> = {
  GD_FINGERPRINT: { label: "GĐ đường vân", color: "geekblue" },
  GD_MECHANICAL: { label: "GĐ cơ học", color: "orange" },
  GD_WEAPON: { label: "GĐ vũ khí", color: "volcano" },
};

/** Tra nhãn cho mọi task (cả 2 module) */
export const TASK_CATEGORY: Record<TaskCategory, Meta> = { ...TM_CATEGORY, ...GD_FIELD };

export const TASK_LEVEL: Record<TaskLevel, Meta> = {
  TEAM: { label: "Cấp đội", color: "default" },
  DEPARTMENT: { label: "Cấp phòng", color: "blue" },
  CATP: { label: "Cấp CATP", color: "purple" },
  BUREAU: { label: "Cấp Cục", color: "red" },
};

export const TASK_MODULE: Record<TaskModule, { label: string; path: string }> = {
  TM: { label: "Công tác tham mưu, tổng hợp", path: "/tasks" },
  GD: { label: "Trợ lý giám định", path: "/expertise" },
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

/** Thứ tự theo mẫu "Số liệu khám nghiệm hiện trường" */
export const CASE_TYPE: Record<CaseType, Meta> = {
  MURDER: { label: "Giết người", color: "red" },
  SUICIDE: { label: "Tự tử", color: "magenta" },
  OTHER_DEATH: { label: "Chết nguyên nhân khác", color: "magenta" },
  RAPE: { label: "Hiếp dâm, cưỡng dâm", color: "red" },
  CYGTT: { label: "Cố ý gây thương tích", color: "gold" },
  ROBBERY: { label: "Cướp tài sản", color: "volcano" },
  SNATCHING: { label: "Cướp giật", color: "volcano" },
  THEFT: { label: "Trộm cắp tài sản", color: "blue" },
  TNGT: { label: "Tai nạn giao thông", color: "orange" },
  OTHER_ACCIDENT: { label: "Tai nạn khác", color: "orange" },
  FIRE: { label: "Cháy, nổ", color: "volcano" },
  PROPERTY_DAMAGE: { label: "Hủy hoại, cố ý làm hư hỏng tài sản", color: "geekblue" },
  ENVIRONMENT: { label: "Tội phạm về môi trường", color: "green" },
  INVESTIGATIVE_EXPERIMENT: { label: "Thực nghiệm điều tra", color: "cyan" },
  SCENE_RECONSTRUCTION: { label: "Dựng hiện trường", color: "cyan" },
  OTHER: { label: "Các loại hiện trường khác", color: "default" },
  CHILD_RAPE: { label: "Hiếp dâm trẻ em", color: "red" },
  RESISTING_OFFICER: { label: "Chống người thi hành công vụ", color: "purple" },
  DRUG: { label: "Hiện trường về ma túy", color: "purple" },
  TNLĐ: { label: "Tai nạn lao động", color: "orange" },
};

/**
 * Loại vụ cũ đã tách sang "Thủ tục thực hiện": ẩn khỏi ô chọn Loại vụ, vẫn hiển thị cho dữ liệu cũ
 * (mã giữ nguyên trong CASE_TYPE vì mẫu báo cáo CAX còn dùng).
 */
export const LEGACY_CASE_TYPES: CaseType[] = ["INVESTIGATIVE_EXPERIMENT", "SCENE_RECONSTRUCTION"];

/** Thủ tục thực hiện (tích chọn nhiều) */
export const PROCEDURE: Record<Procedure, Meta> = {
  INVESTIGATIVE_EXPERIMENT: { label: "Thực nghiệm điều tra", color: "cyan" },
  SCENE_RECONSTRUCTION: { label: "Dựng lại hiện trường", color: "geekblue" },
  SCENE_IDENTIFICATION: { label: "Xác định hiện trường", color: "blue" },
  SEARCH: { label: "Khám xét", color: "purple" },
  IDENTIFICATION: { label: "Nhận dạng", color: "magenta" },
  OTHER: { label: "Thủ tục khác", color: "default" },
};

export const CASE_INVOLVEMENT: Record<CaseInvolvement, Meta> = {
  SUPPORT: { label: "Hỗ trợ", color: "default" },
  DIRECT: { label: "Trực tiếp", color: "blue" },
};

/** Cán bộ làm hồ sơ — 3 mục */
export const RECORD_PARTS = [
  { key: "report", label: "Biên bản KNHT", short: "BB" },
  { key: "diagram", label: "Sơ đồ HT", short: "SĐ" },
  { key: "photos", label: "Bản ảnh", short: "BA" },
] as const;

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

export const COORDINATING_UNIT: Record<CoordinatingUnit, Meta> = {
  DOH_FORENSIC: { label: "Trung tâm pháp y Sở Y tế", color: "cyan" },
  PC09: { label: "Pháp y PC09", color: "geekblue" },
};

/** Hồ sơ thanh toán — 4 mục */
export const PAYMENT_DOCS = [
  { key: "report", label: "Biên bản KNTT", short: "BB" },
  { key: "decision", label: "QĐ trưng cầu", short: "QĐ" },
  { key: "conclusion", label: "KLGĐ", short: "KL" },
  { key: "assignmentList", label: "DS phân công", short: "PC" },
] as const;

/** Vụ cũ chưa có paymentDocs → "DS phân công" lấy theo hasAssignment cũ */
export const paymentDocsOf = (i: Pick<IAutopsyItem, "paymentDocs" | "hasAssignment">): IPaymentDocs => ({
  report: !!i.paymentDocs?.report,
  decision: !!i.paymentDocs?.decision,
  conclusion: !!i.paymentDocs?.conclusion,
  assignmentList: i.paymentDocs?.assignmentList ?? !!i.hasAssignment,
});

export const docsComplete = (i: Pick<IAutopsyItem, "paymentDocs" | "hasAssignment">) => {
  const d = paymentDocsOf(i);
  return d.report && d.decision && d.conclusion && d.assignmentList;
};

/** @deprecated khách bỏ "Đã/Chưa thanh toán" — chỉ còn để hiển thị danh mục */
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
  taskCategory: toOptions(TM_CATEGORY),
  gdField: toOptions(GD_FIELD),
  taskLevel: toOptions(TASK_LEVEL),
  taskStatus: toOptions(TASK_STATUS),
  caseType: toOptions(CASE_TYPE),
  /** Loại vụ cho ô chọn (bỏ 2 loại đã tách sang Thủ tục thực hiện) */
  caseTypeSelectable: toOptions(CASE_TYPE).filter((o) => !LEGACY_CASE_TYPES.includes(o.value)),
  procedure: toOptions(PROCEDURE),
  caseInvolvement: toOptions(CASE_INVOLVEMENT),
  caseProgress: toOptions(CASE_PROGRESS),
  autopsyForm: toOptions(AUTOPSY_FORM),
  timeCategory: toOptions(TIME_CATEGORY),
  paymentStatus: toOptions(PAYMENT_STATUS),
  coordinatingUnit: toOptions(COORDINATING_UNIT),
  notificationType: toOptions(NOTIFICATION_TYPE),
};

// Theo app mobile: 1 = Nam, 0 = Nữ
export const GENDER: Record<number, string> = { 1: "Nam", 0: "Nữ" };

/**
 * 40 phường/xã (địa bàn) — đúng thứ tự cột B..AO trong file "SO LIEU KHAM NGHIEM HIEN TRUONG 2026.xlsx"
 * (Google Drive của khách). Ô "Địa bàn" vẫn cho gõ tự do nếu cần tên khác.
 * Đây là giá trị mặc định — danh sách thật nạp từ máy chủ (registerCatalog), admin thêm được ở tab Số liệu CAX.
 */
export const WARDS: string[] = [
  "Phong Điền", "Phong Thái", "Phong Dinh", "Phong Phú", "Phong Quảng",
  "Hương Trà", "Kim Trà", "Kim Long", "Hương An", "Phú Xuân",
  "Thuận An", "Hóa Châu", "Mỹ Thượng", "Vỹ Dạ", "Thuận Hóa",
  "An Cựu", "Thủy Xuân", "Thanh Thủy", "Hương Thủy", "Phú Bài",
  "Dương Nổ", "Đan Điền", "Quảng Điền", "Bình Điền", "Phú Vinh",
  "Phú Hồ", "Phú Vang", "Vinh Lộc", "Hưng Lộc", "Lộc An",
  "Phú Lộc", "Chân Mây - Lăng Cô", "Long Quảng", "Nam Đông", "Khe Tre",
  "A Lưới 1", "A Lưới 2", "A Lưới 3", "A Lưới 4", "A Lưới 5",
];

/**
 * Nạp danh sách phường/xã từ máy chủ (GET /api/cax/catalog — hook useCatalog) cho ô "Địa bàn" tab Chuyên môn.
 * Loại vụ thêm mới ở tab CAX KHÔNG nạp vào CASE_TYPE — tab Chuyên môn chỉ dùng 20 loại cố định.
 */
export const registerCatalog = (c: ICatalog) => {
  if (c.wards.length) WARDS.splice(0, WARDS.length, ...c.wards);
};
