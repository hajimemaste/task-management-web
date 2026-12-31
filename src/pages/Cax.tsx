import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Col,
  DatePicker,
  Empty,
  Flex,
  Grid,
  Input,
  Popconfirm,
  Row,
  Segmented,
  Select,
  Skeleton,
  Table,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  BarChartOutlined,
  CloseOutlined,
  CloudUploadOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  EnvironmentOutlined,
  FileExcelOutlined,
  FileSearchOutlined,
  FormOutlined,
  NumberOutlined,
  SaveOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { caxApi, professionalApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { useAuth } from "@/auth/AuthContext";
import { PageHeader, StatCard } from "@/components/common";
import { ColumnBarChart } from "@/components/charts";
import CaxConfigModal from "@/components/CaxConfigModal";
import CaxEntryModal from "@/components/CaxEntryModal";
import CaxExportModal from "@/components/CaxExportModal";
import CaxUploadModal from "@/components/CaxUploadModal";
import { useCatalog } from "@/hooks/useCatalog";
import { PERIOD_OPTIONS } from "@/utils/reports";
import {
  CAX_WEEK_OPTIONS,
  NO_WARD,
  caxFileName,
  caxGrid,
  cellKey,
  cmGrid,
  downloadCaxWorkbook,
  gridTotal,
  monthGrid,
  monthNotes,
  weekGrid,
  weekNotes,
  type CaxGrid,
  type CaxType,
  type CmLite,
} from "@/utils/cax";
import type { ICaxMonth, IMonthlyCase } from "@/types";

const { Text } = Typography;

type Source = "CAX" | "CM";

/** Các dòng tab Chuyên môn của năm (API danh sách tháng trả kèm mainContent) */
const flattenCm = (data?: IMonthlyCase[]) => {
  const out: (CmLite & { month: number })[] = [];
  for (const mc of data || []) for (const i of (mc.mainContent || []) as CmLite[]) out.push({ ...i, month: mc.caseMonth });
  return out;
};
interface GridRow {
  key: string;
  label: string;
  total: number;
  [ward: string]: string | number;
}

/**
 * SỐ LIỆU CAX — mỗi năm 1 bộ số liệu (tên theo năm):
 * xuất file mẫu → gửi các xã nhập → tải file lên → xem theo tháng / quý / 6 tháng / năm.
 * Loại vụ + phường/xã dùng chung danh mục với tab Chuyên môn; có thể xem số liệu tab Chuyên môn
 * cùng bố cục để đối chiếu.
 */
export default function Cax() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const catalog = useCatalog();
  // ≥ 768: tiêu đề dính dưới header, thanh cuộn ngang dính đáy màn hình (như bảng Chuyên môn / Pháp y)
  const stickyOn = !!Grid.useBreakpoint().md;
  const nowYear = dayjs().year();
  const nowMonth = dayjs().month();
  const [year, setYear] = useState(nowYear);
  const [period, setPeriod] = useState("ytd");
  const [week, setWeek] = useState<number>(0);
  const [chartBy, setChartBy] = useState<"type" | "month" | "ward">("type");
  const [source, setSource] = useState<Source>("CAX");
  const [hideEmpty, setHideEmpty] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [entryOpen, setEntryOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // Nhập tay trên bảng: draft = các ô đã sửa (khác số liệu đang lưu) của tháng/tuần đang xem
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Map<string, number>>(new Map());
  const [saving, setSaving] = useState(false);
  /** Ghi chú đang nhập tay: null = chưa sửa */
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const changes = draft.size + (noteDraft !== null ? 1 : 0);
  const dirty = editing && changes > 0;

  const report = useQuery({ queryKey: ["cax", year], queryFn: () => caxApi.get(year) });
  const cm = useQuery({
    queryKey: ["professional", "months", year],
    queryFn: () => professionalApi.months(year),
    enabled: source === "CM",
  });

  const r = report.data;
  const ytdOption = useMemo(
    () => ({
      value: "ytd",
      label: year === nowYear ? `Tổng năm đến nay (T1–T${nowMonth + 1})` : "Tổng cả năm",
      from: 0,
      to: year === nowYear ? nowMonth : 11,
    }),
    [year, nowYear, nowMonth],
  );
  const periodOptions = useMemo(() => [ytdOption, ...PERIOD_OPTIONS], [ytdOption]);
  const opt = periodOptions.find((o) => o.value === period) ?? ytdOption;
  const isSingleMonth = opt.from === opt.to;
  const activeWeek = isSingleMonth && source === "CAX" ? week : 0;
  const periodLabel = activeWeek ? `Tuần ${activeWeek}, ${opt.label}` : opt.label;
  const labelOf = useMemo(() => new Map(catalog.caseTypes.map((t) => [t.code, t.label])), [catalog.caseTypes]);

  /** Loại vụ / xã theo mẫu của năm (thêm cuối những mục có số liệu nhưng không nằm trong mẫu) */
  const types: CaxType[] = useMemo(() => (r?.caseTypes || []).map((code) => ({ code, label: labelOf.get(code) ?? code })), [r, labelOf]);

  const cmItems = useMemo(() => flattenCm(cm.data), [cm.data]);
  /** Chỉ admin, số liệu CAX, đang xem đúng 1 tháng mới nhập tay trực tiếp trên bảng tổng */
  const canEdit = isAdmin && source === "CAX" && isSingleMonth && !!r;
  const editMonth = opt.from + 1;

  const onPeriodChange = (v: string) => {
    setPeriod(v);
    if (!v.startsWith("m")) setWeek(0);
  };
  const onWeekChange = (w: number) => {
    if (!isSingleMonth && w > 0) {
      setPeriod(`m${year === nowYear ? nowMonth : 0}`);
    }
    setWeek(w);
  };

  // Rời trang khi còn ô chưa lưu → trình duyệt hỏi lại
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const grid: CaxGrid = useMemo(() => {
    if (source === "CAX") {
      const g = caxGrid(r, opt.from, opt.to, activeWeek || undefined);
      if (editing) draft.forEach((n, k) => g.set(k, n));
      return g;
    }
    return cmGrid(
      cmItems.filter((i) => i.month - 1 >= opt.from && i.month - 1 <= opt.to),
      r?.wards || catalog.wards,
    );
  }, [source, r, opt, activeWeek, cmItems, catalog.wards, editing, draft]);

  const { rowTypes, colWards } = useMemo(() => {
    const t = [...types];
    const w = [...(r?.wards || [])];
    for (const k of grid.keys()) {
      const [code, ward] = k.split("|");
      if (!t.some((x) => x.code === code)) t.push({ code, label: labelOf.get(code) ?? code });
      if (!w.includes(ward)) w.push(ward);
    }
    return { rowTypes: t, colWards: w.sort((a, b) => (a === NO_WARD ? 1 : b === NO_WARD ? -1 : 0)) };
  }, [types, r, grid, labelOf]);

  const wardTotals = useMemo(() => {
    const m = new Map<string, number>();
    grid.forEach((n, k) => m.set(k.split("|")[1], (m.get(k.split("|")[1]) || 0) + n));
    return m;
  }, [grid]);
  const hide = hideEmpty && !editing;
  const ktSet = new Set(r?.ktWards || []);
  const shownWards = hide ? colWards.filter((w) => (wardTotals.get(w) || 0) > 0) : colWards;

  const rows: GridRow[] = rowTypes.map((t) => {
    const row: GridRow = { key: t.code, label: t.label, total: 0 };
    for (const w of colWards) {
      const n = grid.get(cellKey(t.code, w)) || 0;
      row[w] = n;
      row.total += n;
    }
    return row;
  });
  const total = gridTotal(grid);
  const visibleRows = hide ? rows.filter((x) => x.total > 0) : rows;

  const columns: ColumnsType<GridRow> = [
    { title: "Loại hiện trường / Phường, xã", dataIndex: "label", fixed: "left", width: 220, render: (v) => <Text strong>{v}</Text> },
    ...shownWards.map((w) => ({
      title: <span className="cax-ward-head" title={ktSet.has(w) ? `${w} — đã có cán bộ KTHS` : undefined}>{w}</span>,
      className: ktSet.has(w) ? "cax-kt-col" : undefined,
      dataIndex: w,
      width: 78,
      align: "center" as const,
      render: (n: number, row: GridRow, rowIdx: number) =>
        editing && w !== NO_WARD ? (
          <input
            className={`cax-input${draft.has(cellKey(row.key, w)) ? " changed" : ""}`}
            inputMode="numeric"
            aria-label={`${row.label} · ${w}`}
            data-r={rowIdx}
            data-c={w}
            value={n ? String(n) : ""}
            placeholder="·"
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setCell(row.key, w, e.target.value)}
            onKeyDown={moveFocus}
          />
        ) : n ? (
          <b>{n}</b>
        ) : (
          <Text type="secondary">·</Text>
        ),
    })),
    { title: "TC", dataIndex: "total", fixed: "right", width: 64, align: "center", render: (n: number) => <b>{n || ""}</b> },
  ];

  const monthEntries = useMemo(() => {
    const map = new Map<number, ICaxMonth[]>();
    for (const m of r?.months || []) {
      const arr = map.get(m.month) || [];
      arr.push(m);
      map.set(m.month, arr);
    }
    map.forEach((arr) => arr.sort((a, b) => (a.week || 0) - (b.week || 0)));
    return map;
  }, [r]);

  const periodNotes = (r?.months || [])
    .filter((m) => m.month - 1 >= opt.from && m.month - 1 <= opt.to && (!activeWeek || (m.week || 0) === activeWeek) && m.notes?.trim())
    .sort((a, b) => a.month - b.month || (a.week || 0) - (b.week || 0));

  const barData = useMemo(() => {
    if (chartBy === "month") {
      return Array.from({ length: 12 }, (_, idx) => {
        const m = idx + 1;
        const value =
          source === "CAX"
            ? gridTotal(caxGrid(r, idx, idx, activeWeek || undefined))
            : cmItems.filter((i) => i.month === m).length;
        return { label: `Tháng ${m}`, shortLabel: `T${m}`, value };
      });
    }
    if (chartBy === "ward") {
      return colWards
        .map((w) => ({
          label: ktSet.has(w) ? `${w} (có CB KTHS)` : w,
          shortLabel: w,
          value: wardTotals.get(w) || 0,
          color: ktSet.has(w) ? "#DC2626" : "#10B981",
        }))
        .filter((d) => d.value > 0)
        .sort((a, b) => b.value - a.value);
    }
    return rows
      .map((row) => ({ label: row.label, value: row.total, color: "#6C3BEA" }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [chartBy, source, r, activeWeek, cmItems, colWards, ktSet, wardTotals, rows]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["cax", year] });

  /** Số liệu đang lưu của tháng/tuần nhập tay (để biết ô nào thực sự thay đổi) */
  const saved = useMemo(
    () => (editing ? (activeWeek ? weekGrid(r, editMonth, activeWeek) : monthGrid(r, editMonth)) : new Map<string, number>()),
    [editing, r, editMonth, activeWeek],
  );
  const setCell = (t: string, w: string, raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 5);
    const n = digits ? Number(digits) : 0;
    const k = cellKey(t, w);
    setDraft((prev) => {
      const next = new Map(prev);
      if (n === (saved.get(k) || 0)) next.delete(k);
      else next.set(k, n);
      return next;
    });
  };
  /** Enter / ↓ xuống ô dưới, ↑ lên ô trên (Tab sang ô bên phải như bình thường) */
  const moveFocus = (e: KeyboardEvent<HTMLInputElement>) => {
    const step = e.key === "Enter" || e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const el = e.currentTarget;
    const next = document.querySelector<HTMLInputElement>(
      `.cax-input[data-r="${Number(el.dataset.r) + step}"][data-c="${CSS.escape(el.dataset.c || "")}"]`,
    );
    next?.focus();
  };
  const savedNotes = activeWeek ? weekNotes(r, editMonth, activeWeek) : weekNotes(r, editMonth, 0);
  const startEdit = () => {
    setNoteDraft(null);
    setDraft(new Map());
    setEditing(true);
  };
  const cancelEdit = () => {
    setNoteDraft(null);
    setEditing(false);
    setDraft(new Map());
  };
  const saveEdit = async () => {
    if (!changes) return cancelEdit();
    setSaving(true);
    try {
      const cells = [...draft].map(([k, n]) => {
        const [t, w] = k.split("|");
        return { t, w, n };
      });
      const data = await caxApi.setCells(year, editMonth, cells, noteDraft ?? undefined, activeWeek || undefined);
      qc.setQueryData(["cax", year], data);
      const what = [cells.length ? `${cells.length} ô số liệu` : "", noteDraft !== null ? "ghi chú" : ""].filter(Boolean).join(" và ");
      message.success(`Đã lưu ${what} ${activeWeek ? `tuần ${activeWeek} ` : ""}tháng ${editMonth}`);
      cancelEdit();
    } catch (e) {
      message.error(getErrorMessage(e, "Không lưu được số liệu"));
    } finally {
      setSaving(false);
    }
  };

  const download = async (filled: boolean) => {
    if (!r) return;
    setBusy(true);
    try {
      const fromCm = filled && source === "CM";
      const cmAll = fromCm ? flattenCm(cm.data ?? (await cm.refetch()).data) : [];
      const wards = fromCm && cmAll.some((i) => !i.ward || !r.wards.includes(i.ward)) ? [...r.wards, NO_WARD] : r.wards;
      await downloadCaxWorkbook(
        {
          year,
          title: fromCm ? `${r.title} (DỮ LIỆU TAB CHUYÊN MÔN)` : r.title,
          types,
          wards,
          ktWards: r.ktWards,
          month: filled
            ? (m) =>
                fromCm
                  ? cmGrid(
                      cmAll.filter((i) => i.month === m),
                      r.wards,
                    )
                  : monthGrid(r, m)
            : undefined,
          notes: filled && !fromCm ? (m) => monthNotes(r, m) : undefined,
        },
        caxFileName(r.title, filled ? (fromCm ? " - CHUYEN MON" : " - SO LIEU") : " - MAU"),
      );
    } catch (e) {
      message.error(getErrorMessage(e, "Không tạo được file Excel"));
    } finally {
      setBusy(false);
    }
  };

  const clearMonth = async (m: number) => {
    try {
      await caxApi.clearMonth(year, m);
      message.success(`Đã xoá số liệu tháng ${m}`);
      refresh();
    } catch (e) {
      message.error(getErrorMessage(e, "Không xoá được"));
    }
  };

  const uploadedName = (m: ICaxMonth) => (typeof m.uploadedBy === "object" && m.uploadedBy ? m.uploadedBy.name : "");

  return (
    <div>
      <PageHeader
        title="Số liệu CAX"
        subtitle={r?.title || `Số liệu khám nghiệm hiện trường của công an các xã, phường — năm ${year}`}
        extra={
          <>
            <Button icon={<DownloadOutlined />} onClick={() => download(false)} loading={busy} disabled={!r}>
              Tải file mẫu
            </Button>
            <Button icon={<FileExcelOutlined />} onClick={() => setExportOpen(true)} disabled={!r}>
              Xem trước & Xuất Excel
            </Button>
            {isAdmin && (
              <>
                <Button icon={<SettingOutlined />} onClick={() => setConfigOpen(true)} disabled={!r || editing}>
                  Cấu hình mẫu
                </Button>
                <Button icon={<CloudUploadOutlined />} onClick={() => setUploadOpen(true)} disabled={!r || editing}>
                  Tải lên số liệu
                </Button>
                <Button type="primary" icon={<FormOutlined />} onClick={() => setEntryOpen(true)} disabled={!r || editing}>
                  Nhập số liệu tuần
                </Button>
              </>
            )}
          </>
        }
      />

      <Card style={{ marginBottom: 16 }} styles={{ body: { padding: 16 } }}>
        <Flex wrap gap={12} align="center">
          <DatePicker
            picker="year"
            allowClear={false}
            value={dayjs().year(year)}
            onChange={(d) => d && setYear(d.year())}
            disabled={editing}
            style={{ width: 110 }}
          />
          <Select
            value={period}
            onChange={onPeriodChange}
            disabled={editing}
            options={periodOptions.map((o) => ({ value: o.value, label: o.label }))}
            style={{ width: 220 }}
          />
          {source === "CAX" && (
            <Select
              value={isSingleMonth ? week : 0}
              onChange={onWeekChange}
              disabled={editing}
              options={CAX_WEEK_OPTIONS.map((w) => ({
                value: w.value,
                label: w.value === 0 ? (isSingleMonth ? "Cả tháng (4 tuần)" : "Tất cả tuần") : w.label,
              }))}
              style={{ width: 165 }}
            />
          )}
          <Segmented<Source>
            value={source}
            onChange={(v) => {
              setSource(v);
              if (v === "CM") setWeek(0);
            }}
            disabled={editing}
            options={[
              { value: "CAX", label: "Số liệu CAX báo cáo", icon: <EnvironmentOutlined /> },
              { value: "CM", label: "Đối chiếu tab Chuyên môn", icon: <FileSearchOutlined /> },
            ]}
          />
          <Checkbox checked={hideEmpty} disabled={editing} onChange={(e) => setHideEmpty(e.target.checked)}>
            Ẩn dòng / cột không có số liệu
          </Checkbox>
          {isAdmin && source === "CAX" && (
            <Flex gap={8} align="center" wrap className="cax-edit-bar">
              {editing ? (
                <>
                  <Text type="secondary">
                    Nhập tay {activeWeek ? `tuần ${activeWeek} ` : ""}tháng {editMonth}/{year} · {changes
                      ? [draft.size ? `${draft.size} ô thay đổi` : "", noteDraft !== null ? "đã sửa ghi chú" : ""].filter(Boolean).join(" · ")
                      : "chưa có thay đổi"}
                  </Text>
                  <Button icon={<CloseOutlined />} onClick={cancelEdit} disabled={saving}>
                    Huỷ
                  </Button>
                  <Button type="primary" icon={<SaveOutlined />} onClick={saveEdit} loading={saving} disabled={!changes}>
                    Lưu
                  </Button>
                </>
              ) : (
                <Tooltip title={canEdit ? "Gõ số trực tiếp vào bảng" : "Chọn một tháng cụ thể để sửa trực tiếp, hoặc bấm 'Nhập số liệu tuần'"}>
                  <Button icon={<EditOutlined />} onClick={startEdit} disabled={!canEdit}>
                    Nhập tay
                  </Button>
                </Tooltip>
              )}
            </Flex>
          )}
        </Flex>
        <Flex wrap gap={6} style={{ marginTop: 12 }} align="center">
          <Text type="secondary" style={{ marginRight: 4 }}>
            Đã có số liệu:
          </Text>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
            const entries = monthEntries.get(m) || [];
            const has = entries.length > 0;
            const sum = entries.reduce((acc, e) => acc + e.cells.reduce((a, c) => a + c.n, 0), 0);
            const tip = has ? (
              <div>
                <div>
                  <b>Tháng {m}</b>: {sum} vụ
                </div>
                {entries.map((e, idx) => {
                  const s = e.cells.reduce((a, c) => a + c.n, 0);
                  return (
                    <div key={`${e.week || 0}-${idx}`}>
                      {e.week ? `• Tuần ${e.week}` : "• Theo tháng"}: {s} vụ ({e.cells.filter((c) => c.n > 0).length} ô)
                      {e.uploadedAt && ` · ${dayjs(e.uploadedAt).format("HH:mm DD/MM")}`}
                      {uploadedName(e) && ` · ${uploadedName(e)}`}
                    </div>
                  );
                })}
              </div>
            ) : (
              `Tháng ${m}: chưa có số liệu`
            );
            return (
              <Tooltip key={m} title={tip}>
                <Tag
                  color={has ? "green" : "default"}
                  className={m - 1 >= opt.from && m - 1 <= opt.to ? "cax-month-on" : undefined}
                  aria-current={m - 1 >= opt.from && m - 1 <= opt.to ? "true" : undefined}
                  style={{ cursor: "pointer", marginInlineEnd: 0 }}
                  onClick={() => !editing && onPeriodChange(`m${m - 1}`)}
                >
                  T{m}
                  {has ? ` · ${sum}` : ""}
                  {isAdmin && has && (
                    <Popconfirm title={`Xoá toàn bộ số liệu tháng ${m}/${year}?`} onConfirm={() => clearMonth(m)} okButtonProps={{ danger: true }}>
                      <DeleteOutlined style={{ marginLeft: 6 }} onClick={(e) => e.stopPropagation()} />
                    </Popconfirm>
                  )}
                </Tag>
              </Tooltip>
            );
          })}
        </Flex>
      </Card>

      {report.isLoading ? (
        <Skeleton active />
      ) : report.isError ? (
        <Alert type="error" showIcon message={getErrorMessage(report.error, "Không tải được số liệu")} />
      ) : (
        <>
          <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
            <Col xs={12} md={8}>
              <StatCard label={`Tổng số vụ · ${periodLabel}`} value={total} icon={<NumberOutlined />} color="#3B82F6" />
            </Col>
            <Col xs={12} md={8}>
              <StatCard
                label="Phường/xã có số liệu"
                value={[...wardTotals.values()].filter((n) => n > 0).length}
                icon={<EnvironmentOutlined />}
                color="#10B981"
                hint={`trên ${r?.wards.length ?? 0} phường/xã trong mẫu`}
              />
            </Col>
            <Col xs={24} md={8}>
              <StatCard
                label="Loại vụ nhiều nhất"
                value={(() => {
                  const top = [...rows].sort((a, b) => b.total - a.total)[0];
                  return top && top.total ? `${top.label} (${top.total})` : "—";
                })()}
                icon={<FileSearchOutlined />}
                color="#EF4444"
              />
            </Col>
          </Row>

          {!editing && (
            <Card
              style={{ marginBottom: 16 }}
              title={
                <Flex align="center" gap={8}>
                  <BarChartOutlined style={{ color: "#6C3BEA" }} />
                  <span>Biểu đồ số liệu · {chartBy === "month" ? `Năm ${year}` : periodLabel}</span>
                </Flex>
              }
              extra={
                <Segmented
                  size="small"
                  value={chartBy}
                  onChange={(v) => setChartBy(v as "type" | "month" | "ward")}
                  options={[
                    { value: "type", label: "Theo loại vụ" },
                    { value: "month", label: "Theo tháng" },
                    { value: "ward", label: "Theo phường/xã" },
                  ]}
                />
              }
            >
              <ColumnBarChart data={barData} unit="vụ" height={270} />
            </Card>
          )}

          {source === "CM" && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 12 }}
              message="Đang xem số vụ nhập ở tab Chuyên môn (đơn vị khám nghiệm), xếp theo cùng mẫu để đối chiếu với số liệu CAX báo cáo."
              description={wardTotals.get(NO_WARD) ? `Có ${wardTotals.get(NO_WARD)} vụ chưa ghi địa bàn hoặc địa bàn không khớp danh sách phường/xã — cột "${NO_WARD}".` : undefined}
            />
          )}
          {source === "CAX" && !r?.months.length && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 12 }}
              message={`Năm ${year} chưa có số liệu`}
              description={
                isAdmin
                  ? 'Bấm "Nhập số liệu tuần" để chọn tuần/tháng nhập trực tiếp, hoặc "Tải file mẫu" / "Tải lên số liệu" (.xlsx).'
                  : "Quản trị viên chưa tải lên số liệu năm này."
              }
            />
          )}

          <Card styles={{ body: { padding: 0 } }}>
            {visibleRows.length ? (
              <Table<GridRow>
                size="small"
                bordered
                rowKey="key"
                columns={columns}
                dataSource={visibleRows}
                pagination={false}
                loading={source === "CM" && cm.isFetching}
                scroll={{ x: 220 + 64 + shownWards.length * 78 }}
                sticky={stickyOn ? { offsetHeader: 72, offsetScroll: 0, offsetSummary: 12 } : undefined}
                summary={() => (
                  <Table.Summary fixed>
                    <Table.Summary.Row className="cax-total-row">
                      <Table.Summary.Cell index={0}>
                        <b>TC</b>
                      </Table.Summary.Cell>
                      {shownWards.map((w, i) => (
                        <Table.Summary.Cell key={w} index={i + 1} align="center" className={ktSet.has(w) ? "cax-kt-col" : undefined}>
                          <b>{wardTotals.get(w) || ""}</b>
                        </Table.Summary.Cell>
                      ))}
                      <Table.Summary.Cell index={shownWards.length + 1} align="center">
                        <b>{total || ""}</b>
                      </Table.Summary.Cell>
                    </Table.Summary.Row>
                  </Table.Summary>
                )}
              />
            ) : (
              <Empty style={{ padding: 32 }} description={`Không có số liệu ${periodLabel.toLowerCase()}`} />
            )}
          </Card>

          {editing && (
            <Card title={`Ghi chú ${activeWeek ? `Tuần ${activeWeek}, ` : ""}Tháng ${editMonth}/${year}`} size="small" style={{ marginTop: 16 }}>
              <Input.TextArea
                value={noteDraft ?? savedNotes}
                onChange={(e) => setNoteDraft(e.target.value === savedNotes ? null : e.target.value)}
                autoSize={{ minRows: 3, maxRows: 12 }}
                maxLength={5000}
                showCount
                placeholder="VD: An Cựu: 01 TNGT đường sắt…"
                className={noteDraft !== null ? "cax-note-changed" : undefined}
                // Bộ đếm ký tự của AntD nằm dưới ô (position absolute) → chừa chỗ để không bị cắt
                style={{ marginBottom: 22 }}
              />
            </Card>
          )}
          {!editing && source === "CAX" && periodNotes.length > 0 && (
            <Card title="Ghi chú" size="small" style={{ marginTop: 16 }}>
              {periodNotes.map((m, idx) => (
                <div key={`${m.month}-${m.week || 0}-${idx}`} style={{ marginBottom: 8 }}>
                  <Text strong>
                    Tháng {m.month}
                    {m.week ? ` · Tuần ${m.week}` : ""}:{" "}
                  </Text>
                  <span style={{ whiteSpace: "pre-line" }}>{m.notes}</span>
                </div>
              ))}
            </Card>
          )}
        </>
      )}

      {r && (
        <CaxExportModal
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          initialYear={year}
          initialMonths={Array.from({ length: opt.to - opt.from + 1 }, (_, i) => opt.from + i + 1)}
          initialWeeks={activeWeek ? [activeWeek] : []}
          initialSource={source}
        />
      )}

      {r && isAdmin && (
        <>
          <CaxConfigModal open={configOpen} report={r} onClose={() => setConfigOpen(false)} onSaved={refresh} />
          <CaxUploadModal
            open={uploadOpen}
            report={r}
            onClose={() => setUploadOpen(false)}
            onSaved={(ms) => {
              refresh();
              if (ms.length) onPeriodChange(ms.length === 1 ? `m${ms[0] - 1}` : "ytd");
            }}
          />
          <CaxEntryModal
            open={entryOpen}
            initialYear={year}
            initialMonth={isSingleMonth ? opt.from + 1 : nowMonth + 1}
            initialWeek={week || 1}
            onClose={() => setEntryOpen(false)}
            onSaved={(savedYear) => {
              if (savedYear !== year) setYear(savedYear);
              refresh();
            }}
          />
        </>
      )}
    </div>
  );
}
