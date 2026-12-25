import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { App, Button, Card, Col, DatePicker, Flex, Form, Input, Row, Select, Tag, Typography, Upload } from "antd";
import {
  AppstoreOutlined,
  BgColorsOutlined,
  CalendarOutlined,
  CameraOutlined,
  CheckCircleFilled,
  CopyOutlined,
  DatabaseOutlined,
  InboxOutlined,
  GoogleOutlined,
  LockOutlined,
  MailOutlined,
  MoonOutlined,
  PhoneOutlined,
  SafetyCertificateOutlined,
  SunOutlined,
  TrophyOutlined,
  UserOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { authApi, userApi } from "@/api";
import { API_TARGET, getErrorMessage } from "@/api/http";
import { useAuth } from "@/auth/AuthContext";
import { useThemeMode } from "@/theme/ThemeContext";
import { MetaTag, PageHeader, UserAvatar, POPUP_FIT } from "@/components/common";
import { AchievementCards } from "@/components/ProfileDrawer";
import ArchivePanel from "@/components/ArchivePanel";
import DemoDataPanel from "@/components/DemoDataPanel";
import {
  AUTOPSY_FORM,
  CASE_PROGRESS,
  CASE_TYPE,
  NOTIFICATION_TYPE,
  PAYMENT_STATUS,
  TM_CATEGORY,
  GD_FIELD,
  TASK_LEVEL,
  TASK_STATUS,
  TIME_CATEGORY,
} from "@/constants";
import { fmtDate } from "@/utils/format";

const { Text } = Typography;

const CATALOGS = [
  { title: "Loại công tác (tham mưu, tổng hợp)", map: TM_CATEGORY },
  { title: "Lĩnh vực (trợ lý giám định)", map: GD_FIELD },
  { title: "Cấp tham mưu", map: TASK_LEVEL },
  { title: "Trạng thái nhiệm vụ", map: TASK_STATUS },
  { title: "Loại vụ (chuyên môn)", map: CASE_TYPE },
  { title: "Tiến độ hồ sơ", map: CASE_PROGRESS },
  { title: "Hình thức khám nghiệm", map: AUTOPSY_FORM },
  { title: "Thời gian khám nghiệm", map: TIME_CATEGORY },
  { title: "Trạng thái thanh toán", map: PAYMENT_STATUS },
  { title: "Loại thông báo", map: NOTIFICATION_TYPE },
];

const ROLE_LABEL = { admin: "Quản trị viên", dev: "Dev / Test", user: "Cán bộ" } as const;

type SectionKey = "profile" | "security" | "achievement" | "appearance" | "catalog" | "archive" | "demo";

/** Độ mạnh mật khẩu 0–4 (độ dài, chữ hoa/thường, số, ký tự đặc biệt) */
const passwordScore = (pw = "") => {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 6) s++;
  if (pw.length >= 10) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  return Math.max(1, s);
};
const STRENGTH = [
  { label: "", color: "transparent" },
  { label: "Yếu", color: "#EF4444" },
  { label: "Trung bình", color: "#F59E0B" },
  { label: "Khá", color: "#3B82F6" },
  { label: "Mạnh", color: "#10B981" },
];

/** Tiêu đề một mục trong trang cài đặt */
const SectionHead = ({ icon, title, desc, extra }: { icon: ReactNode; title: string; desc: string; extra?: ReactNode }) => (
  <Flex justify="space-between" align="flex-start" gap={12} wrap className="settings-head">
    <Flex gap={12} align="flex-start">
      <span className="settings-head-icon">{icon}</span>
      <div>
        <div className="settings-head-title">{title}</div>
        <div className="settings-head-desc">{desc}</div>
      </div>
    </Flex>
    {extra}
  </Flex>
);

