import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Alert, Button, Form, Input } from "antd";
import { LockOutlined, MailOutlined, UserOutlined } from "@ant-design/icons";
import { authApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import AuthShell from "./AuthShell";
import { PASSWORD_RULES, confirmRule } from "./rules";

export default function Register() {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const onFinish = async (v: { name: string; email: string; password: string }) => {
    setError("");
    setLoading(true);
    const email = v.email.trim().toLowerCase();
    try {
      await authApi.register(email, v.password, v.name.trim());
      navigate(`/verify-otp?type=register&email=${encodeURIComponent(email)}`);
    } catch (e) {
      setError(getErrorMessage(e, "Đăng ký thất bại"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Đăng ký tài khoản"
      subtitle="Tài khoản cần quản trị viên phê duyệt trước khi sử dụng"
      footer={
        <>
          Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
        </>
      }
    >
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
      <Form layout="vertical" onFinish={onFinish} requiredMark={false} size="large">
        <Form.Item name="name" label="Họ và tên" rules={[{ required: true, whitespace: true, message: "Vui lòng nhập họ và tên" }]}>
          <Input prefix={<UserOutlined />} placeholder="Nguyễn Văn A" autoComplete="name" />
        </Form.Item>
        <Form.Item
          name="email"
          label="Email"
          rules={[
            { required: true, message: "Vui lòng nhập email" },
            { type: "email", message: "Email không hợp lệ" },
          ]}
        >
          <Input prefix={<MailOutlined />} placeholder="email@gmail.com" autoComplete="email" />
        </Form.Item>
        <Form.Item name="password" label="Mật khẩu" rules={PASSWORD_RULES}>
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
        <Button type="primary" htmlType="submit" block loading={loading} style={{ height: 46, marginTop: 4 }}>
          Đăng ký
        </Button>
      </Form>
    </AuthShell>
  );
}
