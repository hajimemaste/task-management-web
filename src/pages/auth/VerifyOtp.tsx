import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Alert, App, Button, Flex, Input, Result, Typography } from "antd";
import { authApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import AuthShell from "./AuthShell";

const RESEND_SECONDS = 60;

/** Nhập mã OTP 6 số gửi qua email: dùng cho đăng ký và quên mật khẩu */
export default function VerifyOtp() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const email = params.get("email") || "";
  const type = params.get("type") === "forgot" ? "forgot" : "register";
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(RESEND_SECONDS);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  if (!email) return <Navigate to="/login" replace />;

  const verify = async (otp = code) => {
    if (!/^\d{6}$/.test(otp)) {
      setError("Vui lòng nhập mã xác minh gồm 6 chữ số.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      if (type === "register") {
        await authApi.verifyOtp(email, otp);
        setDone(true);
      } else {
        await authApi.checkResetOtp(email, otp);
        navigate("/reset-password", { replace: true, state: { email, otp } });
      }
    } catch (e) {
      setError(getErrorMessage(e, "Mã xác minh không đúng hoặc đã hết hạn"));
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setResending(true);
    try {
      if (type === "forgot") await authApi.resendResetOtp(email);
      else await authApi.resendOtp(email);
      message.success("Mã OTP đã được gửi lại");
      setCountdown(RESEND_SECONDS);
    } catch (e) {
      message.error(getErrorMessage(e, "Không thể gửi lại mã OTP"));
    } finally {
      setResending(false);
    }
  };

  if (done) {
    return (
      <AuthShell title="Đăng ký thành công">
        <Result
          status="success"
          style={{ padding: 0 }}
          subTitle="Vui lòng kiểm tra email và chờ thông báo khi tài khoản được quản trị viên phê duyệt."
          extra={
            <Button type="primary" onClick={() => navigate("/login", { replace: true })}>
              Về trang đăng nhập
            </Button>
          }
        />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Xác minh email"
      subtitle={
        <>
          Nhập mã gồm 6 chữ số đã gửi tới <b>{email}</b>
        </>
      }
      footer={<Link to="/login">Quay lại đăng nhập</Link>}
    >
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
      <Flex vertical align="center" gap={20}>
        <Input.OTP
          length={6}
          size="large"
          value={code}
          formatter={(s) => s.replace(/\D/g, "")}
          onChange={(v) => {
            setCode(v);
            verify(v);
          }}
          disabled={loading}
        />
        <Button type="primary" block size="large" loading={loading} onClick={() => verify()} style={{ height: 46 }}>
          Xác minh
        </Button>
        <Typography.Text type="secondary">
          Chưa nhận được mã?{" "}
          {countdown > 0 ? (
            `Gửi lại sau ${countdown}s`
          ) : (
            <Button type="link" style={{ padding: 0 }} loading={resending} onClick={resend}>
              Gửi lại mã
            </Button>
          )}
        </Typography.Text>
      </Flex>
    </AuthShell>
  );
}
