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
export type TaskCategory = "PARTY" | "MASS" | "DISCIPLINE" | "LOGISTICS" | "OTHER";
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
  category: TaskCategory;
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
}

// ================= PROFESSIONAL =================
export type CaseType =
  | "TNGT"
  | "TNLĐ"
  | "CYGTT"
  | "OTHER_DEATH"
  | "DRUG"
  | "RAPE"
  | "MURDER"
  | "THEFT"
  | "OTHER";

export type CaseProgress = "DONE_HANDOVER" | "DONE_CONTACTED" | "DONE_NOT_CONTACTED" | "PENDING";

export interface IProfessionalItem {
  _id: string;
  workDate: string;
  content: string;
  traces: string;
  officers: IUserRef[];
  caseType: CaseType;
  unit: string;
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

export interface IAutopsyItem {
  _id: string;
  executionDate: string;
  corpseName: string;
  birthYear?: number;
  form: AutopsyForm;
  timeCategory: TimeCategory;
  summary?: string;
  officers: IUserRef[];
  hasAssignment: boolean;
  unit?: string;
  participants?: string;
  paymentAmount?: number;
  paymentStatus?: PaymentStatus;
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
  avatar?: IFirebaseUpload;
  tongQuan: {
    thamGiaVuViec: number;
    tongHoSo: number;
    hoanThanhHoSo: number;
    thamMuuVanBan: number;
    treHan: number;
  };
}

export interface IStatistics {
  totalHs: number;
  totalTask: number;
  result: IUserStatistic[];
}

export interface IDashboard {
  user: { name: string; role: string };
  todayTasks: number;
  stats: {
    totalTask: number;
    completedTask: number;
    pendingTask: number;
    overdueTask: number;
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
