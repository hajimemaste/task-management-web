import { useMemo, type ReactNode } from "react";
import { Alert, Card, Col, Flex, Row, Typography } from "antd";
import { ArrowButton, CountUp } from "@/components/common";

/* ================= Vòng vạch chia (giống "Storage Usage") ================= */

/** Vòng gồm các vạch, vạch đã đạt sáng dần theo thứ tự */
export const TickRing = ({
  percent,
  size = 190,
  ticks = 64,
  children,
}: {
  percent: number;
  size?: number;
  ticks?: number;
  children?: ReactNode;
}) => {
  const p = Math.max(0, Math.min(100, percent));
  const active = Math.round((p / 100) * ticks);
  const r = size / 2;
  const inner = r - 22;
  return (
    <div className="tick-ring" style={{ width: size, height: size, position: "relative", flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        {Array.from({ length: ticks }, (_, i) => {
          const a = (i / ticks) * Math.PI * 2 - Math.PI / 2;
          const on = i < active;
          const len = on ? 18 : 12;
          const x1 = r + Math.cos(a) * inner;
          const y1 = r + Math.sin(a) * inner;
          const x2 = r + Math.cos(a) * (inner + len);
          const y2 = r + Math.sin(a) * (inner + len);
          return (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#fff"
              strokeWidth={2}
              strokeLinecap="round"
              className={on ? "tick on" : "tick"}
              style={{ animationDelay: `${on ? i * 12 : 0}ms` }}
            />
          );
        })}
      </svg>
      <div className="tick-ring-center">{children}</div>
    </div>
  );
};

/* ================= Thẻ nổi bật nền xanh ================= */

export interface HeroTile {
  value: ReactNode;
  label: string;
  onClick?: () => void;
}

export const HeroRingCard = ({
  title,
  percent,
  center,
  caption,
  tiles,
  onOpen,
}: {
  title: string;
  percent: number;
  center?: ReactNode;
  caption?: ReactNode;
  tiles: HeroTile[];
  onOpen?: () => void;
}) => (
  <Card className="card-hero lift" style={{ height: "100%" }} styles={{ body: { padding: 22 } }}>
    <Flex justify="space-between" align="center" style={{ marginBottom: 16, position: "relative" }}>
      <span style={{ fontWeight: 600, fontSize: 16 }}>{title}</span>
      {onOpen && <ArrowButton light onClick={onOpen} />}
    </Flex>
    <Flex className="hero-body" align="center" gap={22} wrap style={{ position: "relative" }}>
      <TickRing percent={percent}>
        <div className="tick-ring-pct">
          <CountUp value={Math.round(percent)} />
          <small>%</small>
        </div>
        {center && <div className="tick-ring-sub">{center}</div>}
        {caption && <div className="tick-ring-cap">{caption}</div>}
      </TickRing>
      <Flex vertical gap={10} style={{ flex: "1 1 180px", minWidth: 0 }}>
        {tiles.map((t) => (
          <div className="hero-tile" key={t.label} onClick={t.onClick}>
            <div className="hero-tile-value">{t.value}</div>
            <div className="hero-tile-label">{t.label}</div>
          </div>
        ))}
      </Flex>
    </Flex>
  </Card>
);

/* ================= Thẻ tỉ lệ nhiều màu (giống "Document Compliance") ================= */

export interface SplitItem {
  key: string;
  label: string;
  value: number;
  color: string;
  onClick?: () => void;
}

export const SplitBarCard = ({
  title,
  items,
  totals,
  warning,
  onOpen,
}: {
  title: string;
  items: SplitItem[];
  totals: { value: number; label: string }[];
  warning?: ReactNode;
  onOpen?: () => void;
}) => {
  const sum = items.reduce((s, i) => s + i.value, 0);
  const segs = useMemo(() => items.filter((i) => i.value > 0), [items]);
  return (
    <Card className="lift" style={{ height: "100%" }} styles={{ body: { padding: 22 } }}>
      <Flex justify="space-between" align="center" style={{ marginBottom: 18 }}>
        <span style={{ fontWeight: 600, fontSize: 16 }}>{title}</span>
        {onOpen && <ArrowButton onClick={onOpen} />}
      </Flex>

      {sum > 0 ? (
        <div className="split-bar">
          {segs.map((s, i) => {
            const pct = Math.round((s.value / sum) * 100);
            return (
              <div
                key={s.key}
                className="split-seg"
                style={{ flexGrow: s.value, flexBasis: 0, animationDelay: `${i * 120}ms` }}
                title={`${s.label}: ${s.value}`}
              >
                <span className="split-seg-pct">{pct}%</span>
                <span className="split-seg-bar" style={{ background: s.color }} />
              </div>
            );
          })}
        </div>
      ) : (
        <div className="split-bar">
          <div className="split-seg" style={{ flexGrow: 1 }}>
            <span className="split-seg-pct">0%</span>
            <span className="split-seg-bar" style={{ background: "var(--border)" }} />
          </div>
        </div>
      )}

      <Row gutter={[8, 8]} style={{ marginTop: 14 }}>
        {items.map((s) => (
          <Col xs={12} sm={24 / Math.min(items.length, 4)} key={s.key}>
            <div className="chip-tile" onClick={s.onClick}>
              <div className="chip-tile-value">
                <span className="chip-dot" style={{ background: s.color }} />
                <CountUp value={s.value} />
              </div>
              <div className="chip-tile-label truncate">{s.label}</div>
            </div>
          </Col>
        ))}
      </Row>

      <Flex gap={28} wrap style={{ marginTop: 18 }} align="baseline">
        {totals.map((t) => (
          <Flex key={t.label} align="baseline" gap={8}>
            <span className="big-number">
              <CountUp value={t.value} />
            </span>
            <Typography.Text type="secondary">{t.label}</Typography.Text>
          </Flex>
        ))}
      </Flex>

      {warning && (
        <Alert type="warning" showIcon closable className="soft-alert" style={{ marginTop: 16 }} message={warning} />
      )}
    </Card>
  );
};
