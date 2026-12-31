import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Col,
  DatePicker,
  Empty,
  Flex,
  Form,
  Input,
  Modal,
  Row,
  Segmented,
  Select,
  Spin,
  Switch,
  Table,
  Tag,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  CheckOutlined,
  EyeOutlined,
  FileExcelOutlined,
  FilterOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { useAuth } from "@/auth/AuthContext";
import { POPUP_FIT } from "@/components/common";
import ReportTemplateBar from "@/components/ReportTemplateBar";
import { DATE_FMT, MONEY_FMT, exportReport, slugFile, type ExcelColumn, type ExcelReport, type ExcelValue } from "@/utils/excel";
import { printPreviewTable } from "@/utils/printPreview";
import type { ReportTemplateModule } from "@/types";

const { Text, Title } = Typography;

type Option = { value: string; label: string };
export type PeriodMode = "month" | "day" | "pick";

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
  /** Phân hệ lưu mẫu báo cáo (TM / GD / CM / PY / USERS) */
  templateModule?: ReportTemplateModule;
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

/** Khoá phụ cho trường kỳ báo cáo */
export const byDayKey = (name: string) => `${name}ByDay`;
export const modeKey = (name: string) => `${name}Mode`;
export const pickYearKey = (name: string) => `${name}PickYear`;
export const pickMonthsKey = (name: string) => `${name}PickMonths`;

export const getPeriodMode = (v: ExportValues, name = "range"): PeriodMode => {
  const explicit = v[modeKey(name)] as PeriodMode | undefined;
  if (explicit === "month" || explicit === "day" || explicit === "pick") return explicit;
  return v[byDayKey(name)] ? "day" : "month";
};

/**
 * Danh sách (m, y) cần tải cho hàm load — hỗ trợ cả:
 * - "month" / "day": khoảng từ-đến
 * - "pick": tích chọn nhiều tháng rời rạc trong năm
 */
export const monthsInValues = (v: ExportValues, name = "range"): { m: number; y: number }[] => {
  const mode = getPeriodMode(v, name);
  if (mode === "pick") {
    const y = Number(v[pickYearKey(name)]) || dayjs().year();
    const raw = Array.isArray(v[pickMonthsKey(name)]) ? (v[pickMonthsKey(name)] as number[]) : [];
    const uniq = [...new Set(raw.map(Number).filter((m) => Number.isInteger(m) && m >= 1 && m <= 12))].sort((a, b) => a - b);
    return uniq.map((m) => ({ m, y }));
  }
  return monthsInRange(v[name] as [Dayjs, Dayjs] | undefined);
};

/**
 * Bộ lọc ngày cho hàm load: chỉ lọc theo ngày khi đang ở chế độ "Theo ngày".
 */
export const dayFilter = (v: ExportValues, name = "range") => {
  const mode = getPeriodMode(v, name);
  const r = v[name] as [Dayjs, Dayjs] | undefined;
  if (mode !== "day" || !r?.[0] || !r?.[1]) return () => true;
  const a = r[0].startOf("day");
  const b = r[1].endOf("day");
  return (d?: string | null) => !!d && !dayjs(d).isBefore(a) && !dayjs(d).isAfter(b);
};

const describeRange = (f: ExportField, all: ExportValues) => {
  if (f.type === "monthRange") {
    const mode = getPeriodMode(all, f.name);
    if (mode === "pick") {
      const y = Number(all[pickYearKey(f.name)]) || dayjs().year();
      const ms = monthsInValues(all, f.name).map((x) => x.m);
      if (!ms.length) return `Năm ${y} (chưa chọn tháng)`;
      if (ms.length === 12) return `Cả năm ${y}`;
      return `Tháng ${ms.join(", ")} năm ${y}`;
    }
    const [a, b] = (all[f.name] as [Dayjs, Dayjs] | undefined) || [];
    if (!a || !b) return "";
    const monthly = mode === "month";
    const fmt = monthly ? "MM/YYYY" : "DD/MM/YYYY";
    const unit = monthly ? "tháng " : "";
    return a.format(fmt) === b.format(fmt) ? `${unit}${a.format(fmt)}` : `Từ ${unit}${a.format(fmt)} đến ${unit}${b.format(fmt)}`;
  }
  const [a, b] = (all[f.name] as [Dayjs, Dayjs] | undefined) || [];
  if (!a || !b) return "";
  return a.format("DD/MM/YYYY") === b.format("DD/MM/YYYY")
    ? a.format("DD/MM/YYYY")
    : `Từ ${a.format("DD/MM/YYYY")} đến ${b.format("DD/MM/YYYY")}`;
};

