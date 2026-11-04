import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Badge, Button, Drawer, Dropdown, Flex, Grid, Layout, Menu, Tooltip, Typography } from "antd";
import {
  AuditOutlined,
  BellOutlined,
  DashboardOutlined,
  FileSearchOutlined,
  FolderOpenOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuOutlined,
  MenuUnfoldOutlined,
  MoonOutlined,
  ProfileOutlined,
  SettingOutlined,
  SunOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";
import { useThemeMode } from "@/theme/ThemeContext";
import { useRealtime } from "@/hooks/useRealtime";
import { UserAvatar } from "@/components/common";
import { userApi } from "@/api";
import logo from "@/assets/logo.png";

const { Sider, Header, Content } = Layout;

const NAV = [
  { key: "/", icon: <DashboardOutlined />, label: "Tổng quan" },
  { key: "/users", icon: <TeamOutlined />, label: "Tài khoản" },
  { key: "/tasks", icon: <ProfileOutlined />, label: "Nhiệm vụ" },
  { key: "/professional", icon: <FileSearchOutlined />, label: "Hồ sơ nghiệp vụ" },
  { key: "/autopsy", icon: <AuditOutlined />, label: "Khám nghiệm tử thi" },
  { key: "/notifications", icon: <BellOutlined />, label: "Thông báo" },
  { key: "/files", icon: <FolderOpenOutlined />, label: "Tệp đính kèm" },
  { key: "/settings", icon: <SettingOutlined />, label: "Cài đặt" },
];

const COLLAPSE_KEY = "tm_admin_sider";

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const { mode, toggle } = useThemeMode();
  const navigate = useNavigate();
  const location = useLocation();
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.lg;
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { unread } = useRealtime(user?._id);

  // Số tài khoản chờ duyệt hiển thị cạnh menu
  const pending = useQuery({
    queryKey: ["users", "pending"],
    queryFn: () => userApi.byStatus("pending"),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  const selected =
    NAV.map((n) => n.key)
      .filter((k) => (k === "/" ? location.pathname === "/" : location.pathname.startsWith(k)))
      .pop() || "/";

  const items = NAV.map((n) => ({
    ...n,
    label:
      n.key === "/users" && pending.data?.length ? (
        <Flex justify="space-between" align="center">
          {n.label}
          <Badge count={pending.data.length} size="small" />
        </Flex>
      ) : (
        n.label
      ),
  }));

  const brand = (small: boolean) => (
    <Flex align="center" gap={10} className="brand" onClick={() => navigate("/")}>
      <img src={logo} alt="" width={34} height={34} style={{ borderRadius: 10, objectFit: "cover" }} />
      {!small && (
        <div style={{ lineHeight: 1.2 }}>
          <div className="brand-title">Task Manager</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Trang quản trị
          </Typography.Text>
        </div>
      )}
    </Flex>
  );

  const menu = (
    <Menu
      mode="inline"
      selectedKeys={[selected]}
      items={items}
      onClick={({ key }) => {
        navigate(key);
        setDrawerOpen(false);
      }}
      style={{ borderInlineEnd: 0 }}
    />
  );

  const title = NAV.find((n) => n.key === selected)?.label;

  return (
    <Layout style={{ minHeight: "100vh" }}>
      {isMobile ? (
        <Drawer
          placement="left"
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          width={260}
          styles={{ body: { padding: 0 } }}
          title={brand(false)}
          closable={false}
        >
          <div style={{ paddingTop: 8 }}>{menu}</div>
        </Drawer>
      ) : (
        <Sider
          width={248}
          collapsedWidth={76}
          collapsed={collapsed}
          className="app-sider"
          trigger={null}
        >
          <div className="sider-brand">{brand(collapsed)}</div>
          {menu}
        </Sider>
      )}

      <Layout>
        <Header className="app-header">
          <Flex align="center" gap={8}>
            <Button
              type="text"
              icon={isMobile ? <MenuOutlined /> : collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => (isMobile ? setDrawerOpen(true) : setCollapsed((c) => !c))}
            />
            <Typography.Text strong style={{ fontSize: 15 }}>
              {title}
            </Typography.Text>
          </Flex>

          <Flex align="center" gap={6}>
            <Tooltip title={mode === "dark" ? "Giao diện sáng" : "Giao diện tối"}>
              <Button type="text" shape="circle" icon={mode === "dark" ? <SunOutlined /> : <MoonOutlined />} onClick={toggle} />
            </Tooltip>
            <Tooltip title="Thông báo">
              <Badge count={unread} size="small" offset={[-4, 4]}>
                <Button type="text" shape="circle" icon={<BellOutlined />} onClick={() => navigate("/notifications")} />
              </Badge>
            </Tooltip>
            <Dropdown
              trigger={["click"]}
              menu={{
                items: [
                  { key: "settings", icon: <SettingOutlined />, label: "Hồ sơ & cài đặt" },
                  { type: "divider" },
                  { key: "logout", icon: <LogoutOutlined />, label: "Đăng xuất", danger: true },
                ],
                onClick: ({ key }) => (key === "logout" ? logout() : navigate("/settings")),
              }}
            >
              <Flex align="center" gap={8} className="header-user">
                <UserAvatar name={user?.name} avatar={user?.avatar} size={34} />
                {screens.md && (
                  <div style={{ lineHeight: 1.25 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{user?.name}</div>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Quản trị viên
                    </Typography.Text>
                  </div>
                )}
              </Flex>
            </Dropdown>
          </Flex>
        </Header>

        <Content className="app-content">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
