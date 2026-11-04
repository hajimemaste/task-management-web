import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Alert, Button, Card, Form, Input, Typography } from "antd";
import { LockOutlined, MailOutlined } from "@ant-design/icons";
import { useAuth } from "@/auth/AuthContext";
import { getErrorMessage } from "@/api/http";
import logo from "@/assets/logo.png";

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const onFinish = async (v: { email: string; password: string }) => {
    setError("");
    setLoading(true);
    try {
      await login(v.email, v.password);
      const from = (location.state as { from?: string } | null)?.from || "/";
      navigate(from, { replace: true });
    } catch (e) {
      setError(getErrorMessage(e, "Đăng nhập thất bại"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-glow" />
      <Card className="login-card" variant="borderless">
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <img src={logo} alt="" width={64} height={64} style={{ borderRadius: 18, objectFit: "cover" }} />
          <Typography.Title level={3} style={{ margin: "16px 0 4px" }}>
            Trang quản trị
          </Typography.Title>
          <Typography.Text type="secondary">Đăng nhập bằng tài khoản quản trị viên</Typography.Text>
        </div>

        {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}

        <Form layout="vertical" onFinish={onFinish} requiredMark={false} size="large">
          <Form.Item
            name="email"
            label="Email"
            rules={[
              { required: true, message: "Vui lòng nhập email" },
              { type: "email", message: "Email không hợp lệ" },
            ]}
          >
            <Input prefix={<MailOutlined />} placeholder="admin@gmail.com" autoComplete="username" />
          </Form.Item>
          <Form.Item name="password" label="Mật khẩu" rules={[{ required: true, message: "Vui lòng nhập mật khẩu" }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="••••••••" autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={loading} style={{ marginTop: 8, height: 46 }}>
            Đăng nhập
          </Button>
        </Form>
      </Card>
    </div>
  );
}
