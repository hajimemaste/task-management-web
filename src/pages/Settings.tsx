import { useEffect, useState } from "react";
import { App, Button, Card, Col, DatePicker, Descriptions, Flex, Form, Input, Row, Select, Switch, Tag, Typography } from "antd";
import dayjs from "dayjs";
import { authApi, userApi } from "@/api";
import { API_URL, getErrorMessage } from "@/api/http";
import { useAuth } from "@/auth/AuthContext";
import { useThemeMode } from "@/theme/ThemeContext";
import { PageHeader, UserAvatar } from "@/components/common";
import {
  AUTOPSY_FORM,
  CASE_PROGRESS,
  CASE_TYPE,
  NOTIFICATION_TYPE,
  PAYMENT_STATUS,
  TASK_CATEGORY,
  TASK_STATUS,
  TIME_CATEGORY,
} from "@/constants";

const { Text } = Typography;

const CATALOGS = [
  { title: "Loại công tác (nhiệm vụ)", map: TASK_CATEGORY },
  { title: "Trạng thái nhiệm vụ", map: TASK_STATUS },
  { title: "Loại vụ (hồ sơ nghiệp vụ)", map: CASE_TYPE },
  { title: "Tiến độ hồ sơ", map: CASE_PROGRESS },
  { title: "Hình thức khám nghiệm", map: AUTOPSY_FORM },
  { title: "Thời gian khám nghiệm", map: TIME_CATEGORY },
  { title: "Trạng thái thanh toán", map: PAYMENT_STATUS },
  { title: "Loại thông báo", map: NOTIFICATION_TYPE },
];

export default function Settings() {
  const { user, refreshProfile } = useAuth();
  const { mode, toggle } = useThemeMode();
  const { message } = App.useApp();
  const [profileForm] = Form.useForm();
  const [pwForm] = Form.useForm();
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (user)
      profileForm.setFieldsValue({
        name: user.name,
        phoneNumber: user.phoneNumber,
        rank: user.rank,
        position: user.position,
        gender: user.gender,
        dateOfBirth: user.dateOfBirth ? dayjs(user.dateOfBirth) : undefined,
      });
  }, [user, profileForm]);

  const saveProfile = async () => {
    const v = await profileForm.validateFields();
    setSavingProfile(true);
    try {
      await userApi.updateProfile({ ...v, name: v.name.trim(), dateOfBirth: v.dateOfBirth?.toISOString() });
      await refreshProfile();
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

  return (
    <>
      <PageHeader title="Cài đặt" subtitle="Thông tin tài khoản quản trị, bảo mật và danh mục hệ thống" />

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={14}>
          <Card title="Thông tin cá nhân">
            <Flex align="center" gap={16} style={{ marginBottom: 20 }}>
              <UserAvatar name={user?.name} avatar={user?.avatar} size={56} />
              <div>
                <div style={{ fontWeight: 600, fontSize: 16 }}>{user?.name}</div>
                <Text type="secondary">{user?.email}</Text>
              </div>
            </Flex>
            <Form form={profileForm} layout="vertical" requiredMark="optional">
              <Row gutter={12}>
                <Col xs={24} sm={12}>
                  <Form.Item name="name" label="Họ tên" rules={[{ required: true, whitespace: true, message: "Nhập họ tên" }]}>
                    <Input />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item name="phoneNumber" label="Số điện thoại" rules={[{ pattern: /^[0-9+ ]{8,15}$/, message: "Số điện thoại không hợp lệ" }]}>
                    <Input />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item name="rank" label="Cấp bậc">
                    <Input />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item name="position" label="Chức vụ">
                    <Input />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item name="gender" label="Giới tính">
                    <Select allowClear options={[{ value: 1, label: "Nam" }, { value: 0, label: "Nữ" }]} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item name="dateOfBirth" label="Ngày sinh">
                    <DatePicker format="DD/MM/YYYY" style={{ width: "100%" }} />
                  </Form.Item>
                </Col>
              </Row>
              <Button type="primary" onClick={saveProfile} loading={savingProfile}>
                Lưu thông tin
              </Button>
            </Form>
          </Card>
        </Col>

        <Col xs={24} xl={10}>
          <Flex vertical gap={16}>
            <Card title="Đổi mật khẩu">
              {user?.provider === "google" ? (
                <Text type="secondary">Tài khoản đăng nhập bằng Google không dùng mật khẩu.</Text>
              ) : (
                <Form form={pwForm} layout="vertical" requiredMark={false}>
                  <Form.Item name="oldPassword" label="Mật khẩu hiện tại" rules={[{ required: true, message: "Nhập mật khẩu hiện tại" }]}>
                    <Input.Password autoComplete="current-password" />
                  </Form.Item>
                  <Form.Item
                    name="newPassword"
                    label="Mật khẩu mới"
                    rules={[
                      { required: true, message: "Nhập mật khẩu mới" },
                      { min: 8, message: "Tối thiểu 8 ký tự" },
                    ]}
                  >
                    <Input.Password autoComplete="new-password" />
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
                    <Input.Password autoComplete="new-password" />
                  </Form.Item>
                  <Button type="primary" onClick={changePassword} loading={savingPw}>
                    Đổi mật khẩu
                  </Button>
                </Form>
              )}
            </Card>

            <Card title="Giao diện & hệ thống">
              <Flex justify="space-between" align="center" style={{ marginBottom: 16 }}>
                <div>
                  <div>Giao diện tối</div>
                  <Text type="secondary" style={{ fontSize: 12 }}>Lưu trên trình duyệt này</Text>
                </div>
                <Switch checked={mode === "dark"} onChange={toggle} />
              </Flex>
              <Descriptions size="small" column={1} bordered>
                <Descriptions.Item label="Máy chủ API">
                  <Text copyable style={{ fontSize: 12 }}>{API_URL}</Text>
                </Descriptions.Item>
                <Descriptions.Item label="Phiên bản web">1.0.0</Descriptions.Item>
              </Descriptions>
            </Card>
          </Flex>
        </Col>

        <Col span={24}>
          <Card title="Danh mục hệ thống" extra={<Text type="secondary">Dùng chung với app mobile (chỉ xem)</Text>}>
            <Row gutter={[16, 20]}>
              {CATALOGS.map((c) => (
                <Col xs={24} md={12} xl={6} key={c.title}>
                  <Text strong>{c.title}</Text>
                  <Flex wrap gap={6} style={{ marginTop: 8 }}>
                    {Object.entries(c.map).map(([k, m]) => (
                      <Tag key={k} color={m.color} bordered={false}>
                        {m.label}
                      </Tag>
                    ))}
                  </Flex>
                </Col>
              ))}
            </Row>
          </Card>
        </Col>
      </Row>
    </>
  );
}
