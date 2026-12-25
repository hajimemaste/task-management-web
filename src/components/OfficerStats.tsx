import { useMemo } from "react";
import { Button, Empty, Flex, Progress, Select, Skeleton, Typography } from "antd";
import { IdcardOutlined } from "@ant-design/icons";
import { FilterChips, UserAvatar } from "@/components/common";
import { TrendChart } from "@/components/charts";
import CompletedWorkList from "@/components/CompletedWorkList";
import type { MonthlyPoint, StatPeriod } from "@/hooks/useStatistics";
import type { IUserStatistic } from "@/types";

const { Text } = Typography;

export interface MetricDef {
  label: string;
  unit: string;
  color: string;
  get: (r: IUserStatistic) => number;
}

/**
 * Thống kê chi tiết của một cán bộ trong kỳ đang xem:
 * chỉ số so với trung bình đơn vị, thứ hạng, tỉ lệ hoàn thành hồ sơ và diễn biến theo tháng.
 */
export default function OfficerStats<M extends string>({
  officers,
  points,
  metrics,
  metric,
  onMetricChange,
  loading,
  period,
  periodText,
  trendSub,
  selectedId,
  onSelect,
  onOpenProfile,
  onOpenLate,
  meId,
}: {
  officers: IUserStatistic[];
  points: MonthlyPoint[];
  metrics: Record<M, MetricDef>;
  metric: M;
  onMetricChange: (m: M) => void;
  loading: boolean;
  period: StatPeriod;
  periodText: string;
  trendSub: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpenProfile: (id: string) => void;
  onOpenLate?: (id: string) => void;
  meId?: string;
}) {
  const keys = Object.keys(metrics) as M[];
  const sorted = useMemo(() => [...officers].sort((a, b) => a.name.localeCompare(b.name, "vi")), [officers]);
  const current = officers.find((o) => o.userId === selectedId) || null;

  /** Thứ hạng theo từng chỉ số (trễ hạn: càng ít càng tốt) */
  const ranks = useMemo(() => {
    const out = {} as Record<M, number>;
    if (!current) return out;
    keys.forEach((k) => {
      const f = metrics[k].get;
      const lowerBetter = k === ("trehan" as M);
      const v = f(current);
      out[k] = 1 + officers.filter((o) => (lowerBetter ? f(o) < v : f(o) > v)).length;
    });
    return out;
  }, [current, officers, metrics, keys]);

  const avg = (f: (r: IUserStatistic) => number) => (officers.length ? officers.reduce((s, o) => s + f(o), 0) / officers.length : 0);
  const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString("vi-VN") : n.toFixed(1).replace(".", ","));

  const def = metrics[metric];
  const trend = useMemo(
    () =>
      points.map((p) => {
        const r = p.stats.result.find((x) => x.userId === selectedId);
        return { label: p.label, value: r ? def.get(r) : 0 };
      }),
    [points, selectedId, def],
  );

  const options = sorted.map((o) => ({
    value: o.userId,
    label: o.name,
    search: o.name,
    node: (
      <Flex align="center" gap={8}>
        <UserAvatar name={o.name} avatar={o.avatar} size={22} />
        <span className="truncate">{o.name}</span>
        {o.userId === meId && <Text type="secondary">(Bạn)</Text>}
      </Flex>
    ),
  }));

  if (loading) return <Skeleton active paragraph={{ rows: 8 }} />;
  if (!officers.length) return <Empty description="Chưa có cán bộ trong kỳ này" />;

  const done = current?.tongQuan.hoanThanhHoSo ?? 0;
  const total = current?.tongQuan.tongHoSo ?? 0;
  const pct = total ? Math.round((done / total) * 100) : 0;

  return (
    <div className="os-wrap">
      <Flex gap={10} wrap align="center" className="os-picker">
        <Select
          showSearch
          value={selectedId ?? undefined}
          placeholder="Chọn cán bộ để xem thống kê"
          onChange={onSelect}
          options={options}
          optionRender={(o) => o.data.node}
          optionFilterProp="search"
          className="os-select"
          size="large"
        />
        {current && (
          <Button icon={<IdcardOutlined />} size="large" onClick={() => onOpenProfile(current.userId)}>
            Xem hồ sơ
          </Button>
        )}
      </Flex>

      {!current ? (
        <Empty description="Chọn một cán bộ ở ô phía trên, hoặc bấm vào tên cán bộ trong Biểu đồ / Bảng số liệu" />
      ) : (
        <>
          <div className="os-head">
            <UserAvatar name={current.name} avatar={current.avatar} size={56} />
            <div style={{ minWidth: 0 }}>
              <div className="os-name">
                {current.name}
                {current.userId === meId && <span className="os-me">Bạn</span>}
              </div>
              <div className="os-sub">Kết quả công tác {periodText}</div>
            </div>
          </div>

          <div className="pd-stats os-metrics">
            {keys.map((k) => {
              const m = metrics[k];
              const v = m.get(current);
              const a = avg(m.get);
              const isLate = k === "trehan" && !!onOpenLate;
              return (
                <button
                  type="button"
                  key={k}
                  className={`pd-stat os-metric${k === metric ? " active" : ""}`}
                  style={{ ["--c" as string]: m.color }}
                  onClick={() => (isLate ? onOpenLate(current.userId) : onMetricChange(k))}
                >
                  <div className="pd-stat-value">{v.toLocaleString("vi-VN")}</div>
                  <div className="pd-stat-label">
                    {m.label}
                    {isLate ? " ›" : ""}
                  </div>
                  <div className="os-metric-foot">
                    <span>TB đơn vị {fmt(a)}</span>
                    <span className="os-rank">
                      {isLate ? "Xem chi tiết ›" : `#${ranks[k]}/${officers.length}`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="os-panel">
            <Flex justify="space-between" align="baseline" gap={8} wrap>
              <div className="chart-panel-title">Tỉ lệ hoàn thành hồ sơ</div>
              <Text type="secondary" style={{ fontSize: 13 }}>
                <b style={{ color: "var(--text)" }}>{done}</b> / {total} hồ sơ
              </Text>
            </Flex>
            <Progress percent={pct} strokeColor="#10B981" style={{ marginTop: 6, marginBottom: 0 }} />
          </div>

          <div className="os-panel">
            <div className="chart-panel-title">Diễn biến theo tháng</div>
            <div className="chart-panel-sub" style={{ marginBottom: 12 }}>
              {trendSub}
            </div>
            <div style={{ marginBottom: 12 }}>
              <FilterChips<M>
                value={metric}
                onChange={onMetricChange}
                options={keys.map((k) => ({ value: k, label: metrics[k].label, color: metrics[k].color }))}
              />
            </div>
            {trend.length > 1 ? (
              <TrendChart data={trend} unit={def.unit} color={def.color} height={240} />
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chọn khoảng dài hơn 1 tháng để xem diễn biến" />
            )}
          </div>

          <CompletedWorkList
            userId={current.userId}
            period={period}
            title={`Nhiệm vụ đã hoàn thành — ${current.name}`}
          />
        </>
      )}
    </div>
  );
}
