import { useState } from "react";
import { App, Checkbox, Col, Flex, Form, Modal, Row, Select, Typography } from "antd";
import { FileExcelOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useAuth } from "@/auth/AuthContext";
import { useUserNameMap } from "@/hooks/useUsers";
import { WARDS } from "@/constants";
import { PERIOD_OPTIONS, REPORT_TABS, exportReportFile, type ReportTab } from "@/utils/reports";

const { Text } = Typography;

interface Values {
  year: number;
  period: string;
  tabs: ReportTab[];
  kinds: ("officer" | "ward" | "detail")[];
}

/**
 * Xuất báo cáo tổng hợp (trang Thống kê): chọn mốc thời gian (tháng / quý / 6 tháng / năm),
 * TÍCH CHỌN tab cần xuất, và kiểu tổng hợp (theo cán bộ / theo địa bàn / danh sách chi tiết).
 * Mỗi phần 1 sheet trong cùng 1 file Excel.
 */
export default function ReportExportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { message } = App.useApp();
  const { user } = useAuth();
  const nameMap = useUserNameMap();
  const [form] = Form.useForm<Values>();
  const [busy, setBusy] = useState(false);
  const tabs = Form.useWatch("tabs", form) || [];
  const kinds = Form.useWatch("kinds", form) || [];
  const now = dayjs();

  const submit = async () => {
    const v = await form.validateFields();
    const p = PERIOD_OPTIONS.find((o) => o.value === v.period)!;
    setBusy(true);
    try {
      const n = await exportReportFile(
        {
          period: { year: v.year, from: p.from, to: p.to },
          tabs: v.tabs,
          byOfficer: v.kinds.includes("officer"),
          byWard: v.kinds.includes("ward"),
          detail: v.kinds.includes("detail"),
        },
        nameMap,
        user?.name,
      );
      message.success(`Đã xuất báo cáo (${n} sheet)`);
      onClose();
    } catch (e) {
      message.error((e as Error)?.message || "Xuất báo cáo thất bại");
    } finally {
      setBusy(false);
    }
  };

  const wardOnly = kinds.length === 1 && kinds[0] === "ward" && !tabs.includes("CM");

  return (
    <Modal
      open={open}
      onCancel={onClose}
      onOk={submit}
      okText="Xuất Excel"
      cancelText="Huỷ"
      okButtonProps={{ icon: <FileExcelOutlined />, loading: busy, disabled: wardOnly }}
      width={620}
      destroyOnHidden
      title={
        <Flex align="center" gap={10}>
          <span className="stat-icon" style={{ width: 34, height: 34, fontSize: 16, color: "#16A34A", background: "#16A34A14" }}>
            <FileExcelOutlined />
          </span>
          <div>
            <div>Xuất báo cáo tổng hợp</div>
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
              Mỗi phần được chọn là 1 sheet trong cùng 1 file Excel
            </Text>
          </div>
        </Flex>
      }
    >
      <Form<Values>
        form={form}
        layout="vertical"
        requiredMark={false}
        className="export-form"
        initialValues={{ year: now.year(), period: `m${now.month()}`, tabs: ["CM"], kinds: ["officer"] }}
      >
        <div className="export-section">Mốc thời gian</div>
        <Row gutter={12}>
          <Col xs={10} sm={8}>
            <Form.Item name="year" label="Năm">
              <Select options={Array.from({ length: 6 }, (_, i) => now.year() - i).map((y) => ({ value: y, label: `Năm ${y}` }))} />
            </Form.Item>
          </Col>
          <Col xs={14} sm={16}>
            <Form.Item name="period" label="Kỳ báo cáo">
              <Select
                options={[
                  { label: "Theo tháng", options: PERIOD_OPTIONS.slice(0, 12).map((o) => ({ value: o.value, label: o.label })) },
                  { label: "Theo quý / 6 tháng / năm", options: PERIOD_OPTIONS.slice(12).map((o) => ({ value: o.value, label: o.label })) },
                ]}
              />
            </Form.Item>
          </Col>
        </Row>

        <div className="export-section">Tab cần xuất</div>
        <Form.Item name="tabs" rules={[{ required: true, type: "array", min: 1, message: "Tích ít nhất 1 tab" }]}>
          <Checkbox.Group options={REPORT_TABS.map((t) => ({ value: t.value, label: t.label }))} />
        </Form.Item>

        <div className="export-section">Nội dung</div>
        <Form.Item name="kinds" rules={[{ required: true, type: "array", min: 1, message: "Chọn ít nhất 1 nội dung" }]}>
          <Checkbox.Group style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Checkbox value="officer">Tổng hợp theo cán bộ (mỗi tab 1 sheet)</Checkbox>
            <Checkbox value="ward" disabled={!tabs.includes("CM")}>
              Tổng hợp theo địa bàn (phường/xã) — chỉ tab Chuyên môn
            </Checkbox>
            <Checkbox value="detail">Danh sách chi tiết từng vụ việc / nhiệm vụ</Checkbox>
          </Checkbox.Group>
        </Form.Item>
        {kinds.includes("ward") && !WARDS.length && (
          <Text type="warning" style={{ fontSize: 12 }}>
            Chưa nạp danh sách 40 phường/xã — báo cáo sẽ nhóm theo tên địa bàn đã nhập ở từng vụ việc.
          </Text>
        )}
      </Form>
    </Modal>
  );
}
