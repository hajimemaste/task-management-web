import http from "./http";
import type {
  AccountStatus,
  IArchiveInfo,
  ICatalog,
  ICaxCell,
  ICaxReport,
  ICompletedWorkItem,
  IAutopsyItem,
  IDashboard,
  IDashboardBundle,
  IDropboxEntry,
  IDropboxFileWithUrl,
  ILateItemsResponse,
  IMonthlyCase,
  INotification,
  IProfessionalItem,
  IStatistics,
  IStatPoint,
  IReportTemplate,
  ITask,
  ReportTemplateModule,
  ITaskPayload,
  TaskModule,
  IUser,
} from "@/types";

type Wrapped<T> = { data: T; message?: string; success?: boolean };

const csv = (v?: string[]) => (v && v.length ? v.join(",") : undefined);

// ================= AUTH =================
export const authApi = {
  login: (email: string, password: string) =>
    http.post<Wrapped<{ accessToken: string; refreshToken: string }>>("/api/auth/login", {
      email,
      password,
    }),
  loginWithGoogle: (firebaseToken: string) =>
    http.post<Wrapped<{ accessToken: string; refreshToken: string; pending?: boolean }>>("/api/auth/login-google", {
      firebaseToken,
    }),
  register: (email: string, password: string, name: string) =>
    http.post<{ message?: string }>("/api/auth/register", { email, password, name }),
  verifyOtp: (email: string, otp: string) =>
    http.post<{ message?: string }>("/api/auth/verify-otp", { email, otp }),
  resendOtp: (email: string) => http.post<{ message?: string }>("/api/auth/resend-otp", { email }),
  forgotPassword: (email: string) =>
    http.post<{ message?: string }>("/api/auth/forgot-password", { email }),
  resendResetOtp: (email: string) =>
    http.post<{ message?: string }>("/api/auth/resend-reset-password-otp", { email }),
  checkResetOtp: (email: string, otp: string) =>
    http.post<{ message?: string }>("/api/auth/check-reset-password-otp", { email, otp }),
  resetPassword: (email: string, otp: string, newPassword: string) =>
    http.post<{ message?: string }>("/api/auth/reset-password", { email, otp, newPassword }),
  changePassword: (oldPassword: string, newPassword: string) =>
    http.post<{ message: string }>("/api/auth/change-password", { oldPassword, newPassword }),
};

// ================= USERS =================
export const userApi = {
  profile: () => http.get<Wrapped<IUser>>("/api/user/profile").then((r) => r.data),
  updateProfile: (payload: Partial<IUser>) =>
    http.patch<Wrapped<IUser>>("/api/user/profile", payload).then((r) => r.data),
  activeUsers: () => http.get<Wrapped<IUser[]>>("/api/user/active-users").then((r) => r.data),
  byId: (id: string) => http.get<Wrapped<IUser>>(`/api/user/users/${id}`).then((r) => r.data),
  completedStats: (id: string) =>
    http
      .get<Wrapped<IStatisticsSummary>>(`/api/user/users/${id}/completed-tasks`)
      .then((r) => r.data),
  /** Thành tích của chính mình */
  myCompletedStats: () =>
    http.get<Wrapped<IStatisticsSummary>>("/api/user/my-completed").then((r) => r.data),

  /** Backend ẩn tài khoản bị khoá khi không truyền status → gọi 2 lần để lấy đủ */
  /** Mọi tài khoản kể cả đã khoá — 1 lần gọi (status=all) */
  allAccounts: () => http.get<Wrapped<IUser[]>>("/api/auth/admin/users", { params: { status: "all" } }).then((r) => r.data),
  byStatus: (status?: AccountStatus) =>
    http
      .get<Wrapped<IUser[]>>("/api/auth/admin/users", { params: { status } })
      .then((r) => r.data),
  approve: (id: string) => http.patch(`/api/auth/admin/users/${id}/approve`),
  reject: (id: string) => http.patch(`/api/auth/admin/users/${id}/reject`),
  disable: (id: string) => http.patch(`/api/auth/admin/users/${id}/disable`),
  enable: (id: string) => http.patch(`/api/auth/admin/users/${id}/enable`),
  /** Phân quyền (chỉ tài khoản master) */
  setRole: (id: string, role: "admin" | "user") =>
    http.patch<{ message: string }>(`/api/auth/admin/users/${id}/role`, { role }),
};

