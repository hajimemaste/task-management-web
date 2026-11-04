import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { authApi, userApi } from "@/api";
import { decodeJwt, tokenStorage } from "./tokenStorage";
import type { IUser } from "@/types";

interface AuthState {
  user: IUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<IUser | null>(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();

  const logout = useCallback(() => {
    tokenStorage.clear();
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const refreshProfile = useCallback(async () => {
    const profile = await userApi.profile();
    setUser(profile);
  }, []);

  // Khôi phục phiên đăng nhập khi tải lại trang
  useEffect(() => {
    const payload = decodeJwt(tokenStorage.getAccess());
    if (!payload || payload.role !== "admin") {
      tokenStorage.clear();
      setLoading(false);
      return;
    }
    refreshProfile()
      .catch(() => tokenStorage.clear())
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
      const { accessToken, refreshToken } = res.data;
      const payload = decodeJwt(accessToken);
      if (payload?.role !== "admin") {
        throw new Error("Tài khoản này không có quyền quản trị");
      }
      tokenStorage.set(accessToken, refreshToken);
      await refreshProfile();
    },
    [refreshProfile],
  );

  const value = useMemo(
    () => ({ user, loading, login, logout, refreshProfile }),
    [user, loading, login, logout, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth phải nằm trong AuthProvider");
  return ctx;
};
