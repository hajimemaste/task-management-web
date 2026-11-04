import dayjs, { type Dayjs } from "dayjs";
import type { IUserRef } from "@/types";

export const fmtDate = (v?: string | Date | null) => (v ? dayjs(v).format("DD/MM/YYYY") : "—");
export const fmtDateTime = (v?: string | Date | null) =>
  v ? dayjs(v).format("HH:mm DD/MM/YYYY") : "—";
export const fromNow = (v?: string | Date | null) => (v ? dayjs(v).fromNow() : "—");

export const fmtMoney = (n?: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(
    n || 0,
  );

export const fmtSize = (bytes?: number) => {
  if (!bytes) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(i ? 1 : 0)} ${units[i]}`;
};

/** userId có thể đã populate (object) hoặc chỉ là id */
export const refId = (v?: IUserRef | string | null) => (!v ? "" : typeof v === "string" ? v : v._id);
export const refName = (v?: IUserRef | string | null, map?: Map<string, string>) => {
  if (!v) return "—";
  if (typeof v === "string") return map?.get(v) || "—";
  return v.name || map?.get(v._id) || "—";
};

/** Gửi ngày dạng ISO giữa trưa giờ VN để không bị lệch ngày khi đổi múi giờ */
export const toNoonISO = (d: Dayjs) => d.hour(12).minute(0).second(0).millisecond(0).toISOString();

export const initials = (name?: string) =>
  (name || "?")
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

/** Bỏ dấu tiếng Việt để tìm kiếm không phân biệt dấu */
export const normalize = (s?: string) =>
  (s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();

export const matches = (keyword: string, ...fields: (string | undefined)[]) => {
  const k = normalize(keyword.trim());
  if (!k) return true;
  return fields.some((f) => normalize(f).includes(k));
};
