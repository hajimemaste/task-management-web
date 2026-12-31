export interface IFirebaseUpload {
  secure_url: string;
  public_id: string;
  resource_type: string;
  original_filename: string;
}

// ================= USER =================
export type AccountStatus = "pending" | "approved" | "rejected" | "disabled";
export type UserRole = "user" | "admin" | "dev";

export interface IUser {
  _id: string;
  email: string;
  provider: "local" | "google";
  isEmailVerified: boolean;
  status: AccountStatus;
  name: string;
  avatar?: IFirebaseUpload;
  gender?: number;
  dateOfBirth?: string;
  phoneNumber?: string;
  position?: string;
  rank?: string;
  role: UserRole;
  /** Tài khoản master (admin@gmail.com): được phân quyền admin / user */
  isMaster?: boolean;
  approvedBy?: string;
  approvedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IUserRef {
  _id: string;
  name: string;
  avatar?: IFirebaseUpload;
  rank?: string;
}

// ================= TASK =================
/** TM = Công tác tham mưu, tổng hợp · GD = Trợ lý giám định */
export type TaskModule = "TM" | "GD";
export type TmCategory = "PARTY" | "MASS" | "DISCIPLINE" | "LOGISTICS" | "PROPAGANDA" | "OTHER";
/** Lĩnh vực giám định (module GD) */
export type GdField = "GD_FINGERPRINT" | "GD_MECHANICAL" | "GD_WEAPON";
export type TaskCategory = TmCategory | GdField;
/** Cấp tham mưu (module TM) */
export type TaskLevel = "TEAM" | "DEPARTMENT" | "CATP" | "BUREAU";
export type TaskStatus = "ACTIVE" | "PENDING_APPROVAL" | "COMPLETED" | "CANCELLED" | "OVERDUE";
export type AssignmentStatus = "PENDING" | "ACCEPTED" | "DONE";

export interface ITaskAssignment {
  userId: IUserRef | string;
  status: AssignmentStatus;
  acceptedAt?: string;
  completedAt?: string;
}

export interface ITask {
  _id: string;
  title: string;
  description?: string;
  /** Thiếu = TM (dữ liệu cũ) */
  module?: TaskModule;
  category: TaskCategory;
  level?: TaskLevel;
  requestingUnit?: string;
  deadline: string;
  attachments?: string;
  assignments: ITaskAssignment[];
  status: TaskStatus;
  createdBy?: IUserRef | string;
  approvedBy?: IUserRef | string;
  approvedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ITaskPayload {
  title: string;
  description?: string;
  category: TaskCategory;
  deadline: string;
  attachments?: string;
  userIds: string[];
  /** Chỉ dùng khi tạo; khi sửa backend giữ nguyên module */
  module?: TaskModule;
  level?: TaskLevel | null;
  requestingUnit?: string;
}

// ================= PROFESSIONAL =================
/** 20 loại vụ việc (mã cũ giữ nguyên) */
export type CaseType =
  | "MURDER"
  | "SUICIDE"
  | "OTHER_DEATH"
  | "RAPE"
  | "CYGTT"
  | "ROBBERY"
  | "SNATCHING"
  | "THEFT"
  | "TNGT"
  | "OTHER_ACCIDENT"
  | "FIRE"
  | "PROPERTY_DAMAGE"
  | "ENVIRONMENT"
  | "INVESTIGATIVE_EXPERIMENT"
  | "SCENE_RECONSTRUCTION"
  | "OTHER"
  | "CHILD_RAPE"
  | "RESISTING_OFFICER"
  | "DRUG"
  | "TNLĐ";

/** Thủ tục thực hiện (tích chọn nhiều) */
export type Procedure =
  | "INVESTIGATIVE_EXPERIMENT"
  | "SCENE_RECONSTRUCTION"
  | "SCENE_IDENTIFICATION"
  | "SEARCH"
  | "IDENTIFICATION"
  | "OTHER";

/** Hỗ trợ / Trực tiếp tiến hành */
export type CaseInvolvement = "SUPPORT" | "DIRECT";

/** Cán bộ làm hồ sơ (API trả id, có thể kèm tên) */
export interface IRecordOfficers {
  report?: (IUserRef | string)[];
  diagram?: (IUserRef | string)[];
  photos?: (IUserRef | string)[];
}

export type CaseProgress = "DONE_HANDOVER" | "DONE_CONTACTED" | "DONE_NOT_CONTACTED" | "PENDING";

export interface IProfessionalItem {
  _id: string;
  workDate: string;
  content: string;
  traces: string;
  officers: IUserRef[];
  caseType: CaseType;
  /** Thủ tục thực hiện */
  procedures?: Procedure[];
  involvement?: CaseInvolvement | null;
  recordOfficers?: IRecordOfficers;
  unit: string;
  /** Địa bàn (phường/xã) */
  ward?: string;
  note: string;
  progress: CaseProgress;
  imageCount?: number;
  hasImages?: boolean;
  participants?: string;
  createdBy: string;
  submissionDeadline?: string | null;
  completedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IMonthlyCase {
  _id: string;
  caseMonth: number;
  caseYear: number;
  caseCode: string;
  /** API danh sách trả kèm các dòng trong tháng (dùng để đếm trên thẻ HS) */
  mainContent?: unknown[];
}

// ================= AUTOPSY =================
export type AutopsyForm = "EXTERNAL" | "INTERNAL";
export type TimeCategory = "UNDER_48H" | "FROM_48H_TO_7D" | "OVER_7D";
export type PaymentStatus = "PAID" | "UNPAID";

/** Đơn vị phối hợp */
export type CoordinatingUnit = "DOH_FORENSIC" | "PC09";

/** Hồ sơ thanh toán — 4 ô tích */
export interface IPaymentDocs {
  report: boolean;
  decision: boolean;
  conclusion: boolean;
  assignmentList: boolean;
}

export interface IAutopsyItem {
  _id: string;
  executionDate: string;
  corpseName: string;
  birthYear?: number;
  form: AutopsyForm;
  timeCategory: TimeCategory;
  summary?: string;
  officers: IUserRef[];
  /** Cũ — thay bằng paymentDocs.assignmentList (backend tự đồng bộ) */
  hasAssignment: boolean;
  unit?: string;
  participants?: string;
  paymentAmount?: number;
  /** Cũ — web không dùng nữa (khách bỏ "Đã/Chưa thanh toán") */
  paymentStatus?: PaymentStatus;
  coordinatingUnit?: CoordinatingUnit | null;
  paymentDocs?: IPaymentDocs;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

// ================= NOTIFICATION =================
export type NotificationType =
  | "SYSTEM"
  | "PROFESSIONAL_CREATED"
  | "PROFESSIONAL_UPDATED"
  | "PROFESSIONAL_DELETED"
  | "PROFESSIONAL_DEADLINE_SET"
  | "AUTOPSY_CREATED"
  | "AUTOPSY_UPDATED"
  | "AUTOPSY_DELETED"
  | "TASK_ASSIGNED"
  | "TASK_REMINDER"
  | "TASK_OVERDUE"
  | "TASK_ACCEPTED"
  | "TASK_DONE"
  | "TASK_APPROVED"
  | "TASK_CANCELLED"
  | "TASK_NEED_APPROVAL"
  | "TASK_UPDATED";

export interface INotification {
  _id: string;
  userId: string;
  title: string;
  body: string;
  type: NotificationType;
  data?: Record<string, unknown>;
  isRead: boolean;
  createdAt: string;
}

// ================= STATISTICS =================
export interface IUserStatistic {
  userId: string;
  name: string;
  role: UserRole;
  /** Tài khoản master — không tính vào thống kê */
  isMaster?: boolean;
  avatar?: IFirebaseUpload;
  tongQuan: {
    thamGiaVuViec: number;
    tongHoSo: number;
    hoanThanhHoSo: number;
    thamMuuVanBan: number;
    /** Việc trợ lý giám định đã hoàn thành (backend mới) */
    giamDinh?: number;
    treHan: number;
  };
}

export interface IStatistics {
  totalHs: number;
  totalVuViec?: number;
  totalTask: number;
  totalTreHan?: number;
  result: IUserStatistic[];
}

/** Một điểm thống kê theo tháng (key = YYYY-MM) */
export interface IStatPoint {
  key: string;
  stats: IStatistics;
}

/** Trang Tổng quan: kết quả gộp của 6 API */
export interface IDashboardBundle {
  month: number;
  year: number;
  dashboard: IDashboard;
  statistics: IStatistics & { success: boolean };
  tasks: ITask[];
  professional: IProfessionalItem[];
  autopsy: IAutopsyItem[];
  pendingUsers: IUser[] | null;
}

export interface IDashboard {
  user: { name: string; role: string };
  todayTasks: number;
  stats: {
    totalTask: number;
    completedTask: number;
    pendingTask: number;
    overdueTask: number;
    /** Theo mảng (không tính đã huỷ) — cán bộ: của mình; admin/master: toàn đơn vị */
    tmTask?: number;
    tmCompleted?: number;
    gdTask?: number;
    gdCompleted?: number;
    /** Số lượt KNHT (mục hồ sơ Chuyên môn) và số hồ sơ đã hoàn thành */
    knhtTotal?: number;
    knhtDone?: number;
  };
  urgentTasks: ITask[];
  pendingApprovalTasks: ITask[];
  notifications: INotification[];
  chart: { _id: string; count: number }[];
}

// ================= DROPBOX =================
export interface IDropboxEntry {
  ".tag": "file" | "folder";
  name: string;
  path_lower: string;
  path_display: string;
  id: string;
  size?: number;
  client_modified?: string;
  server_modified?: string;
}

export interface IDropboxFileWithUrl {
  name: string;
  path: string;
  size?: number;
  mimeType?: string;
  url?: string;
}

/** Chốt sổ theo năm: năm ≤ closedYear chỉ xem (trừ việc chưa xong) */
export interface IArchiveInfo {
  closedYear: number | null;
  currentYear: number;
}

// ================= SỐ LIỆU CAX =================
/** Danh mục dùng chung CM ↔ CAX: phường/xã + loại vụ thêm mới (mã CUSTOM_n) */
export interface ICatalog {
  wards: string[];
  caseTypes: { code: string; label: string }[];
}

/** 1 ô số liệu: phường/xã × loại vụ */
export interface ICaxCell {
  w: string;
  t: string;
  n: number;
}

export interface ICaxMonth {
  month: number; // 1–12
  /** 0 / không có = dữ liệu cũ theo tháng; 1–4 = Tuần 1–4 trong tháng */
  week?: number;
  cells: ICaxCell[];
  notes: string;
  fileName?: string;
  uploadedBy?: { _id: string; name: string } | string | null;
  uploadedAt?: string;
}

export interface ICaxReport {
  year: number;
  title: string;
  caseTypes: string[];
  wards: string[];
  /** Phường/xã đã có cán bộ KTHS — cột tô đỏ trên bảng tổng */
  ktWards?: string[];
  months: ICaxMonth[];
  /** false = năm chưa có dữ liệu, đang dùng cấu hình mặc định */
  exists: boolean;
  updatedAt?: string;
}

// ================= CHẬM / KHÔNG HOÀN THÀNH =================
export type LateItemType = "unfinished" | "completed_late";

export interface ILateTaskItem {
  _id: string;
  title: string;
  module: TaskModule;
  category: TaskCategory;
  level?: TaskLevel;
  requestingUnit?: string;
  deadline: string;
  completedAt?: string;
  status: TaskStatus;
  assignments: { userId: IUserRef; status: AssignmentStatus }[];
  createdBy?: IUserRef;
  lateType: LateItemType;
  lateDays: number;
}

export interface ILateCaseItem {
  _id: string;
  caseId: string;
  caseCode: string;
  caseMonth: number;
  caseYear: number;
  workDate: string;
  content: string;
  caseType: CaseType;
  ward?: string;
  progress: CaseProgress;
  submissionDeadline: string;
  completedAt?: string;
  officers: IUserRef[];
  lateType: LateItemType;
  lateDays: number;
}

export interface ILateItemsResponse {
  user: Pick<IUser, "_id" | "name" | "avatar" | "rank" | "position" | "role"> | null;
  tasks: ILateTaskItem[];
  cases: ILateCaseItem[];
}

export type CompletedWorkKind = "TM" | "CM" | "GD";

export interface ICompletedWorkItem {
  _id: string;
  kind: CompletedWorkKind;
  date: string;
  content: string;
  dueDate: string | null;
  completedAt: string | null;
  /** (ngày hoàn thành - hạn hoàn thành) tính theo ngày lịch VN: 0 = đúng hạn, <0 = sớm, >0 = trễ */
  diffDays: number | null;
  caseMonth?: number;
  caseYear?: number;
}

export type ReportTemplateModule = "TM" | "GD" | "CM" | "PY" | "CAX" | "USERS" | "REPORT";

export interface IReportTemplate {
  _id: string;
  module: ReportTemplateModule;
  name: string;
  config: Record<string, unknown>;
  createdBy?: IUserRef | string;
  updatedBy?: IUserRef | string;
  createdAt?: string;
  updatedAt?: string;
}
