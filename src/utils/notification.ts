import type { INotification } from "@/types";

/** Đường dẫn mở khi bấm vào thông báo (giống điều hướng trên app mobile) */
export const notificationLink = (n: INotification): string | null => {
  const d = n.data || {};
  if (d.taskId) return `/tasks?open=${d.taskId}`;
  const monthQuery = d.month && d.year ? `?month=${d.month}&year=${d.year}` : "";
  if (n.type.startsWith("PROFESSIONAL")) return `/professional${monthQuery}`;
  if (n.type.startsWith("AUTOPSY")) return `/autopsy${monthQuery}`;
  return null;
};
