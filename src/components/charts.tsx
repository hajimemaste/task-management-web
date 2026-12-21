import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useId, type ReactNode } from "react";
import { LITE_MOTION } from "@/components/common";
import { Empty, theme, Tooltip as AntTooltip } from "antd";

/**
 * Biểu đồ dùng chung: 1 chuỗi dữ liệu → 1 màu (theo độ lớn), lưới mờ,
 * đầu cột bo 4px, có tooltip khi rê chuột.
 */
const useChartTokens = () => {
  const { token } = theme.useToken();
  return {
    grid: token.colorBorderSecondary,
    axis: token.colorTextTertiary,
    text: token.colorText,
    surface: token.colorBgContainer,
    elevated: token.colorBgElevated,
    border: token.colorBorder,
  };
};

const TooltipBox = ({
  active,
  payload,
  label,
  unit,
}: {
  active?: boolean;
  payload?: { value: number; payload: { label?: string } }[];
  label?: string;
  unit: string;
}) => {
  const { token } = theme.useToken();
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: token.colorBgElevated,
        border: `1px solid ${token.colorBorderSecondary}`,
        borderRadius: 8,
        padding: "8px 12px",
        boxShadow: token.boxShadowSecondary,
        fontSize: 13,
      }}
    >
      <div style={{ color: token.colorTextSecondary, marginBottom: 2 }}>{payload[0].payload.label ?? label}</div>
      <div style={{ fontWeight: 600, color: token.colorText }}>
        {payload[0].value} {unit}
      </div>
    </div>
  );
};

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
}

/**
 * Danh sách thanh ngang (thay cho biểu đồ cột có trục):
 * tên + số trên cùng một dòng, thanh mảnh bên dưới, dài theo giá trị lớn nhất.
 * Hợp với nhãn tiếng Việt dài — không còn trục / lưới chen chúc. Rê chuột: số + % trên tổng.
 */
export const HBarChart = ({
  data,
  unit = "",
  color = "#2a78d6",
}: {
  data: BarDatum[];
  unit?: string;
  color?: string;
  /** Giữ để tương thích; danh sách tự cao theo số dòng */
  height?: number;
}) => {
  if (!data.length || data.every((d) => !d.value)) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu" />;
  const max = Math.max(...data.map((d) => d.value), 1);
  const total = data.reduce((sum, d) => sum + d.value, 0);
  return (
    <div className="bar-list" role="list">
      {data.map((d, i) => {
        const share = total ? Math.round((d.value / total) * 100) : 0;
        const width = d.value ? Math.max(2, (d.value / max) * 100) : 0;
        return (
          <AntTooltip
            key={d.label}
            placement="topLeft"
            title={`${d.label}: ${d.value.toLocaleString("vi-VN")} ${unit} · ${share}%`}
          >
            <div
              className={`bar-row${d.value ? "" : " is-zero"}`}
              role="listitem"
              tabIndex={0}
              aria-label={`${d.label}: ${d.value} ${unit}, ${share}%`}
            >
              <div className="bar-row-head">
                <span className="bar-row-label">{d.label}</span>
                <span className="bar-row-value">
                  {d.value.toLocaleString("vi-VN")}
                  {unit && <small> {unit}</small>}
                </span>
              </div>
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{ width: `${width}%`, background: d.color || color, animationDelay: `${i * 70}ms` }}
                />
              </div>
            </div>
          </AntTooltip>
        );
      })}
    </div>
  );
};

