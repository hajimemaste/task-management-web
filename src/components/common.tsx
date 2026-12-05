import { useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar, Button, Card, DatePicker, Flex, Space, Tag, Tooltip, Typography } from "antd";
import { ArrowLeftOutlined, ArrowRightOutlined, LeftOutlined, RightOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { initials } from "@/utils/format";
import type { IFirebaseUpload, IUserRef } from "@/types";

const { Title, Text } = Typography;

export const PageHeader = ({
  title,
  subtitle,
  extra,
  onBack,
}: {
  title: string;
  subtitle?: ReactNode;
  extra?: ReactNode;
  /** Hiện nút ← bên trái tiêu đề */
  onBack?: () => void;
}) => (
  <Flex className="page-header" justify="space-between" align="flex-end" wrap gap={12}>
    <Flex align="center" gap={14} style={{ minWidth: 0 }}>
      {onBack && (
        <button type="button" className="icon-btn back-btn" aria-label="Quay lại" onClick={onBack}>
          <ArrowLeftOutlined />
        </button>
      )}
      <div style={{ minWidth: 0 }}>
        <Title level={2} className="page-title">
          {title}
        </Title>
        {subtitle && <Text type="secondary">{subtitle}</Text>}
      </div>
    </Flex>
    {extra && <Space wrap>{extra}</Space>}
  </Flex>
);

/** Số chạy từ 0 → giá trị khi xuất hiện / thay đổi (tắt nếu người dùng giảm chuyển động) */
/**
 * Thiết bị cảm ứng / màn nhỏ (điện thoại, iPad): tắt bớt hiệu ứng để cuộn mượt, đặc biệt trên iOS Safari.
 * Đọc một lần khi tải trang.
 */
export const LITE_MOTION =
  typeof window !== "undefined" &&
  !!window.matchMedia?.("(hover: none), (pointer: coarse), (max-width: 1199px), (prefers-reduced-motion: reduce)").matches;

export const CountUp = ({ value, duration = 900 }: { value: number; duration?: number }) => {
  const [shown, setShown] = useState(value);
  const from = useRef(0);

  useEffect(() => {
    // Màn cảm ứng: hiện số ngay, không chạy đếm từng khung hình (đỡ render lại liên tục khi tải trang)
    if (LITE_MOTION || !Number.isFinite(value)) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = performance.now();
    const begin = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(begin + (value - begin) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return <>{shown.toLocaleString("vi-VN")}</>;
};

/** Nút vuông có mũi tên ↗ ở góc thẻ */
export const ArrowButton = ({ onClick, light }: { onClick?: () => void; light?: boolean }) => (
  <button
    type="button"
    className={`arrow-btn${light ? " light" : ""}`}
    aria-label="Mở"
    onClick={(e) => {
      e.stopPropagation();
      onClick?.();
    }}
  >
    <ArrowRightOutlined />
  </button>
);

export const StatCard = ({
  label,
  value,
  icon,
  color,
  hint,
  onClick,
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  color: string;
  hint?: ReactNode;
  onClick?: () => void;
}) => (
  <Card
    className={`stat-card${onClick ? " clickable" : ""}`}
    onClick={onClick}
    styles={{ body: { padding: 20 } }}
  >
    <Flex align="center" justify="space-between" gap={10}>
      <Flex align="center" gap={12} className="stat-head" style={{ minWidth: 0 }}>
        <div className="stat-icon" style={{ color, background: `${color}1A` }}>
          {icon}
        </div>
        <span className="stat-label truncate">{label}</span>
      </Flex>
      {onClick && <ArrowButton onClick={onClick} />}
    </Flex>
    <div className="stat-value">{typeof value === "number" ? <CountUp value={value} /> : value}</div>
    {hint && <div className="stat-hint">{hint}</div>}
  </Card>
);

const PALETTE = ["#6C3BEA", "#0EA5E9", "#10B981", "#F59E0B", "#EF4444", "#F97316", "#EC4899", "#14B8A6"];
const colorOf = (s: string) => PALETTE[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTE.length];

export const UserAvatar = ({
  name,
  avatar,
  size = 32,
}: {
  name?: string;
  avatar?: IFirebaseUpload;
  size?: number;
}) => (
  <Avatar
    size={size}
    src={avatar?.secure_url}
    style={{ background: colorOf(name || "?"), flexShrink: 0, fontSize: size * 0.38 }}
  >
    {initials(name)}
  </Avatar>
);

export const OfficerTags = ({ officers, max = 3 }: { officers?: IUserRef[]; max?: number }) => {
  if (!officers?.length) return <Text type="secondary">—</Text>;
  const shown = officers.slice(0, max);
  const rest = officers.slice(max);
  return (
    <Flex wrap gap={4}>
      {shown.map((o) => (
        <Tag key={o._id} bordered={false} style={{ marginInlineEnd: 0 }}>
          {o.name}
        </Tag>
      ))}
      {rest.length > 0 && (
        <Tooltip title={rest.map((o) => o.name).join(", ")}>
          <Tag bordered={false}>+{rest.length}</Tag>
        </Tooltip>
      )}
    </Flex>
  );
};

/** Bộ chọn tháng có nút lùi / tiến */
export const MonthSwitcher = ({ value, onChange }: { value: Dayjs; onChange: (d: Dayjs) => void }) => (
  <Space.Compact>
    <Button icon={<LeftOutlined />} onClick={() => onChange(value.subtract(1, "month"))} />
    <DatePicker popupAlign={POPUP_FIT}
      picker="month"
      value={value}
      allowClear={false}
      format="[Tháng] MM/YYYY"
      onChange={(d) => d && onChange(d)}
      style={{ width: 150 }}
    />
    <Button icon={<RightOutlined />} onClick={() => onChange(value.add(1, "month"))} />
    {!value.isSame(dayjs(), "month") && <Button onClick={() => onChange(dayjs())}>Tháng này</Button>}
  </Space.Compact>
);

export const MetaTag = ({ meta }: { meta?: { label: string; color: string } }) =>
  meta ? (
    <Tag color={meta.color} bordered={false} className="meta-tag">
      {meta.label}
    </Tag>
  ) : (
    <Text type="secondary">—</Text>
  );

export interface ChipOption<V extends string> {
  value: V;
  label: string;
  count?: number;
  /** Màu nhận diện (hex) — mặc định màu chủ đạo */
  color?: string;
}

/** Dãy chip lọc (trạng thái…): chấm màu + nhãn + số đếm, chip đang chọn tô theo màu của nó */
export const FilterChips = <V extends string>({
  value,
  onChange,
  options,
}: {
  value: V;
  onChange: (v: V) => void;
  options: ChipOption<V>[];
}) => (
  <div className="filter-chips" role="radiogroup">
    {options.map((o) => {
      const active = o.value === value;
      return (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={active}
          className={`filter-chip${active ? " is-active" : ""}`}
          style={{ ["--chip" as string]: o.color || "#6C3BEA" }}
          onClick={() => onChange(o.value)}
        >
          <span className="filter-chip-dot" />
          <span className="filter-chip-label">{o.label}</span>
          {o.count !== undefined && <span className="filter-chip-count">{o.count}</span>}
        </button>
      );
    })}
  </div>
);

/** Đoạn văn tối đa `lines` dòng, dài hơn thì hiện "Xem thêm" để mở đầy đủ */
export const ExpandableText = ({ text, lines = 2, className }: { text?: string; lines?: number; className?: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      if (!expanded) setOverflow(el.scrollHeight - el.clientHeight > 1);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, expanded, lines]);

  if (!text) return <Text type="secondary">—</Text>;
  return (
    <div className={className}>
      <div
        ref={ref}
        className={`expand-text${expanded ? " is-open" : ""}`}
        style={expanded ? undefined : { WebkitLineClamp: lines }}
      >
        {text}
      </div>
      {(overflow || expanded) && (
        <button
          type="button"
          className="expand-toggle"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
        >
          {expanded ? "Thu gọn" : "Xem thêm"}
        </button>
      )}
    </div>
  );
};

/**
 * Popup (lịch, danh sách chọn) luôn nằm trong màn hình: không đủ chỗ thì lật và dịch vào trong,
 * tránh bị đẩy ra ngoài trên laptop màn thấp (Windows phóng to 125–150%).
 */
export const POPUP_FIT = { overflow: { adjustX: 1, adjustY: 1, shiftX: true, shiftY: true } } as const;

/**
 * Bảng dạng thẻ trên điện thoại: gắn nhãn cột (data-label) vào từng ô,
 * đánh dấu cột chính (tiêu đề thẻ) và cột thao tác. Dùng kèm className="table-stack".
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const stackColumns = <C extends { title?: any; onCell?: (r: any, i?: number) => any }>(cols: C[], mainIndex = 0): C[] =>
  cols.map((c, i) => {
    const label = typeof c.title === "string" && c.title ? c.title : undefined;
    const cls = i === mainIndex ? "stack-main" : !label ? "stack-actions" : "";
    const prev = c.onCell;
    return {
      ...c,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      onCell: (r: any, idx?: number) => {
        const base = prev?.(r, idx) ?? {};
        return { ...base, "data-label": i === mainIndex ? undefined : label, className: [base.className, cls].filter(Boolean).join(" ") || undefined };
      },
    };
  });
