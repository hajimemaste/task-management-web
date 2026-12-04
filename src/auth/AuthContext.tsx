import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { authApi, userApi } from "@/api";
import { decodeJwt, tokenStorage, type JwtPayload } from "./tokenStorage";
import type { IUser } from "@/types";

interface AuthState {
  user: IUser | null;
  /** Quyền lấy từ token (giống app mobile), hồ sơ chỉ để hiển thị. Tài khoản dev cũng có quyền admin */
  isAdmin: boolean;
  /** Tài khoản dev/test: mọi dữ liệu nằm trong vùng test riêng (backend tự tách) */
  isDev: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  /** "pending" = tài khoản Google mới tạo, đang chờ admin duyệt */
  loginWithGoogle: () => Promise<"ok" | "pending">;
  logout: () => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<IUser | null>(null);
  const [role, setRole] = useState<JwtPayload["role"] | null>(null);
  const isAdmin = role === "admin" || role === "dev";
  const isDev = role === "dev";
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();

  const logout = useCallback(() => {
    tokenStorage.clear();
    setUser(null);
    setRole(null);
    queryClient.clear();
  }, [queryClient]);

  const refreshProfile = useCallback(async () => {
    const profile = await userApi.profile();
    setUser(profile);
  }, []);

  /** Lưu phiên rồi tải hồ sơ; dùng chung cho đăng nhập email và Google */
  const startSession = useCallback(
    async (accessToken: string, refreshToken: string) => {
      const payload = decodeJwt(accessToken);
      if (!payload) throw new Error("Phiên đăng nhập không hợp lệ");
      tokenStorage.set(accessToken, refreshToken);
      setRole(payload.role);
      try {
        await refreshProfile();
      } catch (e) {
        tokenStorage.clear();
        setRole(null);
        throw e;
      }
    },
    [refreshProfile],
  );

  // Khôi phục phiên đăng nhập khi tải lại trang
  useEffect(() => {
    const payload = decodeJwt(tokenStorage.getAccess());
    if (!payload) {
      tokenStorage.clear();
      setLoading(false);
      return;
    }
    setRole(payload.role);
    refreshProfile()
      .catch(() => {
        tokenStorage.clear();
        setRole(null);
      })
      .finally(() => setLoading(false));
  }, [refreshProfile]);

  useEffect(() => {
    const handler = () => logout();
    window.addEventListener("auth:logout", handler);
    return () => window.removeEventListener("auth:logout", handler);
  }, [logout]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await authApi.login(email.trim().toLowerCase(), password);
      await startSession(res.data.accessToken, res.data.refreshToken);
    },
    [startSession],
  );

  const loginWithGoogle = useCallback(async (): Promise<"ok" | "pending"> => {
    const { getGoogleIdToken } = await import("@/firebase");
    const firebaseToken = await getGoogleIdToken();
    const res = await authApi.loginWithGoogle(firebaseToken);
    if (res.data?.pending || !res.data?.accessToken) return "pending";
    await startSession(res.data.accessToken, res.data.refreshToken);
    return "ok";
  }, [startSession]);

  const value = useMemo(
    () => ({ user, isAdmin, isDev, loading, login, loginWithGoogle, logout, refreshProfile }),
    [user, isAdmin, isDev, loading, login, loginWithGoogle, logout, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth phải nằm trong AuthProvider");
  return ctx;
};