/** Các mốc thời gian chọn nhanh trong 1 năm: [nhãn, tháng bắt đầu, tháng kết thúc] (0-11) */
const PERIODS: [string, number, number][] = [
  ["Quý I", 0, 2],
  ["Quý II", 3, 5],
  ["Quý III", 6, 8],
  ["Quý IV", 9, 11],
  ["6 tháng đầu", 0, 5],
  ["6 tháng cuối", 6, 11],
  ["Cả năm", 0, 11],
];

/** Định dạng hiển thị giá trị ExcelColumn trên bảng xem trước */
const formatCell = (val: ExcelValue, numFmt?: string): string => {
  if (val === null || val === undefined || val === "") return "";
  if (val instanceof Date) {
    // xlDate dùng UTC date để tránh lệch múi giờ
    const dd = String(val.getUTCDate()).padStart(2, "0");
    const mm = String(val.getUTCMonth() + 1).padStart(2, "0");
    const yyyy = val.getUTCFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  if (typeof val === "number") {
    if (numFmt === MONEY_FMT) return `${val.toLocaleString("vi-VN")} ₫`;
    if (numFmt === DATE_FMT) return String(val);
    return val.toLocaleString("vi-VN");
  }
  return String(val);
};

/** Chọn nhanh kỳ báo cáo theo tháng / quý / 6 tháng / năm */
const PeriodQuickPick = ({
  value,
  onPick,
  byDay,
}: {
  value?: [Dayjs, Dayjs];
  onPick: (v: [Dayjs, Dayjs]) => void;
  byDay?: boolean;
}) => {
  const year = value?.[0]?.year() ?? dayjs().year();
  const isActive = (from: number, to: number) =>
    !!value?.[0] &&
    !!value?.[1] &&
    value[0].year() === year &&
    value[1].year() === year &&
    value[0].month() === from &&
    value[1].month() === to;
  const pick = (y: number, from: number, to: number) =>
    onPick([
      dayjs().year(y).month(from).startOf("month"),
      byDay ? dayjs().year(y).month(to).endOf("month").startOf("day") : dayjs().year(y).month(to).startOf("month"),
    ]);
  return (
    <Flex wrap gap={6} align="center" style={{ marginTop: -8, marginBottom: 14 }}>
      <DatePicker
        picker="year"
        size="small"
        allowClear={false}
        popupAlign={POPUP_FIT}
        value={dayjs().year(year)}
        format={(d) => `Năm ${d.year()}`}
        style={{ width: 112 }}
        onChange={(d) => {
          if (!d) return;
          const from = value?.[0]?.month() ?? 0;
          const to = value?.[1] && value[1].year() === value[0].year() ? value[1].month() : from;
          pick(d.year(), from, to);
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

/**
 * Kỳ báo cáo 3 chế độ:
 * - "month": khoảng từ tháng → đến tháng
 * - "day": khoảng từ ngày → đến ngày
 * - "pick": tích chọn nhiều tháng rời rạc (T1..T12) trong năm
 */
const PeriodRange = ({
  form,
  name,
  placeholder,
  value,
  onChange,
}: {
  form: ReturnType<typeof Form.useForm>[0];
  name: string;
  placeholder?: [string, string];
  value?: [Dayjs, Dayjs];
  onChange?: (v: [Dayjs, Dayjs]) => void;
}) => {
  const rawMode = Form.useWatch(modeKey(name), { form, preserve: true }) as PeriodMode | undefined;
  const legacyByDay = !!Form.useWatch(byDayKey(name), { form, preserve: true });
  const mode: PeriodMode = rawMode || (legacyByDay ? "day" : "month");
  const pickYear = (Form.useWatch(pickYearKey(name), { form, preserve: true }) as number | undefined) || value?.[0]?.year() || dayjs().year();
  const pickMonths = (Form.useWatch(pickMonthsKey(name), { form, preserve: true }) as number[] | undefined) || [];

  const switchMode = (next: PeriodMode) => {
    form.setFieldValue(modeKey(name), next);
    form.setFieldValue(byDayKey(name), next === "day");
    if (next === "pick") {
      if (!pickMonths.length) {
        const y = value?.[0]?.year() ?? dayjs().year();
        const ms = value?.[0] && value?.[1] && value[0].year() === value[1].year()
          ? Array.from({ length: value[1].month() - value[0].month() + 1 }, (_, i) => value[0].month() + i + 1)
          : [dayjs().month() + 1];
        form.setFieldValue(pickYearKey(name), y);
        form.setFieldValue(pickMonthsKey(name), ms);
      }
      return;
    }
    if (!value?.[0] || !value?.[1]) return;
    onChange?.(
      next === "day"
        ? [value[0].startOf("month"), value[1].endOf("month").startOf("day")]
        : [value[0].startOf("month"), value[1].startOf("month")],
    );
  };

  const toggleMonth = (m: number) => {
    const next = pickMonths.includes(m)
      ? pickMonths.filter((x) => x !== m)
      : [...pickMonths, m].sort((a, b) => a - b);
    form.setFieldValue(pickMonthsKey(name), next);
  };

  const setQuickMonths = (from: number, to: number) => {
    const arr = Array.from({ length: to - from + 1 }, (_, i) => from + i + 1);
    form.setFieldValue(pickMonthsKey(name), arr);
  };

  return (
    <Flex vertical gap={10}>
      <Flex gap={8} wrap align="center">
        <Segmented<PeriodMode>
          value={mode}
          onChange={switchMode}
          options={[
            { value: "month", label: "Khoảng tháng" },
            { value: "day", label: "Theo ngày" },
            { value: "pick", label: "Chọn nhiều tháng" },
          ]}
        />

        {mode !== "pick" && (
          <DatePicker.RangePicker
            popupAlign={POPUP_FIT}
            picker={mode === "day" ? "date" : "month"}
            format={mode === "day" ? "DD/MM/YYYY" : "MM/YYYY"}
            allowClear={false}
            style={{ flex: "1 1 260px" }}
            value={value}
            onChange={(v) => v?.[0] && v?.[1] && onChange?.([v[0], v[1]])}
            placeholder={placeholder || (mode === "day" ? ["Từ ngày", "Đến ngày"] : ["Từ tháng", "Đến tháng"])}
            presets={
              mode === "day"
                ? [
                    { label: "Hôm nay", value: [dayjs().startOf("day"), dayjs().startOf("day")] },
                    { label: "7 ngày qua", value: [dayjs().subtract(6, "day").startOf("day"), dayjs().startOf("day")] },
                    { label: "Tuần này", value: [dayjs().startOf("week"), dayjs().endOf("week").startOf("day")] },
                    { label: "Tháng này", value: [dayjs().startOf("month"), dayjs().endOf("month").startOf("day")] },
                    { label: "30 ngày qua", value: [dayjs().subtract(29, "day").startOf("day"), dayjs().startOf("day")] },
                  ]
                : [
                    { label: "Tháng này", value: [dayjs(), dayjs()] },
                    { label: "Tháng trước", value: [dayjs().subtract(1, "month"), dayjs().subtract(1, "month")] },
                    { label: "Quý này", value: [dayjs().month(Math.floor(dayjs().month() / 3) * 3), dayjs()] },
                    { label: "6 tháng gần đây", value: [dayjs().subtract(5, "month"), dayjs()] },
                    { label: "Năm nay", value: [dayjs().startOf("year"), dayjs()] },
                  ]
            }
            disabledDate={(d, info) => !!info.from && Math.abs(d.diff(info.from, "month")) >= MONTHS_MAX}
          />
        )}

        {mode === "pick" && (
          <DatePicker
            picker="year"
            allowClear={false}
            popupAlign={POPUP_FIT}
            value={dayjs().year(pickYear)}
            format={(d) => `Năm ${d.year()}`}
            style={{ width: 120 }}
            onChange={(d) => d && form.setFieldValue(pickYearKey(name), d.year())}
          />
        )}
      </Flex>

      {mode === "pick" && (
        <div className="month-pick-box">
          <div className="month-pick-grid">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const on = pickMonths.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  className={`month-pick-pill${on ? " is-on" : ""}`}
                  onClick={() => toggleMonth(m)}
                >
                  Tháng {m}
                </button>
              );
            })}
          </div>
          <Flex wrap gap={6} style={{ marginTop: 8 }}>
            {PERIODS.map(([label, from, to]) => (
              <Button key={label} size="small" onClick={() => setQuickMonths(from, to)}>
                {label}
              </Button>
            ))}
            <Button size="small" type="text" onClick={() => form.setFieldValue(pickMonthsKey(name), [])}>
              Bỏ chọn
            </Button>
          </Flex>
        </div>
      )}
    </Flex>
  );
};

/** Lưới ô chọn cột: bấm cả ô để bật/tắt */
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
          onClick={() =>
            onChange?.(
              on
                ? value.filter((v) => v !== o.value)
                : options.map((x) => x.value).filter((v) => v === o.value || value.includes(v)),
            )
          }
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

/** Popup báo cáo động: chọn mốc thời gian, bộ lọc, cột → xem trước kết quả → lưu mẫu / in / xuất Excel */
export default function ExportExcelModal<T>(props: Props<T>) {
  const { open, onClose, name, templateModule, defaultTitle, fields, initialValues, columns, hiddenColumns = [], load, summary } = props;
  const { message } = App.useApp();
  const { user } = useAuth();
  const [form] = Form.useForm();
  const values = Form.useWatch([], { form, preserve: true }) as ExportValues | undefined;
  const [debounced, setDebounced] = useState<ExportValues | null>(null);
  const [exporting, setExporting] = useState(false);
  const [tab, setTab] = useState<"config" | "preview">("config");
  const [previewSearch, setPreviewSearch] = useState("");

  const buildDefaults = (): ExportValues => {
    const extra: ExportValues = {};
    fields.forEach((f) => {
      if (f.type === "monthRange") {
        const initRange = initialValues[f.name] as [Dayjs, Dayjs] | undefined;
        extra[modeKey(f.name)] = "month";
        extra[byDayKey(f.name)] = false;
        extra[pickYearKey(f.name)] = initRange?.[0]?.year() ?? dayjs().year();
        extra[pickMonthsKey(f.name)] = [(initRange?.[0]?.month() ?? dayjs().month()) + 1];
      }
    });
    return {
      ...initialValues,
      ...extra,
      __title: defaultTitle,
      __columns: columns.map((c) => c.key).filter((k) => !hiddenColumns.includes(k)),
      __summary: true,
      __signature: true,
    };
  };

  useEffect(() => {
    if (!open) return;
    setTab("config");
    setPreviewSearch("");
    form.resetFields();
    form.setFieldsValue(buildDefaults());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Chỉ lấy phần bộ lọc (không gồm tuỳ chọn trình bày) để tải dữ liệu xem trước
  const filterValues = useMemo(() => {
    if (!values) return null;
    const out: ExportValues = {};
    fields.forEach((f) => {
      out[f.name] = values[f.name];
      if (f.type === "monthRange") {
        out[modeKey(f.name)] = getPeriodMode(values, f.name);
        out[byDayKey(f.name)] = getPeriodMode(values, f.name) === "day";
        out[pickYearKey(f.name)] = values[pickYearKey(f.name)];
        out[pickMonthsKey(f.name)] = values[pickMonthsKey(f.name)];
      }
    });
    return out;
  }, [values, fields]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(filterValues), 350);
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

  /** Đóng gói cấu hình form thành JSON thuần để lưu mẫu */
  const serializeConfig = (): Record<string, unknown> => {
    const all = form.getFieldsValue(true) as ExportValues;
    const out: Record<string, unknown> = {
      __title: all.__title,
      __columns: all.__columns,
      __summary: !!all.__summary,
      __signature: !!all.__signature,
    };
    fields.forEach((f) => {
      const val = all[f.name];
      if (f.type === "monthRange" || f.type === "dateRange") {
        const pair = val as [Dayjs, Dayjs] | undefined;
        out[f.name] = pair?.[0] && pair?.[1] ? [pair[0].format("YYYY-MM-DD"), pair[1].format("YYYY-MM-DD")] : null;
        if (f.type === "monthRange") {
          out[modeKey(f.name)] = getPeriodMode(all, f.name);
          out[byDayKey(f.name)] = getPeriodMode(all, f.name) === "day";
          out[pickYearKey(f.name)] = all[pickYearKey(f.name)];
          out[pickMonthsKey(f.name)] = all[pickMonthsKey(f.name)];
        }
      } else {
        out[f.name] = val ?? null;
      }
    });
    return out;
  };

  /** Áp dụng cấu hình từ mẫu đã lưu vào form */
  const applyConfig = (cfg: Record<string, unknown>) => {
    const next: ExportValues = buildDefaults();
    fields.forEach((f) => {
      if (cfg[f.name] !== undefined) {
        if (f.type === "monthRange" || f.type === "dateRange") {
          const arr = cfg[f.name] as [string, string] | null;
          if (Array.isArray(arr) && arr[0] && arr[1]) next[f.name] = [dayjs(arr[0]), dayjs(arr[1])];
        } else {
          next[f.name] = cfg[f.name] ?? undefined;
        }
      }
      if (f.type === "monthRange") {
        if (cfg[modeKey(f.name)]) next[modeKey(f.name)] = cfg[modeKey(f.name)];
        if (cfg[byDayKey(f.name)] !== undefined) next[byDayKey(f.name)] = !!cfg[byDayKey(f.name)];
        if (cfg[pickYearKey(f.name)]) next[pickYearKey(f.name)] = Number(cfg[pickYearKey(f.name)]);
        if (Array.isArray(cfg[pickMonthsKey(f.name)])) next[pickMonthsKey(f.name)] = cfg[pickMonthsKey(f.name)];
      }
    });
    if (typeof cfg.__title === "string" && cfg.__title.trim()) next.__title = cfg.__title;
    if (Array.isArray(cfg.__columns)) {
      const valid = new Set(columns.map((c) => c.key));
      const kept = (cfg.__columns as string[]).filter((k) => valid.has(k));
      if (kept.length) next.__columns = kept;
    }
    if (cfg.__summary !== undefined) next.__summary = !!cfg.__summary;
    if (cfg.__signature !== undefined) next.__signature = !!cfg.__signature;
    form.setFieldsValue(next);
  };

  const resetCriteria = () => {
    form.resetFields();
    form.setFieldsValue(buildDefaults());
    setPreviewSearch("");
    message.info("Đã đặt lại tiêu chí mặc định");
  };

  const selectedKeys = (values?.__columns as string[] | undefined) || [];
  const activeCols = useMemo(() => columns.filter((c) => selectedKeys.includes(c.key)), [columns, selectedKeys]);

  const rawRows = preview.data || [];
  const rangeField = fields.find((f) => f.type === "monthRange" || f.type === "dateRange");
  const periodText = rangeField && values ? describeRange(rangeField, values) : "";
  const activeFilters = values ? describeFilters(values) : [];
  const summaryCards = useMemo(() => (values?.__summary && summary ? summary(rawRows) : undefined), [values?.__summary, summary, rawRows]);

  // Dựng dữ liệu bảng xem trước (đã format sẵn từng ô theo đúng ExcelColumn)
  type PreviewRow = { __key: string; __stt: number; [k: string]: string | number };
  const previewRows = useMemo<PreviewRow[]>(() => {
    return rawRows.map((row, idx) => {
      const r: PreviewRow = { __key: String((row as { _id?: string })?._id || idx), __stt: idx + 1 };
      activeCols.forEach((c) => {
        r[c.key] = formatCell(c.value(row, idx), c.numFmt);
      });
      return r;
    });
  }, [rawRows, activeCols]);

  const filteredPreviewRows = useMemo(() => {
    const q = previewSearch.trim().toLowerCase();
    if (!q) return previewRows;
    return previewRows.filter((r) => activeCols.some((c) => String(r[c.key] || "").toLowerCase().includes(q)));
  }, [previewRows, previewSearch, activeCols]);

  // Tính dòng tổng cộng cho các cột có total: "sum"
  const columnTotals = useMemo(() => {
    const map = new Map<string, string>();
    let hasAny = false;
    activeCols.forEach((c) => {
      if (c.total !== "sum") return;
      hasAny = true;
      const sum = rawRows.reduce((acc, row, idx) => {
        const v = c.value(row, idx);
        return acc + (typeof v === "number" ? v : 0);
      }, 0);
      map.set(c.key, formatCell(sum, c.numFmt));
    });
    return hasAny ? map : null;
  }, [activeCols, rawRows]);

  const tableColumns = useMemo<ColumnsType<PreviewRow>>(
    () => [
      {
        title: "STT",
        dataIndex: "__stt",
        width: 58,
        align: "center",
        fixed: "left",
      },
      ...activeCols.map((c) => ({
        title: c.header,
        dataIndex: c.key,
        width: Math.min(Math.max((c.width || 16) * 8.5, 100), 340),
        align: (c.align || "left") as "left" | "center" | "right",
        render: (val: string) => <span style={{ whiteSpace: "pre-line" }}>{val || <Text type="secondary">—</Text>}</span>,
      })),
    ],
    [activeCols],
  );

  const submitExport = async () => {
    const v = await form.validateFields();
    const keys: string[] = v.__columns || [];
    if (!keys.length) return message.warning("Chọn ít nhất một cột để xuất");
    setExporting(true);
    try {
      const all = { ...form.getFieldsValue(true) } as ExportValues;
      const rows =
        preview.data && debounced && JSON.stringify(debounced) === JSON.stringify(filterValues)
          ? preview.data
          : await load(all);
      const period = rangeField ? describeRange(rangeField, all) : "";
      const title = String(all.__title || defaultTitle).trim();
      await exportReport<T>({
        filename: `${slugFile(name)}${period ? `-${slugFile(period.replace(/^(Từ |tháng )/, ""))}` : ""}-${dayjs().format("YYYYMMDD-HHmm")}.xlsx`,
        sheetName: name,
        title,
        subtitle: period
          ? `${rangeField!.type === "monthRange" ? "Kỳ báo cáo" : "Thời gian"}: ${period}`
          : `Tính đến ngày ${dayjs().format("DD/MM/YYYY")}`,
        filters: describeFilters(all),
        summary: all.__summary ? summary?.(rows) : undefined,
        columns: columns.filter((c) => keys.includes(c.key)),
        rows,
        author: user?.name,
        signature: !!all.__signature,
      });
      message.success(`Đã xuất ${rows.length} dòng ra Excel`);
    } catch (e) {
      message.error((e as Error)?.message || "Xuất Excel thất bại");
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    if (!activeCols.length) return message.warning("Chọn ít nhất một cột để in");
    const all = form.getFieldsValue(true) as ExportValues;
    const title = String(all.__title || defaultTitle).trim();
    const period = rangeField ? describeRange(rangeField, all) : "";
    printPreviewTable({
      title,
      subtitle: period ? `Kỳ báo cáo: ${period}` : `Tính đến ngày ${dayjs().format("DD/MM/YYYY")}`,
      filters: describeFilters(all),
      summary: all.__summary ? summary?.(rawRows) : undefined,
      headers: [
        { label: "STT", align: "center" },
        ...activeCols.map((c) => ({ label: c.header, align: c.align })),
      ],
      rows: previewRows.map((r) => [r.__stt, ...activeCols.map((c) => r[c.key] ?? "")]),
      totals: columnTotals
        ? ["", ...activeCols.map((c, idx) => (idx === 0 ? "Tổng cộng" : columnTotals.get(c.key) ?? ""))]
        : undefined,
      author: user?.name,
      signature: !!all.__signature,
    });
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={
        <Flex justify="space-between" align="center" wrap gap={8}>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {preview.isFetching ? (
              <>
                <Spin size="small" style={{ marginRight: 8 }} />
                Đang tổng hợp dữ liệu…
              </>
            ) : (
              <>
                Kết quả hiện tại: <b>{rawRows.length}</b> dòng · <b>{activeCols.length}</b> cột
              </>
            )}
          </Text>
          <Flex gap={8}>
            <Button onClick={onClose}>Đóng</Button>
            {tab === "config" ? (
              <Button type="primary" icon={<EyeOutlined />} onClick={() => setTab("preview")} disabled={!activeCols.length}>
                Xem trước kết quả ({rawRows.length})
              </Button>
            ) : (
              <Button icon={<FilterOutlined />} onClick={() => setTab("config")}>
                Chỉnh tiêu chí
              </Button>
            )}
            <Button
              type="primary"
              icon={<FileExcelOutlined />}
              loading={exporting}
              disabled={!activeCols.length}
              onClick={submitExport}
              style={{ background: "#16A34A", borderColor: "#16A34A" }}
            >
              Xuất Excel
            </Button>
          </Flex>
        </Flex>
      }
      width="min(1160px, 96vw)"
      styles={{ body: { maxHeight: "76vh", overflowY: "auto", paddingTop: 12 } }}
      destroyOnHidden
      title={
        <Flex align="center" gap={10}>
          <span className="stat-icon" style={{ width: 34, height: 34, fontSize: 16, color: "#16A34A", background: "#16A34A14" }}>
            <FileExcelOutlined />
          </span>
          <div>
            <div>Báo cáo động & Xuất Excel · {name}</div>
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
              Tích chọn mốc thời gian, bộ lọc và trường thông tin → xem trước kết quả ngay trên màn hình → xuất Excel khi cần
            </Text>
          </div>
        </Flex>
      }
    >
      <ReportTemplateBar
        module={templateModule}
        open={open}
        getConfig={serializeConfig}
        onApply={(cfg, tpl) => {
          applyConfig(cfg);
          message.success(`Đã áp dụng mẫu "${tpl.name}"`);
        }}
        onReset={resetCriteria}
        onExport={submitExport}
        exporting={exporting}
        exportDisabled={!activeCols.length}
        onPrint={handlePrint}
        printDisabled={!activeCols.length || preview.isFetching}
      />

      <Flex justify="space-between" align="center" wrap gap={10} style={{ marginBottom: 14 }}>
        <Segmented<"config" | "preview">
          value={tab}
          onChange={setTab}
          options={[
            {
              value: "config",
              icon: <FilterOutlined />,
              label: "Tiêu chí & trường thông tin",
            },
            {
              value: "preview",
              icon: <EyeOutlined />,
              label: `Xem trước kết quả (${preview.isFetching ? "…" : rawRows.length} dòng)`,
            },
          ]}
        />
        {tab === "preview" && (
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Tìm nhanh trong bảng xem trước…"
            value={previewSearch}
            onChange={(e) => setPreviewSearch(e.target.value)}
            style={{ width: 260 }}
          />
        )}
      </Flex>

      {/* Giữ Form luôn mount (ẩn bằng display:none khi xem trước) để không mất giá trị các trường */}
      <div style={{ display: tab === "config" ? "block" : "none" }}>
        <Form form={form} layout="vertical" requiredMark={false} className="export-form">
          <div className="export-section">Mốc thời gian & bộ lọc dữ liệu</div>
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
                  ) : f.type === "monthRange" ? (
                    <PeriodRange form={form} name={f.name} placeholder={f.placeholder} />
                  ) : (
                    <DatePicker.RangePicker
                      popupAlign={POPUP_FIT}
                      format="DD/MM/YYYY"
                      allowClear={false}
                      style={{ width: "100%" }}
                      placeholder={(f.placeholder as [string, string] | undefined) || ["Từ", "Đến"]}
                    />
                  )}
                </Form.Item>
                {f.type === "monthRange" && (
                  <Form.Item
                    noStyle
                    shouldUpdate={(a, b) =>
                      a[f.name] !== b[f.name] || a[modeKey(f.name)] !== b[modeKey(f.name)] || a[byDayKey(f.name)] !== b[byDayKey(f.name)]
                    }
                  >
                    {() => {
                      const m = getPeriodMode(form.getFieldsValue(true) as ExportValues, f.name);
                      if (m === "pick") return null;
                      return (
                        <PeriodQuickPick
                          value={form.getFieldValue(f.name)}
                          byDay={m === "day"}
                          onPick={(v) => form.setFieldValue(f.name, v)}
                        />
                      );
                    }}
                  </Form.Item>
                )}
              </Col>
            ))}
          </Row>

          <div className="export-section">
            Trường thông tin hiển thị & xuất
            <span className="export-count">
              {selectedKeys.length}/{columns.length}
            </span>
            <button
              type="button"
              className="export-link"
              onClick={() =>
                form.setFieldValue("__columns", selectedKeys.length === columns.length ? [] : columns.map((c) => c.key))
              }
            >
              {selectedKeys.length === columns.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
            </button>
          </div>
          <Form.Item name="__columns" style={{ marginBottom: 16 }}>
            <ColumnPicker options={columns.map((c) => ({ value: c.key, label: c.header }))} />
          </Form.Item>

          <div className="export-section">Trình bày báo cáo</div>
          <Row gutter={12} align="middle">
            <Col xs={24} md={14}>
              <Form.Item name="__title" label="Tiêu đề báo cáo" rules={[{ required: true, message: "Nhập tiêu đề" }]}>
                <Input maxLength={120} />
              </Form.Item>
            </Col>
            <Col xs={24} md={10}>
              <Flex gap={20} wrap style={{ paddingTop: 10 }}>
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
            </Col>
          </Row>

          <div className="export-preview">
            {preview.isFetching ? (
              <Spin size="small" />
            ) : preview.isError ? (
              <Text type="danger">Không tải được dữ liệu xem trước</Text>
            ) : (
              <Flex justify="space-between" align="center" wrap gap={10} style={{ width: "100%" }}>
                <Text>
                  Tìm thấy <b>{rawRows.length}</b> dòng dữ liệu · <b>{selectedKeys.length}</b> trường thông tin đã chọn
                </Text>
                <Button size="small" type="primary" icon={<EyeOutlined />} onClick={() => setTab("preview")} disabled={!activeCols.length}>
                  Xem bảng kết quả
                </Button>
              </Flex>
            )}
          </div>
        </Form>
      </div>

      {/* MÀN HÌNH XEM TRƯỚC KẾT QUẢ */}
      {tab === "preview" && (
        <div className="report-preview-pane">
          <div className="report-preview-header">
            <Title level={5} style={{ margin: 0 }}>
              {String(values?.__title || defaultTitle)}
            </Title>
            {periodText && (
              <Text type="secondary" style={{ fontSize: 13 }}>
                Kỳ báo cáo: <b>{periodText}</b>
              </Text>
            )}
            {activeFilters.length > 0 && (
              <Flex wrap gap={6} style={{ marginTop: 6 }}>
                {activeFilters.map((f) => (
                  <Tag key={f.label} color="purple">
                    {f.label}: {f.value}
                  </Tag>
                ))}
              </Flex>
            )}
          </div>

          {summaryCards && summaryCards.length > 0 && (
            <div className="report-summary-grid">
              {summaryCards.map((s) => (
                <div key={s.label} className="report-summary-card">
                  <div className="report-summary-label">{s.label}</div>
                  <div className="report-summary-value">
                    {typeof s.value === "number" ? s.value.toLocaleString("vi-VN") : s.value}
                  </div>
                </div>
              ))}
            </div>
          )}

          {preview.isError ? (
            <Alert type="error" showIcon message="Không tải được dữ liệu xem trước" style={{ marginBottom: 12 }} />
          ) : !activeCols.length ? (
            <Empty description="Hãy tích chọn ít nhất 1 trường thông tin ở tab Tiêu chí" />
          ) : (
            <Table<PreviewRow>
              size="small"
              bordered
              loading={preview.isFetching}
              rowKey="__key"
              dataSource={filteredPreviewRows}
              columns={tableColumns}
              scroll={{ x: "max-content", y: 420 }}
              locale={{ emptyText: <Empty description={`Chưa có dữ liệu ${name.toLowerCase()} phù hợp tiêu chí đã chọn`} /> }}
              pagination={{
                pageSize: 20,
                showSizeChanger: true,
                pageSizeOptions: [20, 50, 100],
                showTotal: (tot) => `Tổng ${tot} dòng`,
              }}
              summary={
                columnTotals && filteredPreviewRows.length > 0
                  ? () => (
                      <Table.Summary fixed>
                        <Table.Summary.Row className="report-total-row">
                          <Table.Summary.Cell index={0} align="center">
                            <b>TC</b>
                          </Table.Summary.Cell>
                          {activeCols.map((c, i) => (
                            <Table.Summary.Cell key={c.key} index={i + 1} align={c.align || "left"}>
                              <b>{i === 0 ? "Tổng cộng" : columnTotals.get(c.key) ?? ""}</b>
                            </Table.Summary.Cell>
                          ))}
                        </Table.Summary.Row>
                      </Table.Summary>
                    )
                  : undefined
              }
            />
          )}
        </div>
      )}
    </Modal>
  );
}
