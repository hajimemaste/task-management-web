import { useEffect, useState } from "react";
import { Alert, App, Button, Checkbox, Col, Divider, Flex, Input, Modal, Row, Space, Typography } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { caxApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { useCatalog } from "@/hooks/useCatalog";
import type { ICaxReport } from "@/types";

const { Text } = Typography;

/**
 * Cấu hình mẫu của 1 năm: tên, loại vụ (hàng), phường/xã (cột).
 * Thêm mới loại vụ → chỉ dùng trong tab CAX; thêm phường/xã → ô "Địa bàn" tab Chuyên môn cũng có.
 */
export default function CaxConfigModal({
  open,
  report,
  onClose,
  onSaved,
}: {
  open: boolean;
  report: ICaxReport;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { message } = App.useApp();
  const catalog = useCatalog();
  const [title, setTitle] = useState(report.title);
  const [types, setTypes] = useState<string[]>(report.caseTypes);
  const [wards, setWards] = useState<string[]>(report.wards);
  const [kt, setKt] = useState<string[]>(report.ktWards || []);
  const [newType, setNewType] = useState("");
  const [newWard, setNewWard] = useState("");
  const [adding, setAdding] = useState<"type" | "ward" | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(report.title);
    setTypes(report.caseTypes);
    setWards(report.wards);
    setKt(report.ktWards || []);
  }, [open, report]);

  const allTypes = catalog.caseTypes;
  const allWards = catalog.wards;

  const addType = async () => {
    if (!newType.trim()) return;
    setAdding("type");
    try {
      const r = await caxApi.addCaseType(newType.trim());
      catalog.apply(r.catalog);
      setTypes((t) => (t.includes(r.caseType.code) ? t : [...t, r.caseType.code]));
      setNewType("");
      message.success(r.created ? `Đã thêm loại vụ "${r.caseType.label}"` : `"${r.caseType.label}" đã có — đã tích chọn`);
    } catch (e) {
      message.error(getErrorMessage(e, "Không thêm được"));
    } finally {
      setAdding(null);
    }
  };

  const addWard = async () => {
    if (!newWard.trim()) return;
    setAdding("ward");
    try {
      const r = await caxApi.addWard(newWard.trim());
      catalog.apply(r.catalog);
      setWards((w) => (w.includes(r.name) ? w : [...w, r.name]));
      setNewWard("");
      message.success(r.created ? `Đã thêm "${r.name}" (tab Chuyên môn cũng chọn được)` : `"${r.name}" đã có — đã tích chọn`);
    } catch (e) {
      message.error(getErrorMessage(e, "Không thêm được"));
    } finally {
      setAdding(null);
    }
  };

  /** Giữ thứ tự theo danh mục; mục đang có trong mẫu nhưng không còn trong danh mục thì giữ ở cuối */
  const ordered = (picked: string[], all: string[]) => [...all.filter((x) => picked.includes(x)), ...picked.filter((x) => !all.includes(x))];

  const save = async () => {
    if (!types.length || !wards.length) {
      message.warning("Cần chọn ít nhất 1 loại vụ và 1 phường/xã");
      return;
    }
    setSaving(true);
    try {
      await caxApi.saveConfig(report.year, {
        title: title.trim(),
        caseTypes: ordered(types, allTypes.map((t) => t.code)),
        wards: ordered(wards, allWards),
        ktWards: ordered(kt, allWards),
      });
      message.success("Đã lưu cấu hình mẫu");
      onSaved();
      onClose();
    } catch (e) {
      message.error(getErrorMessage(e, "Không lưu được"));
    } finally {
      setSaving(false);
    }
  };

  const checkAll = (label: string, all: string[], picked: string[], set: (v: string[]) => void) => (
    <Checkbox
      indeterminate={picked.length > 0 && picked.length < all.length}
      checked={all.length > 0 && all.every((x) => picked.includes(x))}
      onChange={(e) => set(e.target.checked ? all : [])}
    >
      {label} ({picked.filter((x) => all.includes(x)).length}/{all.length})
    </Checkbox>
  );

  return (
    <Modal
      open={open}
      title={`Cấu hình mẫu số liệu năm ${report.year}`}
      onCancel={onClose}
      onOk={save}
      okText="Lưu cấu hình"
      cancelText="Đóng"
      confirmLoading={saving}
      width={1280}
      destroyOnHidden
    >
      <Space direction="vertical" style={{ width: "100%" }} size={12}>
        <div>
          <Text strong>Tên bộ số liệu (tiêu đề file mẫu)</Text>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} style={{ marginTop: 6 }} />
        </div>
        <Alert
          type="info"
          showIcon
          message="Loại vụ là các hàng, phường/xã là các cột của file mẫu. Loại vụ thêm mới chỉ dùng trong tab CAX; phường/xã thêm mới cũng hiện ở ô Địa bàn của tab Chuyên môn."
        />
        <Row gutter={24}>
          <Col xs={24} lg={6}>
            <Divider orientation="left" style={{ marginTop: 0 }}>
              {checkAll("Loại vụ", allTypes.map((t) => t.code), types, setTypes)}
            </Divider>
            <Checkbox.Group value={types} onChange={(v) => setTypes(v as string[])} style={{ width: "100%" }}>
              <Flex vertical gap={4} style={{ maxHeight: 340, overflowY: "auto" }}>
                {allTypes.map((t) => (
                  <Checkbox key={t.code} value={t.code}>
                    {t.label}
                  </Checkbox>
                ))}
              </Flex>
            </Checkbox.Group>
            <Space.Compact style={{ width: "100%", marginTop: 10 }}>
              <Input placeholder="Loại vụ mới…" value={newType} onChange={(e) => setNewType(e.target.value)} onPressEnter={addType} maxLength={100} />
              <Button icon={<PlusOutlined />} loading={adding === "type"} onClick={addType}>
                Thêm
              </Button>
            </Space.Compact>
          </Col>
          <Col xs={24} lg={9}>
            <Divider orientation="left" style={{ marginTop: 0 }}>
              {checkAll("Phường/xã", allWards, wards, setWards)}
            </Divider>
            <Checkbox.Group value={wards} onChange={(v) => setWards(v as string[])} style={{ width: "100%" }}>
              <Row gutter={[8, 4]} style={{ maxHeight: 340, overflowY: "auto" }}>
                {allWards.map((w) => (
                  <Col key={w} span={12}>
                    <Checkbox value={w}>{w}</Checkbox>
                  </Col>
                ))}
              </Row>
            </Checkbox.Group>
            <Space.Compact style={{ width: "100%", marginTop: 10 }}>
              <Input placeholder="Phường/xã mới…" value={newWard} onChange={(e) => setNewWard(e.target.value)} onPressEnter={addWard} maxLength={100} />
              <Button icon={<PlusOutlined />} loading={adding === "ward"} onClick={addWard}>
                Thêm
              </Button>
            </Space.Compact>
          </Col>
          <Col xs={24} lg={9}>
            <Divider orientation="left" style={{ marginTop: 0 }} className="cax-kt-divider">
              {checkAll("Phường/xã đã có cán bộ KTHS", allWards, kt, setKt)}
            </Divider>
            <Checkbox.Group value={kt} onChange={(v) => setKt(v as string[])} style={{ width: "100%" }} className="cax-kt-group">
              <Row gutter={[8, 4]} style={{ maxHeight: 340, overflowY: "auto" }}>
                {allWards.map((w) => (
                  <Col key={w} span={12}>
                    <Checkbox value={w}>{w}</Checkbox>
                  </Col>
                ))}
              </Row>
            </Checkbox.Group>
            <Text type="secondary" style={{ display: "block", marginTop: 10, fontSize: 12 }}>
              Phường/xã được tích sẽ hiện <span className="cax-kt-sample">màu đỏ</span> trên bảng tổng và file Excel xuất ra.
            </Text>
          </Col>
        </Row>
      </Space>
    </Modal>
  );
}
