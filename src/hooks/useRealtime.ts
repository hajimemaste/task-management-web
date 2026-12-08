import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { App } from "antd";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { API_URL } from "@/api/http";
import { notificationApi } from "@/api";
import { tokenStorage } from "@/auth/tokenStorage";

/** Số thông báo chưa đọc (theo server). Nằm dưới ["notifications"] → đánh dấu đã đọc xong invalidate là tự cập nhật */
export const UNREAD_KEY = ["notifications", "unread-count"] as const;

export const useUnreadCount = (enabled = true, refetchInterval: number | false = false) =>
  useQuery({
    queryKey: UNREAD_KEY,
    queryFn: async () => (await notificationApi.unreadCount()).count || 0,
    enabled,
    refetchInterval,
  });

/** Loại thông báo → các nhóm dữ liệu cần làm mới (chỉ tải lại phần liên quan) */
const keysForType = (type?: string): string[] => {
  if (!type) return ["tasks", "professional", "autopsy", "dashboard", "statistics"];
  if (type.startsWith("TASK_") || type === "SYSTEM") return ["tasks", "dashboard", "statistics"];
  if (type.startsWith("PROFESSIONAL_")) return ["professional", "dashboard", "statistics"];
  if (type.startsWith("AUTOPSY_")) return ["autopsy", "dashboard", "statistics"];
  return ["dashboard"];
};

/** Gom các thông báo đến dồn dập trong khoảng này thành 1 lần tải lại */
const FLUSH_MS = 1500;

type NewPayload = { notifications?: { title?: string; body?: string; type?: string }[] };

/**
 * Kết nối socket để nhận thông báo realtime giống app mobile
 * (backend emit "notification:new" vào room = userId).
 */
export const useRealtime = (userId?: string) => {
  const { notification } = App.useApp();
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  // Socket đang kết nối → số chưa đọc đến qua socket, không cần hỏi định kỳ; mất kết nối → hỏi lại mỗi 60 giây
  const { data: unread = 0 } = useUnreadCount(!!userId, connected ? false : 60_000);

  useEffect(() => {
    if (!userId) return;

    // Backend xác thực socket bằng access token; dùng hàm để mỗi lần reconnect lấy token mới nhất
    const opts = {
      auth: (cb: (data: object) => void) => cb({ token: tokenStorage.getAccess() }),
      transports: ["websocket"],
    };
    // API_URL rỗng khi chạy dev → kết nối qua proxy của Vite (cùng origin)
    const socket = API_URL ? io(API_URL, opts) : io(opts);

    const pending = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = (keys: string[]) => {
      keys.forEach((k) => pending.add(k));
      if (timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        const ks = [...pending];
        pending.clear();
        ks.forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
      }, FLUSH_MS);
    };

    let everConnected = false;
    socket.on("connect", () => {
      setConnected(true);
      // Kết nối lại sau khi mất mạng → có thể đã lỡ thông báo, làm mới 1 lần
      if (everConnected) schedule(["notifications", ...keysForType()]);
      everConnected = true;
    });
    socket.on("disconnect", () => setConnected(false));

    // Backend gửi { notifications: [...] } (mỗi người nhận 1 bản ghi, cùng tiêu đề / nội dung)
    socket.on("notification:new", (payload: NewPayload) => {
      const first = payload?.notifications?.[0];
      notification.info({
        message: first?.title || "Thông báo mới",
        description: first?.body,
        placement: "bottomRight",
      });
      // Chỉ làm mới dữ liệu liên quan tới loại thông báo, gom nhiều thông báo liên tiếp thành 1 lần
      schedule(["notifications", ...keysForType(first?.type)]);
    });

    socket.on("notification:unread", (p: { count?: number }) => {
      if (typeof p?.count === "number") queryClient.setQueryData(UNREAD_KEY, p.count);
    });

    return () => {
      if (timer) clearTimeout(timer);
      socket.disconnect();
    };
  }, [userId, notification, queryClient]);

  return { unread };
};
