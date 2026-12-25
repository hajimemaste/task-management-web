import { useMemo, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Card, Col, Empty, Flex, List, Row, Segmented, Skeleton, Tag, Typography } from "antd";
import {
  BellOutlined,
  ExclamationCircleOutlined,
  ExperimentOutlined,
  FileDoneOutlined,
  FileSearchOutlined,
  HourglassOutlined,
  ProfileOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { autopsyApi, professionalApi, statsApi, taskApi, userApi } from "@/api";
import { MetaTag, MonthSwitcher, PageHeader, StatCard, UserAvatar } from "@/components/common";
import { HBarChart, TrendChart, RankList } from "@/components/charts";
import { HeroRingCard, SplitBarCard } from "@/components/highlights";
import { CASE_TYPE, DONE_PROGRESS, NOTIFICATION_TYPE, TASK_CATEGORY, TASK_STATUS, docsComplete } from "@/constants";
import { fmtDate, fmtMoney, refId, refName } from "@/utils/format";
import { notificationLink } from "@/utils/notification";
import { useAuth } from "@/auth/AuthContext";
import type { CaseType, IUserStatistic, TaskCategory, TaskStatus } from "@/types";

const { Text } = Typography;

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  // Admin / master xem tổng toàn đơn vị; cán bộ chỉ xem hồ sơ, vụ việc mình tham gia
  const mine = useCallback(
    <T extends { officers?: unknown[] }>(list: T[]) =>
      isAdmin || !user ? list : list.filter((i) => (i.officers || []).some((o) => refId(o as never) === user._id)),
    [isAdmin, user],
  );
  const [month, setMonth] = useState(dayjs());
  const [rankBy, setRankBy] = useState<"hoso" | "nhiemvu" | "trehan">("hoso");
  const m = month.month() + 1;
  const y = month.year();

  // 1 lần gọi API gộp → tách vào cache của từng phần (trang Chuyên môn, Pháp y, Nhiệm vụ… dùng lại, không gọi lại).
  // Các truy vấn bên dưới chỉ đọc cache; chỉ tự gọi API riêng khi API gộp lỗi.
  const qc = useQueryClient();
  const scope = isAdmin ? "admin" : "mine";
  const bundle = useQuery({
    queryKey: ["dashboard", "bundle", m, y, scope],
    queryFn: async () => {
      const b = await statsApi.dashboardBundle(m, y, scope);
      qc.setQueryData(["dashboard"], b.dashboard);
      qc.setQueryData(["statistics", m, y], b.statistics);
      qc.setQueryData(["tasks", scope, m, y], b.tasks);
      qc.setQueryData(["professional", "items", m, y], b.professional);
      qc.setQueryData(["autopsy", "items", m, y], b.autopsy);
      if (b.pendingUsers) qc.setQueryData(["users", "pending"], b.pendingUsers);
      return true;
    },
  });
  const fallback = bundle.isError;
  const waiting = bundle.isLoading;

  const dashboard = useQuery({ queryKey: ["dashboard"], queryFn: statsApi.dashboard, enabled: fallback });
  const stats = useQuery({ queryKey: ["statistics", m, y], queryFn: () => statsApi.full(m, y), enabled: fallback });
  // Backend trả số liệu theo quyền: admin = toàn hệ thống, cán bộ = nhiệm vụ của mình
  const tasks = useQuery({
    queryKey: ["tasks", scope, m, y],
    queryFn: () => (isAdmin ? taskApi.all(m, y) : taskApi.mine(m, y)),
    enabled: fallback,
  });
  const pros = useQuery({
    queryKey: ["professional", "items", m, y],
    queryFn: () => professionalApi.filter({ month: m, year: y }),
    enabled: fallback,
  });
  const autopsy = useQuery({
    queryKey: ["autopsy", "items", m, y],
    queryFn: () => autopsyApi.filter({ month: m, year: y }),
    enabled: fallback,
  });
  const pendingUsers = useQuery({
    queryKey: ["users", "pending"],
    queryFn: () => userApi.byStatus("pending"),
    enabled: isAdmin && fallback,
  });

  const d = dashboard.data;

  // ===== Phân tích dữ liệu tháng =====
  const allMonthTasks = useMemo(() => tasks.data || [], [tasks.data]);
  // Tham mưu, tổng hợp (task cũ không có module = TM) và Trợ lý giám định tách riêng
  const monthTasks = useMemo(() => allMonthTasks.filter((t) => t.module !== "GD"), [allMonthTasks]);
  const gdTasks = useMemo(() => allMonthTasks.filter((t) => t.module === "GD"), [allMonthTasks]);
  const gdByStatus = useMemo(
    () =>
      (Object.keys(TASK_STATUS) as TaskStatus[])
        .filter((s) => s !== "CANCELLED")
        .map((s) => ({ key: s, label: TASK_STATUS[s].label, value: gdTasks.filter((t) => t.status === s).length, color: TASK_STATUS[s].hex })),
    [gdTasks],
  );
  const gdOverdue = gdByStatus.find((s) => s.key === "OVERDUE")?.value || 0;
  /** Mở đúng tab (Tham mưu / Trợ lý giám định) và hiện luôn chi tiết nhiệm vụ */
  const openTask = (t: { _id: string; module?: string }) => navigate(`${t.module === "GD" ? "/expertise" : "/tasks"}?open=${t._id}`);
  const monthQs = `month=${m}&year=${y}`;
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

  const proItems = useMemo(() => mine(pros.data || []), [pros.data, mine]);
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

  const auItems = useMemo(() => mine(autopsy.data || []), [autopsy.data, mine]);
  const missingDocs = auItems.filter((i) => !docsComplete(i));
  const auAmount = auItems.reduce((s, i) => s + (i.paymentAmount || 0), 0);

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
    const rows = (stats.data?.result || []).filter((r) => !r.isMaster && r.role !== "dev");
    const key = (r: IUserStatistic) =>
      rankBy === "hoso" ? r.tongQuan.hoanThanhHoSo : rankBy === "nhiemvu" ? r.tongQuan.thamMuuVanBan : r.tongQuan.treHan;
    return [...rows].sort((a, b) => key(b) - key(a));
  }, [stats.data, rankBy]);

  const myStat = useMemo(() => (stats.data?.result || []).find((r) => r.userId === user?._id), [stats.data, user]);

  const loadingTop = (!dashboard.data && (waiting || dashboard.isLoading));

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

      {/* ===== Toàn hệ thống (cán bộ: số liệu của mình · admin/master: tổng đơn vị) ===== */}
      <Row gutter={[16, 16]}>
        {[
          { label: "Lượt KNHT", value: d?.stats.knhtTotal, icon: <FileSearchOutlined />, color: "#6C3BEA", to: "/professional",
            hint: isAdmin ? "Toàn đơn vị" : "Lượt có tên bạn" },
          { label: "Hồ sơ KNHT hoàn thành", value: d?.stats.knhtDone, icon: <FileDoneOutlined />, color: "#10B981", to: "/professional",
            hint: d?.stats.knhtTotal ? `${Math.round(((d.stats.knhtDone || 0) / d.stats.knhtTotal) * 100)}% số lượt` : undefined },
          { label: "Tham mưu, tổng hợp", value: d?.stats.tmTask, icon: <ProfileOutlined />, color: "#2A78D6", to: "/tasks",
            hint: `${d?.stats.tmCompleted || 0} đã hoàn thành` },
          { label: "Trợ lý giám định", value: d?.stats.gdTask, icon: <ExperimentOutlined />, color: "#0EA5A4", to: "/expertise",
            hint: `${d?.stats.gdCompleted || 0} đã hoàn thành` },
          { label: "Chờ phê duyệt", value: d?.pendingApprovalTasks.length, icon: <HourglassOutlined />, color: "#F59E0B", to: "/tasks?status=PENDING_APPROVAL" },
          {
            label: "Quá hạn",
            value: d?.stats.overdueTask,
            icon: <ExclamationCircleOutlined />,
            color: "#EF4444",
            to: isAdmin || !user?._id ? "/late-items?mode=all&tab=unfinished" : `/late-items?userId=${user._id}&mode=all&tab=unfinished`,
            hint: d?.todayTasks ? `${d.todayTasks} việc đến hạn hôm nay` : undefined,
          },
        ].map((s) => (
          <Col xs={12} md={8} xxl={4} key={s.label}>
            {loadingTop ? (
              <Card><Skeleton active paragraph={{ rows: 1 }} /></Card>
            ) : (
              <StatCard
                label={s.label}
                value={s.value ?? 0}
                icon={s.icon}
                color={s.color}
                hint={s.hint}
                onClick={() => navigate(s.to)}
              />
            )}
          </Col>
        ))}
      </Row>

      {/* ===== Theo tháng ===== */}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={12} xxl={8}>
          <SplitBarCard
            title={`Tham mưu, tổng hợp tháng ${m}`}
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
        <Col xs={24} lg={12} xxl={8}>
          <SplitBarCard
            title={`Trợ lý giám định tháng ${m}`}
            onOpen={() => navigate("/expertise")}
            items={gdByStatus.map((s) => ({ ...s, onClick: () => navigate(`/expertise?status=${s.key}`) }))}
            totals={[
              { value: gdTasks.filter((t) => t.status === "COMPLETED").length, label: "Hoàn thành" },
              { value: gdTasks.filter((t) => t.status !== "CANCELLED").length, label: "Tổng nhiệm vụ" },
            ]}
            warning={gdOverdue > 0 ? `Có ${gdOverdue} nhiệm vụ giám định quá hạn trong tháng.` : undefined}
          />
        </Col>
        <Col xs={24} xxl={8}>
          <HeroRingCard
            title={isAdmin ? `Chuyên môn tháng ${m}` : `Chuyên môn của tôi · tháng ${m}`}
            percent={proItems.length ? (proDone / proItems.length) * 100 : 0}
            center={`${proDone} hồ sơ`}
            caption={`trên tổng ${proItems.length}`}
            onOpen={() => navigate(`/professional?${monthQs}`)}
            tiles={[
              {
                value: `${proItems.length - proDone} hồ sơ`,
                label: "Đang thực hiện",
                onClick: () => navigate(`/professional?${monthQs}`),
              },
              {
                value: `${auItems.length} vụ · ${missingDocs.length} thiếu hồ sơ TT`,
                label: "Pháp y",
                onClick: () => navigate(`/autopsy?${monthQs}`),
              },
              {
                value: fmtMoney(auAmount),
                label: "Tiền khám nghiệm trong tháng",
                onClick: () => navigate(`/autopsy?${monthQs}`),
              },
            ]}
          />
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} xl={14}>
          <Card title="Nhiệm vụ tạo mới gần đây" extra={<Text type="secondary">theo ngày tạo</Text>}>
            {(!dashboard.data && (waiting || dashboard.isLoading)) ? <Skeleton active /> : <TrendChart data={trend} unit="nhiệm vụ" color="#2a78d6" />}
          </Card>
        </Col>
        <Col xs={24} xl={10}>
          <Card title={`Tham mưu, tổng hợp tháng ${m} theo trạng thái`}>
            {(!tasks.data && (waiting || tasks.isLoading)) ? <Skeleton active /> : <HBarChart data={byStatus} unit="nhiệm vụ" />}
          </Card>
        </Col>

        <Col xs={24} xl={12}>
          <Card title={`Tham mưu, tổng hợp tháng ${m} theo loại công tác`}>
            {(!tasks.data && (waiting || tasks.isLoading)) ? <Skeleton active /> : <HBarChart data={byCategory} unit="nhiệm vụ" color="#6250d6" />}
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title={`Chuyên môn tháng ${m} theo loại vụ`}>
            {(!pros.data && (waiting || pros.isLoading)) ? <Skeleton active /> : <HBarChart data={byCaseType} unit="hồ sơ" color="#1baf7a" />}
          </Card>
        </Col>

        <Col xs={24} xl={12}>
          <Card
            title={isAdmin ? "Cần phê duyệt" : "Đang chờ duyệt"}
            extra={<Typography.Link onClick={() => navigate("/tasks?status=PENDING_APPROVAL")}>Xem tất cả</Typography.Link>}
          >
            <List
              loading={(!dashboard.data && (waiting || dashboard.isLoading))}
              dataSource={(d?.pendingApprovalTasks || []).slice(0, 6)}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có nhiệm vụ chờ duyệt" /> }}
              renderItem={(t) => (
                <div className="list-item-hover" onClick={() => openTask(t)}>
                  <Flex justify="space-between" gap={12}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="truncate" style={{ fontWeight: 500 }}>{t.title}</div>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {t.assignments.map((a) => refName(a.userId)).join(", ")}
                      </Text>
                    </div>
                    <Text type="secondary" style={{ whiteSpace: "nowrap", fontSize: 12, flexShrink: 0 }}>Hạn {fmtDate(t.deadline)}</Text>
                  </Flex>
                </div>
              )}
            />
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title="Nhiệm vụ gấp" extra={<Typography.Link onClick={() => navigate("/tasks")}>Xem tất cả</Typography.Link>}>
            <List
              loading={(!dashboard.data && (waiting || dashboard.isLoading))}
              dataSource={d?.urgentTasks || []}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có nhiệm vụ gấp" /> }}
              renderItem={(t) => {
                const days = dayjs(t.deadline).startOf("day").diff(dayjs().startOf("day"), "day");
                return (
                  <div className="list-item-hover" onClick={() => openTask(t)}>
                    <Flex justify="space-between" gap={12} align="center">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="truncate" style={{ fontWeight: 500 }}>{t.title}</div>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {t.assignments.map((a) => refName(a.userId)).join(", ")}
                        </Text>
                      </div>
                      <Tag color={days < 0 ? "error" : days <= 1 ? "warning" : "default"} bordered={false} style={{ marginInlineEnd: 0, flexShrink: 0 }}>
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
          <Card title="Hồ sơ sắp / đã quá hạn nộp" extra={<Typography.Link onClick={() => navigate(`/professional?${monthQs}`)}>Mở hồ sơ</Typography.Link>}>
            <List
              loading={(!pros.data && (waiting || pros.isLoading))}
              dataSource={proDeadlines}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có hồ sơ đang chờ có hạn nộp" /> }}
              renderItem={(i) => {
                const days = dayjs(i.submissionDeadline).startOf("day").diff(dayjs().startOf("day"), "day");
                return (
                  <div className="list-item-hover" onClick={() => navigate(`/professional?${monthQs}&view=${i._id}`)}>
                    <Flex justify="space-between" gap={12} align="center">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="truncate" style={{ fontWeight: 500 }}>{i.content}</div>
                        <Flex gap={6} align="center" wrap style={{ marginTop: 4 }}>
                          <MetaTag meta={CASE_TYPE[i.caseType]} />
                          <Text type="secondary" style={{ fontSize: 12, whiteSpace: "nowrap" }}>Hạn {fmtDate(i.submissionDeadline)}</Text>
                        </Flex>
                      </div>
                      <Tag color={days < 0 ? "error" : days <= 3 ? "warning" : "default"} bordered={false} style={{ marginInlineEnd: 0, flexShrink: 0 }}>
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
          {/* Cán bộ chỉ xem kết quả của chính mình; bảng xếp hạng toàn đơn vị chỉ dành cho admin */}
          {isAdmin ? (
          <Card
            title={`Bảng thành tích cán bộ — tháng ${m}/${y}`}
            className="card-head-wrap"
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
            {(!stats.data && (waiting || stats.isLoading)) ? (
              <Skeleton active paragraph={{ rows: 5 }} style={{ padding: 20 }} />
            ) : (
              <div style={{ padding: "8px 8px 12px" }}>
                <RankList
                  limit={8}
                  unit={rankBy === "hoso" ? "hồ sơ" : rankBy === "nhiemvu" ? "văn bản" : "lượt"}
                  color={rankBy === "hoso" ? "#10B981" : rankBy === "nhiemvu" ? "#6C3BEA" : "#EF4444"}
                  onSelect={rankBy === "trehan" ? (id) => navigate(`/late-items?userId=${id}&mode=month&month=${m}&year=${y}`) : undefined}
                  data={ranking.map((r) => ({
                    id: r.userId,
                    label: r.name,
                    value: rankBy === "hoso" ? r.tongQuan.hoanThanhHoSo : rankBy === "nhiemvu" ? r.tongQuan.thamMuuVanBan : r.tongQuan.treHan,
                    avatar: <UserAvatar name={r.name} avatar={r.avatar} size={36} />,
                    sub: `${r.tongQuan.hoanThanhHoSo}/${r.tongQuan.tongHoSo} hồ sơ · ${r.tongQuan.thamMuuVanBan} tham mưu · ${r.tongQuan.treHan} trễ`,
                  }))}
                />
              </div>
            )}
          </Card>
          ) : (
            <Card title={`Kết quả của tôi — tháng ${m}/${y}`}>
              {(!stats.data && (waiting || stats.isLoading)) ? (
                <Skeleton active paragraph={{ rows: 3 }} />
              ) : (
                <Row gutter={[12, 12]}>
                  {[
                    { label: "Tham gia vụ việc", value: myStat?.tongQuan.thamGiaVuViec ?? 0, color: "#0EA5E9" },
                    {
                      label: "Hồ sơ KNHT đã hoàn thành",
                      value: `${myStat?.tongQuan.hoanThanhHoSo ?? 0}/${myStat?.tongQuan.tongHoSo ?? 0}`,
                      color: "#10B981",
                    },
                    { label: "Tham mưu, tổng hợp", value: myStat?.tongQuan.thamMuuVanBan ?? 0, color: "#6C3BEA" },
                    { label: "Trợ lý giám định", value: myStat?.tongQuan.giamDinh ?? 0, color: "#F59E0B" },
                    {
                      label: "Chậm / trễ hạn",
                      value: myStat?.tongQuan.treHan ?? 0,
                      color: "#EF4444",
                      to: user?._id ? `/late-items?userId=${user._id}&mode=month&month=${m}&year=${y}` : undefined,
                    },
                  ].map((t) => (
                    <Col xs={12} md={8} key={t.label}>
                      <div
                        role={t.to ? "button" : undefined}
                        tabIndex={t.to ? 0 : undefined}
                        onClick={() => t.to && navigate(t.to)}
                        onKeyDown={(e) => t.to && e.key === "Enter" && navigate(t.to)}
                        style={{
                          borderRadius: 12,
                          padding: "12px 14px",
                          background: "var(--bg)",
                          cursor: t.to ? "pointer" : undefined,
                        }}
                      >
                        <div style={{ fontSize: 22, fontWeight: 600, color: t.color }}>{t.value}</div>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {t.label}
                          {t.to ? " ›" : ""}
                        </Text>
                      </div>
                    </Col>
                  ))}
                </Row>
              )}
            </Card>
          )}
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
              loading={(!dashboard.data && (waiting || dashboard.isLoading))}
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
                    <div style={{ minWidth: 0, flex: 1 }}>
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
