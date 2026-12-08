import type { ReactNode } from "react";
import { Button, Drawer, Typography } from "antd";
import { EditOutlined } from "@ant-design/icons";

const { Text } = Typography;

export interface DetailRow {
  label: string;
  value: ReactNode;
}

/** Chuỗi trống → "—" ; giữ xuống dòng của nội dung dài */
export const textOr = (v?: string | number | null) =>
  v === undefined || v === null || v === "" ? <Text type="secondary">—</Text> : <span className="cd-text">{v}</span>;

/**
 * Xem chi tiết một dòng (Chuyên môn / Pháp y): hiện đầy đủ mọi trường, không cắt chữ.
 */
export default function CaseDetailDrawer({
  open,
  title,
  subtitle,
  rows,
  onClose,
  onEdit,
}: {
  open: boolean;
  title?: ReactNode;
  subtitle?: ReactNode;
  rows: DetailRow[];
  onClose: () => void;
  /** Có quyền sửa thì hiện nút "Sửa" */
  onEdit?: () => void;
}) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      width="min(600px, 100vw)"
      className="cd-drawer"
      title={
        <div style={{ minWidth: 0 }}>
          <div className="cd-title">{title}</div>
          {subtitle && <div className="cd-sub">{subtitle}</div>}
        </div>
      }
      extra={
        onEdit && (
          <Button type="primary" icon={<EditOutlined />} onClick={onEdit}>
            Sửa
          </Button>
        )
      }
      destroyOnHidden
    >
      <dl className="cd-list">
        {rows.map((r) => (
          <div className="cd-row" key={r.label}>
            <dt>{r.label}</dt>
            <dd>{r.value}</dd>
          </div>
        ))}
      </dl>
    </Drawer>
  );
}
