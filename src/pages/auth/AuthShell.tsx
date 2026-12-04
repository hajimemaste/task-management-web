import type { ReactNode } from "react";
import { Card, Typography } from "antd";
import logo from "@/assets/logo.png";

/** Khung chung cho các màn hình đăng nhập / đăng ký / quên mật khẩu */
export default function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="login-page">
      <div className="login-glow" />
      <Card className="login-card" variant="borderless">
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <img src={logo} alt="" width={64} height={64} style={{ borderRadius: 18, objectFit: "cover" }} />
          <Typography.Title level={3} style={{ margin: "16px 0 4px" }}>
            {title}
          </Typography.Title>
          {subtitle && <Typography.Text type="secondary">{subtitle}</Typography.Text>}
        </div>
        {children}
        {footer && <div style={{ textAlign: "center", marginTop: 20 }}>{footer}</div>}
      </Card>
    </div>
  );
}
