import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { App } from "antd";
import { useQueryClient } from "@tanstack/react-query";
import { API_URL } from "@/api/http";
import { notificationApi } from "@/api";

/**
 * Kết nối socket để nhận thông báo realtime giống app mobile
 * (backend emit "notification:new" vào room = userId).
 */
export const useRealtime = (userId?: string) => {
  const { notification } = App.useApp();
  const queryClient = useQueryClient();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!userId) return;
    notificationApi
      .unreadCount()
      .then((r) => setUnread(r.count || 0))
      .catch(() => {});

    const opts = { auth: { userId }, transports: ["websocket"] };
    // API_URL rỗng khi chạy dev → kết nối qua proxy của Vite (cùng origin)
    const socket = API_URL ? io(API_URL, opts) : io(opts);

    socket.on("notification:new", (payload: { title?: string; body?: string }) => {
      setUnread((n) => n + 1);
      notification.info({
        message: payload?.title || "Thông báo mới",
        description: payload?.body,
        placement: "bottomRight",
      });
      // Dữ liệu có thể đã thay đổi → làm mới các màn hình liên quan
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
    });

    socket.on("notification:unread", (p: { count?: number }) => {
      if (typeof p?.count === "number") setUnread(p.count);
    });

    return () => {
      socket.disconnect();
    };
  }, [userId, notification, queryClient]);

  return { unread, setUnread };
};
