import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Drawer,
  Dropdown,
  Empty,
  Flex,
  Input,
  Row,
  Segmented,
  Space,
  Table,
  Tag,
  Typography,
} from "antd";
import {
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  GoogleOutlined,
  LockOutlined,
  MailOutlined,
  MoreOutlined,
  SearchOutlined,
  UnlockOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { taskApi, userApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { MetaTag, PageHeader, StatCard, UserAvatar } from "@/components/common";
import { ACCOUNT_STATUS, GENDER, TASK_STATUS } from "@/constants";
import { fmtDate, fmtDateTime, matches } from "@/utils/format";
import { exportToExcel } from "@/utils/excel";
import type { AccountStatus, IUser } from "@/types";
import { useAuth } from "@/auth/AuthContext";

const { Text } = Typography;
type Tab = "all" | AccountStatus;

export default function Users() {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("status") as Tab) || "all";
  const [keyword, setKeyword] = useState("");
  const [selected, setSelected] = useState<IUser | null>(null);

  const accounts = useQuery({ queryKey: ["users", "accounts"], queryFn: userApi.allAccounts });
  const all = useMemo(() => accounts.data || [], [accounts.data]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: all.length };
    all.forEach((u) => (c[u.status] = (c[u.status] || 0) + 1));
    return c;
  }, [all]);

  const rows = useMemo(
    () =>
      all
        .filter((u) => tab === "all" || u.status === tab)
        .filter((u) => matches(keyword, u.name, u.email, u.phoneNumber, u.position, u.rank)),
    [all, tab, keyword],
  );

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["users"] });
    qc.invalidateQueries({ queryKey: ["statistics"] });
  };

  const action = useMutation({
    mutationFn: ({ id, kind }: { id: string; kind: "approve" | "reject" | "disable" | "enable" }) => userApi[kind](id),
    onSuccess: (res) => {
      message.success((res as { message?: string })?.message || "Đã cập nhật");
      setSelected(null);
      refresh();
    },
    onError: (e) => message.error(getErrorMessage(e)),
  });

  const confirm = (u: IUser, kind: "approve" | "reject" | "disable" | "enable") => {
    const text = {
      approve: { title: "Duyệt tài khoản?", content: `${u.name} sẽ đăng nhập được vào app và nhận email thông báo.`, ok: "Duyệt", danger: false },
      reject: {
        title: u.status === "pending" ? "Từ chối và xoá tài khoản?" : "Xoá vĩnh viễn tài khoản?",
        content: `Tài khoản ${u.email} sẽ bị xoá khỏi hệ thống và nhận email từ chối. Không thể hoàn tác.`,
        ok: u.status === "pending" ? "Từ chối" : "Xoá tài khoản",
        danger: true,
      },
      disable: { title: "Khoá tài khoản?", content: `${u.name} sẽ không thể đăng nhập cho tới khi được mở khoá.`, ok: "Khoá", danger: true },
      enable: { title: "Mở khoá tài khoản?", content: `${u.name} sẽ đăng nhập lại được.`, ok: "Mở khoá", danger: false },
    }[kind];
    modal.confirm({
      title: text.title,
      content: text.content,
      okText: text.ok,
      cancelText: "Huỷ",
      okButtonProps: { danger: text.danger },
      onOk: () => action.mutateAsync({ id: u._id, kind }).catch(() => {}),
    });
  };

  const actionsFor = (u: IUser) => {
    if (u._id === me?._id || u.role === "admin") return [];
    const list: { key: "approve" | "reject" | "disable" | "enable"; label: string; icon: React.ReactNode; danger?: boolean }[] = [];
    if (u.status === "pending") {
      list.push({ key: "approve", label: "Duyệt", icon: <CheckOutlined /> });
      list.push({ key: "reject", label: "Từ chối", icon: <CloseOutlined />, danger: true });
    }
    if (u.status === "approved") list.push({ key: "disable", label: "Khoá tài khoản", icon: <LockOutlined />, danger: true });
    if (u.status === "disabled") list.push({ key: "enable", label: "Mở khoá", icon: <UnlockOutlined /> });
    if (u.status !== "pending") list.push({ key: "reject", label: "Xoá tài khoản", icon: <DeleteOutlined />, danger: true });
    return list;
  };

  const exportExcel = () =>
    exportToExcel(
      `tai-khoan-${dayjs().format("YYYYMMDD")}.xlsx`,
      "Tài khoản",
      "DANH SÁCH TÀI KHOẢN",
      [
        { header: "STT", width: 6, value: (_, i) => i + 1 },
        { header: "Họ tên", width: 26, value: (u) => u.name },
        { header: "Email", width: 30, value: (u) => u.email },
        { header: "Số điện thoại", width: 16, value: (u) => u.phoneNumber },
        { header: "Cấp bậc", width: 16, value: (u) => u.rank },
        { header: "Chức vụ", width: 20, value: (u) => u.position },
        { header: "Trạng thái", width: 16, value: (u) => ACCOUNT_STATUS[u.status]?.label },
        { header: "Ngày đăng ký", width: 14, value: (u) => fmtDate(u.createdAt) },
      ],
      rows,
    );

  return (
    <>
      <PageHeader
        title="Tài khoản"
        subtitle="Duyệt đăng ký, khoá / mở khoá và xem hồ sơ cán bộ"
        extra={<Button onClick={exportExcel} disabled={!rows.length}>Xuất Excel</Button>}
      />

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        {(["pending", "approved", "disabled"] as AccountStatus[]).map((s) => (
          <Col xs={8} key={s}>
            <StatCard
              label={ACCOUNT_STATUS[s].label}
              value={counts[s] || 0}
              icon={s === "pending" ? <MailOutlined /> : s === "approved" ? <CheckOutlined /> : <LockOutlined />}
              color={s === "pending" ? "#F59E0B" : s === "approved" ? "#10B981" : "#64748B"}
              onClick={() => setParams({ status: s })}
            />
          </Col>
        ))}
      </Row>

      <Card styles={{ body: { padding: 0 } }}>
        <Flex justify="space-between" wrap gap={12} style={{ padding: 16 }}>
          <Segmented
            value={tab}
            onChange={(v) => setParams(v === "all" ? {} : { status: String(v) })}
            options={[
              { value: "all", label: `Tất cả (${counts.all || 0})` },
              ...(["pending", "approved", "disabled"] as AccountStatus[]).map((s) => ({
                value: s,
                label: `${ACCOUNT_STATUS[s].label} (${counts[s] || 0})`,
              })),
            ]}
          />
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Tìm tên, email, SĐT, cấp bậc…"
            style={{ width: 280 }}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </Flex>

        <Table<IUser>
          rowKey="_id"
          loading={accounts.isLoading}
          dataSource={rows}
          scroll={{ x: 900 }}
          pagination={{ pageSize: 12, showTotal: (t) => `${t} tài khoản`, hideOnSinglePage: true }}
          onRow={(u) => ({ onClick: () => setSelected(u), style: { cursor: "pointer" } })}
          locale={{ emptyText: <Empty description="Không có tài khoản" /> }}
          columns={[
            {
              title: "Cán bộ",
              render: (_, u) => (
                <Flex align="center" gap={12}>
                  <UserAvatar name={u.name} avatar={u.avatar} size={38} />
                  <div style={{ minWidth: 0 }}>
                    <Flex gap={6} align="center">
                      <span style={{ fontWeight: 500 }}>{u.name}</span>
                      {u.role === "admin" && <Tag color="purple" bordered={false}>Admin</Tag>}
                    </Flex>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {u.provider === "google" && <GoogleOutlined style={{ marginRight: 4 }} />}
                      {u.email}
                    </Text>
                  </div>
                </Flex>
              ),
            },
            { title: "Cấp bậc", dataIndex: "rank", width: 130, render: (v) => v || <Text type="secondary">—</Text> },
            { title: "Chức vụ", dataIndex: "position", width: 160, render: (v) => v || <Text type="secondary">—</Text> },
            { title: "SĐT", dataIndex: "phoneNumber", width: 130, render: (v) => v || <Text type="secondary">—</Text> },
            {
              title: "Trạng thái",
              dataIndex: "status",
              width: 140,
              render: (s: AccountStatus) => <MetaTag meta={ACCOUNT_STATUS[s]} />,
            },
            {
              title: "Đăng ký",
              dataIndex: "createdAt",
              width: 120,
              sorter: (a, b) => dayjs(a.createdAt).valueOf() - dayjs(b.createdAt).valueOf(),
              render: fmtDate,
            },
            {
              title: "",
              width: 150,
              align: "right",
              render: (_, u) => {
                const acts = actionsFor(u);
                if (!acts.length) return null;
                const [first, ...more] = acts;
                return (
                  <Space onClick={(e) => e.stopPropagation()}>
                    <Button
                      size="small"
                      type={first.key === "approve" ? "primary" : "default"}
                      danger={first.danger}
                      icon={first.icon}
                      onClick={() => confirm(u, first.key)}
                    >
                      {first.label}
                    </Button>
                    {more.length > 0 && (
                      <Dropdown
                        trigger={["click"]}
                        menu={{
                          items: more.map((a) => ({ key: a.key, label: a.label, icon: a.icon, danger: a.danger })),
                          onClick: ({ key }) => confirm(u, key as never),
                        }}
                      >
                        <Button size="small" type="text" icon={<MoreOutlined />} />
                      </Dropdown>
                    )}
                  </Space>
                );
              },
            },
          ]}
        />
      </Card>

      <UserDrawer
        user={selected}
        onClose={() => setSelected(null)}
        actions={selected ? actionsFor(selected) : []}
        onAction={(k) => selected && confirm(selected, k)}
      />
    </>
  );
}

