import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Flex, Input, Popconfirm, Popover, Select, Space } from "antd";
import {
  CaretRightOutlined,
  DeleteOutlined,
  EditOutlined,
  FileExcelOutlined,
  PrinterOutlined,
  ReloadOutlined,
  SaveOutlined,
} from "@ant-design/icons";
import { reportTemplateApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import type { IReportTemplate, ReportTemplateModule } from "@/types";

interface Props {
  module?: ReportTemplateModule;
  open: boolean;
  /** Lấy snapshot cấu hình hiện tại (JSON-serializable) để lưu vào mẫu */
  getConfig: () => Record<string, unknown>;
  /** Áp dụng cấu hình từ mẫu đã lưu */
  onApply: (config: Record<string, unknown>, template: IReportTemplate) => void;
  /** Đặt lại toàn bộ tiêu chí về mặc định */
  onReset: () => void;
  /** Xuất Excel */
  onExport: () => void;
  exporting?: boolean;
  exportDisabled?: boolean;
  /** In báo cáo xem trước */
  onPrint?: () => void;
  printDisabled?: boolean;
}

/**
 * Thanh công cụ báo cáo động:
 * Kết xuất Excel · In báo cáo · Đặt lại tiêu chí · Chọn mẫu đã lưu · Áp dụng · Lưu thành mẫu · Cập nhật mẫu · Xoá mẫu
 */
export default function ReportTemplateBar({
  module,
  open,
  getConfig,
  onApply,
  onReset,
  onExport,
  exporting,
  exportDisabled,
  onPrint,
  printDisabled,
}: Props) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const [saveOpen, setSaveOpen] = useState(false);
  const [newName, setNewName] = useState("");

  const qk = ["report-templates", module];
  const templates = useQuery({
    queryKey: qk,
    queryFn: () => reportTemplateApi.list(module!),
    enabled: open && !!module,
    staleTime: 30_000,
  });

  const list = templates.data || [];
  const selected = list.find((t) => t._id === selectedId);

  const createMut = useMutation({
    mutationFn: (name: string) => reportTemplateApi.create(module!, name, getConfig()),
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: qk });
      setSelectedId(created._id);
      setNewName("");
      setSaveOpen(false);
      message.success(`Đã lưu mẫu "${created.name}"`);
    },
    onError: (e) => message.error(getErrorMessage(e, "Không lưu được mẫu")),
  });

  const updateMut = useMutation({
    mutationFn: () => reportTemplateApi.update(selected!._id, { config: getConfig() }),
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: qk });
      message.success(`Đã cập nhật mẫu "${updated.name}"`);
    },
    onError: (e) => message.error(getErrorMessage(e, "Không cập nhật được mẫu")),
  });

  const deleteMut = useMutation({
    mutationFn: () => reportTemplateApi.remove(selected!._id),
    onSuccess: () => {
      const name = selected?.name;
      setSelectedId(undefined);
      qc.invalidateQueries({ queryKey: qk });
      message.success(`Đã xoá mẫu${name ? ` "${name}"` : ""}`);
    },
    onError: (e) => message.error(getErrorMessage(e, "Không xoá được mẫu")),
  });

  const handleSave = () => {
    const trimmed = newName.trim();
    if (!trimmed) return message.warning("Nhập tên mẫu báo cáo");
    createMut.mutate(trimmed);
  };

  return (
    <div className="report-toolbar">
      <Flex wrap gap={8} align="center">
        <Button
          type="primary"
          icon={<FileExcelOutlined />}
          onClick={onExport}
          loading={exporting}
          disabled={exportDisabled}
          style={{ background: "#16A34A", borderColor: "#16A34A" }}
        >
          Xuất Excel
        </Button>

        {onPrint && (
          <Button icon={<PrinterOutlined />} onClick={onPrint} disabled={printDisabled}>
            In báo cáo
          </Button>
        )}

        <Button
          icon={<ReloadOutlined />}
          onClick={() => {
            setSelectedId(undefined);
            onReset();
          }}
        >
          Đặt lại tiêu chí
        </Button>

        {module && (
          <>
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              loading={templates.isLoading}
              value={selectedId}
              onChange={(v) => {
                setSelectedId(v);
                const found = list.find((t) => t._id === v);
                if (found) onApply(found.config || {}, found);
              }}
              placeholder="-- Chọn mẫu đã lưu --"
              style={{ minWidth: 210, flex: "1 1 210px", maxWidth: 280 }}
              options={list.map((t) => ({ value: t._id, label: t.name }))}
            />

            <Button
              icon={<CaretRightOutlined />}
              disabled={!selected}
              onClick={() => selected && onApply(selected.config || {}, selected)}
            >
              Áp dụng
            </Button>

            <Popover
              open={saveOpen}
              onOpenChange={(o) => {
                setSaveOpen(o);
                if (!o) setNewName("");
              }}
              trigger="click"
              title="Lưu tiêu chí hiện tại thành mẫu mới"
              content={
                <Space.Compact style={{ width: 290 }}>
                  <Input
                    value={newName}
                    maxLength={120}
                    placeholder="VD: Báo cáo quý theo địa bàn…"
                    onChange={(e) => setNewName(e.target.value)}
                    onPressEnter={handleSave}
                    autoFocus
                  />
                  <Button type="primary" loading={createMut.isPending} onClick={handleSave}>
                    Lưu
                  </Button>
                </Space.Compact>
              }
            >
              <Button icon={<SaveOutlined />}>Lưu thành mẫu</Button>
            </Popover>

            <Button
              icon={<EditOutlined />}
              disabled={!selected}
              loading={updateMut.isPending}
              onClick={() => selected && updateMut.mutate()}
            >
              Cập nhật mẫu
            </Button>

            <Popconfirm
              title={`Xoá mẫu "${selected?.name || ""}"?`}
              okText="Xoá"
              cancelText="Huỷ"
              okButtonProps={{ danger: true }}
              disabled={!selected}
              onConfirm={() => deleteMut.mutate()}
            >
              <Button danger icon={<DeleteOutlined />} disabled={!selected} loading={deleteMut.isPending}>
                Xoá mẫu
              </Button>
            </Popconfirm>
          </>
        )}
      </Flex>
    </div>
  );
}
