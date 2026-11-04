import type { ReactNode } from "react";
import { Avatar, Button, Card, DatePicker, Flex, Space, Tag, Tooltip, Typography } from "antd";
import { LeftOutlined, RightOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { initials } from "@/utils/format";
import type { IFirebaseUpload, IUserRef } from "@/types";

const { Title, Text } = Typography;

export const PageHeader = ({
  title,
  subtitle,
  extra,
}: {
  title: string;
  subtitle?: ReactNode;
  extra?: ReactNode;
}) => (
  <Flex className="page-header" justify="space-between" align="flex-end" wrap gap={12}>
    <div>
      <Title level={3} style={{ margin: 0 }}>
        {title}
      </Title>
      {subtitle && <Text type="secondary">{subtitle}</Text>}
    </div>
    {extra && <Space wrap>{extra}</Space>}
  </Flex>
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
    styles={{ body: { padding: 18 } }}
  >
    <Flex align="center" gap={14}>
      <div className="stat-icon" style={{ color, background: `${color}1A` }}>
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <Text type="secondary" style={{ fontSize: 13 }}>
          {label}
        </Text>
        <div className="stat-value">{value}</div>
        {hint && (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {hint}
          </Text>
        )}
      </div>
    </Flex>
  </Card>
);

const PALETTE = ["#4F46E5", "#0EA5E9", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#14B8A6"];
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
    <DatePicker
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
    <Tag color={meta.color} bordered={false}>
      {meta.label}
    </Tag>
  ) : (
    <Text type="secondary">—</Text>
  );
