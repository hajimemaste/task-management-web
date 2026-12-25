import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card, DatePicker, Empty, Flex, Segmented, Skeleton, Table, Tag, Typography } from "antd";
import { CalendarOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { statsApi } from "@/api";
import { POPUP_FIT, stackColumns } from "@/components/common";
import type { StatPeriod } from "@/hooks/useStatistics";
import { fmtDate } from "@/utils/format";
import type { CompletedWorkKind, ICompletedWorkItem } from "@/types";

const { Text } = Typography;

type KindFilter = "ALL" | CompletedWorkKind;

const KIND_META: Record<CompletedWorkKind, { label: string; color: string }> = {
  TM: { label: "Tham mưu", color: "purple" },
  CM: { label: "Chuyên môn", color: "cyan" },
  GD: { label: "Giám định", color: "gold" },
};

function ProgressTag({ diffDays }: { diffDays: number | null }) {
  if (diffDays === null) return <Tag color="default" bordered={false}>Đã hoàn thành</Tag>;
  if (diffDays === 0) return <Tag color="blue" bordered={false}>Đúng hạn</Tag>;
  if (diffDays < 0) return <Tag color="success" bordered={false}>Sớm {Math.abs(diffDays)} ngày</Tag>;
  return <Tag color="error" bordered={false}>Trễ {diffDays} ngày</Tag>;
}

/**
 * Danh sách công việc đã hoàn thành (Tham mưu, Chuyên môn, Giám định) hiển thị dưới biểu đồ Thống kê.
 * Chỉ gồm 5 cột gọn: Ngày · Nội dung · Hạn hoàn thành · Ngày hoàn thành · Tiến độ.
 */
export default function CompletedWorkList({
  userId,
  period,
  title = "Danh sách nhiệm vụ đã hoàn thành",
}: {
  userId?: string;
  period: StatPeriod;
  title?: string;
}) {
  const navigate = useNavigate();
  const [kind, setKind] = useState<KindFilter>("ALL");
  const [subRange, setSubRange] = useState<[Dayjs, Dayjs] | null>(null);

  const bounds = useMemo<[Dayjs, Dayjs]>(() => {
    if (period.mode === "month") {
      return [period.month.startOf("month"), period.month.endOf("month")];
    }
    if (period.mode === "year") {
      return [dayjs().year(period.year).startOf("year"), dayjs().year(period.year).endOf("year")];
    }
    return [period.from.startOf("day"), period.to.endOf("day")];
  }, [period]);

  const periodKey =
    period.mode === "month"
      ? `m:${period.month.format("YYYY-MM")}`
      : period.mode === "year"
        ? `y:${period.year}`
        : `r:${period.from.format("YYYY-MM-DD")}:${period.to.format("YYYY-MM-DD")}`;

  useEffect(() => {
    setSubRange(null);
  }, [periodKey]);

  const apiParams = useMemo(() => {
    if (period.mode === "month") {
      return { userId, mode: "month" as const, month: period.month.month() + 1, year: period.month.year() };
    }
    if (period.mode === "year") {
      return { userId, mode: "year" as const, year: period.year };
    }
    return {
      userId,
      mode: "range" as const,
      from: period.from.format("YYYY-MM-DD"),
      to: period.to.format("YYYY-MM-DD"),
    };
  }, [userId, period]);

  const q = useQuery({
    queryKey: ["completed-items", apiParams],
    queryFn: () => statsApi.completedItems(apiParams),
  });

  const inSubDate = useMemo(() => {
    if (!subRange) return q.data?.items || [];
    const [a, b] = subRange;
    const s = a.startOf("day");
    const e = b.endOf("day");
    return (q.data?.items || []).filter((i) => {
      const d = dayjs(i.date);
      return !d.isBefore(s) && !d.isAfter(e);
    });
  }, [q.data, subRange]);

  const all = inSubDate;
  const counts = useMemo(
    () => ({
      ALL: all.length,
      TM: all.filter((i) => i.kind === "TM").length,
      CM: all.filter((i) => i.kind === "CM").length,
      GD: all.filter((i) => i.kind === "GD").length,
    }),
    [all],
  );
  const rows = useMemo(
    () => (kind === "ALL" ? all : all.filter((i) => i.kind === kind)),
    [all, kind],
  );

  const openItem = (r: ICompletedWorkItem) => {
    if (r.kind === "CM" && r.caseMonth && r.caseYear) {
      navigate(`/professional?month=${r.caseMonth}&year=${r.caseYear}&view=${r._id}`);
    } else if (r.kind === "GD") {
      navigate(`/expertise?open=${r._id}`);
    } else {
      navigate(`/tasks?open=${r._id}`);
    }
  };

  return (
    <Card
      style={{ marginTop: 20 }}
      styles={{ body: { padding: 0 } }}
      title={
        <Flex wrap align="center" justify="space-between" gap={12}>
          <div>
            <div style={{ fontWeight: 600 }}>{title}</div>
            <Text type="secondary" style={{ fontSize: 12.5, fontWeight: 400 }}>
              Tham mưu · Chuyên môn · Giám định (đã hoàn thành)
            </Text>
          </div>
          <Flex wrap gap={8} align="center">
            <DatePicker.RangePicker
              key={periodKey}
              popupAlign={POPUP_FIT}
              size="small"
              allowClear
              format="DD/MM/YYYY"
              placeholder={["Lọc lịch từ", "Đến ngày"]}
              suffixIcon={<CalendarOutlined />}
              value={subRange}
              defaultPickerValue={bounds}
              disabledDate={(d) => d.isBefore(bounds[0], "day") || d.isAfter(bounds[1], "day")}
              onChange={(v) => setSubRange(v?.[0] && v?.[1] ? [v[0], v[1]] : null)}
            />
            <Segmented<KindFilter>
              size="small"
              value={kind}
              onChange={setKind}
              options={[
                { value: "ALL", label: `Tất cả (${counts.ALL})` },
                { value: "TM", label: `Tham mưu (${counts.TM})` },
                { value: "CM", label: `Chuyên môn (${counts.CM})` },
                { value: "GD", label: `Giám định (${counts.GD})` },
              ]}
            />
          </Flex>
        </Flex>
      }
    >
      {q.isLoading ? (
        <Skeleton active paragraph={{ rows: 4 }} style={{ padding: 20 }} />
      ) : (
        <Table<ICompletedWorkItem>
          className="table-stack"
          rowKey={(r) => `${r.kind}-${r._id}`}
          dataSource={rows}
          size="small"
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          onRow={(r) => ({ onClick: () => openItem(r), style: { cursor: "pointer" } })}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có nhiệm vụ hoàn thành trong kỳ" /> }}
          columns={stackColumns([
            {
              title: "Ngày",
              width: 112,
              render: (_, r) => <Text type="secondary">{fmtDate(r.date)}</Text>,
            },
            {
              title: "Nội dung",
              render: (_, r) => (
                <Flex align="flex-start" gap={8} wrap>
                  <Tag color={KIND_META[r.kind].color} bordered={false} style={{ margin: 0, flexShrink: 0 }}>
                    {KIND_META[r.kind].label}
                  </Tag>
                  <span style={{ fontWeight: 500 }}>{r.content}</span>
                </Flex>
              ),
            },
            {
              title: "Hạn hoàn thành",
              width: 130,
              render: (_, r) => (r.dueDate ? fmtDate(r.dueDate) : "—"),
            },
            {
              title: "Ngày hoàn thành",
              width: 136,
              render: (_, r) => (r.completedAt ? fmtDate(r.completedAt) : "—"),
            },
            {
              title: "Tiến độ",
              width: 136,
              align: "right",
              render: (_, r) => <ProgressTag diffDays={r.diffDays} />,
            },
          ])}
        />
      )}
    </Card>
  );
}
