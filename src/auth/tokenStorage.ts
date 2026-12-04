const ACCESS = "tm_admin_token";
const REFRESH = "tm_admin_refresh";

const safe = <T>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

export const tokenStorage = {
  getAccess: () => safe(() => localStorage.getItem(ACCESS), null),
  getRefresh: () => safe(() => localStorage.getItem(REFRESH), null),
  setAccess: (t: string) => safe(() => localStorage.setItem(ACCESS, t), undefined),
  set: (access: string, refresh: string) =>
    safe(() => {
      localStorage.setItem(ACCESS, access);
      localStorage.setItem(REFRESH, refresh);
    }, undefined),
  clear: () =>
    safe(() => {
      localStorage.removeItem(ACCESS);
      localStorage.removeItem(REFRESH);
    }, undefined),
};

export interface JwtPayload {
  id: string;
  email: string;
  role: "user" | "admin" | "dev";
  exp?: number;
}

export const decodeJwt = (token: string | null): JwtPayload | null => {
  if (!token) return null;
  try {
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join(""),
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
};
