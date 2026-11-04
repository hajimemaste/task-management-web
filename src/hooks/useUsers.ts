import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { userApi } from "@/api";

/** Cán bộ đang hoạt động (dùng cho chọn người giao việc / cán bộ tham gia) */
export const useActiveUsers = () => {
  const q = useQuery({ queryKey: ["users", "active"], queryFn: userApi.activeUsers, staleTime: 60_000 });

  const options = useMemo(
    () =>
      (q.data || [])
        .filter((u) => u.role !== "admin")
        .map((u) => ({
          value: u._id,
          label: u.rank ? `${u.name} · ${u.rank}` : u.name,
          name: u.name,
        })),
    [q.data],
  );

  return { ...q, options };
};

/** Bản đồ id → tên của mọi tài khoản (kể cả admin, đã khoá) để hiển thị */
export const useUserNameMap = () => {
  const accounts = useQuery({ queryKey: ["users", "accounts"], queryFn: userApi.allAccounts, staleTime: 60_000 });
  const active = useQuery({ queryKey: ["users", "active"], queryFn: userApi.activeUsers, staleTime: 60_000 });

  return useMemo(() => {
    const map = new Map<string, string>();
    [...(accounts.data || []), ...(active.data || [])].forEach((u) => map.set(u._id, u.name));
    return map;
  }, [accounts.data, active.data]);
};
