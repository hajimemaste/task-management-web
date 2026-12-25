import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Flex, Spin } from "antd";
import { useAuth } from "@/auth/AuthContext";
import AppLayout from "@/layouts/AppLayout";
import Login from "@/pages/auth/Login";

const Register = lazy(() => import("@/pages/auth/Register"));
const VerifyOtp = lazy(() => import("@/pages/auth/VerifyOtp"));
const ForgotPassword = lazy(() => import("@/pages/auth/ForgotPassword"));
const ResetPassword = lazy(() => import("@/pages/auth/ResetPassword"));
const Privacy = lazy(() => import("@/pages/Privacy"));

const Dashboard = lazy(() => import("@/pages/Dashboard"));
const Users = lazy(() => import("@/pages/Users"));
const Tasks = lazy(() => import("@/pages/Tasks"));
const Professional = lazy(() => import("@/pages/Professional"));
const Autopsy = lazy(() => import("@/pages/Autopsy"));
const Statistics = lazy(() => import("@/pages/Statistics"));
const Colleagues = lazy(() => import("@/pages/Colleagues"));
const Notifications = lazy(() => import("@/pages/Notifications"));
const Files = lazy(() => import("@/pages/Files"));
const Settings = lazy(() => import("@/pages/Settings"));
const Cax = lazy(() => import("@/pages/Cax"));
const LateItems = lazy(() => import("@/pages/LateItems"));

const FullSpin = () => (
  <Flex align="center" justify="center" style={{ minHeight: "60vh" }}>
    <Spin size="large" />
  </Flex>
);

const RequireAuth = ({ children }: { children: ReactNode }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullSpin />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
};

/** Trang chỉ dành cho quản trị viên (backend cũng chặn bằng requireAdmin) */
const AdminOnly = ({ children }: { children: ReactNode }) => {
  const { isAdmin } = useAuth();
  return isAdmin ? <>{children}</> : <Navigate to="/" replace />;
};

/** Đã đăng nhập thì không vào lại các trang đăng ký / quên mật khẩu */
const GuestOnly = ({ children }: { children: ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return <FullSpin />;
  if (user) return <Navigate to="/" replace />;
  return <Suspense fallback={<FullSpin />}>{children}</Suspense>;
};

const page = (el: ReactNode) => <Suspense fallback={<FullSpin />}>{el}</Suspense>;

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/privacy" element={page(<Privacy />)} />
        <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
        <Route path="/verify-otp" element={<GuestOnly><VerifyOtp /></GuestOnly>} />
        <Route path="/forgot-password" element={<GuestOnly><ForgotPassword /></GuestOnly>} />
        <Route path="/reset-password" element={<GuestOnly><ResetPassword /></GuestOnly>} />

        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route path="/" element={page(<Dashboard />)} />
          <Route path="/tasks" element={page(<Tasks key="TM" module="TM" />)} />
          <Route path="/expertise" element={page(<Tasks key="GD" module="GD" />)} />
          <Route path="/professional" element={page(<Professional />)} />
          <Route path="/autopsy" element={page(<Autopsy />)} />
          <Route path="/statistics" element={page(<Statistics />)} />
          <Route path="/cax" element={page(<Cax />)} />
          <Route path="/late-items" element={page(<LateItems />)} />
          <Route path="/colleagues" element={page(<Colleagues />)} />
          <Route path="/notifications" element={page(<Notifications />)} />
          <Route path="/settings" element={page(<Settings />)} />
          <Route path="/users" element={<AdminOnly>{page(<Users />)}</AdminOnly>} />
          <Route path="/files" element={<AdminOnly>{page(<Files />)}</AdminOnly>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
