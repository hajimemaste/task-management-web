import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  DatePicker,
  Empty,
  Flex,
  Input,
  Modal,
  Radio,
  Segmented,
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
import dayjs from "dayjs";
import { caxApi, professionalApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { useAuth } from "@/auth/AuthContext";
import { POPUP_FIT } from "@/components/common";
import ReportTemplateBar from "@/components/ReportTemplateBar";
import { useCatalog } from "@/hooks/useCatalog";
import {
  NO_WARD,
  caxFileName,
  caxGridForSelection,
  caxNotesForSelection,
  cellKey,
  cmGrid,
  downloadCaxSingleSheet,
  downloadCaxWorkbook,
  gridTotal,
  monthGrid,
  monthNotes,
  type CaxGrid,
  type CaxType,
  type CmLite,
} from "@/utils/cax";
import { printPreviewTable } from "@/utils/printPreview";
import type { IMonthlyCase } from "@/types";

const { Text, Title } = Typography;

type Source = "CAX" | "CM";
type ExportMode = "summary" | "workbook";

const flattenCm = (data?: IMonthlyCase[]) => {
  const out: (CmLite & { month: number })[] = [];
  for (const mc of data || []) for (const i of (mc.mainContent || []) as CmLite[]) out.push({ ...i, month: mc.caseMonth });
  return out;
};

const QUICK_MONTHS: [string, number[]][] = [
  ["Quý I", [1, 2, 3]],
  ["Quý II", [4, 5, 6]],
  ["Quý III", [7, 8, 9]],
  ["Quý IV", [10, 11, 12]],
  ["6 tháng đầu", [1, 2, 3, 4, 5, 6]],
  ["6 tháng cuối", [7, 8, 9, 10, 11, 12]],
  ["Cả năm", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]],
];

const describeMonths = (months: number[], year: number, weeks: number[], source: Source) => {
  const mText = !months.length
    ? `Năm ${year} (chưa chọn tháng)`
    : months.length === 12
      ? `Cả năm ${year}`
      : `Tháng ${months.join(", ")} năm ${year}`;
  if (source === "CAX" && weeks.length > 0 && weeks.length < 4) {
    return `${mText} · Tuần ${weeks.join(", ")}`;
  }
  return mText;
};

interface Props {
  open: boolean;
  onClose: () => void;
  initialYear: number;
  initialMonths: number[];
  initialWeeks: number[];
  initialSource: Source;
}

interface GridRow {
  key: string;
  label: string;
  total: number;
  [ward: string]: string | number;
}