export interface IStatisticsSummary {
  thamGiaVuViec: number;
  tongHoSo: number;
  hoanThanhHoSo: number;
  thamMuuVanBan: number;
  treHan: number;
}

// ================= DASHBOARD / STATS =================
export const statsApi = {
  dashboard: () => http.get<Wrapped<IDashboard>>("/api/user/dashboard").then((r) => r.data),
  full: (month: number, year: number) =>
    http.get<IStatistics & { success: boolean }>("/api/user/statistics", {
      params: { month, year },
    }),
  /** Nhiều tháng trong 1 lần gọi: from/to dạng YYYY-MM */
  months: (from: string, to: string) =>
    http.get<{ points: IStatPoint[] }>("/api/user/statistics/period", { params: { mode: "months", from, to } }),
  /** Khoảng ngày (YYYY-MM-DD): tổng + từng tháng cắt theo khoảng */
  range: (from: string, to: string) =>
    http.get<{ total: IStatistics; points: IStatPoint[] }>("/api/user/statistics/period", { params: { mode: "range", from, to } }),
  /** Trang Tổng quan: 6 API gộp thành 1 */
  dashboardBundle: (month: number, year: number, scope: "admin" | "mine") =>
    http
      .get<Wrapped<IDashboardBundle>>("/api/user/dashboard/bundle", { params: { month, year, scope } })
      .then((r) => r.data),
  /** Chi tiết nhiệm vụ + hồ sơ KNHT chậm / không hoàn thành */
  lateItems: (params: { userId?: string; mode?: string; month?: number; year?: number; from?: string; to?: string }) =>
    http.get<Wrapped<ILateItemsResponse>>("/api/user/late-items", { params }).then((r) => r.data),
  /** Danh sách công việc đã hoàn thành (TM / CM / GD) để hiển thị dưới biểu đồ thống kê */
  completedItems: (params: { userId?: string; mode?: string; month?: number; year?: number; from?: string; to?: string }) =>
    http.get<Wrapped<{ items: ICompletedWorkItem[] }>>("/api/user/completed-items", { params }).then((r) => r.data),
};

// ================= TASKS =================
export const taskApi = {
  /** Nhiệm vụ được giao cho mình (theo tháng của hạn hoàn thành) */
  mine: (month: number, year: number, module?: TaskModule) =>
    http.get<Wrapped<ITask[]>>("/api/tasks/me", { params: { month, year, module } }).then((r) => r.data),
  accept: (id: string) => http.patch(`/api/tasks/${id}/accept`),
  /** Báo cáo hoàn thành → chờ admin duyệt */
  complete: (id: string) => http.patch(`/api/tasks/${id}/complete`),
  /** Chỉ admin */
  all: (month: number, year: number, module?: TaskModule) =>
    http.get<Wrapped<ITask[]>>("/api/tasks", { params: { month, year, module } }).then((r) => r.data),
  filter: (params: {
    status?: string;
    category?: string;
    userId?: string;
    fromDate?: string;
    toDate?: string;
    module?: TaskModule;
    /** Kèm mọi việc chưa xong ngoài khoảng ngày */
    includeOpen?: boolean;
  }) => http.get<Wrapped<ITask[]>>("/api/tasks/filter", { params }).then((r) => r.data),
  /** Tên nhiệm vụ theo thư mục đính kèm (nhẹ) */
  attachmentTitles: () =>
    http.get<Wrapped<{ _id: string; title: string; attachments?: string }[]>>("/api/tasks/attachment-titles").then((r) => r.data),
  detail: (id: string) => http.get<Wrapped<ITask>>(`/api/tasks/${id}`).then((r) => r.data),
  create: (payload: ITaskPayload) =>
    http.post<Wrapped<ITask>>("/api/tasks", payload).then((r) => r.data),
  update: (id: string, payload: ITaskPayload) =>
    http.put<Wrapped<ITask>>(`/api/tasks/${id}`, payload).then((r) => r.data),
  approve: (id: string) => http.patch(`/api/tasks/${id}/approve`),
  /**
   * Xoá hẳn nhiệm vụ (kèm thư mục Dropbox).
   * Dùng route /cancel vì backend đang chạy xử lý nó bằng cách xoá khỏi DB
   * (route DELETE mới chỉ có sau khi deploy bản backend mới).
   */
  remove: (id: string) => http.patch(`/api/tasks/${id}/cancel`),
};