export default function Settings() {
  const { user, isAdmin, isDev, refreshProfile } = useAuth();
  const { mode, toggle } = useThemeMode();
  const { message } = App.useApp();
  const [profileForm] = Form.useForm();
  const [pwForm] = Form.useForm();
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [section, setSection] = useState<SectionKey>("profile");
  const [dirty, setDirty] = useState(false);
  const newPw = Form.useWatch("newPassword", pwForm) as string | undefined;
  const mine = useQuery({ queryKey: ["users", "summary", "me"], queryFn: userApi.myCompletedStats, enabled: !isAdmin });

  const sections = useMemo(
    () =>
      [
        { key: "profile", icon: <UserOutlined />, label: "Thông tin cá nhân" },
        { key: "security", icon: <LockOutlined />, label: "Bảo mật" },
        ...(!isAdmin ? [{ key: "achievement", icon: <TrophyOutlined />, label: "Thành tích" }] : []),
        { key: "appearance", icon: <BgColorsOutlined />, label: "Giao diện & hệ thống" },
        ...(isAdmin ? [{ key: "catalog", icon: <AppstoreOutlined />, label: "Danh mục hệ thống" }] : []),
        ...(isAdmin ? [{ key: "archive", icon: <InboxOutlined />, label: "Chốt sổ cuối năm" }] : []),
        ...(isDev ? [{ key: "demo", icon: <DatabaseOutlined />, label: "Dữ liệu mẫu (dev)" }] : []),
      ] as { key: SectionKey; icon: ReactNode; label: string }[],
    [isAdmin, isDev],
  );

  /** Ảnh đại diện lưu trên Firebase Storage giống app mobile */
  const changeAvatar = async (file: File) => {
    if (!file.type.startsWith("image/")) return message.error("Vui lòng chọn tệp ảnh");
    if (file.size > 5 * 1024 * 1024) return message.error("Ảnh tối đa 5MB");
    setUploadingAvatar(true);
    try {
      const { uploadImage } = await import("@/firebase");
      const avatar = await uploadImage(file, "avatar");
      await userApi.updateProfile({ avatar });
      await refreshProfile();
      message.success("Cập nhật ảnh đại diện thành công");
    } catch (e) {
      message.error(getErrorMessage(e, "Cập nhật ảnh đại diện thất bại"));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const fillProfile = () => {
    if (!user) return;
    profileForm.setFieldsValue({
      name: user.name,
      phoneNumber: user.phoneNumber,
      rank: user.rank,
      position: user.position,
      gender: user.gender,
      dateOfBirth: user.dateOfBirth ? dayjs(user.dateOfBirth) : undefined,
    });
    setDirty(false);
  };
  useEffect(fillProfile, [user, profileForm]);

  const saveProfile = async () => {
    const v = await profileForm.validateFields();
    setSavingProfile(true);
    try {
      await userApi.updateProfile({ ...v, name: v.name.trim(), dateOfBirth: v.dateOfBirth?.toISOString() });
      await refreshProfile();
      setDirty(false);
      message.success("Đã cập nhật thông tin");
    } catch (e) {
      message.error(getErrorMessage(e));
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async () => {
    const v = await pwForm.validateFields();
    setSavingPw(true);
    try {
      const res = await authApi.changePassword(v.oldPassword, v.newPassword);
      message.success(res?.message || "Đã đổi mật khẩu");
      pwForm.resetFields();
    } catch (e) {
      message.error(getErrorMessage(e));
    } finally {
      setSavingPw(false);
    }
  };

  const score = passwordScore(newPw);
  const meta = [user?.rank, user?.position].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader
        title="Hồ sơ & cài đặt"
        subtitle={isAdmin ? "Thông tin tài khoản quản trị, bảo mật và danh mục hệ thống" : "Thông tin cá nhân, thành tích và bảo mật tài khoản"}
      />

      {/* ----- Thẻ hồ sơ ----- */}
      <Card className="profile-hero" styles={{ body: { padding: 0 } }} style={{ marginBottom: 16 }}>
        <div className="profile-cover" />
        <div className="profile-hero-body">
          <Upload
            accept="image/*"
            showUploadList={false}
            disabled={uploadingAvatar}
            beforeUpload={(f) => {
              changeAvatar(f);
              return false;
            }}
          >
            <div className="avatar-upload profile-avatar" title="Đổi ảnh đại diện">
              <UserAvatar name={user?.name} avatar={user?.avatar} size={96} />
              <span className="avatar-upload-badge">
                <CameraOutlined />
              </span>
              {uploadingAvatar && <span className="avatar-upload-mask">…</span>}
            </div>
          </Upload>
          <div className="profile-hero-info">
            <Flex align="center" gap={8} wrap>
              <span className="profile-name">{user?.name}</span>
              {user?.role && (
                <Tag bordered={false} color={user.role === "admin" ? "blue" : user.role === "dev" ? "gold" : "green"} className="meta-tag">
                  {ROLE_LABEL[user.role]}
                </Tag>
              )}
            </Flex>
            <Flex wrap gap={16} className="profile-meta">
              {meta && (
                <span>
                  <SafetyCertificateOutlined /> {meta}
                </span>
              )}
              <span>
                {user?.provider === "google" ? <GoogleOutlined /> : <MailOutlined />} {user?.email}
              </span>
              {user?.phoneNumber && (
                <span>
                  <PhoneOutlined /> {user.phoneNumber}
                </span>
              )}
              {user?.createdAt && (
                <span>
                  <CalendarOutlined /> Tham gia {fmtDate(user.createdAt)}
                </span>
              )}
            </Flex>
          </div>
          {!isAdmin && (
            <div className="profile-quick">
              {[
                ["Vụ việc", mine.data?.thamGiaVuViec],
                ["Hồ sơ xong", mine.data?.hoanThanhHoSo],
                ["Tham mưu", mine.data?.thamMuuVanBan],
              ].map(([label, v]) => (
                <div key={label as string} className="profile-quick-item">
                  <div className="profile-quick-value">{mine.isLoading ? "…" : (v ?? 0)}</div>
                  <div className="profile-quick-label">{label}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      <Row gutter={[16, 16]}>
        {/* ----- Menu mục ----- */}
        <Col xs={24} lg={7} xl={6}>
          <Card styles={{ body: { padding: 10 } }} className="settings-nav-card">
            <nav className="settings-nav">
              {sections.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={`settings-nav-item${section === s.key ? " is-active" : ""}`}
                  onClick={() => setSection(s.key)}
                >
                  <span className="settings-nav-icon">{s.icon}</span>
                  {s.label}
                </button>
              ))}
            </nav>
          </Card>
        </Col>

        {/* ----- Nội dung ----- */}
        <Col xs={24} lg={17} xl={18}>
          <Card key={section} className="settings-panel page-enter">
            {section === "profile" && (
              <>
                <SectionHead icon={<UserOutlined />} title="Thông tin cá nhân" desc="Hiển thị cho quản trị viên và đồng đội trong hệ thống" />
                <Form form={profileForm} layout="vertical" requiredMark={false} onValuesChange={() => setDirty(true)}>
                  <div className="settings-group-label">Cơ bản</div>
                  <Row gutter={16}>
                    <Col xs={24} md={12}>
                      <Form.Item name="name" label="Họ tên" rules={[{ required: true, whitespace: true, message: "Nhập họ tên" }]}>
                        <Input prefix={<UserOutlined />} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="phoneNumber" label="Số điện thoại" rules={[{ pattern: /^[0-9+ ]{8,15}$/, message: "Số điện thoại không hợp lệ" }]}>
                        <Input prefix={<PhoneOutlined />} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="gender" label="Giới tính">
                        <Select allowClear placeholder="Chọn giới tính" options={[{ value: 1, label: "Nam" }, { value: 0, label: "Nữ" }]} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="dateOfBirth" label="Ngày sinh">
                        <DatePicker popupAlign={POPUP_FIT} format="DD/MM/YYYY" placeholder="Chọn ngày sinh" style={{ width: "100%" }} />
                      </Form.Item>
                    </Col>
                  </Row>
                  <div className="settings-group-label">Công tác</div>
                  <Row gutter={16}>
                    <Col xs={24} md={12}>
                      <Form.Item name="rank" label="Cấp bậc">
                        <Input placeholder="VD: Đại uý" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="position" label="Chức vụ">
                        <Input placeholder="VD: Cán bộ" />
                      </Form.Item>
                    </Col>
                    <Col xs={24}>
                      <Form.Item label="Email đăng nhập" extra="Email dùng để đăng nhập, không đổi được">
                        <Input value={user?.email} disabled prefix={user?.provider === "google" ? <GoogleOutlined /> : <MailOutlined />} />
                      </Form.Item>
                    </Col>
                  </Row>
                  <div className="settings-actions">
                    <Text type="secondary" style={{ fontSize: 13 }}>
                      {dirty ? "Bạn có thay đổi chưa lưu" : "Thông tin đã được lưu"}
                    </Text>
                    <Flex gap={8}>
                      <Button onClick={fillProfile} disabled={!dirty}>
                        Huỷ thay đổi
                      </Button>
                      <Button type="primary" onClick={saveProfile} loading={savingProfile} disabled={!dirty}>
                        Lưu thông tin
                      </Button>
                    </Flex>
                  </div>
                </Form>
              </>
            )}

            {section === "security" && (
              <>
                <SectionHead icon={<LockOutlined />} title="Bảo mật" desc="Mật khẩu và phương thức đăng nhập của tài khoản" />
                <div className="settings-row">
                  <span className="settings-row-icon">{user?.provider === "google" ? <GoogleOutlined /> : <MailOutlined />}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>{user?.provider === "google" ? "Đăng nhập bằng Google" : "Đăng nhập bằng email & mật khẩu"}</div>
                    <Text type="secondary" style={{ fontSize: 13 }}>
                      {user?.email}
                    </Text>
                  </div>
                  {user?.isEmailVerified && (
                    <Tag bordered={false} color="success" className="meta-tag">
                      Đã xác minh
                    </Tag>
                  )}
                </div>

                {user?.provider === "google" ? (
                  <div className="soft-note">Tài khoản đăng nhập bằng Google không dùng mật khẩu — bảo mật do tài khoản Google của bạn quản lý.</div>
                ) : (
                  <Form form={pwForm} layout="vertical" requiredMark={false} style={{ maxWidth: 520, marginTop: 20 }}>
                    <div className="settings-group-label">Đổi mật khẩu</div>
                    <Form.Item name="oldPassword" label="Mật khẩu hiện tại" rules={[{ required: true, message: "Nhập mật khẩu hiện tại" }]}>
                      <Input.Password prefix={<LockOutlined />} autoComplete="current-password" />
                    </Form.Item>
                    <Form.Item
                      name="newPassword"
                      label="Mật khẩu mới"
                      rules={[
                        { required: true, message: "Nhập mật khẩu mới" },
                        { min: 6, message: "Mật khẩu phải có ít nhất 6 ký tự" },
                      ]}
                      extra={
                        newPw ? (
                          <Flex align="center" gap={10} style={{ marginTop: 8 }}>
                            <div className="pw-meter">
                              {[1, 2, 3, 4].map((i) => (
                                <span key={i} style={{ background: i <= score ? STRENGTH[score].color : undefined }} />
                              ))}
                            </div>
                            <span style={{ color: STRENGTH[score].color, fontWeight: 600, fontSize: 12 }}>{STRENGTH[score].label}</span>
                          </Flex>
                        ) : (
                          "Tối thiểu 6 ký tự; nên có chữ hoa, chữ thường, số và ký tự đặc biệt"
                        )
                      }
                    >
                      <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
                    </Form.Item>
                    <Form.Item
                      name="confirm"
                      label="Nhập lại mật khẩu mới"
                      dependencies={["newPassword"]}
                      rules={[
                        { required: true, message: "Nhập lại mật khẩu" },
                        ({ getFieldValue }) => ({
                          validator: (_, v) =>
                            !v || v === getFieldValue("newPassword") ? Promise.resolve() : Promise.reject(new Error("Mật khẩu không khớp")),
                        }),
                      ]}
                    >
                      <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
                    </Form.Item>
                    <Button type="primary" onClick={changePassword} loading={savingPw}>
                      Đổi mật khẩu
                    </Button>
                  </Form>
                )}
              </>
            )}

            {section === "achievement" && (
              <>
                <SectionHead icon={<TrophyOutlined />} title="Thành tích" desc="Tổng hợp công việc bạn đã tham gia trên toàn hệ thống" />
                <AchievementCards data={mine.data} loading={mine.isLoading} userId={user?._id} />
              </>
            )}

            {section === "appearance" && (
              <>
                <SectionHead icon={<BgColorsOutlined />} title="Giao diện & hệ thống" desc="Chế độ hiển thị được lưu trên trình duyệt này" />
                <div className="settings-group-label">Chế độ hiển thị</div>
                <div className="theme-options">
                  {(["light", "dark"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`theme-option${mode === m ? " is-active" : ""}`}
                      onClick={() => mode !== m && toggle()}
                    >
                      <div className={`theme-preview theme-preview-${m}`}>
                        <span className="tp-side" />
                        <span className="tp-main">
                          <span className="tp-bar" />
                          <span className="tp-card" />
                          <span className="tp-card short" />
                        </span>
                      </div>
                      <Flex justify="space-between" align="center" style={{ padding: "10px 4px 2px" }}>
                        <span style={{ fontWeight: 600 }}>
                          {m === "light" ? <SunOutlined /> : <MoonOutlined />} {m === "light" ? "Sáng" : "Tối"}
                        </span>
                        {mode === m && <CheckCircleFilled style={{ color: "var(--primary)", fontSize: 18 }} />}
                      </Flex>
                    </button>
                  ))}
                </div>

                <div className="settings-group-label" style={{ marginTop: 24 }}>
                  Thông tin hệ thống
                </div>
                <div className="info-list">
                  <div className="info-item">
                    <span>Máy chủ API</span>
                    <Text copyable={{ icon: <CopyOutlined /> }} style={{ fontSize: 13 }}>
                      {API_TARGET}
                    </Text>
                  </div>
                  <div className="info-item">
                    <span>Phiên bản web</span>
                    <b>1.0.0</b>
                  </div>
                  <div className="info-item">
                    <span>Tài khoản</span>
                    <b>{user?.role ? ROLE_LABEL[user.role] : "—"}</b>
                  </div>
                </div>
              </>
            )}

            {section === "demo" && isDev && (
              <>
                <SectionHead icon={<DatabaseOutlined />} title="Dữ liệu mẫu (dev)" desc="Nạp / xoá dữ liệu giả trong vùng test của tài khoản dev" />
                <DemoDataPanel />
              </>
            )}

            {section === "archive" && (
              <>
                <SectionHead
                  icon={<InboxOutlined />}
                  title="Chốt sổ cuối năm"
                  desc="Sao lưu dữ liệu cả năm ra Excel và chuyển năm cũ sang chế độ lưu trữ (chỉ xem)"
                />
                <ArchivePanel />
              </>
            )}

            {section === "catalog" && (
              <>
                <SectionHead icon={<AppstoreOutlined />} title="Danh mục hệ thống" desc="Dùng chung với app mobile (chỉ xem)" />
                <Row gutter={[12, 12]}>
                  {CATALOGS.map((c) => (
                    <Col xs={24} md={12} xxl={8} key={c.title}>
                      <div className="catalog-box">
                        <Flex justify="space-between" align="center" style={{ marginBottom: 10 }}>
                          <Text strong>{c.title}</Text>
                          <span className="catalog-count">{Object.keys(c.map).length}</span>
                        </Flex>
                        <Flex wrap gap={6}>
                          {Object.entries(c.map).map(([k, m]) => (
                            <MetaTag key={k} meta={m} />
                          ))}
                        </Flex>
                      </div>
                    </Col>
                  ))}
                </Row>
              </>
            )}
          </Card>
        </Col>
      </Row>
    </>
  );
}
