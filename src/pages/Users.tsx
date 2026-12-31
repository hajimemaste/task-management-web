import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Card,
  Col,
  Drawer,
  Dropdown,
  Empty,
  Flex,
  Input,
  Pagination,
  Row,
  Skeleton,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  CalendarOutlined,
  CheckOutlined,
  CloseOutlined,
  CrownOutlined,
  DeleteOutlined,
  DownloadOutlined,
  GiftOutlined,
  GoogleOutlined,
  IdcardOutlined,
  LockOutlined,
  LoginOutlined,
  MailOutlined,
  MoreOutlined,
  PhoneOutlined,
  SafetyOutlined,
  SearchOutlined,
  UnlockOutlined,
  UserOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { taskApi, userApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { FilterChips, MetaTag, PageHeader, StatCard, UserAvatar, stackColumns } from "@/components/common";
import { ACCOUNT_STATUS, GENDER, OPTIONS, TASK_STATUS } from "@/constants";
import { fmtDate, fmtDateTime, matches } from "@/utils/format";
import { DATE_FMT, xlDate, type ExcelColumn } from "@/utils/excel";
import ExportExcelModal, { type ExportValues } from "@/components/ExportExcelModal";
import type { AccountStatus, IUser } from "@/types";
import { useAuth } from "@/auth/AuthContext";

const { Text } = Typography;

const DevTag = () => (
  <Tooltip title="Tài khoản dev/test: dữ liệu tách riêng, không tính thống kê, không quản lý được">
    <Tag color="gold" bordered={false}>
      Dev / Test
    </Tag>
  </Tooltip>
);
type Tab = "all" | AccountStatus;
type Kind = "approve" | "reject" | "disable" | "enable" | "makeAdmin" | "makeUser";
type Act = { key: Kind; label: string; icon: React.ReactNode; danger?: boolean };

const RoleTag = ({ u }: { u: IUser }) =>
  u.role === "dev" ? (
    <DevTag />
  ) : u.role === "admin" ? (
    <Tag color="purple" bordered={false} icon={<CrownOutlined />}>
      Admin
    </Tag>
  ) : (
    <Tag bordered={false}>User</Tag>
  );
const STATUS_HEX: Record<AccountStatus, string> = { pending: "#F59E0B", approved: "#10B981", rejected: "#EF4444", disabled: "#6B7280" };

export default function Users() {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const { user: me, isMaster } = useAuth();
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
    mutationFn: ({ id, kind }: { id: string; kind: Kind }) =>
      kind === "makeAdmin" ? userApi.setRole(id, "admin") : kind === "makeUser" ? userApi.setRole(id, "user") : userApi[kind](id),
    onSuccess: (res) => {
      message.success((res as { message?: string })?.message || "Đã cập nhật");
      setSelected(null);
      refresh();
    },
    onError: (e) => message.error(getErrorMessage(e)),
  });

  const confirm = (u: IUser, kind: Kind) => {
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
      makeAdmin: {
        title: "Cấp quyền admin?",
        content: `${u.name} sẽ có toàn quyền quản trị: giao nhiệm vụ, duyệt hồ sơ, duyệt / khoá tài khoản cán bộ. Tài khoản admin không còn nằm trong danh sách cán bộ được giao việc.`,
        ok: "Cấp quyền admin",
        danger: false,
      },
      makeUser: {
        title: "Chuyển về quyền user?",
        content: `${u.name} sẽ mất quyền quản trị và trở lại là cán bộ thường. Có hiệu lực ngay.`,
        ok: "Chuyển về user",
        danger: true,
      },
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

  const actionsFor = (u: IUser): Act[] => {
    // Tài khoản dev/test chỉ để xem: backend cũng chặn mọi thao tác quản lý.
    // Tài khoản admin chỉ master quản lý được.
    if (u._id === me?._id || u.isMaster || u.role === "dev" || me?.role === "dev") return [];
    if (u.role === "admin" && !isMaster) return [];
    const list: Act[] = [];
    if (isMaster && u.status === "approved") {
      list.push(
        u.role === "admin"
          ? { key: "makeUser", label: "Chuyển về user", icon: <UserOutlined /> }
          : { key: "makeAdmin", label: "Cấp quyền admin", icon: <CrownOutlined /> },
      );
    }
    if (u.status === "pending") {
      list.push({ key: "approve", label: "Duyệt", icon: <CheckOutlined /> });
      list.push({ key: "reject", label: "Từ chối", icon: <CloseOutlined />, danger: true });
    }
    if (u.status === "approved") list.push({ key: "disable", label: "Khoá tài khoản", icon: <LockOutlined />, danger: true });
    if (u.status === "disabled") list.push({ key: "enable", label: "Mở khoá", icon: <UnlockOutlined /> });
    if (u.status !== "pending") list.push({ key: "reject", label: "Xoá tài khoản", icon: <DeleteOutlined />, danger: true });
    return list;
  };

  const [exportOpen, setExportOpen] = useState(false);
  const exportColumns: ExcelColumn<IUser>[] = [
    { key: "name", header: "Họ tên", width: 26, value: (u) => u.name },
    { key: "email", header: "Email", width: 30, value: (u) => u.email },
    { key: "phone", header: "Số điện thoại", width: 16, align: "center", value: (u) => u.phoneNumber },
    { key: "rank", header: "Cấp bậc", width: 16, value: (u) => u.rank },
    { key: "position", header: "Chức vụ", width: 22, value: (u) => u.position },
    { key: "status", header: "Trạng thái", width: 17, align: "center", value: (u) => ACCOUNT_STATUS[u.status]?.label },
    { key: "createdAt", header: "Ngày đăng ký", width: 14, align: "center", numFmt: DATE_FMT, value: (u) => xlDate(u.createdAt) },
  ];
  // Tài khoản dev/test không đưa vào báo cáo
  const loadExport = async (v: ExportValues) => {
    const statuses = (v.status as string[]) || [];
    return all
      .filter((u) => u.role !== "dev")
      .filter((u) => !statuses.length || statuses.includes(u.status))
      .filter((u) => matches(String(v.keyword || ""), u.name, u.email, u.phoneNumber, u.position, u.rank))
      .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  };

  return (
    <>
      <PageHeader
        title="Tài khoản"
        subtitle={isMaster ? "Duyệt đăng ký, phân quyền admin / user, khoá / mở khoá tài khoản" : "Duyệt đăng ký, khoá / mở khoá và xem hồ sơ cán bộ"}
        extra={<Button icon={<DownloadOutlined />} onClick={() => setExportOpen(true)}>Xuất Excel</Button>}
      />

      <Row gutter={[12, 12]} className="stat-row-compact" style={{ marginBottom: 16 }}>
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
          <FilterChips<Tab>
            value={tab}
            onChange={(v) => setParams(v === "all" ? {} : { status: String(v) })}
            options={[
              { value: "all", label: "Tất cả", count: counts.all || 0 },
              ...(["pending", "approved", "disabled"] as AccountStatus[]).map((s) => ({
                value: s as Tab,
                label: ACCOUNT_STATUS[s].label,
                count: counts[s] || 0,
                color: STATUS_HEX[s],
              })),
            ]}
          />
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Tìm tên, email, SĐT, cấp bậc…"
            className="stats-search"
            style={{ width: 280 }}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </Flex>

        <Table<IUser> className="table-stack"
          rowKey="_id"
          loading={accounts.isLoading}
          dataSource={rows}
          scroll={{ x: 900 }}
          pagination={{ pageSize: 12, showTotal: (t) => `${t} tài khoản`, hideOnSinglePage: true }}
          onRow={(u) => ({ onClick: () => setSelected(u), style: { cursor: "pointer" } })}
          locale={{ emptyText: <Empty description="Không có tài khoản" /> }}
          columns={stackColumns([
            {
              title: "Cán bộ",
              render: (_, u) => (
                <Flex align="center" gap={12}>
                  <UserAvatar name={u.name} avatar={u.avatar} size={38} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <span style={{ fontWeight: 500 }}>{u.name}</span>
                    <Text type="secondary" className="truncate" style={{ fontSize: 12, display: "block" }}>
                      {u.provider === "google" && <GoogleOutlined style={{ marginRight: 4 }} />}
                      {u.email}
                    </Text>
                  </div>
                </Flex>
              ),
            },
            { title: "Quyền", dataIndex: "role", width: 110, render: (_, u) => <RoleTag u={u} /> },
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
              width: 190,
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
          ])}
        />
      </Card>

      <UserDrawer
        user={selected}
        onClose={() => setSelected(null)}
        actions={selected ? actionsFor(selected) : []}
        onAction={(k) => selected && confirm(selected, k)}
      />

      <ExportExcelModal<IUser>
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        name="Tài khoản"
        templateModule="USERS"
        defaultTitle="Danh sách tài khoản cán bộ"
        fields={[
          { name: "status", label: "Trạng thái", type: "multi", options: OPTIONS.accountStatus },
          { name: "keyword", label: "Từ khoá", type: "text", placeholder: "Tên, email, SĐT, chức vụ…" },
        ]}
        initialValues={{ status: tab === "all" ? [] : [tab], keyword: keyword.trim() || undefined }}
        columns={exportColumns}
        load={loadExport}
        summary={(list) => [
          { label: "Tổng tài khoản", value: list.length },
          ...(["approved", "pending", "disabled"] as AccountStatus[]).map((k) => ({
            label: ACCOUNT_STATUS[k].label,
            value: list.filter((u) => u.status === k).length,
          })),
        ]}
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
  actions: Act[];
  onAction: (k: Kind) => void;
}) {
  const navigate = useNavigate();
  const id = user?._id;
  const enabled = !!id && user?.status === "approved";
  const summary = useQuery({ queryKey: ["users", "summary", id], queryFn: () => userApi.completedStats(id!), enabled });
  const tasks = useQuery({ queryKey: ["tasks", "byUser", id], queryFn: () => taskApi.filter({ userId: id! }), enabled });
  const [page, setPage] = useState(1);
  const PAGE = 6;
  const sorted = useMemo(
    () => [...(tasks.data || [])].sort((a, b) => dayjs(b.deadline).valueOf() - dayjs(a.deadline).valueOf()),
    [tasks.data],
  );

  return (
    <Drawer
      open={!!user}
      onClose={onClose}
      afterOpenChange={(o) => o && setPage(1)}
      width={560}
      title="Hồ sơ cán bộ"
      className="pd-drawer"
    >
      {user && (
        <>
          <div className="pd-hero">
            <UserAvatar name={user.name} avatar={user.avatar} size={72} />
            <div className="pd-hero-info">
              <div className="pd-name">{user.name}</div>
              <div className="pd-email">
                {user.provider === "google" && <GoogleOutlined style={{ marginRight: 4 }} />}
                {user.email}
              </div>
              <Flex gap={6} wrap justify="inherit" className="pd-tags">
                <MetaTag meta={ACCOUNT_STATUS[user.status]} />
                <RoleTag u={user} />
              </Flex>
            </div>
          </div>

          {actions.length > 0 && (
            <div className="pd-actions">
              {actions.map((a) => (
                <Button
                  key={a.key + a.label}
                  danger={a.danger}
                  icon={a.icon}
                  type={a.key === "approve" ? "primary" : "default"}
                  onClick={() => onAction(a.key)}
                >
                  {a.label}
                </Button>
              ))}
            </div>
          )}

          <div className="pd-section-title">Thông tin</div>
          <div className="pd-info">
            {[
              [<SafetyOutlined key="i" />, "Cấp bậc", user.rank],
              [<IdcardOutlined key="i" />, "Chức vụ", user.position],
              [<PhoneOutlined key="i" />, "Số điện thoại", user.phoneNumber],
              [<UserOutlined key="i" />, "Giới tính", user.gender !== undefined ? GENDER[user.gender] : undefined],
              [<GiftOutlined key="i" />, "Ngày sinh", user.dateOfBirth ? fmtDate(user.dateOfBirth) : undefined],
              [<LoginOutlined key="i" />, "Đăng nhập bằng", user.provider === "google" ? "Google" : "Email"],
              [<CalendarOutlined key="i" />, "Ngày đăng ký", user.createdAt ? fmtDateTime(user.createdAt) : undefined],
              [<MailOutlined key="i" />, "Xác thực email", user.isEmailVerified ? "Đã xác thực" : "Chưa xác thực"],
            ].map(([icon, label, v]) => (
              <div className="pd-info-item" key={label as string}>
                <span className="pd-info-icon">{icon}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="pd-info-label">{label}</div>
                  <div className={v ? "pd-info-value" : "pd-info-value empty"}>{v || "Chưa cập nhật"}</div>
                </div>
              </div>
            ))}
          </div>

          {enabled && (
            <>
              <div className="pd-section-title">Thành tích (toàn thời gian)</div>
              <div className="pd-stats">
                {[
                  { label: "Tham gia vụ việc", value: summary.data?.thamGiaVuViec, color: "#6C3BEA", late: false },
                  { label: "Hồ sơ KNHT đã hoàn thành", value: summary.data?.hoanThanhHoSo, color: "#10B981", late: false },
                  { label: "Tham mưu", value: summary.data?.thamMuuVanBan, color: "#0EA5E9", late: false },
                  { label: "Trễ hạn", value: summary.data?.treHan, color: "#EF4444", late: true },
                ].map(({ label, value, color, late }) => (
                  <div
                    className="pd-stat"
                    key={label}
                    role={late ? "button" : undefined}
                    tabIndex={late ? 0 : undefined}
                    onClick={
                      late && user
                        ? () => {
                            onClose();
                            navigate(`/late-items?userId=${encodeURIComponent(user._id)}&mode=all`);
                          }
                        : undefined
                    }
                    onKeyDown={
                      late && user
                        ? (e) => {
                            if (e.key === "Enter") {
                              onClose();
                              navigate(`/late-items?userId=${encodeURIComponent(user._id)}&mode=all`);
                            }
                          }
                        : undefined
                    }
                    style={{ ["--c" as string]: color, cursor: late ? "pointer" : undefined }}
                  >
                    <div className="pd-stat-value">{summary.isLoading ? "…" : (value ?? 0)}</div>
                    <div className="pd-stat-label">
                      {label}
                      {late ? " ›" : ""}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pd-section-title">
                Nhiệm vụ được giao <span className="pd-count">{tasks.data?.length ?? 0}</span>
              </div>
              {tasks.isLoading ? (
                <Skeleton active paragraph={{ rows: 4 }} title={false} />
              ) : !sorted.length ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có nhiệm vụ" />
              ) : (
                <>
                  <div className="pd-tasks">
                    {sorted.slice((page - 1) * PAGE, page * PAGE).map((t) => (
                      <div className="pd-task" key={t._id}>
                        <div className="pd-task-title">{t.title}</div>
                        <Flex justify="space-between" align="center" gap={8} wrap>
                          <span className="pd-task-date">
                            <CalendarOutlined /> Hạn {fmtDate(t.deadline)}
                          </span>
                          <MetaTag meta={TASK_STATUS[t.status as keyof typeof TASK_STATUS]} />
                        </Flex>
                      </div>
                    ))}
                  </div>
                  {sorted.length > PAGE && (
                    <Flex justify="center" style={{ marginTop: 12 }}>
                      <Pagination simple size="small" current={page} pageSize={PAGE} total={sorted.length} onChange={setPage} />
                    </Flex>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
    </Drawer>
  );
}