/** Diện tích theo thời gian (1 chuỗi) */
export const TrendChart = ({
  data,
  unit = "",
  color = "#2a78d6",
  height = 240,
}: {
  data: { label: string; value: number }[];
  unit?: string;
  color?: string;
  height?: number;
}) => {
  const t = useChartTokens();
  const gid = `trend-${useId().replace(/:/g, "")}`;
  if (!data.length) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu" />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: -18 }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.28} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={t.grid} />
        <XAxis dataKey="label" tick={{ fill: t.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
        <YAxis allowDecimals={false} tick={{ fill: t.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ stroke: t.axis, strokeDasharray: "3 3" }} content={<TooltipBox unit={unit} />} />
        <Area
          isAnimationActive={!LITE_MOTION}
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={2}
          fill={`url(#${gid})`}
          dot={{ r: 4, strokeWidth: 2, stroke: t.surface, fill: color }}
          activeDot={{ r: 6, strokeWidth: 2, stroke: t.surface }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
};

/** Biểu đồ cột đứng (Recharts BarChart) — tự co chiều ngang & cuộn khi nhiều cột */
export const ColumnBarChart = ({
  data,
  unit = "",
  color = "#6C3BEA",
  height = 280,
}: {
  data: { label: string; shortLabel?: string; value: number; color?: string }[];
  unit?: string;
  color?: string;
  height?: number;
}) => {
  const t = useChartTokens();
  if (!data.length || data.every((d) => !d.value)) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu" />;
  }
  const chartData = data.map((d) => ({
    ...d,
    axisLabel: d.shortLabel ?? (d.label.length > 16 ? `${d.label.slice(0, 15)}…` : d.label),
  }));
  const minW = Math.max(520, chartData.length * 56);
  return (
    <div style={{ width: "100%", overflowX: "auto", overflowY: "hidden" }}>
      <div style={{ minWidth: minW, width: "100%", height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 22, right: 14, bottom: 18, left: -16 }}>
            <CartesianGrid vertical={false} stroke={t.grid} />
            <XAxis
              dataKey="axisLabel"
              interval={0}
              angle={chartData.length > 8 ? -20 : 0}
              textAnchor={chartData.length > 8 ? "end" : "middle"}
              height={chartData.length > 8 ? 54 : 30}
              tick={{ fill: t.axis, fontSize: 11.5 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis allowDecimals={false} tick={{ fill: t.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip cursor={{ fill: "rgba(108, 59, 234, 0.06)" }} content={<TooltipBox unit={unit} />} />
            <Bar isAnimationActive={!LITE_MOTION} dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={42}>
              {chartData.map((d, idx) => (
                <Cell key={`${d.label}-${idx}`} fill={d.color || color} />
              ))}
              <LabelList
                dataKey="value"
                position="top"
                formatter={(v: unknown) => (Number(v) > 0 ? Number(v).toLocaleString("vi-VN") : "")}
                style={{ fill: t.text, fontSize: 11.5, fontWeight: 600 }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export interface RankDatum {
  id: string;
  label: string;
  value: number;
  sub?: string;
  avatar?: ReactNode;
}

/**
 * Bảng xếp hạng: hạng (top 3 có huy hiệu) · avatar · tên + thanh mảnh · số & tỉ lệ.
 * Thanh dài theo người cao nhất; rê chuột hiện số + % trên tổng.
 */
export const RankList = ({
  data,
  unit = "",
  color = "#6C3BEA",
  onSelect,
  limit,
}: {
  data: RankDatum[];
  unit?: string;
  color?: string;
  onSelect?: (id: string) => void;
  limit?: number;
}) => {
  if (!data.length || data.every((d) => !d.value)) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu trong kỳ này" />;
  const max = Math.max(...data.map((d) => d.value), 1);
  const total = data.reduce((s, d) => s + d.value, 0);
  const list = limit ? data.slice(0, limit) : data;
  let rank = 0;
  let prev = Number.NaN;
  return (
    <div className="rank-list" role="list" style={{ ["--rank" as string]: color }}>
      {list.map((d, i) => {
        if (d.value !== prev) rank = i + 1; // đồng hạng khi bằng điểm
        prev = d.value;
        const share = total ? Math.round((d.value / total) * 100) : 0;
        const width = d.value ? Math.max(3, (d.value / max) * 100) : 0;
        const medal = d.value && rank <= 3 ? ` medal-${rank}` : "";
        return (
          <AntTooltip key={d.id} placement="topLeft" title={`${d.label}: ${d.value.toLocaleString("vi-VN")} ${unit} · ${share}% tổng`}>
            <div
              className={`rank-row${d.value ? "" : " is-zero"}${onSelect ? " clickable" : ""}`}
              role="listitem"
              tabIndex={0}
              onClick={() => onSelect?.(d.id)}
              onKeyDown={(e) => e.key === "Enter" && onSelect?.(d.id)}
              style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}
            >
              <span className={`rank-badge${medal}`}>{d.value ? rank : "–"}</span>
              {d.avatar}
              <div className="rank-main">
                <div className="rank-head">
                  <span className="rank-name">{d.label}</span>
                  <span className="rank-value">
                    {d.value.toLocaleString("vi-VN")}
                    <small>{share}%</small>
                  </span>
                </div>
                <div className="rank-track">
                  <div className="rank-fill" style={{ width: `${width}%`, animationDelay: `${Math.min(i, 12) * 60}ms` }} />
                </div>
                {d.sub && <div className="rank-sub">{d.sub}</div>}
              </div>
            </div>
          </AntTooltip>
        );
      })}
    </div>
  );
};
