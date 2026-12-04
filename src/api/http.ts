import axios, { AxiosError, type AxiosRequestConfig } from "axios";
import { tokenStorage } from "@/auth/tokenStorage";

/** Backend thật mà web đang dùng (hiển thị trong Cài đặt) */
export const API_TARGET = (
  import.meta.env.VITE_API_URL ||
  "https://task-management-be-production.up.railway.app"
).replace(/\/$/, "");

/**
 * Khi chạy `npm run dev`, gọi API qua proxy của Vite (cùng origin, xem vite.config.ts)
 * để không bị CORS chặn; bản build gọi thẳng backend.
 */
export const API_URL = import.meta.env.DEV ? "" : API_TARGET;

const instance = axios.create({
  baseURL: API_URL,
  timeout: 30000,
});

instance.interceptors.request.use((config) => {
  const token = tokenStorage.getAccess();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ===== Refresh token (gộp nhiều request 401 cùng lúc vào 1 lần refresh) =====
let refreshPromise: Promise<string> | null = null;

const refreshAccessToken = async () => {
  const refreshToken = tokenStorage.getRefresh();
  if (!refreshToken) throw new Error("NO_REFRESH_TOKEN");

  const res = await axios.post(`${API_URL}/api/auth/refresh-token`, {
    refreshToken,
  });
  const newToken: string = res.data?.data?.accessToken;
  if (!newToken) throw new Error("REFRESH_FAILED");
  tokenStorage.setAccess(newToken);
  return newToken;
};

type RetryConfig = AxiosRequestConfig & { _retry?: boolean };

instance.interceptors.response.use(
  (response) => response.data,
  async (error: AxiosError) => {
    const original = error.config as RetryConfig | undefined;
    const status = error.response?.status;
    const isAuthCall = original?.url?.includes("/api/auth/login");

    if (status === 401 && original && !original._retry && !isAuthCall) {
      original._retry = true;
      try {
        refreshPromise ??= refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
        const token = await refreshPromise;
        original.headers = { ...original.headers, Authorization: `Bearer ${token}` };
        return instance(original);
      } catch {
        tokenStorage.clear();
        window.dispatchEvent(new Event("auth:logout"));
      }
    }

    return Promise.reject(error);
  },
);

/** Lấy message lỗi tiếng Việt từ response backend */
export const getErrorMessage = (err: unknown, fallback = "Có lỗi xảy ra, vui lòng thử lại") => {
  const e = err as AxiosError<{ message?: string }>;
  if (e?.code === "ERR_NETWORK") return "Không kết nối được máy chủ (kiểm tra mạng hoặc CORS)";
  return e?.response?.data?.message || (e as Error)?.message || fallback;
};

// Interceptor trả về response.data nên ép kiểu lại cho đúng
const http = {
  get: <T = unknown>(url: string, config?: AxiosRequestConfig) =>
    instance.get(url, config) as unknown as Promise<T>,
  post: <T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig) =>
    instance.post(url, data, config) as unknown as Promise<T>,
  put: <T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig) =>
    instance.put(url, data, config) as unknown as Promise<T>,
  patch: <T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig) =>
    instance.patch(url, data, config) as unknown as Promise<T>,
  delete: <T = unknown>(url: string, config?: AxiosRequestConfig) =>
    instance.delete(url, config) as unknown as Promise<T>,
};

export default http;
