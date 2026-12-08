import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { userApi } from "@/api";
import { useAuth } from "@/auth/AuthContext";

/** Cán bộ đang hoạt động (dùng cho chọn người giao việc / cán bộ tham gia) */
export const useActiveUsers = () => {
  const q = useQuery({ queryKey: ["users", "active"], queryFn: userApi.activeUsers, staleTime: 60_000 });

  const options = useMemo(
    () =>
      (q.data || [])
        // Mọi tài khoản trừ master (admin khác vẫn đi làm, vẫn được chọn)
        .filter((u) => !u.isMaster)
        .map((u) => ({
          value: u._id,
          label: u.rank ? `${u.name} · ${u.rank}` : u.name,
          name: u.name,
        })),
    [q.data],
  );

  return { ...q, options };
};

/**
 * Bản đồ id → tên để hiển thị. Admin lấy được mọi tài khoản (kể cả đã khoá);
 * cán bộ chỉ có danh sách đang hoạt động (API danh sách tài khoản chỉ dành cho admin).
 */
export const useUserNameMap = () => {
  const { isAdmin } = useAuth();
  const accounts = useQuery({
    queryKey: ["users", "accounts"],
    queryFn: userApi.allAccounts,
    staleTime: 60_000,
    enabled: isAdmin,
  });
  const active = useQuery({ queryKey: ["users", "active"], queryFn: userApi.activeUsers, staleTime: 60_000 });

  return useMemo(() => {
    const map = new Map<string, string>();
    [...(accounts.data || []), ...(active.data || [])].forEach((u) => map.set(u._id, u.name));
    return map;
  }, [accounts.data, active.data]);
};
