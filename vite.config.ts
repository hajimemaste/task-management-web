import { defineConfig, loadEnv, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

const DEFAULT_API = "https://task-management-be-production.up.railway.app";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const target = (env.VITE_API_URL || DEFAULT_API).replace(/\/$/, "");

  // Khi chạy dev, trình duyệt gọi API qua chính server Vite (cùng origin) nên không bị CORS chặn.
  // Bỏ header Origin để backend coi như request từ server (giống app mobile).
  const proxy = (ws = false): ProxyOptions => ({
    target,
    changeOrigin: true,
    secure: true,
    ws,
    configure: (p) => {
      p.on("proxyReq", (req) => req.removeHeader("origin"));
      p.on("proxyReqWs", (req) => req.removeHeader("origin"));
    },
  });

  return {
    plugins: [react()],
    resolve: {
      alias: { "@": path.resolve(__dirname, "src") },
    },
    server: {
      port: 5173,
      proxy: {
        "/api": proxy(),
        "/socket.io": proxy(true),
      },
    },
    build: {
      chunkSizeWarningLimit: 1500,
      rollupOptions: {
        output: {
          manualChunks: {
            antd: ["antd", "@ant-design/icons"],
            charts: ["recharts"],
            excel: ["exceljs"],
          },
        },
      },
    },
  };
});
