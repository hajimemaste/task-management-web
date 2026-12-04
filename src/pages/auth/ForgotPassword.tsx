import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Alert, Button, Form, Input } from "antd";
import { MailOutlined } from "@ant-design/icons";
import { authApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import AuthShell from "./AuthShell";

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const onFinish = async (v: { email: string }) => {
    setError("");
    setLoading(true);
    const email = v.email.trim().toLowerCase();
    try {
      await authApi.forgotPassword(email);
      navigate(`/verify-otp?type=forgot&email=${encodeURIComponent(email)}`);
    } catch (e) {
      setError(getErrorMessage(e, "Không gửi được mã xác minh"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Cấp lại mật khẩu"
      subtitle="Nhập email đã đăng ký để nhận mã xác minh"
      footer={<Link to="/login">Quay lại đăng nhập</Link>}
    >
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
      <Form layout="vertical" onFinish={onFinish} requiredMark={false} size="large">
        <Form.Item
          name="email"
          label="Email"
          rules={[
            { required: true, message: "Vui lòng nhập email" },
            { type: "email", message: "Vui lòng nhập địa chỉ email hợp lệ" },
          ]}
        >
          <Input prefix={<MailOutlined />} placeholder="email@gmail.com" autoComplete="email" />
        </Form.Item>
        <Button type="primary" htmlType="submit" block loading={loading} style={{ height: 46 }}>
          Gửi mã xác minh
        </Button>
      </Form>
    </AuthShell>
  );
}