function UserDrawer({
  user,
  onClose,
  actions,
  onAction,
}: {
  user: IUser | null;
  onClose: () => void;
  actions: { key: "approve" | "reject" | "disable" | "enable"; label: string; icon: React.ReactNode; danger?: boolean }[];
  onAction: (k: "approve" | "reject" | "disable" | "enable") => void;
}) {
  const id = user?._id;
  const enabled = !!id && user?.status === "approved";
  const summary = useQuery({ queryKey: ["users", "summary", id], queryFn: () => userApi.completedStats(id!), enabled });
  const tasks = useQuery({ queryKey: ["tasks", "byUser", id], queryFn: () => taskApi.filter({ userId: id! }), enabled });

  return (
    <Drawer
      open={!!user}
      onClose={onClose}
      width={560}
      title="Hồ sơ cán bộ"
      extra={
        <Space>
          {actions.map((a) => (
            <Button key={a.key + a.label} danger={a.danger} icon={a.icon} type={a.key === "approve" ? "primary" : "default"} onClick={() => onAction(a.key)}>
              {a.label}
            </Button>
          ))}
        </Space>
      }
    >
      {user && (
        <>
          <Flex align="center" gap={16} style={{ marginBottom: 20 }}>
            <UserAvatar name={user.name} avatar={user.avatar} size={64} />
            <div>
              <Typography.Title level={4} style={{ margin: 0 }}>
                {user.name}
              </Typography.Title>
              <Text type="secondary">{user.email}</Text>
              <div style={{ marginTop: 6 }}>
                <MetaTag meta={ACCOUNT_STATUS[user.status]} />
                {user.role === "admin" && <Tag color="purple" bordered={false}>Admin</Tag>}
              </div>
            </div>
          </Flex>

          <Descriptions column={2} size="small" bordered>
            <Descriptions.Item label="Cấp bậc">{user.rank || "—"}</Descriptions.Item>
            <Descriptions.Item label="Chức vụ">{user.position || "—"}</Descriptions.Item>
            <Descriptions.Item label="SĐT">{user.phoneNumber || "—"}</Descriptions.Item>
            <Descriptions.Item label="Giới tính">{user.gender !== undefined ? GENDER[user.gender] || "—" : "—"}</Descriptions.Item>
            <Descriptions.Item label="Ngày sinh">{fmtDate(user.dateOfBirth)}</Descriptions.Item>
            <Descriptions.Item label="Đăng nhập">{user.provider === "google" ? "Google" : "Email"}</Descriptions.Item>
            <Descriptions.Item label="Đăng ký">{fmtDateTime(user.createdAt)}</Descriptions.Item>
            <Descriptions.Item label="Xác thực email">{user.isEmailVerified ? "Đã xác thực" : "Chưa"}</Descriptions.Item>
          </Descriptions>

          {enabled && (
            <>
              <Typography.Title level={5} style={{ marginTop: 24 }}>
                Thành tích (toàn thời gian)
              </Typography.Title>
              <Row gutter={[12, 12]}>
                {[
                  ["Tham gia vụ việc", summary.data?.thamGiaVuViec],
                  ["Hồ sơ hoàn thành", summary.data?.hoanThanhHoSo],
                  ["Nhiệm vụ hoàn thành", summary.data?.thamMuuVanBan],
                  ["Trễ hạn", summary.data?.treHan],
                ].map(([label, v]) => (
                  <Col span={12} key={label as string}>
                    <Card size="small" loading={summary.isLoading}>
                      <Text type="secondary" style={{ fontSize: 12 }}>{label}</Text>
                      <div className="stat-value" style={{ fontSize: 22 }}>{(v as number) ?? 0}</div>
                    </Card>
                  </Col>
                ))}
              </Row>

              <Typography.Title level={5} style={{ marginTop: 24 }}>
                Nhiệm vụ được giao ({tasks.data?.length ?? 0})
              </Typography.Title>
              <Table
                size="small"
                rowKey="_id"
                loading={tasks.isLoading}
                dataSource={[...(tasks.data || [])].sort((a, b) => dayjs(b.deadline).valueOf() - dayjs(a.deadline).valueOf())}
                pagination={{ pageSize: 6, hideOnSinglePage: true, size: "small" }}
                columns={[
                  { title: "Nhiệm vụ", dataIndex: "title", ellipsis: true },
                  { title: "Hạn", dataIndex: "deadline", width: 100, render: fmtDate },
                  { title: "Trạng thái", dataIndex: "status", width: 130, render: (s) => <MetaTag meta={TASK_STATUS[s as keyof typeof TASK_STATUS]} /> },
                ]}
              />
            </>
          )}
        </>
      )}
    </Drawer>
  );
}
