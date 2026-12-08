import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { App, Button, Col, DatePicker, Flex, Form, Input, Modal, Row, Select, Spin, Switch, Typography } from "antd";
import { CheckOutlined, FileExcelOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { useAuth } from "@/auth/AuthContext";
import { POPUP_FIT } from "@/components/common";
import { exportReport, slugFile, type ExcelColumn, type ExcelReport } from "@/utils/excel";

const { Text } = Typography;

type Option = { value: string; label: string };

export type ExportField =
  | { name: string; label: string; type: "multi" | "single"; options: Option[]; placeholder?: string }
  | { name: string; label: string; type: "monthRange" | "dateRange"; placeholder?: [string, string] }
  | { name: string; label: string; type: "text"; placeholder?: string };

export type ExportValues = Record<string, unknown>;

interface Props<T> {
  open: boolean;
  onClose: () => void;
  /** Tên mục, VD "Chuyên môn" — dùng cho tiêu đề popup & tên file */
  name: string;
  defaultTitle: string;
  fields: ExportField[];
  initialValues: ExportValues;
  columns: ExcelColumn<T>[];
  /** Cột bỏ chọn sẵn (vẫn có thể bật lại) */
  hiddenColumns?: string[];
  /** Lấy dữ liệu theo bộ lọc trong popup */
  load: (values: ExportValues) => Promise<T[]>;
  summary?: (rows: T[]) => ExcelReport<T>["summary"];
}

const MONTHS_MAX = 24;

/** Danh sách các tháng (m, y) trong khoảng chọn — tối đa 24 tháng */
export const monthsInRange = (range?: [Dayjs, Dayjs] | null) => {
  if (!range?.[0] || !range?.[1]) return [];
  const out: { m: number; y: number }[] = [];
  let d = range[0].startOf("month");
  const end = range[1].startOf("month");
  while (!d.isAfter(end) && out.length < MONTHS_MAX) {
    out.push({ m: d.month() + 1, y: d.year() });
    d = d.add(1, "month");
  }
  return out;
};

const describeRange = (f: ExportField, v: unknown) => {
  const [a, b] = (v as [Dayjs, Dayjs] | undefined) || [];
  if (!a || !b) return "";
  const fmt = f.type === "monthRange" ? "MM/YYYY" : "DD/MM/YYYY";
  const unit = f.type === "monthRange" ? "tháng " : "";
  return a.format(fmt) === b.format(fmt) ? `${unit}${a.format(fmt)}` : `Từ ${unit}${a.format(fmt)} đến ${unit}${b.format(fmt)}`;
};

/** Các mốc thời gian chọn nhanh trong 1 năm: [nhãn, tháng bắt đầu, tháng kết thúc] (0-11) */
const PERIODS: [string, number, number][] = [
  ["Quý I", 0, 2],
  ["Quý II", 3, 5],
  ["Quý III", 6, 8],
  ["Quý IV", 9, 11],
  ["6 tháng đầu năm", 0, 5],
  ["6 tháng cuối năm", 6, 11],
  ["Cả năm", 0, 11],
];

/** Chọn nhanh kỳ báo cáo theo tháng / quý / 6 tháng / năm (ghi vào ô khoảng tháng) */
const PeriodQuickPick = ({ value, onPick }: { value?: [Dayjs, Dayjs]; onPick: (v: [Dayjs, Dayjs]) => void }) => {
  const year = value?.[0]?.year() ?? dayjs().year();
  const isActive = (from: number, to: number) =>
    !!value?.[0] &&
    !!value?.[1] &&
    value[0].year() === year &&
    value[1].year() === year &&
    value[0].month() === from &&
    value[1].month() === to;
  const pick = (y: number, from: number, to: number) =>
    onPick([dayjs().year(y).month(from).startOf("month"), dayjs().year(y).month(to).startOf("month")]);
  const years = Array.from({ length: 6 }, (_, i) => dayjs().year() - i);
  return (
    <Flex wrap gap={6} align="center" style={{ marginTop: -12, marginBottom: 16 }}>
      <Select
        size="small"
        value={year}
        style={{ width: 92 }}
        options={years.map((y) => ({ value: y, label: `Năm ${y}` }))}
        onChange={(y) => {
          // Giữ nguyên mốc đang chọn, chỉ đổi năm
          const from = value?.[0]?.month() ?? 0;
          const to = value?.[1] && value[1].year() === value[0].year() ? value[1].month() : from;
          pick(y, from, to);
        }}
      />
      {PERIODS.map(([label, from, to]) => (
        <Button key={label} size="small" type={isActive(from, to) ? "primary" : "default"} onClick={() => pick(year, from, to)}>
          {label}
        </Button>
      ))}
    </Flex>
  );
};

/** Lưới ô chọn cột: bấm cả ô để bật/tắt (dùng như input của Form.Item) */
const ColumnPicker = ({
  value = [],
  onChange,
  options,
}: {
  value?: string[];
  onChange?: (v: string[]) => void;
  options: Option[];
}) => (
  <div className="col-picker" role="group">
    {options.map((o) => {
      const on = value.includes(o.value);
      return (
        <button
          key={o.value}
          type="button"
          role="checkbox"
          aria-checked={on}
          className={`col-option${on ? " is-on" : ""}`}
          onClick={() => onChange?.(on ? value.filter((v) => v !== o.value) : options.map((x) => x.value).filter((v) => v === o.value || value.includes(v)))}
        >
          <span className="col-check">
            <CheckOutlined />
          </span>
          <span className="col-label">{o.label}</span>
        </button>
      );
    })}
  </div>
);

/** Popup chọn bộ lọc + cột trước khi xuất Excel */
export default function ExportExcelModal<T>(props: Props<T>) {
  const { open, onClose, name, defaultTitle, fields, initialValues, columns, hiddenColumns = [], load, summary } = props;
  const { message } = App.useApp();
  const { user } = useAuth();
  const [form] = Form.useForm();
  const values = Form.useWatch([], form) as ExportValues | undefined;
  const [debounced, setDebounced] = useState<ExportValues | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue({
      ...initialValues,
      __title: defaultTitle,
      __columns: columns.map((c) => c.key).filter((k) => !hiddenColumns.includes(k)),
      __summary: true,
      __signature: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Chỉ lấy phần bộ lọc (không gồm tuỳ chọn trình bày) để đếm số dòng
  const filterValues = useMemo(() => {
    if (!values) return null;
    const out: ExportValues = {};
    fields.forEach((f) => (out[f.name] = values[f.name]));
    return out;
  }, [values, fields]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(filterValues), 400);
    return () => clearTimeout(t);
  }, [filterValues]);

  const preview = useQuery({
    queryKey: ["export-preview", name, JSON.stringify(debounced, (_, v) => (dayjs.isDayjs(v) ? v.format("YYYY-MM-DD") : v))],
    queryFn: () => load(debounced!),
    enabled: open && !!debounced,
    staleTime: 30_000,
  });

  const describeFilters = (v: ExportValues) =>
    fields.flatMap((f) => {
      const raw = v[f.name];
      if (raw === undefined || raw === null || raw === "" || (Array.isArray(raw) && !raw.length)) return [];
      if (f.type === "text") return [{ label: f.label, value: `"${String(raw)}"` }];
      if (f.type !== "multi" && f.type !== "single") return [];
      const opts: Option[] = f.options;
      const list = (Array.isArray(raw) ? raw : [raw]).map((x) => opts.find((o) => o.value === x)?.label ?? String(x));
      return [{ label: f.label, value: list.join(", ") }];
    });

  const submit = async () => {
    const v = await form.validateFields();
    const keys: string[] = v.__columns || [];
    if (!keys.length) return message.warning("Chọn ít nhất một cột để xuất");
    setExporting(true);
    try {
      const all = { ...form.getFieldsValue(true) } as ExportValues;
      const rows = preview.data && debounced && JSON.stringify(debounced) === JSON.stringify(filterValues) ? preview.data : await load(all);
      const rangeField = fields.find((f) => f.type === "monthRange" || f.type === "dateRange");
      const period = rangeField ? describeRange(rangeField, all[rangeField.name]) : "";
      const title = String(all.__title || defaultTitle).trim();
      await exportReport<T>({
        filename: `${slugFile(name)}${period ? `-${slugFile(period.replace(/^(Từ |tháng )/, ""))}` : ""}-${dayjs().format("YYYYMMDD-HHmm")}.xlsx`,
        sheetName: name,
        title,
        subtitle: period ? `${rangeField!.type === "monthRange" ? "Kỳ báo cáo" : "Thời gian"}: ${period}` : `Tính đến ngày ${dayjs().format("DD/MM/YYYY")}`,
        filters: describeFilters(all),
        summary: all.__summary ? summary?.(rows) : undefined,
        columns: columns.filter((c) => keys.includes(c.key)),
        rows,
        author: user?.name,
        signature: !!all.__signature,
      });
      message.success(`Đã xuất ${rows.length} dòng ra Excel`);
      onClose();
    } catch (e) {
      message.error((e as Error)?.message || "Xuất Excel thất bại");
    } finally {
      setExporting(false);
    }
  };

  const selected = (values?.__columns as string[] | undefined) || [];

  return (
    <Modal
      open={open}
      onCancel={onClose}
      onOk={submit}
      okText="Xuất Excel"
      cancelText="Huỷ"
      okButtonProps={{ icon: <FileExcelOutlined />, loading: exporting }}
      width={720}
      destroyOnHidden
      title={
        <Flex align="center" gap={10}>
          <span className="stat-icon" style={{ width: 34, height: 34, fontSize: 16, color: "#16A34A", background: "#16A34A14" }}>
            <FileExcelOutlined />
          </span>
          <div>
            <div>Xuất Excel · {name}</div>
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
              Chọn dữ liệu cần xuất — file có logo, thời gian xuất, người xuất và chữ ký
            </Text>
          </div>
        </Flex>
      }
    >
      <Form form={form} layout="vertical" requiredMark={false} className="export-form">
        <div className="export-section">Bộ lọc dữ liệu</div>
        <Row gutter={12}>
          {fields.map((f) => (
            <Col xs={24} sm={f.type === "monthRange" || f.type === "dateRange" ? 24 : 12} key={f.name}>
              <Form.Item name={f.name} label={f.label}>
                {f.type === "multi" || f.type === "single" ? (
                  <Select
                    mode={f.type === "multi" ? "multiple" : undefined}
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    maxTagCount="responsive"
                    placeholder={f.placeholder || "Tất cả"}
                    options={f.options}
                  />
                ) : f.type === "text" ? (
                  <Input allowClear placeholder={f.placeholder} />
                ) : (
                  <DatePicker.RangePicker popupAlign={POPUP_FIT}
                    picker={f.type === "monthRange" ? "month" : "date"}
                    format={f.type === "monthRange" ? "MM/YYYY" : "DD/MM/YYYY"}
                    allowClear={false}
                    style={{ width: "100%" }}
                    placeholder={(f.placeholder as [string, string] | undefined) || ["Từ", "Đến"]}
                    presets={
                      f.type === "monthRange"
                        ? [
                            { label: "Tháng này", value: [dayjs(), dayjs()] },
                            { label: "Tháng trước", value: [dayjs().subtract(1, "month"), dayjs().subtract(1, "month")] },
                            { label: "Quý này", value: [dayjs().month(Math.floor(dayjs().month() / 3) * 3), dayjs()] },
                            { label: "6 tháng gần đây", value: [dayjs().subtract(5, "month"), dayjs()] },
                            { label: "Năm nay", value: [dayjs().startOf("year"), dayjs()] },
                          ]
                        : undefined
                    }
                    disabledDate={
                      f.type === "monthRange"
                        ? (d, info) => !!info.from && Math.abs(d.diff(info.from, "month")) >= MONTHS_MAX
                        : undefined
                    }
                  />
                )}
              </Form.Item>
              {f.type === "monthRange" && (
                <Form.Item noStyle shouldUpdate={(a, b) => a[f.name] !== b[f.name]}>
                  {() => (
                    <PeriodQuickPick
                      value={form.getFieldValue(f.name)}
                      onPick={(v) => form.setFieldValue(f.name, v)}
                    />
                  )}
                </Form.Item>
              )}
            </Col>
          ))}
        </Row>

        <div className="export-section">
          Cột dữ liệu
          <span className="export-count">
            {selected.length}/{columns.length}
          </span>
          <button
            type="button"
            className="export-link"
            onClick={() => form.setFieldValue("__columns", selected.length === columns.length ? [] : columns.map((c) => c.key))}
          >
            {selected.length === columns.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
          </button>
        </div>
        <Form.Item name="__columns" style={{ marginBottom: 16 }}>
          <ColumnPicker options={columns.map((c) => ({ value: c.key, label: c.header }))} />
        </Form.Item>

        <div className="export-section">Trình bày</div>
        <Form.Item name="__title" label="Tiêu đề báo cáo" rules={[{ required: true, message: "Nhập tiêu đề" }]}>
          <Input maxLength={120} />
        </Form.Item>
        <Flex gap={24} wrap>
          <label className="export-switch">
            <Form.Item name="__summary" valuePropName="checked" noStyle>
              <Switch size="small" />
            </Form.Item>
            Khối số liệu tổng hợp
          </label>
          <label className="export-switch">
            <Form.Item name="__signature" valuePropName="checked" noStyle>
              <Switch size="small" />
            </Form.Item>
            Chữ ký người lập biểu
          </label>
        </Flex>

        <div className="export-preview">
          {preview.isFetching ? (
            <Spin size="small" />
          ) : preview.isError ? (
            <Text type="danger">Không tải được dữ liệu xem trước</Text>
          ) : (
            <Text>
              Sẽ xuất <b>{preview.data?.length ?? 0}</b> dòng · <b>{selected.length}</b> cột
            </Text>
          )}
        </div>
      </Form>
    </Modal>
  );
}
