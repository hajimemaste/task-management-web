import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Alert, App, Badge, Button, Drawer, Dropdown, Flex, Grid, Tag, Tooltip, Typography } from "antd";
import {
  AuditOutlined,
  BarChartOutlined,
  BellOutlined,
  ContactsOutlined,
  DashboardOutlined,
  DoubleLeftOutlined,
  FileSearchOutlined,
  FolderOpenOutlined,
  LogoutOutlined,
  MenuOutlined,
  MoonOutlined,
  ProfileOutlined,
  ExperimentOutlined,
  SettingOutlined,
  SunOutlined,
  TeamOutlined,
  TableOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { useCatalog } from "@/hooks/useCatalog";
import { useAuth } from "@/auth/AuthContext";
import { useThemeMode } from "@/theme/ThemeContext";
import { useRealtime } from "@/hooks/useRealtime";
import { UserAvatar } from "@/components/common";
import { userApi } from "@/api";
import logo from "@/assets/logo.png";

type Section = "main" | "admin" | "personal";

/** adminOnly: chỉ hiện với quản trị viên (giống menu "Admin" trên app) */
const NAV: { key: string; icon: ReactNode; label: string; section: Section; adminOnly?: boolean }[] = [
  { key: "/", icon: <DashboardOutlined />, label: "Tổng quan", section: "main" },
  { key: "/tasks", icon: <ProfileOutlined />, label: "Tham mưu, tổng hợp", section: "main" },
  { key: "/expertise", icon: <ExperimentOutlined />, label: "Trợ lý giám định", section: "main" },
  { key: "/professional", icon: <FileSearchOutlined />, label: "Chuyên môn", section: "main" },
  { key: "/autopsy", icon: <AuditOutlined />, label: "Pháp y", section: "main" },
  { key: "/statistics", icon: <BarChartOutlined />, label: "Thống kê", section: "admin" },
  { key: "/cax", icon: <TableOutlined />, label: "Số liệu CAX", section: "admin" },
  { key: "/colleagues", icon: <ContactsOutlined />, label: "Cán bộ", section: "admin" },
  { key: "/users", icon: <TeamOutlined />, label: "Quản lý tài khoản", section: "admin", adminOnly: true },
  { key: "/files", icon: <FolderOpenOutlined />, label: "Tệp đính kèm", section: "admin", adminOnly: true },
  { key: "/notifications", icon: <BellOutlined />, label: "Thông báo", section: "personal" },
  { key: "/settings", icon: <SettingOutlined />, label: "Hồ sơ & cài đặt", section: "personal" },
];

const SECTION_LABEL: Record<Section, string> = { main: "Công việc", admin: "Quản lý", personal: "Cá nhân" };

const COLLAPSE_KEY = "tm_admin_sider";

const readCollapsed = () => {
  try {
    const saved = localStorage.getItem(COLLAPSE_KEY);
    if (saved === "1" || saved === "0") return saved === "1";
  } catch {
    /* ignore */
  }
  // Lần đầu: màn hình nhỏ hơn laptop (iPad ngang) thì thu gọn sẵn
  return window.innerWidth < 1200;
};

export default function AppLayout() {
  const { user, isAdmin, isMaster, isDev, logout } = useAuth();
  useCatalog(); // nạp danh mục phường/xã + loại vụ thêm mới (dùng chung CM ↔ CAX)
  const { modal } = App.useApp();
  const confirmLogout = () =>
    modal.confirm({
      title: "Đăng xuất?",
      content: "Bạn sẽ cần đăng nhập lại để tiếp tục sử dụng.",
      okText: "Đăng xuất",
      cancelText: "Huỷ",
      okButtonProps: { danger: true },
      icon: <LogoutOutlined style={{ color: "#EF4444" }} />,
      onOk: logout,
    });
  const { mode, toggle } = useThemeMode();
  const navigate = useNavigate();
  const location = useLocation();
  const screens = Grid.useBreakpoint();
  // ≥ 992: thanh bên trái · nhỏ hơn (điện thoại, iPad dọc): ngăn kéo
  const hasSider = !!screens.lg;
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { unread, setUnread } = useRealtime(user?._id);

  // Số tài khoản chờ duyệt hiển thị cạnh menu
  const pending = useQuery({
    queryKey: ["users", "pending"],
    queryFn: () => userApi.byStatus("pending"),
    refetchInterval: 60_000,
    enabled: isAdmin,
  });
  const pendingCount = pending.data?.length || 0;

  const nav = NAV.filter((n) => isAdmin || !n.adminOnly);

  const selected =
    nav
      .map((n) => n.key)
      .filter((k) => (k === "/" ? location.pathname === "/" : location.pathname.startsWith(k)))
      .pop() || "/";
  const title = nav.find((n) => n.key === selected)?.label;

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  // Thanh tiêu đề đổ bóng nhẹ khi cuộn
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  const toggleNav = useCallback(() => {
    if (hasSider) setCollapsed((c) => !c);
    else setDrawerOpen(true);
  }, [hasSider]);

  // Ctrl / ⌘ + B: ẩn / hiện thanh bên
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleNav();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleNav]);

  const go = (key: string) => {
    navigate(key);
    setDrawerOpen(false);
  };

  const badgeFor = (key: string) => (key === "/users" && pendingCount ? pendingCount : 0);
  const roleLabel = isDev ? "Tài khoản Dev / Test" : isMaster ? "Quản trị viên · Master" : isAdmin ? "Quản trị viên" : user?.rank || "Cán bộ";

  const brand = (mini: boolean) => (
    <Flex align="center" gap={10} className="brand" onClick={() => go("/")}>
      <img src={logo} alt="" width={36} height={36} className="brand-logo" />
      {!mini && (
        <div className="sider-text" style={{ lineHeight: 1.15 }}>
          <div className="brand-title">
            Đ1<span> - KNHT</span>
          </div>
          <div className="brand-sub">{isAdmin ? "Trang quản trị" : "Quản lý nhiệm vụ"}</div>
        </div>
      )}
    </Flex>
  );

  /**
   * Danh sách mục điều hướng. Khi thu gọn giữ nguyên bố cục (biểu tượng đứng yên),
   * chỉ thanh bên hẹp lại và che dần chữ → tooltip hiện tên mục.
   */
  const renderNav = (mini: boolean) => (
    <nav className="side-nav">
      {(Object.keys(SECTION_LABEL) as Section[]).map((section) => {
        const items = nav.filter((n) => n.section === section);
        if (!items.length) return null;
        return (
          <Flex vertical gap={4} key={section} style={{ marginBottom: 10 }}>
            <div className="sider-section">
              <span className="sider-text">{SECTION_LABEL[section]}</span>
            </div>
            {items.map((n) => (
              <Tooltip key={n.key} title={mini ? n.label : undefined} placement="right">
                <button
                  type="button"
                  className={`nav-pill${selected === n.key ? " active" : ""}`}
                  onClick={() => go(n.key)}
                  aria-label={n.label}
                >
                  <span className="nav-pill-icon">
                    {n.icon}
                    {badgeFor(n.key) > 0 && <span className="nav-dot" />}
                  </span>
                  <span className="nav-pill-label sider-text">{n.label}</span>
                  {badgeFor(n.key) > 0 && (
                    <span className="nav-badge sider-text">
                      <Badge count={badgeFor(n.key)} size="small" />
                    </span>
                  )}
                </button>
              </Tooltip>
            ))}
          </Flex>
        );
      })}
    </nav>
  );

  const userMenu = {
    items: [
      { key: "settings", icon: <SettingOutlined />, label: "Hồ sơ & cài đặt" },
      { type: "divider" as const },
      { key: "logout", icon: <LogoutOutlined />, label: "Đăng xuất", danger: true },
    ],
    onClick: ({ key }: { key: string }) => (key === "logout" ? confirmLogout() : go("/settings")),
  };

  return (
    <div className={`app-shell${hasSider ? " has-sider" : ""}`}>
      {hasSider && (
        <aside className={`app-sider${collapsed ? " collapsed" : ""}`}>
          {/* Nội dung rộng cố định: thu gọn chỉ làm aside hẹp lại và che chữ, biểu tượng không dịch chuyển */}
          <div className="sider-inner">
            <div className="sider-top">{brand(false)}</div>

            {renderNav(collapsed)}

            <Dropdown trigger={["click"]} placement="topLeft" menu={userMenu}>
              <div className="sider-user">
                <UserAvatar name={user?.name} avatar={user?.avatar} size={36} />
                <div className="sider-text" style={{ minWidth: 0, lineHeight: 1.25 }}>
                  <div className="truncate" style={{ fontWeight: 600, fontSize: 13 }}>
                    {user?.name}
                  </div>
                  <Typography.Text type="secondary" className="truncate" style={{ fontSize: 12, display: "block" }}>
                    {roleLabel}
                  </Typography.Text>
                </div>
              </div>
            </Dropdown>

            <Tooltip title={collapsed ? "Mở rộng menu (Ctrl + B)" : undefined} placement="right">
              <button
                type="button"
                className="nav-pill sider-toggle"
                aria-label={collapsed ? "Mở rộng menu" : "Thu gọn menu"}
                onClick={() => setCollapsed((c) => !c)}
              >
                <span className="nav-pill-icon">
                  <DoubleLeftOutlined />
                </span>
                <span className="nav-pill-label sider-text">Thu gọn menu</span>
                <kbd className="sider-text">Ctrl B</kbd>
              </button>
            </Tooltip>
          </div>
        </aside>
      )}

      <div className="app-main">
        <header className={`app-header${scrolled ? " scrolled" : ""}`}>
          <div className="app-header-inner">
            <Flex align="center" gap={12} style={{ minWidth: 0 }}>
              {!hasSider && (
                <button type="button" className="icon-btn" aria-label="Menu" onClick={toggleNav}>
                  <MenuOutlined />
                </button>
              )}
              {!hasSider && brand(!screens.md)}
              {hasSider && <span className="header-title truncate">{title}</span>}
              {isDev && (
                <Tag color="gold" bordered={false} className="dev-tag">
                  {screens.md ? "MÔI TRƯỜNG TEST" : "TEST"}
                </Tag>
              )}
            </Flex>

            <Flex align="center" gap={8} style={{ flexShrink: 0 }}>
              <Tooltip title={mode === "dark" ? "Giao diện sáng" : "Giao diện tối"}>
                <button type="button" className="icon-btn" aria-label="Đổi giao diện" onClick={toggle}>
                  {mode === "dark" ? <SunOutlined /> : <MoonOutlined />}
                </button>
              </Tooltip>
              <Tooltip title="Thông báo">
                <Badge count={unread} overflowCount={99} offset={[-6, 6]} className="bell-badge">
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Thông báo"
                    onClick={() => {
                      setUnread(0); // giống app: mở danh sách thông báo thì xoá huy hiệu
                      navigate("/notifications");
                    }}
                  >
                    <BellOutlined />
                  </button>
                </Badge>
              </Tooltip>
              <Tooltip title="Đăng xuất">
                <button type="button" className="icon-btn logout-btn" aria-label="Đăng xuất" onClick={confirmLogout}>
                  <LogoutOutlined />
                </button>
              </Tooltip>
              {!hasSider && (
                <Dropdown trigger={["click"]} placement="bottomRight" menu={userMenu}>
                  <span className="header-user">
                    <UserAvatar name={user?.name} avatar={user?.avatar} size={36} />
                  </span>
                </Dropdown>
              )}
            </Flex>
          </div>
        </header>

        <main className="app-content">
          {isDev && (
            <Alert
              type="warning"
              showIcon
              closable
              className="soft-alert anim-fade-up"
              style={{ marginBottom: 20 }}
              message="Bạn đang dùng tài khoản Dev / Test"
              description="Dữ liệu tạo ra ở đây được lưu riêng, không ảnh hưởng dữ liệu thật, không tính vào thống kê và không gửi thông báo cho cán bộ thật."
            />
          )}
          {/* key theo đường dẫn → mỗi lần đổi trang chạy lại hiệu ứng xuất hiện */}
          <div key={location.pathname} className="page-enter">
            <Outlet />
          </div>
        </main>
      </div>

      <Drawer
        placement="left"
        open={drawerOpen && !hasSider}
        onClose={() => setDrawerOpen(false)}
        width={290}
        styles={{ body: { padding: "4px 14px 16px", display: "flex", flexDirection: "column", gap: 12 } }}
        title={brand(false)}
        closable={false}
        className="nav-drawer"
      >
        <Flex align="center" gap={12} className="sider-user" onClick={() => go("/settings")}>
          <UserAvatar name={user?.name} avatar={user?.avatar} size={40} />
          <div style={{ minWidth: 0 }}>
            <div className="truncate" style={{ fontWeight: 600 }}>
              {user?.name}
            </div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {roleLabel}
            </Typography.Text>
          </div>
        </Flex>
        {renderNav(false)}
        <Button
          danger
          block
          size="large"
          icon={<LogoutOutlined />}
          className="drawer-logout"
          onClick={() => {
            setDrawerOpen(false);
            confirmLogout();
          }}
        >
          Đăng xuất
        </Button>
      </Drawer>
    </div>
  );
}