// ================= PROFESSIONAL CASES =================
export interface ProfessionalFilter {
  month?: number;
  year?: number;
  keyword?: string;
  caseTypes?: string[];
  progressList?: string[];
  officerIds?: string[];
  fromDate?: string;
  toDate?: string;
  hasImages?: boolean;
}

export const professionalApi = {
  /** Hồ sơ theo tháng của 1 năm (không truyền năm → mọi năm, chỉ app cũ dùng) */
  months: (year?: number) =>
    http.get<Wrapped<IMonthlyCase[]>>("/api/professional-cases", { params: { year } }).then((r) => r.data),
  createMonth: (caseMonth: number, caseYear: number) =>
    http
      .post<Wrapped<IMonthlyCase>>("/api/professional-cases", { caseMonth, caseYear })
      .then((r) => r.data),
  filter: (p: ProfessionalFilter) =>
    http
      .get<Wrapped<IProfessionalItem[]>>("/api/professional-cases/filter", {
        params: {
          ...p,
          caseTypes: csv(p.caseTypes),
          progressList: csv(p.progressList),
          officerIds: csv(p.officerIds),
        },
      })
      .then((r) => r.data),
  add: (payload: Record<string, unknown>) => http.post("/api/professional-cases/item", payload),
  update: (itemId: string, payload: Record<string, unknown>) =>
    http.patch(`/api/professional-cases/item/${itemId}`, payload),
  remove: (itemId: string) => http.delete(`/api/professional-cases/item/${itemId}`),
  setDeadline: (caseId: string, itemId: string, submissionDeadline: string) =>
    http.patch(`/api/professional-cases/${caseId}/items/${itemId}/deadline`, {
      submissionDeadline,
    }),
  exportExcel: (caseId: string) =>
    http.get<Blob>(`/api/professional-cases/export/${caseId}`, { responseType: "blob" }),
};

// ================= AUTOPSY CASES =================
export interface AutopsyFilter {
  month?: number;
  year?: number;
  keyword?: string;
  officerIds?: string[];
  form?: string[];
  timeCategory?: string[];
  hasAssignment?: boolean;
  paymentStatus?: string[];
  fromDate?: string;
  toDate?: string;
}

export const autopsyApi = {
  months: (year?: number) =>
    http.get<Wrapped<IMonthlyCase[]>>("/api/autopsy-cases", { params: { year } }).then((r) => r.data),
  createMonth: (caseMonth: number, caseYear: number) =>
    http
      .post<Wrapped<IMonthlyCase>>("/api/autopsy-cases", { caseMonth, caseYear })
      .then((r) => r.data),
  filter: (p: AutopsyFilter) =>
    http
      .get<Wrapped<IAutopsyItem[]>>("/api/autopsy-cases/filter", {
        params: {
          ...p,
          officerIds: csv(p.officerIds),
          form: csv(p.form),
          timeCategory: csv(p.timeCategory),
          paymentStatus: csv(p.paymentStatus),
        },
      })
      .then((r) => r.data),
  add: (payload: Record<string, unknown>) => http.post("/api/autopsy-cases/item", payload),
  update: (itemId: string, payload: Record<string, unknown>) =>
    http.patch(`/api/autopsy-cases/item/${itemId}`, payload),
  remove: (itemId: string) => http.delete(`/api/autopsy-cases/item/${itemId}`),
  exportExcel: (caseId: string) =>
    http.get<Blob>(`/api/autopsy-cases/export/${caseId}`, { responseType: "blob" }),
};

// ================= CHỐT SỔ THEO NĂM =================
export const archiveApi = {
  info: () => http.get<Wrapped<IArchiveInfo>>("/api/archive").then((r) => r.data),
  close: (year: number) => http.post<Wrapped<IArchiveInfo>>("/api/archive/close", { year }).then((r) => r.data),
  reopen: () => http.post<Wrapped<IArchiveInfo>>("/api/archive/reopen").then((r) => r.data),
};

// ================= SỐ LIỆU CAX =================
export interface CaxUploadMonth {
  month: number;
  week?: number;
  cells: ICaxCell[];
  notes?: string;
  fileName?: string;
}

