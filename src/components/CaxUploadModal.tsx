import { useEffect, useState } from "react";
import { Alert, App, Button, Checkbox, Flex, List, Modal, Radio, Select, Space, Tag, Typography, Upload } from "antd";
import { InboxOutlined, PlusOutlined } from "@ant-design/icons";
import { caxApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { useCatalog } from "@/hooks/useCatalog";
import { CAX_WEEK_OPTIONS, parseCaxFile, type CaxParseResult } from "@/utils/cax";
import type { ICaxReport } from "@/types";

const { Text, Paragraph } = Typography;

/**
 * Tải lên file số liệu các xã (file mẫu đã nhập, hoặc file tải từ Google Sheet dạng .xlsx).
 * Đọc trên trình duyệt → xem trước → gửi các ô có số lên máy chủ.
 * - Gộp: chỉ ghi đè ô có số trong file (mỗi xã gửi 1 file riêng → tải lần lượt)
 * - Thay cả tháng: số liệu các tháng có trong file thay hoàn toàn số cũ
 */
export default function CaxUploadModal({
  open,
  report,
  onClose,
  onSaved,
}: {
  open: boolean;
  report: ICaxReport;
  onClose: () => void;
  onSaved: (months: number[]) => void;
}) {
  const { message } = App.useApp();
  const catalog = useCatalog();
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<CaxParseResult | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [week, setWeek] = useState<number>(0);
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    if (open) return;
    setFile(null);
    setParsed(null);
    setPicked([]);
    setWeek(0);
    setMode("merge");
  }, [open]);

  const parse = async (f: File, types = catalog.caseTypes, wards = catalog.wards) => {
    setBusy(true);
    try {
      const res = await parseCaxFile(f, types, wards);
      setParsed(res);
      setPicked(res.months.map((m) => m.month));
      if (!res.months.length) message.warning("Không đọc được số liệu tháng nào (sheet phải đặt tên T1…T12)");
    } catch (e) {
      setParsed(null);
      message.error(getErrorMessage(e, "Không đọc được file Excel (.xlsx)"));
    } finally {
      setBusy(false);
    }
  };

  /** Tên trong file chưa có trong danh mục → thêm (dùng chung với tab Chuyên môn) rồi đọc lại */
  const addUnknown = async (kind: "ward" | "type", name: string) => {
    if (!file) return;
    setAdding(name);
    try {
      const r = kind === "ward" ? await caxApi.addWard(name) : await caxApi.addCaseType(name);
      catalog.apply(r.catalog);
      const types = kind === "type" ? [...catalog.caseTypes, (r as { caseType: { code: string; label: string } }).caseType] : catalog.caseTypes;
      await parse(file, types, r.catalog.wards);
      message.success(`Đã thêm "${name}" vào danh mục`);
    } catch (e) {
      message.error(getErrorMessage(e, "Không thêm được"));
    } finally {
      setAdding(null);
    }
  };

  const submit = async () => {
    if (!parsed || !file) return;
    const months = parsed.months
      .filter((m) => picked.includes(m.month))
      .map((m) => ({
        month: m.month,
        ...(week ? { week } : {}),
        cells: m.cells,
        notes: m.notes,
        fileName: file.name,
      }));
    if (!months.length) {
      message.warning("Chưa chọn tháng nào");
      return;
    }
    setBusy(true);
    try {
      await caxApi.upload(report.year, months, mode);
      message.success(`Đã cập nhật số liệu ${months.length} tháng năm ${report.year}`);
      onSaved(months.map((m) => m.month));
      onClose();
    } catch (e) {
      message.error(getErrorMessage(e, "Không lưu được số liệu"));
    } finally {
      setBusy(false);
    }
  };

  const existing = new Set(report.months.map((m) => m.month));

  return (
    <Modal
      open={open}
      title={`Tải lên số liệu CAX năm ${report.year}`}
      onCancel={onClose}
      onOk={submit}
      okText="Lưu số liệu"
      cancelText="Huỷ"
      okButtonProps={{ disabled: !parsed?.months.length || !picked.length }}
      confirmLoading={busy && !!parsed}
      width={720}
      destroyOnHidden
    >
      <Space direction="vertical" style={{ width: "100%" }} size={12}>
        <Upload.Dragger
          accept=".xlsx"
          maxCount={1}
          showUploadList={false}
          beforeUpload={(f) => {
            setFile(f);
            parse(f);
            return false;
          }}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">{file ? file.name : "Chọn hoặc kéo file Excel (.xlsx) vào đây"}</p>
          <p className="ant-upload-hint">
            File mẫu đã nhập (mỗi tháng 1 sheet T1…T12), hoặc file tải từ Google Sheet: Tệp → Tải xuống → Microsoft Excel (.xlsx)
          </p>
        </Upload.Dragger>

        {parsed && (
          <>
            {parsed.months.length > 0 && (
              <div>
                <Flex justify="space-between" align="center" style={{ marginBottom: 6 }}>
                  <Text strong>Các tháng đọc được</Text>
                  <Checkbox
                    checked={picked.length === parsed.months.length}
                    indeterminate={picked.length > 0 && picked.length < parsed.months.length}
                    onChange={(e) => setPicked(e.target.checked ? parsed.months.map((m) => m.month) : [])}
                  >
                    Chọn tất cả
                  </Checkbox>
                </Flex>
                <Checkbox.Group value={picked} onChange={(v) => setPicked(v as number[])} style={{ width: "100%" }}>
                  <Flex wrap gap={8}>
                    {parsed.months.map((m) => (
                      <Checkbox key={m.month} value={m.month} style={{ border: "1px solid var(--ant-color-border, #e5e7eb)", borderRadius: 8, padding: "4px 10px", margin: 0 }}>
                        <b>T{m.month}</b> · {m.total} vụ
                        {m.notes ? " · có ghi chú" : ""}
                        {existing.has(m.month) && (
                          <Tag color="orange" style={{ marginLeft: 6 }}>
                            đã có
                          </Tag>
                        )}
                      </Checkbox>
                    ))}
                  </Flex>
                </Checkbox.Group>
              </div>
            )}

            {(parsed.unknownWards.length > 0 || parsed.unknownTypes.length > 0) && (
              <Alert
                type="warning"
                showIcon
                message="Có tên trong file chưa có trong danh mục — số liệu các ô này đang bị bỏ qua"
                description={
                  <List
                    size="small"
                    dataSource={[
                      ...parsed.unknownWards.map((x) => ({ ...x, kind: "ward" as const })),
                      ...parsed.unknownTypes.map((x) => ({ ...x, kind: "type" as const })),
                    ]}
                    renderItem={(x) => (
                      <List.Item
                        style={{ paddingInline: 0 }}
                        actions={[
                          <Button key="add" size="small" icon={<PlusOutlined />} loading={adding === x.name} onClick={() => addUnknown(x.kind, x.name)}>
                            Thêm {x.kind === "ward" ? "phường/xã" : "loại vụ"}
                          </Button>,
                        ]}
                      >
                        {x.kind === "ward" ? "Phường/xã" : "Loại vụ"} <b>“{x.name}”</b> — {x.total} vụ
                      </List.Item>
                    )}
                  />
                }
              />
            )}

            {parsed.warnings.length > 0 && (
              <Alert
                type="warning"
                showIcon
                message={`${parsed.warnings.length} cảnh báo khi đọc file`}
                description={
                  <ul style={{ paddingLeft: 18, margin: 0, maxHeight: 120, overflowY: "auto" }}>
                    {parsed.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                }
              />
            )}
            {parsed.skipped.length > 0 && (
              <Text type="secondary">Bỏ qua sheet không phải tháng: {parsed.skipped.join(", ")}</Text>
            )}

            {parsed.months.length > 0 && (
              <Flex align="center" gap={10} wrap>
                <Text strong>Lưu vào tuần:</Text>
                <Select
                  value={week}
                  onChange={setWeek}
                  options={CAX_WEEK_OPTIONS.map((w) => ({
                    value: w.value,
                    label: w.value === 0 ? "Theo tháng (không chia tuần)" : w.label,
                  }))}
                  style={{ width: 220 }}
                />
              </Flex>
            )}

            {parsed.months.length > 0 && (
              <div>
                <Text strong>Cách cập nhật</Text>
                <Radio.Group value={mode} onChange={(e) => setMode(e.target.value)} style={{ display: "block", marginTop: 6 }}>
                  <Space direction="vertical">
                    <Radio value="merge">
                      <b>Gộp</b> — chỉ ghi đè các ô có số trong file, giữ nguyên ô khác
                      <Paragraph type="secondary" style={{ margin: 0 }}>
                        Dùng khi mỗi xã gửi 1 file riêng (tải lên lần lượt). Muốn sửa về 0 thì ghi số 0, đừng để trống.
                      </Paragraph>
                    </Radio>
                    <Radio value="replace">
                      <b>Thay cả tháng</b> — số liệu các tháng đã chọn thay hoàn toàn số cũ
                      <Paragraph type="secondary" style={{ margin: 0 }}>
                        Dùng khi file đã đủ số liệu của tất cả các xã (VD file chung trên Google Sheet).
                      </Paragraph>
                    </Radio>
                  </Space>
                </Radio.Group>
              </div>
            )}
          </>
        )}
      </Space>
    </Modal>
  );
}
