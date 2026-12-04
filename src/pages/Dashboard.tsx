import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Alert, Card, Col, Empty, Flex, List, Progress, Row, Segmented, Skeleton, Table, Tag, Typography } from "antd";
import {
  BellOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  HourglassOutlined,
  ProfileOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { autopsyApi, professionalApi, statsApi, taskApi, userApi } from "@/api";
import { MetaTag, MonthSwitcher, PageHeader, StatCard, UserAvatar } from "@/components/common";
import { HBarChart, TrendChart } from "@/components/charts";
import { HeroRingCard, SplitBarCard } from "@/components/highlights";
import { CASE_TYPE, DONE_PROGRESS, NOTIFICATION_TYPE, TASK_CATEGORY, TASK_STATUS } from "@/constants";
import { fmtDate, fmtMoney, refName } from "@/utils/format";
import { notificationLink } from "@/utils/notification";
import { useAuth } from "@/auth/AuthContext";
import type { CaseType, IUserStatistic, TaskCategory, TaskStatus } from "@/types";

const { Text } = Typography;

export default function Dashboard() {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [month, setMonth] = useState(dayjs());
  const [rankBy, setRankBy] = useState<"hoso" | "nhiemvu" | "trehan">("hoso");
  const m = month.month() + 1;
  const y = month.year();

  const dashboard = useQuery({ queryKey: ["dashboard"], queryFn: statsApi.dashboard });
  const stats = useQuery({ queryKey: ["statistics", m, y], queryFn: () => statsApi.full(m, y) });
  // Backend trả số liệu theo quyền: admin = toàn hệ thống, cán bộ = nhiệm vụ của mình
  const tasks = useQuery({
    queryKey: ["tasks", isAdmin ? "admin" : "mine", m, y],
    queryFn: () => (isAdmin ? taskApi.all(m, y) : taskApi.mine(m, y)),
  });
  const pros = useQuery({ queryKey: ["professional", "items", m, y], queryFn: () => professionalApi.filter({ month: m, year: y }) });
  const autopsy = useQuery({ queryKey: ["autopsy", "items", m, y], queryFn: () => autopsyApi.filter({ month: m, year: y }) });
  const pendingUsers = useQuery({
    queryKey: ["users", "pending"],
    queryFn: () => userApi.byStatus("pending"),
    enabled: isAdmin,
  });

  const d = dashboard.data;

  // ===== Phân tích dữ liệu tháng =====
  const monthTasks = useMemo(() => tasks.data || [], [tasks.data]);
  const byStatus = useMemo(
    () =>
      (Object.keys(TASK_STATUS) as TaskStatus[])
        .filter((s) => s !== "CANCELLED")
        .map((s) => ({
          label: TASK_STATUS[s].label,
          value: monthTasks.filter((t) => t.status === s).length,
          color: TASK_STATUS[s].hex,
        })),
    [monthTasks],
  );
  const byStatusKeyed = useMemo(
    () =>
      (Object.keys(TASK_STATUS) as TaskStatus[])
        .filter((s) => s !== "CANCELLED")
        .map((s) => ({
          key: s,
          label: TASK_STATUS[s].label,
          value: monthTasks.filter((t) => t.status === s).length,
          color: TASK_STATUS[s].hex,
        })),
    [monthTasks],
  );
  const overdueCount = byStatusKeyed.find((s) => s.key === "OVERDUE")?.value || 0;
  const byCategory = useMemo(
    () =>
      (Object.keys(TASK_CATEGORY) as TaskCategory[])
        .map((c) => ({ label: TASK_CATEGORY[c].label, value: monthTasks.filter((t) => t.category === c).length }))
        .sort((a, b) => b.value - a.value),
    [monthTasks],
  );

  const proItems = useMemo(() => pros.data || [], [pros.data]);
  const proDone = proItems.filter((i) => DONE_PROGRESS.includes(i.progress)).length;
  const byCaseType = useMemo(
    () =>
      (Object.keys(CASE_TYPE) as CaseType[])
        .map((c) => ({ label: CASE_TYPE[c].label, value: proItems.filter((i) => i.caseType === c).length }))
        .filter((x) => x.value > 0)
        .sort((a, b) => b.value - a.value),
    [proItems],
  );
  const proDeadlines = useMemo(
    () =>
      proItems
        .filter((i) => i.progress === "PENDING" && i.submissionDeadline)
        .sort((a, b) => dayjs(a.submissionDeadline).valueOf() - dayjs(b.submissionDeadline).valueOf())
        .slice(0, 6),
    [proItems],
  );

  const auItems = autopsy.data || [];
  const unpaid = auItems.filter((i) => i.paymentStatus !== "PAID");
  const unpaidAmount = unpaid.reduce((s, i) => s + (i.paymentAmount || 0), 0);

  // Biểu đồ nhiệm vụ tạo mới: backend nhóm theo "dd/mm" và sắp theo chuỗi → sắp lại theo ngày thật
  const trend = useMemo(() => {
    const now = dayjs();
    return (d?.chart || [])
      .map((c) => {
        const [dd, mm] = c._id.split("/").map(Number);
        let date = dayjs().year(now.year()).month(mm - 1).date(dd);
        if (date.isAfter(now, "day")) date = date.subtract(1, "year");
        return { date, label: c._id, value: c.count };
      })
      .sort((a, b) => a.date.valueOf() - b.date.valueOf())
      .slice(-14);
  }, [d?.chart]);

  const ranking = useMemo(() => {
    const rows = (stats.data?.result || []).filter((r) => r.role !== "admin");
    const key = (r: IUserStatistic) =>
      rankBy === "hoso" ? r.tongQuan.hoanThanhHoSo : rankBy === "nhiemvu" ? r.tongQuan.thamMuuVanBan : r.tongQuan.treHan;
    return [...rows].sort((a, b) => key(b) - key(a));
  }, [stats.data, rankBy]);

  const loadingTop = dashboard.isLoading;

  return (
    <>
      <PageHeader
        title={`Xin chào, ${d?.user.name || (isAdmin ? "Quản trị viên" : "")}`}
        subtitle={
          isAdmin
            ? `Hôm nay ${dayjs().format("dddd, DD/MM/YYYY")}`
            : `Hôm nay ${dayjs().format("DD/MM/YYYY")}, bạn có ${d?.todayTasks ?? 0} nhiệm vụ cần hoàn thành`
        }
        extra={<MonthSwitcher value={month} onChange={setMonth} />}
      />

      {isAdmin && (pendingUsers.data?.length || 0) > 0 && (
        <Alert
          type="warning"
          showIcon
          icon={<UserAddOutlined />}
          style={{ marginBottom: 16 }}
          message={`Có ${pendingUsers.data!.length} tài khoản đang chờ duyệt`}
          action={
            <Typography.Link onClick={() => navigate("/users?status=pending")}>Duyệt ngay</Typography.Link>
          }
        />
      )}

      {/* ===== Toàn hệ thống ===== */}
      <Row gutter={[16, 16]}>
        {[
          { label: isAdmin ? "Tổng nhiệm vụ" : "Nhiệm vụ của tôi", value: d?.stats.totalTask, icon: <ProfileOutlined />, color: "#1F5EFF", to: "/tasks" },
          { label: "Đã hoàn thành", value: d?.stats.completedTask, icon: <CheckCircleOutlined />, color: "#10B981", to: "/tasks?status=COMPLETED" },
          { label: "Chờ phê duyệt", value: d?.pendingApprovalTasks.length, icon: <HourglassOutlined />, color: "#F59E0B", to: "/tasks?status=PENDING_APPROVAL" },
          { label: "Quá hạn", value: d?.stats.overdueTask, icon: <ExclamationCircleOutlined />, color: "#EF4444", to: "/tasks?status=OVERDUE" },
        ].map((s) => (
          <Col xs={12} xl={6} key={s.label}>
            {loadingTop ? (
              <Card><Skeleton active paragraph={{ rows: 1 }} /></Card>
            ) : (
              <StatCard
                label={s.label}
                value={s.value ?? 0}
                icon={s.icon}
                color={s.color}
                hint={s.to === "/tasks" ? `${d?.todayTasks || 0} việc đến hạn hôm nay` : undefined}
                onClick={() => navigate(s.to)}
              />
            )}
          </Col>
        ))}
      </Row>

      {/* ===== Theo tháng ===== */}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={12}>
          <SplitBarCard
            title={`Tình trạng nhiệm vụ tháng ${m}`}
            onOpen={() => navigate("/tasks")}
            items={byStatusKeyed.map((s) => ({ ...s, onClick: () => navigate(`/tasks?status=${s.key}`) }))}
            totals={[
              { value: monthTasks.filter((t) => t.status === "COMPLETED").length, label: "Hoàn thành" },
              { value: monthTasks.filter((t) => t.status !== "CANCELLED").length, label: "Tổng nhiệm vụ" },
            ]}
            warning={
              overdueCount > 0
                ? `Có ${overdueCount} nhiệm vụ quá hạn trong tháng. Kiểm tra ngay để tránh chậm tiến độ.`
                : undefined
            }
          />
        </Col>
        <Col xs={24} lg={12}>
          <HeroRingCard
            title={`Chuyên môn tháng ${m}`}
            percent={proItems.length ? (proDone / proItems.length) * 100 : 0}
            center={`${proDone} hồ sơ`}
            caption={`trên tổng ${proItems.length}`}
            onOpen={() => navigate("/professional")}
            tiles={[
              {
                value: `${proItems.length - proDone} hồ sơ`,
                label: "Đang thực hiện",
                onClick: () => navigate("/professional"),
              },
              {
                value: `${auItems.length} vụ · ${unpaid.length} chưa TT`,
                label: "Pháp y",
                onClick: () => navigate("/autopsy"),
              },
              {
                value: fmtMoney(unpaidAmount),
                label: "Tiền khám nghiệm chưa thanh toán",
                onClick: () => navigate("/autopsy"),
              },
            ]}
          />
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} xl={14}>
          <Card title="Nhiệm vụ tạo mới gần đây" extra={<Text type="secondary">theo ngày tạo</Text>}>
            {dashboard.isLoading ? <Skeleton active /> : <TrendChart data={trend} unit="nhiệm vụ" color="#2a78d6" />}
          </Card>
        </Col>
        <Col xs={24} xl={10}>
          <Card title={`Nhiệm vụ tháng ${m} theo trạng thái`}>
            {tasks.isLoading ? <Skeleton active /> : <HBarChart data={byStatus} unit="nhiệm vụ" />}
          </Card>
        </Col>

        <Col xs={24} xl={12}>
          <Card title={`Nhiệm vụ tháng ${m} theo loại công tác`}>
            {tasks.isLoading ? <Skeleton active /> : <HBarChart data={byCategory} unit="nhiệm vụ" color="#6250d6" />}
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title={`Chuyên môn tháng ${m} theo loại vụ`}>
            {pros.isLoading ? <Skeleton active /> : <HBarChart data={byCaseType} unit="hồ sơ" color="#1baf7a" />}
          </Card>
        </Col>

        <Col xs={24} xl={12}>
          <Card
            title={isAdmin ? "Cần phê duyệt" : "Đang chờ duyệt"}
            extra={<Typography.Link onClick={() => navigate("/tasks?status=PENDING_APPROVAL")}>Xem tất cả</Typography.Link>}
          >
            <List
              loading={dashboard.isLoading}
              dataSource={(d?.pendingApprovalTasks || []).slice(0, 6)}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có nhiệm vụ chờ duyệt" /> }}
              renderItem={(t) => (
                <div className="list-item-hover" onClick={() => navigate(`/tasks?open=${t._id}`)}>
                  <Flex justify="space-between" gap={12}>
                    <div style={{ minWidth: 0 }}>
                      <div className="truncate" style={{ fontWeight: 500 }}>{t.title}</div>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {t.assignments.map((a) => refName(a.userId)).join(", ")}
                      </Text>
                    </div>
                    <Text type="secondary" style={{ whiteSpace: "nowrap", fontSize: 12 }}>Hạn {fmtDate(t.deadline)}</Text>
                  </Flex>
                </div>
              )}
            />
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title="Nhiệm vụ gấp" extra={<Typography.Link onClick={() => navigate("/tasks")}>Xem tất cả</Typography.Link>}>
            <List
              loading={dashboard.isLoading}
              dataSource={d?.urgentTasks || []}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có nhiệm vụ gấp" /> }}
              renderItem={(t) => {
                const days = dayjs(t.deadline).startOf("day").diff(dayjs().startOf("day"), "day");
                return (
                  <div className="list-item-hover" onClick={() => navigate(`/tasks?open=${t._id}`)}>
                    <Flex justify="space-between" gap={12} align="center">
                      <div style={{ minWidth: 0 }}>
                        <div className="truncate" style={{ fontWeight: 500 }}>{t.title}</div>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {t.assignments.map((a) => refName(a.userId)).join(", ")}
                        </Text>
                      </div>
                      <Tag color={days < 0 ? "error" : days <= 1 ? "warning" : "default"} bordered={false} style={{ marginInlineEnd: 0 }}>
                        {days < 0 ? `Trễ ${-days} ngày` : days === 0 ? "Hôm nay" : `Còn ${days} ngày`}
                      </Tag>
                    </Flex>
                  </div>
                );
              }}
            />
          </Card>
        </Col>

        <Col xs={24} xl={10}>
          <Card title="Hồ sơ sắp / đã quá hạn nộp" extra={<Typography.Link onClick={() => navigate("/professional")}>Mở hồ sơ</Typography.Link>}>
            <List
              loading={pros.isLoading}
              dataSource={proDeadlines}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có hồ sơ đang chờ có hạn nộp" /> }}
              renderItem={(i) => {
                const days = dayjs(i.submissionDeadline).startOf("day").diff(dayjs().startOf("day"), "day");
                return (
                  <div className="list-item-hover">
                    <Flex justify="space-between" gap={12} align="center">
                      <div style={{ minWidth: 0 }}>
                        <div className="truncate" style={{ fontWeight: 500 }}>{i.content}</div>
                        <Flex gap={6} align="center">
                          <MetaTag meta={CASE_TYPE[i.caseType]} />
                          <Text type="secondary" style={{ fontSize: 12 }}>Hạn {fmtDate(i.submissionDeadline)}</Text>
                        </Flex>
                      </div>
                      <Tag color={days < 0 ? "error" : days <= 3 ? "warning" : "default"} bordered={false}>
                        {days < 0 ? `Trễ ${-days} ngày` : days === 0 ? "Hôm nay" : `Còn ${days} ngày`}
                      </Tag>
                    </Flex>
                  </div>
                );
              }}
            />
          </Card>
        </Col>

        <Col xs={24} xl={14}>
          <Card
            title={`Bảng thành tích cán bộ — tháng ${m}/${y}`}
            extra={
              <Segmented
                size="small"
                value={rankBy}
                onChange={(v) => setRankBy(v as typeof rankBy)}
                options={[
                  { value: "hoso", label: "Hồ sơ" },
                  { value: "nhiemvu", label: "Tham mưu" },
                  { value: "trehan", label: "Trễ hạn" },
                ]}
              />
            }
            styles={{ body: { padding: 0 } }}
          >
            <Table
              size="middle"
              rowKey="userId"
              loading={stats.isLoading}
              dataSource={ranking}
              pagination={{ pageSize: 6, hideOnSinglePage: true, size: "small" }}
              columns={[
                {
                  title: "Cán bộ",
                  render: (_, r, i) => (
                    <Flex align="center" gap={10}>
                      <Text type="secondary" style={{ width: 18 }}>{i + 1}</Text>
                      <UserAvatar name={r.name} avatar={r.avatar} size={28} />
                      <span>{r.name}</span>
                    </Flex>
                  ),
                },
                {
                  title: "Hồ sơ hoàn thành",
                  width: 170,
                  render: (_, r) => (
                    <Flex vertical gap={0}>
                      <span>{r.tongQuan.hoanThanhHoSo} / {r.tongQuan.tongHoSo}</span>
                      <Progress
                        percent={r.tongQuan.tongHoSo ? Math.round((r.tongQuan.hoanThanhHoSo / r.tongQuan.tongHoSo) * 100) : 0}
                        size="small"
                        showInfo={false}
                      />
                    </Flex>
                  ),
                },
                { title: "Tham mưu", dataIndex: ["tongQuan", "thamMuuVanBan"], width: 110, align: "right" },
                {
                  title: "Trễ hạn",
                  width: 90,
                  align: "right",
                  render: (_, r) => (r.tongQuan.treHan ? <Tag color="error" bordered={false}>{r.tongQuan.treHan}</Tag> : 0),
                },
              ]}
            />
          </Card>
        </Col>
        <Col span={24}>
          <Card
            title={
              <span>
                <BellOutlined style={{ marginRight: 8 }} />
                Thông báo gần đây
              </span>
            }
            extra={<Typography.Link onClick={() => navigate("/notifications")}>Xem tất cả</Typography.Link>}
          >
            <List
              loading={dashboard.isLoading}
              dataSource={(d?.notifications || []).slice(0, 6)}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có thông báo" /> }}
              renderItem={(n) => (
                <div
                  className="list-item-hover"
                  onClick={() => {
                    const link = notificationLink(n);
                    if (link) navigate(link);
                  }}
                >
                  <Flex justify="space-between" gap={12} align="center">
                    <div style={{ minWidth: 0 }}>
                      <div className="truncate" style={{ fontWeight: n.isRead ? 400 : 600 }}>{n.title}</div>
                      <Text type="secondary" className="truncate" style={{ fontSize: 12, display: "block" }}>
                        {n.body}
                      </Text>
                    </div>
                    <Flex vertical align="flex-end" gap={2} style={{ flexShrink: 0 }}>
                      <MetaTag meta={NOTIFICATION_TYPE[n.type]} />
                      <Text type="secondary" style={{ fontSize: 12 }}>{dayjs(n.createdAt).fromNow()}</Text>
                    </Flex>
                  </Flex>
                </div>
              )}
            />
          </Card>
        </Col>
      </Row>
    </>
  );
}