export const caxApi = {
  catalog: () => http.get<Wrapped<ICatalog>>("/api/cax/catalog").then((r) => r.data),
  addWard: (name: string) =>
    http.post<Wrapped<{ catalog: ICatalog; name: string; created: boolean }>>("/api/cax/catalog/wards", { name }).then((r) => r.data),
  addCaseType: (label: string) =>
    http
      .post<Wrapped<{ catalog: ICatalog; caseType: { code: string; label: string }; created: boolean }>>("/api/cax/catalog/case-types", { label })
      .then((r) => r.data),
  years: () => http.get<Wrapped<number[]>>("/api/cax/years").then((r) => r.data),
  get: (year: number) => http.get<Wrapped<ICaxReport>>(`/api/cax/${year}`).then((r) => r.data),
  saveConfig: (year: number, body: { title?: string; caseTypes?: string[]; wards?: string[]; ktWards?: string[] }) =>
    http.put<Wrapped<ICaxReport>>(`/api/cax/${year}/config`, body).then((r) => r.data),
  upload: (year: number, months: CaxUploadMonth[], mode: "merge" | "replace") =>
    http.post<Wrapped<ICaxReport>>(`/api/cax/${year}/upload`, { months, mode }).then((r) => r.data),
  clearMonth: (year: number, month: number, week?: number) =>
    http.delete<Wrapped<ICaxReport>>(`/api/cax/${year}/months/${month}`, { params: week !== undefined ? { week } : undefined }).then((r) => r.data),
  /** Nhập tay trên bảng: ghi đè từng ô của 1 tháng hoặc 1 tuần (n = 0 → xoá ô); notes có thì sửa ghi chú */
  setCells: (year: number, month: number, cells: { w: string; t: string; n: number }[], notes?: string, week?: number) =>
    http
      .patch<Wrapped<ICaxReport>>(`/api/cax/${year}/months/${month}/cells`, {
        cells,
        notes,
        ...(week ? { week } : {}),
      })
      .then((r) => r.data),
};

// ================= NOTIFICATIONS =================
export const notificationApi = {
  /** 100 thông báo mới nhất của toàn hệ thống */
  all: () => http.get<INotification[]>("/api/notifications/all"),
  mine: () => http.get<INotification[]>("/api/notifications"),
  unreadCount: () => http.get<{ count: number }>("/api/notifications/unread-count"),
  markRead: (id: string) => http.patch(`/api/notifications/${id}/read`),
  markAllRead: () => http.patch<{ success: boolean; updated: number }>("/api/notifications/read-all"),
};

// ================= DROPBOX =================
export const dropboxApi = {
  /** Liệt kê thư mục con + file (dữ liệu thô của Dropbox) */
  list: (folder: string) =>
    http.post<{ entries?: IDropboxEntry[]; error_summary?: string }>("/api/dropbox/list", {
      folder,
    }),
  /** Danh sách file kèm link xem trực tiếp */
  filesWithUrl: (path: string) => http.post<IDropboxFileWithUrl[]>("/api/dropbox/all", { path }),
  upload: (file: File, path: string, onProgress?: (p: number) => void) => {
    const fd = new FormData();
    fd.append("path", path);
    fd.append("file", file);
    return http.post<{ url: string }>("/api/dropbox/upload/single", fd, {
      timeout: 0,
      onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
    });
  },
  remove: (path: string) => http.delete("/api/dropbox/delete", { data: { path } }),
  rename: (from: string, to: string) => http.put("/api/dropbox/rename", { from, to }),
  /** Backend luôn tạo dưới /app/<folderName> */
  createFolder: (folderName: string) => http.post("/api/dropbox/create-folder", { folderName }),
};

// ================= MẪU BÁO CÁO ĐỘNG =================
export const reportTemplateApi = {
  list: (module: ReportTemplateModule) =>
    http.get<Wrapped<IReportTemplate[]>>("/api/report-templates", { params: { module } }).then((r) => r.data),
  create: (module: ReportTemplateModule, name: string, config: Record<string, unknown>) =>
    http.post<Wrapped<IReportTemplate>>("/api/report-templates", { module, name, config }).then((r) => r.data),
  update: (id: string, body: { name?: string; config?: Record<string, unknown> }) =>
    http.put<Wrapped<IReportTemplate>>(`/api/report-templates/${id}`, body).then((r) => r.data),
  remove: (id: string) => http.delete(`/api/report-templates/${id}`),
};
