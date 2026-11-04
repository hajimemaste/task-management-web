import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Flex, Spin } from "antd";
import { useAuth } from "@/auth/AuthContext";
import AdminLayout from "@/layouts/AdminLayout";
import Login from "@/pages/Login";

const Dashboard = lazy(() => import("@/pages/Dashboard"));
const Users = lazy(() => import("@/pages/Users"));
const Tasks = lazy(() => import("@/pages/Tasks"));
const Professional = lazy(() => import("@/pages/Professional"));
const Autopsy = lazy(() => import("@/pages/Autopsy"));
const Notifications = lazy(() => import("@/pages/Notifications"));
const Files = lazy(() => import("@/pages/Files"));
const Settings = lazy(() => import("@/pages/Settings"));

const FullSpin = () => (
  <Flex align="center" justify="center" style={{ minHeight: "60vh" }}>
    <Spin size="large" />
  </Flex>
);

const RequireAdmin = ({ children }: { children: ReactNode }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullSpin />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
};

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          element={
            <RequireAdmin>
              <AdminLayout />
            </RequireAdmin>
          }
        >
          {[
            ["/", <Dashboard />],
            ["/users", <Users />],
            ["/tasks", <Tasks />],
            ["/professional", <Professional />],
            ["/autopsy", <Autopsy />],
            ["/notifications", <Notifications />],
            ["/files", <Files />],
            ["/settings", <Settings />],
          ].map(([path, el]) => (
            <Route key={path as string} path={path as string} element={<Suspense fallback={<FullSpin />}>{el}</Suspense>} />
          ))}
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
