import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Button, Card, Col, DatePicker, Empty, Flex, Input, Progress, Row, Segmented, Skeleton, Space, Table, Tag, Typography } from "antd";
import {
  BarChartOutlined,
  FileExcelOutlined,
  ClockCircleOutlined,
  FileDoneOutlined,
  FileTextOutlined,
  LeftOutlined,
  RightOutlined,
  SearchOutlined,
  TableOutlined,
  TeamOutlined,
  UserOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { FilterChips, MonthSwitcher, PageHeader, StatCard, UserAvatar, stackColumns, POPUP_FIT } from "@/components/common";
import { RankList, TrendChart } from "@/components/charts";
import ProfileDrawer from "@/components/ProfileDrawer";
import OfficerStats from "@/components/OfficerStats";
import CompletedWorkList from "@/components/CompletedWorkList";
import { useAuth } from "@/auth/AuthContext";
import ReportExportModal from "@/components/ReportExportModal";
import { useStatistics, type StatPeriod } from "@/hooks/useStatistics";
import { matches } from "@/utils/format";
import type { IStatistics, IUserStatistic } from "@/types";

const { Text } = Typography;

/** Chỉ số dùng cho biểu đồ (giống bộ chọn trên app: Hoàn thành / Tham mưu / Trễ) */
const METRICS = {
  hoso: { label: "Hồ sơ KNHT đã hoàn thành", unit: "hồ sơ", color: "#10B981", get: (r: IUserStatistic) => r.tongQuan.hoanThanhHoSo },
  thamgia: { label: "Tham gia vụ việc", unit: "vụ việc", color: "#0EA5E9", get: (r: IUserStatistic) => r.tongQuan.thamGiaVuViec },
  thammuu: { label: "Tham mưu", unit: "văn bản", color: "#6C3BEA", get: (r: IUserStatistic) => r.tongQuan.thamMuuVanBan },
  trehan: { label: "Chậm / không hoàn thành", unit: "nhiệm vụ", color: "#EF4444", get: (r: IUserStatistic) => r.tongQuan.treHan },
} as const;
type Metric = keyof typeof METRICS;
type Mode = StatPeriod["mode"];

const sum = (rows: IUserStatistic[], f: (r: IUserStatistic) => number) => rows.reduce((s, r) => s + f(r), 0);
const officersOf = (s: IStatistics) => s.result.filter((r) => !r.isMaster && r.role !== "dev");

/** Tổng cấp đơn vị tính theo từng văn bản/hồ sơ (riêng Tham gia vụ việc cộng theo lượt cán bộ) */
const UNIT_TOTALS: Partial<Record<Metric, (s: IStatistics) => number | undefined>> = {
  hoso: (s) => s.totalHs,
  thammuu: (s) => s.totalTask,
  trehan: (s) => s.totalTreHan,
};
const totalOf = (s: IStatistics, k: Metric) => UNIT_TOTALS[k]?.(s) ?? sum(officersOf(s), METRICS[k].get);

export default function Statistics() {
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const [reportOpen, setReportOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("month");
  const [month, setMonth] = useState(dayjs());
  const [year, setYear] = useState(dayjs().year());
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf("month"), dayjs()]);
  const [view, setView] = useState<"table" | "chart" | "officer">("chart");
  const [officerId, setOfficerId] = useState<string | null>(null);
  const [metric, setMetric] = useState<Metric>("hoso");
  const [keyword, setKeyword] = useState("");
  const [profileId, setProfileId] = useState<string | null>(null);

  const period: StatPeriod = useMemo(
    () => (mode === "month" ? { mode, month } : mode === "year" ? { mode, year } : { mode, from: range[0], to: range[1] }),
    [mode, month, year, range],
  );
  const { data, points, loading, error } = useStatistics(period);

  const periodText =
    mode === "month"
      ? `tháng ${month.format("M/YYYY")}`
      : mode === "year"
        ? `năm ${year}`
        : `từ ${range[0].format("DD/MM/YYYY")} đến ${range[1].format("DD/MM/YYYY")}`;

  const officers = useMemo(() => officersOf(data), [data]);
  const rows = useMemo(() => officers.filter((r) => matches(keyword, r.name)), [officers, keyword]);

  const def = METRICS[metric];
  const ranking = useMemo(
    () =>
      rows
        .map((r) => ({
          id: r.userId,
          label: r.name,
          value: def.get(r),
          avatar: <UserAvatar name={r.name} avatar={r.avatar} size={36} />,
          sub: r.userId === user?._id ? "Bạn" : undefined,
        }))
        .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "vi")),
    [rows, def, user],
  );
  const metricTotal = totalOf(data, metric);
  const officerSum = sum(officers, def.get);
  const active = officers.filter((r) => def.get(r) > 0).length;
  const trend = useMemo(
    () => points.map((p) => ({ label: p.label, value: totalOf(p.stats, metric) })),
    [points, metric],
  );

  const openProfile = (id: string) => (id === user?._id ? navigate("/settings") : setProfileId(id));
  /** Bấm vào cán bộ ở biểu đồ / bảng → mở thống kê riêng của cán bộ đó */
  const openOfficer = (id: string) => {
    setOfficerId(id);
    setView("officer");
  };
  const trendSub = mode === "month" ? "6 tháng gần nhất" : mode === "year" ? `Các tháng năm ${year}` : "Các tháng trong khoảng đã chọn";
  const lateUrl = (targetUserId?: string) => {
    const q = new URLSearchParams();
    if (targetUserId) q.set("userId", targetUserId);
    else if (!isAdmin && user?._id) q.set("userId", user._id);
    if (mode === "month") {
      q.set("mode", "month");
      q.set("month", String(month.month() + 1));
      q.set("year", String(month.year()));
    } else if (mode === "year") {
      q.set("mode", "year");
      q.set("year", String(year));
    } else {
      q.set("mode", "range");
      q.set("from", range[0].format("YYYY-MM-DD"));
      q.set("to", range[1].format("YYYY-MM-DD"));
    }
    return `/late-items?${q.toString()}`;
  };

  return (
    <>
      <PageHeader
        title="Thống kê"
        subtitle={`Kết quả công tác của cán bộ ${periodText}`}
        extra={
          isAdmin && (
            <Button type="primary" icon={<FileExcelOutlined />} onClick={() => setReportOpen(true)}>
              Xuất báo cáo Excel
            </Button>
          )
        }
      />

      {/* ----- Chọn kỳ thống kê ----- */}
      <Card styles={{ body: { padding: 16 } }} style={{ marginBottom: 16 }}>
        <div className="period-bar">
          <Segmented<Mode>
            value={mode}
            onChange={setMode}
            options={[
              { value: "month", label: "Theo tháng" },
              { value: "year", label: "Theo năm" },
              { value: "range", label: "Khoảng ngày" },
            ]}
          />
          {mode === "month" && <MonthSwitcher value={month} onChange={setMonth} />}
          {mode === "year" && (
            <Space.Compact>
              <Button icon={<LeftOutlined />} onClick={() => setYear((y) => y - 1)} />
              <DatePicker popupAlign={POPUP_FIT}
                picker="year"
                value={dayjs().year(year)}
                allowClear={false}
                format="[Năm] YYYY"
                onChange={(d) => d && setYear(d.year())}
                disabledDate={(d) => d.year() > dayjs().year()}
                style={{ width: 130 }}
              />
              <Button icon={<RightOutlined />} disabled={year >= dayjs().year()} onClick={() => setYear((y) => y + 1)} />
              {year !== dayjs().year() && <Button onClick={() => setYear(dayjs().year())}>Năm nay</Button>}
            </Space.Compact>
          )}
          {mode === "range" && (
            <DatePicker.RangePicker popupAlign={POPUP_FIT}
              value={range}
              allowClear={false}
              format="DD/MM/YYYY"
              placeholder={["Ngày bắt đầu", "Ngày kết thúc"]}
              onChange={(v) => v?.[0] && v?.[1] && setRange([v[0], v[1]])}
              disabledDate={(d, info) => d.isAfter(dayjs(), "day") || (!!info.from && Math.abs(d.diff(info.from, "month", true)) > 24)}
              presets={[
                { label: "7 ngày qua", value: [dayjs().subtract(6, "day"), dayjs()] },
                { label: "30 ngày qua", value: [dayjs().subtract(29, "day"), dayjs()] },
                { label: "Tháng này", value: [dayjs().startOf("month"), dayjs()] },
                { label: "Tháng trước", value: [dayjs().subtract(1, "month").startOf("month"), dayjs().subtract(1, "month").endOf("month")] },
                { label: "Quý này", value: [dayjs().month(Math.floor(dayjs().month() / 3) * 3).startOf("month"), dayjs()] },
                { label: "6 tháng qua", value: [dayjs().subtract(6, "month"), dayjs()] },
                { label: "Năm nay", value: [dayjs().startOf("year"), dayjs()] },
              ]}
              style={{ width: 280, maxWidth: "100%" }}
            />
          )}
          <span className="period-label">
            Đang xem: <b style={{ color: "var(--text)" }}>{periodText.charAt(0).toUpperCase() + periodText.slice(1)}</b>
          </span>
        </div>
      </Card>

      {error && <Alert type="error" showIcon message="Không tải được số liệu thống kê" style={{ marginBottom: 16 }} />}

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} lg={6}>
          <StatCard label="Hồ sơ KNHT đã hoàn thành" value={loading ? "…" : data.totalHs} icon={<FileDoneOutlined />} color="#10B981" />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard label="Văn bản tham mưu" value={loading ? "…" : data.totalTask} icon={<FileTextOutlined />} color="#6C3BEA" />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard
            label="Lượt tham gia vụ việc"
            value={loading ? "…" : sum(officers, (r) => r.tongQuan.thamGiaVuViec)}
            icon={<TeamOutlined />}
            color="#0EA5E9"
          />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard
            label="Chậm / không hoàn thành"
            value={loading ? "…" : (data.totalTreHan ?? sum(officers, (r) => r.tongQuan.treHan))}
            icon={<ClockCircleOutlined />}
            color="#EF4444"
            onClick={() => navigate(lateUrl())}
          />
        </Col>
      </Row>

      <Card
        className="stats-card"
        styles={{ body: { padding: view === "table" ? 0 : 20 } }}
        title={
          <Segmented
            value={view}
            onChange={(v) => {
              // Mở "Theo cán bộ" lần đầu: chọn sẵn cán bộ đứng đầu bảng xếp hạng
              if (v === "officer" && !officerId && ranking[0]) setOfficerId(ranking[0].id);
              setView(v as typeof view);
            }}
            options={[
              { value: "chart", label: "Biểu đồ", icon: <BarChartOutlined /> },
              { value: "table", label: "Bảng số liệu", icon: <TableOutlined /> },
              { value: "officer", label: "Theo cán bộ", icon: <UserOutlined /> },
            ]}
          />
        }
        extra={
          view !== "officer" && <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Tìm cán bộ…"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="stats-search"
            style={{ width: 200 }}
          />
        }
      >
        {view === "officer" ? (
          <OfficerStats
            officers={officers}
            points={points}
            metrics={METRICS}
            metric={metric}
            onMetricChange={setMetric}
            loading={loading}
            period={period}
            periodText={periodText}
            trendSub={trendSub}
            selectedId={officerId}
            onSelect={setOfficerId}
            onOpenProfile={openProfile}
            onOpenLate={(id) => navigate(lateUrl(id))}
            meId={user?._id}
          />
        ) : view === "chart" ? (
          <>
            <div style={{ marginBottom: 18 }}>
              <FilterChips<Metric>
                value={metric}
                onChange={setMetric}
                options={(Object.keys(METRICS) as Metric[]).map((k) => ({
                  value: k,
                  label: METRICS[k].label,
                  count: loading ? undefined : totalOf(data, k),
                  color: METRICS[k].color,
                }))}
              />
            </div>

            {loading ? (
              <Skeleton active paragraph={{ rows: 8 }} />
            ) : (
              <Row gutter={[24, 24]}>
                <Col xs={24} xl={14}>
                  <Flex justify="space-between" align="baseline" style={{ marginBottom: 8 }}>
                    <div>
                      <div className="chart-panel-title">Xếp hạng cán bộ</div>
                      <div className="chart-panel-sub">
                        {def.label} · {periodText}
                      </div>
                    </div>
                  </Flex>
                  <div style={{ maxHeight: 620, overflowY: "auto", marginInline: -12, paddingInline: 0 }}>
                    <RankList
                      data={ranking}
                      unit={def.unit}
                      color={def.color}
                      onSelect={(id) => (metric === "trehan" ? navigate(lateUrl(id)) : openOfficer(id))}
                    />
                  </div>
                </Col>
                <Col xs={24} xl={10}>
                  <div className="mini-stats">
                    <div className="mini-stat">
                      <div className="mini-stat-label">Tổng</div>
                      <div className="mini-stat-value" style={{ color: def.color }}>
                        {metricTotal.toLocaleString("vi-VN")}
                      </div>
                    </div>
                    <div className="mini-stat">
                      <div className="mini-stat-label">TB / cán bộ</div>
                      <div className="mini-stat-value">{officers.length ? (officerSum / officers.length).toFixed(1).replace(".", ",") : 0}</div>
                    </div>
                    <div className="mini-stat">
                      <div className="mini-stat-label">Cán bộ có số liệu</div>
                      <div className="mini-stat-value">
                        {active}
                        <Text type="secondary" style={{ fontSize: 13, fontWeight: 500 }}>
                          /{officers.length}
                        </Text>
                      </div>
                    </div>
                  </div>
                  <div className="chart-panel-title">Diễn biến theo tháng</div>
                  <div className="chart-panel-sub" style={{ marginBottom: 8 }}>
                    {trendSub}
                  </div>
                  {trend.length > 1 ? (
                    <TrendChart data={trend} unit={def.unit} color={def.color} height={260} />
                  ) : (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chọn khoảng dài hơn 1 tháng để xem diễn biến" />
                  )}
                </Col>
              </Row>
            )}
            <CompletedWorkList period={period} title="Danh sách nhiệm vụ đã hoàn thành — toàn đơn vị" />
          </>
        ) : (
          <Table<IUserStatistic> className="table-stack"
            rowKey="userId"
            loading={loading}
            dataSource={rows}
            pagination={{ pageSize: 15, hideOnSinglePage: true }}
            scroll={{ x: 860 }}
            onRow={(r) => ({ onClick: () => openOfficer(r.userId), style: { cursor: "pointer" } })}
            locale={{ emptyText: <Empty description="Chưa có dữ liệu" /> }}
            columns={stackColumns([
              {
                title: "Cán bộ",
                render: (_, r) => (
                  <Flex align="center" gap={10}>
                    <UserAvatar name={r.name} avatar={r.avatar} size={34} />
                    <div>
                      <div style={{ fontWeight: 500 }}>
                        {r.name}
                        {r.userId === user?._id && (
                          <Tag bordered={false} color="purple" style={{ marginInlineStart: 6 }}>
                            Bạn
                          </Tag>
                        )}
                      </div>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        Đã tham gia {r.tongQuan.thamGiaVuViec} vụ việc
                      </Text>
                    </div>
                  </Flex>
                ),
              },
              {
                title: "Hồ sơ KNHT đã hoàn thành",
                width: 190,
                sorter: (a, b) => a.tongQuan.hoanThanhHoSo - b.tongQuan.hoanThanhHoSo,
                defaultSortOrder: "descend",
                render: (_, r) => (
                  <Flex vertical gap={0}>
                    <span>
                      <b>{r.tongQuan.hoanThanhHoSo}</b> / {r.tongQuan.tongHoSo}
                    </span>
                    <Progress
                      percent={r.tongQuan.tongHoSo ? Math.round((r.tongQuan.hoanThanhHoSo / r.tongQuan.tongHoSo) * 100) : 0}
                      size="small"
                      showInfo={false}
                      strokeColor="#10B981"
                    />
                  </Flex>
                ),
              },
              {
                title: "Tham mưu, tổng hợp",
                width: 160,
                align: "right",
                sorter: (a, b) => a.tongQuan.thamMuuVanBan - b.tongQuan.thamMuuVanBan,
                render: (_, r) => r.tongQuan.thamMuuVanBan,
              },
              {
                title: "Giám định",
                width: 120,
                align: "right",
                sorter: (a, b) => (a.tongQuan.giamDinh || 0) - (b.tongQuan.giamDinh || 0),
                render: (_, r) => r.tongQuan.giamDinh || 0,
              },
              {
                title: "Chậm / không hoàn thành",
                width: 200,
                align: "right",
                sorter: (a, b) => a.tongQuan.treHan - b.tongQuan.treHan,
                render: (_, r) =>
                  r.tongQuan.treHan ? (
                    <Tag
                      color="error"
                      bordered={false}
                      className="meta-tag"
                      style={{ cursor: "pointer" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(lateUrl(r.userId));
                      }}
                    >
                      {r.tongQuan.treHan} ›
                    </Tag>
                  ) : (
                    0
                  ),
              },
            ])}
          />
        )}
      </Card>

      <ProfileDrawer userId={profileId} onClose={() => setProfileId(null)} />
      <ReportExportModal open={reportOpen} onClose={() => setReportOpen(false)} />
    </>
  );
}