export default function CaxExportModal({ open, onClose, initialYear, initialMonths, initialWeeks, initialSource }: Props) {
  const { message } = App.useApp();
  const { user } = useAuth();
  const catalog = useCatalog();
  const nowYear = dayjs().year();
  const nowMonth = dayjs().month() + 1;

  const [tab, setTab] = useState<"config" | "preview">("config");
  const [source, setSource] = useState<Source>(initialSource);
  const [year, setYear] = useState<number>(initialYear);
  const [months, setMonths] = useState<number[]>(initialMonths);
  const [weeks, setWeeks] = useState<number[]>(initialWeeks);
  const [selectedTypes, setSelectedTypes] = useState<string[] | null>(null);
  const [selectedWards, setSelectedWards] = useState<string[] | null>(null);
  const [hideEmpty, setHideEmpty] = useState(false);
  const [exportMode, setExportMode] = useState<ExportMode>("summary");
  const [customTitle, setCustomTitle] = useState("");
  const [wardSearch, setWardSearch] = useState("");
  const [typeSearch, setTypeSearch] = useState("");
  const [exporting, setExporting] = useState(false);

  const report = useQuery({
    queryKey: ["cax", year],
    queryFn: () => caxApi.get(year),
    enabled: open,
  });
  const cm = useQuery({
    queryKey: ["professional", "months", year],
    queryFn: () => professionalApi.months(year),
    enabled: open && source === "CM",
  });

  const r = report.data;
  const labelOf = useMemo(() => new Map(catalog.caseTypes.map((t) => [t.code, t.label])), [catalog.caseTypes]);
  const allTypes: CaxType[] = useMemo(
    () => (r?.caseTypes || []).map((code) => ({ code, label: labelOf.get(code) ?? code })),
    [r, labelOf],
  );
  const allWards: string[] = useMemo(() => r?.wards || catalog.wards, [r, catalog.wards]);
  const ktSet = useMemo(() => new Set(r?.ktWards || []), [r]);

  useEffect(() => {
    if (!open) return;
    setTab("config");
    setSource(initialSource);
    setYear(initialYear);
    setMonths(initialMonths.length ? [...initialMonths] : Array.from({ length: nowMonth }, (_, i) => i + 1));
    setWeeks([...initialWeeks]);
    setSelectedTypes(null);
    setSelectedWards(null);
    setHideEmpty(false);
    setExportMode("summary");
    setCustomTitle("");
    setWardSearch("");
    setTypeSearch("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const activeTypeCodes = useMemo(
    () => (selectedTypes === null ? allTypes.map((t) => t.code) : selectedTypes.filter((c) => allTypes.some((t) => t.code === c))),
    [selectedTypes, allTypes],
  );
  const activeWards = useMemo(
    () => (selectedWards === null ? allWards : selectedWards.filter((w) => allWards.includes(w))),
    [selectedWards, allWards],
  );

  const cmItems = useMemo(() => flattenCm(cm.data), [cm.data]);

  const fullGrid: CaxGrid = useMemo(() => {
    if (!months.length) return new Map();
    if (source === "CAX") return caxGridForSelection(r, months, weeks.length ? weeks : undefined);
    const mSet = new Set(months);
    return cmGrid(
      cmItems.filter((i) => mSet.has(i.month)),
      allWards,
    );
  }, [source, r, months, weeks, cmItems, allWards]);

  const chosenTypes = useMemo(() => allTypes.filter((t) => activeTypeCodes.includes(t.code)), [allTypes, activeTypeCodes]);
  const chosenWards = useMemo(() => {
    const list = [...activeWards];
    if (source === "CM" && [...fullGrid.keys()].some((k) => k.endsWith(`|${NO_WARD}`))) list.push(NO_WARD);
    return list;
  }, [activeWards, source, fullGrid]);

  // Lọc grid theo đúng loại vụ + phường/xã đã tích
  const filteredGrid: CaxGrid = useMemo(() => {
    const tSet = new Set(chosenTypes.map((t) => t.code));
    const wSet = new Set(chosenWards);
    const g: CaxGrid = new Map();
    fullGrid.forEach((n, k) => {
      const [code, ward] = k.split("|");
      if (tSet.has(code) && wSet.has(ward)) g.set(k, n);
    });
    return g;
  }, [fullGrid, chosenTypes, chosenWards]);

  const wardTotals = useMemo(() => {
    const m = new Map<string, number>();
    filteredGrid.forEach((n, k) => m.set(k.split("|")[1], (m.get(k.split("|")[1]) || 0) + n));
    return m;
  }, [filteredGrid]);

  const shownWards = useMemo(
    () => (hideEmpty ? chosenWards.filter((w) => (wardTotals.get(w) || 0) > 0) : chosenWards),
    [hideEmpty, chosenWards, wardTotals],
  );

  const allRows: GridRow[] = useMemo(
    () =>
      chosenTypes.map((t) => {
        const row: GridRow = { key: t.code, label: t.label, total: 0 };
        for (const w of shownWards) {
          const n = filteredGrid.get(cellKey(t.code, w)) || 0;
          row[w] = n;
          row.total += n;
        }
        return row;
      }),
    [chosenTypes, shownWards, filteredGrid],
  );

  const visibleRows = useMemo(() => (hideEmpty ? allRows.filter((x) => x.total > 0) : allRows), [hideEmpty, allRows]);
  const grandTotal = useMemo(() => gridTotal(filteredGrid), [filteredGrid]);
  const activeTypesCount = useMemo(() => allRows.filter((x) => x.total > 0).length, [allRows]);
  const activeWardsCount = useMemo(() => shownWards.filter((w) => (wardTotals.get(w) || 0) > 0).length, [shownWards, wardTotals]);
  const notesText = useMemo(
    () => (source === "CAX" ? caxNotesForSelection(r, months, weeks.length ? weeks : undefined) : ""),
    [source, r, months, weeks],
  );

  const effectiveTitle = (customTitle.trim() || r?.title || `SỐ LIỆU CÔNG TÁC KHÁM NGHIỆM HIỆN TRƯỜNG NĂM ${year}`) +
    (source === "CM" && !customTitle.trim() ? " (DỮ LIỆU TAB CHUYÊN MÔN)" : "");
  const periodLabel = describeMonths(months, year, weeks, source);

  const columns: ColumnsType<GridRow> = [
    { title: "Loại hiện trường / Phường, xã", dataIndex: "label", fixed: "left", width: 220, render: (v) => <Text strong>{v}</Text> },
    ...shownWards.map((w) => ({
      title: <span className="cax-ward-head" title={ktSet.has(w) ? `${w} — đã có cán bộ KTHS` : undefined}>{w}</span>,
      className: ktSet.has(w) ? "cax-kt-col" : undefined,
      dataIndex: w,
      width: 78,
      align: "center" as const,
      render: (n: number) => (n ? <b>{n}</b> : <Text type="secondary">·</Text>),
    })),
    { title: "TC", dataIndex: "total", fixed: "right", width: 64, align: "center", render: (n: number) => <b>{n || ""}</b> },
  ];

  const toggleMonth = (m: number) =>
    setMonths((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m].sort((a, b) => a - b)));
  const toggleWeek = (w: number) =>
    setWeeks((prev) => (prev.includes(w) ? prev.filter((x) => x !== w) : [...prev, w].sort((a, b) => a - b)));
  const toggleType = (code: string) =>
    setSelectedTypes(
      activeTypeCodes.includes(code)
        ? activeTypeCodes.filter((x) => x !== code)
        : allTypes.map((t) => t.code).filter((c) => c === code || activeTypeCodes.includes(c)),
    );
  const toggleWard = (w: string) =>
    setSelectedWards(
      activeWards.includes(w)
        ? activeWards.filter((x) => x !== w)
        : allWards.filter((x) => x === w || activeWards.includes(x)),
    );

  const serializeConfig = (): Record<string, unknown> => ({
    source,
    year,
    months,
    weeks,
    caseTypes: activeTypeCodes,
    wards: activeWards,
    hideEmpty,
    exportMode,
    customTitle,
  });

  const applyConfig = (cfg: Record<string, unknown>) => {
    if (cfg.source === "CAX" || cfg.source === "CM") setSource(cfg.source);
    if (typeof cfg.year === "number") setYear(cfg.year);
    if (Array.isArray(cfg.months)) setMonths(cfg.months.map(Number).filter((m) => m >= 1 && m <= 12));
    if (Array.isArray(cfg.weeks)) setWeeks(cfg.weeks.map(Number).filter((w) => w >= 1 && w <= 4));
    if (Array.isArray(cfg.caseTypes)) setSelectedTypes(cfg.caseTypes.map(String));
    if (Array.isArray(cfg.wards)) setSelectedWards(cfg.wards.map(String));
    if (cfg.hideEmpty !== undefined) setHideEmpty(!!cfg.hideEmpty);
    if (cfg.exportMode === "summary" || cfg.exportMode === "workbook") setExportMode(cfg.exportMode);
    if (typeof cfg.customTitle === "string") setCustomTitle(cfg.customTitle);
  };

  const resetCriteria = () => {
    setSource(initialSource);
    setYear(initialYear);
    setMonths(initialMonths.length ? [...initialMonths] : Array.from({ length: nowMonth }, (_, i) => i + 1));
    setWeeks([...initialWeeks]);
    setSelectedTypes(null);
    setSelectedWards(null);
    setHideEmpty(false);
    setExportMode("summary");
    setCustomTitle("");
    message.info("Đã đặt lại tiêu chí mặc định");
  };

  const canExport = !!r && months.length > 0 && chosenTypes.length > 0 && shownWards.length > 0;

  const submitExport = async () => {
    if (!r) return;
    if (!months.length) return message.warning("Hãy chọn ít nhất 1 tháng");
    if (!chosenTypes.length || !shownWards.length) return message.warning("Hãy chọn ít nhất 1 loại vụ và 1 phường/xã");
    setExporting(true);
    try {
      const exportTypes = hideEmpty ? chosenTypes.filter((t) => visibleRows.some((x) => x.key === t.code)) : chosenTypes;
      if (exportMode === "summary") {
        await downloadCaxSingleSheet(
          {
            year,
            title: effectiveTitle,
            heading: `${effectiveTitle} — ${periodLabel.toUpperCase()}`,
            sheetName: months.length === 1 ? `T${months[0]}` : "Tổng hợp",
            types: exportTypes.length ? exportTypes : chosenTypes,
            wards: shownWards,
            ktWards: r.ktWards,
            grid: filteredGrid,
            noteText: notesText,
          },
          caxFileName(effectiveTitle, ` - ${periodLabel}`),
        );
      } else {
        const fromCm = source === "CM";
        const cmAll = fromCm ? flattenCm(cm.data ?? (await cm.refetch()).data) : [];
        await downloadCaxWorkbook(
          {
            year,
            title: effectiveTitle,
            types: chosenTypes,
            wards: shownWards,
            ktWards: r.ktWards,
            month: (m) =>
              fromCm
                ? cmGrid(
                    cmAll.filter((i) => i.month === m),
                    allWards,
                  )
                : weeks.length
                  ? caxGridForSelection(r, [m], weeks)
                  : monthGrid(r, m),
            notes: !fromCm ? (m) => (weeks.length ? caxNotesForSelection(r, [m], weeks) : monthNotes(r, m)) : undefined,
          },
          caxFileName(effectiveTitle, fromCm ? " - CHUYEN MON" : " - SO LIEU"),
        );
      }
      message.success("Đã xuất file Excel CAX");
    } catch (e) {
      message.error(getErrorMessage(e, "Không tạo được file Excel"));
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    if (!canExport) return;
    printPreviewTable({
      title: effectiveTitle,
      subtitle: `${periodLabel} · Nguồn: ${source === "CAX" ? "Số liệu CAX" : "Đối chiếu tab Chuyên môn"}`,
      summary: [
        { label: "Tổng số vụ", value: grandTotal },
        { label: "Loại vụ phát sinh", value: activeTypesCount },
        { label: "Địa bàn phát sinh", value: activeWardsCount },
        { label: "Số tháng chọn", value: months.length },
      ],
      headers: [
        { label: "Loại hiện trường / Phường, xã", align: "left" },
        ...shownWards.map((w) => ({ label: w, align: "center" as const, highlight: ktSet.has(w) })),
        { label: "TC", align: "center" },
      ],
      rows: visibleRows.map((row) => [
        row.label,
        ...shownWards.map((w) => (Number(row[w]) ? Number(row[w]) : "")),
        row.total || "",
      ]),
      totals: ["TC", ...shownWards.map((w) => wardTotals.get(w) || ""), grandTotal || ""],
      notes: notesText,
      author: user?.name,
      signature: true,
    });
  };

  const filteredTypeList = allTypes.filter((t) => !typeSearch.trim() || t.label.toLowerCase().includes(typeSearch.trim().toLowerCase()));
  const filteredWardList = allWards.filter((w) => !wardSearch.trim() || w.toLowerCase().includes(wardSearch.trim().toLowerCase()));
  const loadingData = report.isLoading || (source === "CM" && cm.isLoading);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width="min(1200px, 96vw)"
      styles={{ body: { maxHeight: "76vh", overflowY: "auto", paddingTop: 12 } }}
      destroyOnHidden
      title={
        <Flex align="center" gap={10}>
          <span className="stat-icon" style={{ width: 34, height: 34, fontSize: 16, color: "#16A34A", background: "#16A34A14" }}>
            <FileExcelOutlined />
          </span>
          <div>
            <div>Báo cáo động & Xuất Excel · Số liệu CAX</div>
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
              Tích chọn tháng/tuần, loại vụ và phường/xã → xem trước bảng tổng hợp → xuất Excel khi cần
            </Text>
          </div>
        </Flex>
      }
      footer={
        <Flex justify="space-between" align="center" wrap gap={8}>
          <Text type="secondary" style={{ fontSize: 13 }}>
            {loadingData ? (
              <>
                <Spin size="small" style={{ marginRight: 8 }} />
                Đang tải số liệu…
              </>
            ) : (
              <>
                Tổng <b>{grandTotal.toLocaleString("vi-VN")}</b> vụ · <b>{visibleRows.length}</b> loại vụ · <b>{shownWards.length}</b> địa bàn
              </>
            )}
          </Text>
          <Flex gap={8}>
            <Button onClick={onClose}>Đóng</Button>
            {tab === "config" ? (
              <Button type="primary" icon={<EyeOutlined />} onClick={() => setTab("preview")} disabled={!canExport}>
                Xem trước kết quả ({grandTotal} vụ)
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
              disabled={!canExport}
              onClick={submitExport}
              style={{ background: "#16A34A", borderColor: "#16A34A" }}
            >
              Xuất Excel
            </Button>
          </Flex>
        </Flex>
      }
    >
      <ReportTemplateBar
        module="CAX"
        open={open}
        getConfig={serializeConfig}
        onApply={(cfg, tpl) => {
          applyConfig(cfg);
          message.success(`Đã áp dụng mẫu "${tpl.name}"`);
        }}
        onReset={resetCriteria}
        onExport={submitExport}
        exporting={exporting}
        exportDisabled={!canExport}
        onPrint={handlePrint}
        printDisabled={!canExport || loadingData}
      />

      <Flex justify="space-between" align="center" wrap gap={10} style={{ marginBottom: 14 }}>
        <Segmented<"config" | "preview">
          value={tab}
          onChange={setTab}
          options={[
            { value: "config", icon: <FilterOutlined />, label: "Tiêu chí & trường thông tin" },
            { value: "preview", icon: <EyeOutlined />, label: `Xem trước kết quả (${loadingData ? "…" : `${grandTotal} vụ`})` },
          ]}
        />
        <label className="export-switch">
          <Switch size="small" checked={hideEmpty} onChange={setHideEmpty} />
          Ẩn dòng / cột bằng 0
        </label>
      </Flex>

      {tab === "config" && (
        <div className="export-form">
          <div className="export-section">Nguồn số liệu & mốc thời gian</div>
          <Flex wrap gap={12} align="center" style={{ marginBottom: 12 }}>
            <Segmented<Source>
              value={source}
              onChange={setSource}
              options={[
                { value: "CAX", label: "Số liệu CAX" },
                { value: "CM", label: "Đối chiếu tab Chuyên môn" },
              ]}
            />
            <DatePicker
              picker="year"
              allowClear={false}
              popupAlign={POPUP_FIT}
              value={dayjs().year(year)}
              format={(d) => `Năm ${d.year()}`}
              style={{ width: 120 }}
              onChange={(d) => d && setYear(d.year())}
            />
          </Flex>

          <div className="month-pick-box" style={{ marginBottom: 12 }}>
            <Flex justify="space-between" align="center" style={{ marginBottom: 8 }}>
              <Text strong style={{ fontSize: 13 }}>
                Tích chọn tháng ({months.length}/12)
              </Text>
              <Flex wrap gap={6}>
                <Button
                  size="small"
                  onClick={() => setMonths(Array.from({ length: year === nowYear ? nowMonth : 12 }, (_, i) => i + 1))}
                >
                  Năm đến nay
                </Button>
                {QUICK_MONTHS.map(([label, list]) => (
                  <Button key={label} size="small" onClick={() => setMonths(list)}>
                    {label}
                  </Button>
                ))}
                <Button size="small" type="text" onClick={() => setMonths([])}>
                  Bỏ chọn
                </Button>
              </Flex>
            </Flex>
            <div className="month-pick-grid">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                const on = months.includes(m);
                return (
                  <button key={m} type="button" className={`month-pick-pill${on ? " is-on" : ""}`} onClick={() => toggleMonth(m)}>
                    Tháng {m}
                  </button>
                );
              })}
            </div>

            {source === "CAX" && (
              <Flex wrap gap={6} align="center" style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
                <Text type="secondary" style={{ fontSize: 12.5, marginRight: 4 }}>
                  Lọc theo tuần:
                </Text>
                <button
                  type="button"
                  className={`month-pick-pill${weeks.length === 0 ? " is-on" : ""}`}
                  style={{ padding: "0 12px" }}
                  onClick={() => setWeeks([])}
                >
                  Cả tháng (tất cả tuần)
                </button>
                {[1, 2, 3, 4].map((w) => {
                  const on = weeks.includes(w);
                  return (
                    <button
                      key={w}
                      type="button"
                      className={`month-pick-pill${on ? " is-on" : ""}`}
                      style={{ padding: "0 12px" }}
                      onClick={() => toggleWeek(w)}
                    >
                      Tuần {w}
                    </button>
                  );
                })}
              </Flex>
            )}
          </div>

          <div className="export-section">
            Loại vụ (dòng)
            <span className="export-count">
              {activeTypeCodes.length}/{allTypes.length}
            </span>
            <button
              type="button"
              className="export-link"
              onClick={() => setSelectedTypes(activeTypeCodes.length === allTypes.length ? [] : allTypes.map((t) => t.code))}
            >
              {activeTypeCodes.length === allTypes.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
            </button>
            <Input
              size="small"
              allowClear
              prefix={<SearchOutlined />}
              placeholder="Tìm loại vụ…"
              value={typeSearch}
              onChange={(e) => setTypeSearch(e.target.value)}
              style={{ width: 190, marginLeft: "auto" }}
            />
          </div>
          <div className="col-picker" style={{ marginBottom: 14, maxHeight: 190, overflowY: "auto" }}>
            {filteredTypeList.map((t) => {
              const on = activeTypeCodes.includes(t.code);
              return (
                <button key={t.code} type="button" className={`col-option${on ? " is-on" : ""}`} onClick={() => toggleType(t.code)}>
                  <span className="col-check">
                    <CheckOutlined />
                  </span>
                  <span className="col-label">{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="export-section">
            Phường / xã (cột)
            <span className="export-count">
              {activeWards.length}/{allWards.length}
            </span>
            <button
              type="button"
              className="export-link"
              onClick={() => setSelectedWards(activeWards.length === allWards.length ? [] : [...allWards])}
            >
              {activeWards.length === allWards.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
            </button>
            {ktSet.size > 0 && (
              <button
                type="button"
                className="export-link"
                onClick={() => setSelectedWards(allWards.filter((w) => ktSet.has(w)))}
              >
                Chỉ xã có KTHS ({ktSet.size})
              </button>
            )}
            <Input
              size="small"
              allowClear
              prefix={<SearchOutlined />}
              placeholder="Tìm phường/xã…"
              value={wardSearch}
              onChange={(e) => setWardSearch(e.target.value)}
              style={{ width: 190, marginLeft: "auto" }}
            />
          </div>
          <div className="col-picker" style={{ marginBottom: 14, maxHeight: 200, overflowY: "auto" }}>
            {filteredWardList.map((w) => {
              const on = activeWards.includes(w);
              const isKt = ktSet.has(w);
              return (
                <button key={w} type="button" className={`col-option${on ? " is-on" : ""}`} onClick={() => toggleWard(w)}>
                  <span className="col-check">
                    <CheckOutlined />
                  </span>
                  <span className="col-label" style={isKt ? { color: "#C0392B" } : undefined}>
                    {w}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="export-section">Trình bày & kiểu file Excel</div>
          <Flex wrap gap={16} align="center" style={{ marginBottom: 8 }}>
            <Input
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder={r?.title || `SỐ LIỆU CÔNG TÁC KHÁM NGHIỆM HIỆN TRƯỜNG NĂM ${year}`}
              maxLength={180}
              style={{ flex: "1 1 320px" }}
            />
            <Radio.Group value={exportMode} onChange={(e) => setExportMode(e.target.value)}>
              <Radio value="summary">1 sheet đúng bảng xem trước</Radio>
              <Radio value="workbook">Đủ bộ T1–T12 + Quý + Cả năm</Radio>
            </Radio.Group>
          </Flex>

          <div className="export-preview">
            {loadingData ? (
              <Spin size="small" />
            ) : (
              <Flex justify="space-between" align="center" wrap gap={10} style={{ width: "100%" }}>
                <Text>
                  <b>{periodLabel}</b> · Tổng <b>{grandTotal.toLocaleString("vi-VN")}</b> vụ ({visibleRows.length} loại vụ × {shownWards.length} địa bàn)
                </Text>
                <Button size="small" type="primary" icon={<EyeOutlined />} onClick={() => setTab("preview")} disabled={!canExport}>
                  Xem bảng kết quả
                </Button>
              </Flex>
            )}
          </div>
        </div>
      )}

      {tab === "preview" && (
        <div className="report-preview-pane">
          <div className="report-preview-header">
            <Title level={5} style={{ margin: 0 }}>
              {effectiveTitle}
            </Title>
            <Flex wrap gap={8} align="center" style={{ marginTop: 4 }}>
              <Tag color="purple">{periodLabel}</Tag>
              <Tag color={source === "CAX" ? "blue" : "cyan"}>
                {source === "CAX" ? "Số liệu CAX" : "Đối chiếu tab Chuyên môn"}
              </Tag>
              {ktSet.size > 0 && <Tag color="red">Chữ đỏ: phường/xã đã có cán bộ KTHS</Tag>}
            </Flex>
          </div>

          <div className="report-summary-grid">
            <div className="report-summary-card">
              <div className="report-summary-label">Tổng số vụ</div>
              <div className="report-summary-value">{grandTotal.toLocaleString("vi-VN")}</div>
            </div>
            <div className="report-summary-card">
              <div className="report-summary-label">Loại vụ phát sinh</div>
              <div className="report-summary-value">{activeTypesCount}</div>
            </div>
            <div className="report-summary-card">
              <div className="report-summary-label">Địa bàn phát sinh</div>
              <div className="report-summary-value">{activeWardsCount}</div>
            </div>
            <div className="report-summary-card">
              <div className="report-summary-label">Số tháng chọn</div>
              <div className="report-summary-value">{months.length}/12</div>
            </div>
          </div>

          {!months.length ? (
            <Alert type="warning" showIcon message="Chưa chọn tháng nào — quay lại tab Tiêu chí để tích chọn tháng." />
          ) : !chosenTypes.length || !shownWards.length ? (
            <Empty description="Không có dòng hoặc cột nào phù hợp tiêu chí đã chọn" />
          ) : (
            <Table<GridRow>
              size="small"
              bordered
              loading={loadingData}
              rowKey="key"
              dataSource={visibleRows}
              columns={columns}
              pagination={false}
              scroll={{ x: "max-content", y: 400 }}
              summary={() => (
                <Table.Summary fixed>
                  <Table.Summary.Row className="report-total-row">
                    <Table.Summary.Cell index={0}>
                      <b>TC</b>
                    </Table.Summary.Cell>
                    {shownWards.map((w, i) => (
                      <Table.Summary.Cell key={w} index={i + 1} align="center">
                        <b>{wardTotals.get(w) || ""}</b>
                      </Table.Summary.Cell>
                    ))}
                    <Table.Summary.Cell index={shownWards.length + 1} align="center">
                      <b>{grandTotal || ""}</b>
                    </Table.Summary.Cell>
                  </Table.Summary.Row>
                </Table.Summary>
              )}
            />
          )}

          {notesText && (
            <div className="report-preview-header">
              <Text strong>Ghi chú trong kỳ:</Text>
              <div style={{ whiteSpace: "pre-line", marginTop: 4, fontSize: 13 }}>{notesText}</div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
