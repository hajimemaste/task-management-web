import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Card, Col, DatePicker, Empty, Flex, Input, Row, Segmented, Skeleton, Space, Table, Tag, Typography } from "antd";
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  FileSearchOutlined,
  LeftOutlined,
  ProfileOutlined,
  RightOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { statsApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { FilterChips, MetaTag, POPUP_FIT, PageHeader, StatCard, UserAvatar, stackColumns } from "@/components/common";
import { CASE_PROGRESS, CASE_TYPE, TASK_CATEGORY, TASK_STATUS } from "@/constants";
import { fmtDate, matches, refName } from "@/utils/format";
import type { ILateCaseItem, ILateTaskItem, LateItemType } from "@/types";

const { Text } = Typography;

type StatusTab = "all" | LateItemType;
type KindFilter = "all" | "task" | "case";
type PeriodUiMode = "all" | "day" | "month" | "year" | "range";

interface UnifiedLateRow {
  key: string;
  kind: "task" | "case";
  title: string;
  sub: string;
  categoryLabel: string;
  categoryColor?: string;
  dueDate: string;
  completedAt?: string;
  lateType: LateItemType;
  lateDays: number;
  statusMeta: { label: string; color: string };
  people: { _id?: string; name?: string }[];
  onOpen: () => void;
}

const describePeriod = (mode?: string | null, month?: string | null, year?: string | null, from?: string | null, to?: string | null) => {
  if (mode === "month" && month && year) return `Tháng ${month}/${year}`;
  if (mode === "year" && year) return `Năm ${year}`;
  if (mode === "range" && from && to) return `Từ ${fmtDate(from)} đến ${fmtDate(to)}`;
  if (mode === "months" && from && to) return `Từ ${from} đến ${to}`;
  return "Toàn thời gian";
};

/**
 * Trang chi tiết các mục Chậm / Không hoàn thành (gồm Nhiệm vụ TM/GD và Hồ sơ KNHT).
 * Điều hướng từ Trang chủ, Thống kê hoặc Hồ sơ cán bộ.
 */
export default function LateItems() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();

  const userId = sp.get("userId") || undefined;
  const initMode = sp.get("mode") || "all";
  const initMonth = sp.get("month") ? Number(sp.get("month")) : undefined;
  const initYear = sp.get("year") ? Number(sp.get("year")) : undefined;
  const initFrom = sp.get("from") || undefined;
  const initTo = sp.get("to") || undefined;
  const initialTab = (sp.get("tab") as StatusTab) || "all";

  const [periodMode, setPeriodMode] = useState<PeriodUiMode>(() => {
    if (initMode === "month") return "month";
    if (initMode === "year") return "year";
    if (initMode === "range") return initFrom && initTo && initFrom === initTo ? "day" : "range";
    return "all";
  });
  const [day, setDay] = useState<Dayjs>(() => (initFrom ? dayjs(initFrom) : dayjs()));
  const [month, setMonth] = useState<Dayjs>(() =>
    initMonth && initYear ? dayjs().year(initYear).month(initMonth - 1).startOf("month") : dayjs(),
  );
  const [year, setYear] = useState<number>(() => initYear || dayjs().year());
  const [range, setRange] = useState<[Dayjs, Dayjs]>(() => [
    initFrom ? dayjs(initFrom) : dayjs().startOf("month"),
    initTo ? dayjs(initTo) : dayjs(),
  ]);

  const apiParams = useMemo(() => {
    if (periodMode === "day") {
      const d = day.format("YYYY-MM-DD");
      return { userId, mode: "range" as const, from: d, to: d };
    }
    if (periodMode === "month") {
      return { userId, mode: "month" as const, month: month.month() + 1, year: month.year() };
    }
    if (periodMode === "year") {
      return { userId, mode: "year" as const, year };
    }
    if (periodMode === "range") {
      return { userId, mode: "range" as const, from: range[0].format("YYYY-MM-DD"), to: range[1].format("YYYY-MM-DD") };
    }
    return { userId, mode: "all" as const };
  }, [userId, periodMode, day, month, year, range]);

  const [tab, setTab] = useState<StatusTab>(initialTab === "unfinished" || initialTab === "completed_late" ? initialTab : "all");
  const [kind, setKind] = useState<KindFilter>("all");
  const [keyword, setKeyword] = useState("");

  const query = useQuery({
    queryKey: ["late-items", apiParams],
    queryFn: () => statsApi.lateItems(apiParams),
  });

  const periodText = describePeriod(
    apiParams.mode,
    "month" in apiParams ? String(apiParams.month) : null,
    "year" in apiParams ? String(apiParams.year) : null,
    "from" in apiParams ? apiParams.from : null,
    "to" in apiParams ? apiParams.to : null,
  );
  const targetUser = query.data?.user;

  const allRows: UnifiedLateRow[] = useMemo(() => {
    const tasks: UnifiedLateRow[] = (query.data?.tasks || []).map((t: ILateTaskItem) => {
      const cat = TASK_CATEGORY[t.category];
      const modLabel = t.module === "GD" ? "Trợ lý giám định" : "Tham mưu, tổng hợp";
      return {
        key: `task-${t._id}`,
        kind: "task",
        title: t.title,
        sub: t.requestingUnit ? `${modLabel} · ${t.requestingUnit}` : modLabel,
        categoryLabel: cat?.label || t.category,
        categoryColor: "purple",
        dueDate: t.deadline,
        completedAt: t.completedAt,
        lateType: t.lateType,
        lateDays: t.lateDays,
        statusMeta: TASK_STATUS[t.status] || { label: t.status, color: "default" },
        people: (t.assignments || []).map((a) => ({ _id: a.userId?._id, name: refName(a.userId) })),
        onOpen: () => navigate(`${t.module === "GD" ? "/expertise" : "/tasks"}?open=${t._id}`),
      };
    });

    const cases: UnifiedLateRow[] = (query.data?.cases || []).map((c: ILateCaseItem) => {
      const ct = CASE_TYPE[c.caseType];
      return {
        key: `case-${c._id}`,
        kind: "case",
        title: c.content || "(Không có nội dung)",
        sub: `Hồ sơ KNHT · ${c.caseCode}${c.ward ? ` · ${c.ward}` : ""}`,
        categoryLabel: ct?.label || c.caseType,
        categoryColor: ct?.color || "blue",
        dueDate: c.submissionDeadline,
        completedAt: c.completedAt,
        lateType: c.lateType,
        lateDays: c.lateDays,
        statusMeta: CASE_PROGRESS[c.progress] || { label: c.progress, color: "default" },
        people: (c.officers || []).map((o) => ({ _id: o._id, name: o.name })),
        onOpen: () => navigate(`/professional?month=${c.caseMonth}&year=${c.caseYear}&view=${c._id}`),
      };
    });

    return [...tasks, ...cases].sort((a, b) => new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime());
  }, [query.data, navigate]);

  const byKind = useMemo(
    () => (kind === "all" ? allRows : allRows.filter((r) => r.kind === kind)),
    [allRows, kind],
  );
  const unfinishedCount = byKind.filter((r) => r.lateType === "unfinished").length;
  const completedLateCount = byKind.filter((r) => r.lateType === "completed_late").length;

  const rows = useMemo(
    () =>
      byKind
        .filter((r) => tab === "all" || r.lateType === tab)
        .filter((r) => matches(keyword, r.title, r.sub, r.categoryLabel, ...r.people.map((p) => p.name))),
    [byKind, tab, keyword],
  );

  const taskCount = allRows.filter((r) => r.kind === "task").length;
  const caseCount = allRows.filter((r) => r.kind === "case").length;

  return (
    <>
      <PageHeader
        title="Chậm / không hoàn thành"
        subtitle={
          targetUser
            ? `${targetUser.name}${targetUser.rank ? ` (${targetUser.rank})` : ""} · ${periodText}`
            : `Toàn đơn vị · ${periodText}`
        }
        extra={
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>
            Quay lại
          </Button>
        }
      />

      {targetUser && (
        <Card style={{ marginBottom: 16 }} styles={{ body: { padding: 14 } }}>
          <Flex align="center" gap={12}>
            <UserAvatar name={targetUser.name} avatar={targetUser.avatar} size={44} />
            <div>
              <div style={{ fontWeight: 600, fontSize: 15 }}>{targetUser.name}</div>
              <Text type="secondary" style={{ fontSize: 13 }}>
                {[targetUser.rank, targetUser.position, periodText].filter(Boolean).join(" · ")}
              </Text>
            </div>
          </Flex>
        </Card>
      )}

      {query.isError && (
        <Alert type="error" showIcon message={getErrorMessage(query.error, "Không tải được danh sách chậm / không hoàn thành")} style={{ marginBottom: 16 }} />
      )}

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={6}>
          <StatCard label="Tổng mục trễ / quá hạn" value={query.isLoading ? "…" : allRows.length} icon={<ClockCircleOutlined />} color="#EF4444" />
        </Col>
        <Col xs={12} md={6}>
          <StatCard
            label="Chưa hoàn thành (quá hạn)"
            value={query.isLoading ? "…" : allRows.filter((r) => r.lateType === "unfinished").length}
            icon={<ExclamationCircleOutlined />}
            color="#DC2626"
            onClick={() => setTab("unfinished")}
          />
        </Col>
        <Col xs={12} md={6}>
          <StatCard
            label="Hoàn thành trễ hạn"
            value={query.isLoading ? "…" : allRows.filter((r) => r.lateType === "completed_late").length}
            icon={<CheckCircleOutlined />}
            color="#F59E0B"
            onClick={() => setTab("completed_late")}
          />
        </Col>
        <Col xs={12} md={6}>
          <StatCard
            label="Nhiệm vụ / Hồ sơ KNHT"
            value={query.isLoading ? "…" : `${taskCount} / ${caseCount}`}
            icon={<ProfileOutlined />}
            color="#6C3BEA"
          />
        </Col>
      </Row>

      <Card styles={{ body: { padding: 16 } }} style={{ marginBottom: 16 }}>
        <div className="period-bar" style={{ marginBottom: 12, paddingBottom: 12, borderBottom: "1px solid var(--border-soft)" }}>
          <Segmented<PeriodUiMode>
            value={periodMode}
            onChange={setPeriodMode}
            options={[
              { value: "all", label: "Tất cả" },
              { value: "day", label: "Theo ngày" },
              { value: "month", label: "Theo tháng" },
              { value: "year", label: "Theo năm" },
              { value: "range", label: "Khoảng ngày" },
            ]}
          />
          {periodMode === "day" && (
            <Space.Compact>
              <Button icon={<LeftOutlined />} onClick={() => setDay((d) => d.subtract(1, "day"))} />
              <DatePicker
                popupAlign={POPUP_FIT}
                value={day}
                allowClear={false}
                format="DD/MM/YYYY"
                onChange={(d) => d && setDay(d)}
                style={{ width: 138 }}
              />
              <Button icon={<RightOutlined />} onClick={() => setDay((d) => d.add(1, "day"))} />
              {!day.isSame(dayjs(), "day") && <Button onClick={() => setDay(dayjs())}>Hôm nay</Button>}
            </Space.Compact>
          )}
          {periodMode === "month" && (
            <Space.Compact>
              <Button icon={<LeftOutlined />} onClick={() => setMonth((m) => m.subtract(1, "month"))} />
              <DatePicker
                popupAlign={POPUP_FIT}
                picker="month"
                value={month}
                allowClear={false}
                format="[Tháng] M/YYYY"
                onChange={(d) => d && setMonth(d)}
                style={{ width: 146 }}
              />
              <Button icon={<RightOutlined />} onClick={() => setMonth((m) => m.add(1, "month"))} />
              {!month.isSame(dayjs(), "month") && <Button onClick={() => setMonth(dayjs())}>Tháng này</Button>}
            </Space.Compact>
          )}
          {periodMode === "year" && (
            <Space.Compact>
              <Button icon={<LeftOutlined />} onClick={() => setYear((y) => y - 1)} />
              <DatePicker
                popupAlign={POPUP_FIT}
                picker="year"
                value={dayjs().year(year)}
                allowClear={false}
                format="[Năm] YYYY"
                onChange={(d) => d && setYear(d.year())}
                style={{ width: 124 }}
              />
              <Button icon={<RightOutlined />} onClick={() => setYear((y) => y + 1)} />
              {year !== dayjs().year() && <Button onClick={() => setYear(dayjs().year())}>Năm nay</Button>}
            </Space.Compact>
          )}
          {periodMode === "range" && (
            <DatePicker.RangePicker
              popupAlign={POPUP_FIT}
              value={range}
              allowClear={false}
              format="DD/MM/YYYY"
              onChange={(v) => v?.[0] && v?.[1] && setRange([v[0], v[1]])}
            />
          )}
          <span className="period-label">
            Kỳ: <b style={{ color: "var(--text)" }}>{periodText}</b>
          </span>
        </div>

        <Flex wrap gap={12} align="center" justify="space-between">
          <FilterChips<StatusTab>
            value={tab}
            onChange={setTab}
            options={[
              { value: "all", label: "Tất cả", count: byKind.length, color: "#6C3BEA" },
              { value: "unfinished", label: "Chưa hoàn thành / Quá hạn", count: unfinishedCount, color: "#EF4444" },
              { value: "completed_late", label: "Hoàn thành trễ", count: completedLateCount, color: "#F59E0B" },
            ]}
          />
          <Flex wrap gap={10} align="center">
            <Segmented<KindFilter>
              value={kind}
              onChange={setKind}
              options={[
                { value: "all", label: `Tất cả (${allRows.length})` },
                { value: "task", label: `Nhiệm vụ (${taskCount})`, icon: <ProfileOutlined /> },
                { value: "case", label: `KNHT (${caseCount})`, icon: <FileSearchOutlined /> },
              ]}
            />
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder="Tìm tiêu đề, cán bộ…"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              style={{ width: 220 }}
            />
          </Flex>
        </Flex>
      </Card>

      <Card styles={{ body: { padding: 0 } }}>
        {query.isLoading ? (
          <Skeleton active paragraph={{ rows: 6 }} style={{ padding: 20 }} />
        ) : (
          <Table<UnifiedLateRow>
            className="table-stack"
            rowKey="key"
            dataSource={rows}
            pagination={{ pageSize: 15, hideOnSinglePage: true }}
            onRow={(r) => ({ onClick: r.onOpen, style: { cursor: "pointer" } })}
            locale={{ emptyText: <Empty description="Không có mục chậm / không hoàn thành nào" /> }}
            columns={stackColumns([
              {
                title: "Nội dung / Nhiệm vụ",
                render: (_, r) => (
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>{r.title}</div>
                    <Flex wrap gap={6} align="center">
                      <Tag color={r.kind === "case" ? "cyan" : "geekblue"} bordered={false} style={{ marginInlineEnd: 0 }}>
                        {r.kind === "case" ? "Hồ sơ KNHT" : "Nhiệm vụ"}
                      </Tag>
                      <Tag color={r.categoryColor || "default"} bordered={false} style={{ marginInlineEnd: 0 }}>
                        {r.categoryLabel}
                      </Tag>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {r.sub}
                      </Text>
                    </Flex>
                  </div>
                ),
              },
              {
                title: "Cán bộ thực hiện",
                width: 210,
                render: (_, r) => (
                  <Text style={{ fontSize: 13 }}>
                    {r.people.map((p) => p.name).filter(Boolean).join(", ") || "—"}
                  </Text>
                ),
              },
              {
                title: "Hạn / Ngày xong",
                width: 170,
                render: (_, r) => (
                  <div style={{ fontSize: 13 }}>
                    <div>Hạn: {fmtDate(r.dueDate)}</div>
                    {r.completedAt && (
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        Xong: {fmtDate(r.completedAt)}
                      </Text>
                    )}
                  </div>
                ),
              },
              {
                title: "Trạng thái",
                width: 150,
                render: (_, r) => <MetaTag meta={r.statusMeta} />,
              },
              {
                title: "Mức độ trễ",
                width: 170,
                align: "right",
                sorter: (a, b) => a.lateDays - b.lateDays,
                defaultSortOrder: "descend",
                render: (_, r) => (
                  <Tag
                    color={r.lateType === "unfinished" ? "error" : "warning"}
                    bordered={false}
                    className="meta-tag"
                    style={{ marginInlineEnd: 0 }}
                  >
                    {r.lateType === "unfinished"
                      ? `Chưa xong · quá ${r.lateDays} ngày`
                      : `Xong trễ ${r.lateDays} ngày`}
                  </Tag>
                ),
              },
            ])}
          />
        )}
      </Card>
    </>
  );
}
