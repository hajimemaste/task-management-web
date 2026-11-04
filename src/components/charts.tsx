import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Empty, theme } from "antd";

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

/** Cột ngang, sắp xếp sẵn — hợp với nhãn tiếng Việt dài */
export const HBarChart = ({
  data,
  unit = "",
  color = "#2a78d6",
  height,
}: {
  data: BarDatum[];
  unit?: string;
  color?: string;
  height?: number;
}) => {
  const t = useChartTokens();
  if (!data.length || data.every((d) => !d.value)) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu" />;
  const h = height ?? Math.max(160, data.length * 38 + 20);
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 32, bottom: 4, left: 4 }} barCategoryGap={8}>
        <CartesianGrid horizontal={false} stroke={t.grid} strokeDasharray="0" />
        <XAxis type="number" allowDecimals={false} tick={{ fill: t.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
        <YAxis
          type="category"
          dataKey="label"
          width={150}
          tick={{ fill: t.text, fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip cursor={{ fill: t.grid, opacity: 0.5 }} content={<TooltipBox unit={unit} />} />
        <Bar
          dataKey="value"
          radius={[0, 4, 4, 0]}
          maxBarSize={22}
          label={{ position: "right", fill: t.axis, fontSize: 12 }}
          stroke={t.surface}
          strokeWidth={2}
        >
          {data.map((d) => (
            <Cell key={d.label} fill={d.color || color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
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
  if (!data.length) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu" />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: -18 }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.28} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={t.grid} />
        <XAxis dataKey="label" tick={{ fill: t.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
        <YAxis allowDecimals={false} tick={{ fill: t.axis, fontSize: 12 }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ stroke: t.axis, strokeDasharray: "3 3" }} content={<TooltipBox unit={unit} />} />
        <Area
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={2}
          fill="url(#trendFill)"
          dot={{ r: 4, strokeWidth: 2, stroke: t.surface, fill: color }}
          activeDot={{ r: 6, strokeWidth: 2, stroke: t.surface }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
};
