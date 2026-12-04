import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Alert, Button, Form, Input } from "antd";
import { LockOutlined } from "@ant-design/icons";
import { authApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import AuthShell from "./AuthShell";
import { PASSWORD_RULES, confirmRule } from "./rules";

export default function ResetPassword() {
  const navigate = useNavigate();
  const state = useLocation().state as { email?: string; otp?: string } | null;
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Chỉ vào được sau khi đã xác minh OTP
  if (!state?.email || !state?.otp) return <Navigate to="/forgot-password" replace />;

  const onFinish = async (v: { password: string }) => {
    setError("");
    setLoading(true);
    try {
      await authApi.resetPassword(state.email!, state.otp!, v.password);
      navigate("/login", { replace: true, state: { notice: "Mật khẩu đã được đặt lại. Vui lòng đăng nhập." } });
    } catch (e) {
      setError(getErrorMessage(e, "Đặt lại mật khẩu thất bại"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Tạo mật khẩu mới"
      subtitle={state.email}
      footer={<Link to="/login">Quay lại đăng nhập</Link>}
    >
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
      <Form layout="vertical" onFinish={onFinish} requiredMark={false} size="large">
        <Form.Item name="password" label="Mật khẩu mới" rules={PASSWORD_RULES}>
          <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          name="confirm"
          label="Nhập lại mật khẩu"
          dependencies={["password"]}
          rules={[{ required: true, message: "Vui lòng nhập lại mật khẩu" }, confirmRule("password")]}
        >
          <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
        </Form.Item>
        <Button type="primary" htmlType="submit" block loading={loading} style={{ height: 46 }}>
          Đặt lại mật khẩu
        </Button>
      </Form>
    </AuthShell>
  );
}
