import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Alert, Button, Divider, Form, Input } from "antd";
import { GoogleOutlined, LockOutlined, MailOutlined } from "@ant-design/icons";
import { useAuth } from "@/auth/AuthContext";
import { getErrorMessage } from "@/api/http";
import AuthShell from "./AuthShell";

export default function Login() {
  const { user, loading: authLoading, login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;
  const [error, setError] = useState("");
  const [info, setInfo] = useState(notice || "");
  const [loading, setLoading] = useState<"email" | "google" | null>(null);

  // Đang kiểm tra phiên đăng nhập cũ: chỉ hiện nền, tránh form hiện lên rồi biến mất ngay (nhìn như bị nháy)
  if (authLoading) return <div className="login-page" />;
  if (user) return <Navigate to="/" replace />;

  const goNext = () => {
    const from = (location.state as { from?: string } | null)?.from || "/";
    navigate(from, { replace: true });
  };

  const onFinish = async (v: { email: string; password: string }) => {
    setError("");
    setInfo("");
    setLoading("email");
    try {
      await login(v.email, v.password);
      goNext();
    } catch (e) {
      setError(getErrorMessage(e, "Đăng nhập thất bại"));
    } finally {
      setLoading(null);
    }
  };

  const onGoogle = async () => {
    setError("");
    setInfo("");
    setLoading("google");
    try {
      const result = await loginWithGoogle();
      if (result === "pending") {
        setInfo(
          "Bạn đã đăng ký tài khoản thành công. Vui lòng kiểm tra email và chờ quản trị viên phê duyệt tài khoản.",
        );
      } else goNext();
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return;
      setError(
        code === "auth/unauthorized-domain"
          ? "Tên miền web chưa được cho phép đăng nhập Google (cấu hình trong Firebase Console)"
          : getErrorMessage(e, "Đăng nhập với Google thất bại"),
      );
    } finally {
      setLoading(null);
    }
  };

  return (
    <AuthShell
      title="Đăng nhập"
      subtitle="Đ1 - KNHT · Hệ thống quản lý nhiệm vụ"
      footer={
        <>
          Chưa có tài khoản? <Link to="/register">Đăng ký</Link>
          <div style={{ marginTop: 8, fontSize: 12 }}>
            <Link to="/privacy">Chính sách quyền riêng tư</Link>
          </div>
        </>
      }
    >
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
      {info && <Alert type="success" showIcon message={info} style={{ marginBottom: 16 }} />}

      <Form layout="vertical" onFinish={onFinish} requiredMark={false} size="large">
        <Form.Item
          name="email"
          label="Email"
          rules={[
            { required: true, message: "Vui lòng nhập email" },
            { type: "email", message: "Email không hợp lệ" },
          ]}
        >
          <Input prefix={<MailOutlined />} placeholder="email@gmail.com" autoComplete="username" />
        </Form.Item>
        <Form.Item
          name="password"
          label="Mật khẩu"
          rules={[{ required: true, message: "Vui lòng nhập mật khẩu" }]}
          style={{ marginBottom: 8 }}
        >
          <Input.Password prefix={<LockOutlined />} placeholder="••••••••" autoComplete="current-password" />
        </Form.Item>
        <div style={{ textAlign: "right", marginBottom: 16 }}>
          <Link to="/forgot-password">Quên mật khẩu?</Link>
        </div>
        <Button type="primary" htmlType="submit" block loading={loading === "email"} disabled={!!loading} style={{ height: 46 }}>
          Đăng nhập
        </Button>
      </Form>

      <Divider plain style={{ margin: "20px 0" }}>
        hoặc
      </Divider>
      <Button block size="large" icon={<GoogleOutlined />} onClick={onGoogle} loading={loading === "google"} disabled={!!loading}>
        Đăng nhập với Google
      </Button>
    </AuthShell>
  );
}
