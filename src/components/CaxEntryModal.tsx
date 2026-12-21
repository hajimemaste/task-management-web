import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, DatePicker, Flex, Input, Modal, Popconfirm, Select, Skeleton, Table, Tag, Typography } from "antd";
import type { ColumnsType } from "antd/es/table";
import { DeleteOutlined, SaveOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { caxApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { useCatalog } from "@/hooks/useCatalog";
import { NO_WARD, cellKey, gridTotal, weekGrid, weekNotes, type CaxType } from "@/utils/cax";

const { Text } = Typography;

interface EntryRow {
  key: string;
  label: string;
  total: number;
  [ward: string]: string | number;
}

const WEEKS = [
  { value: 1, label: "Tuần 1" },
  { value: 2, label: "Tuần 2" },
  { value: 3, label: "Tuần 3" },
  { value: 4, label: "Tuần 4" },
];

const MONTHS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `Tháng ${i + 1}` }));

/**
 * Bảng mới để nhập số liệu CAX theo mốc thời gian (Tuần 1–4, Tháng 1–12, Năm).
 * Khi bấm Lưu, số liệu tuần được lưu lên máy chủ và tự cộng vào bảng tổng năm.
 */
export default function CaxEntryModal({
  open,
  initialYear,
  initialMonth,
  initialWeek,
  onClose,
  onSaved,
}: {
  open: boolean;
  initialYear: number;
  initialMonth: number;
  initialWeek: number;
  onClose: () => void;
  onSaved: (year: number, month: number, week: number) => void;
}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const catalog = useCatalog();

  const [entryYear, setEntryYear] = useState(initialYear);
  const [entryMonth, setEntryMonth] = useState(initialMonth);
  const [entryWeek, setEntryWeek] = useState(initialWeek >= 1 && initialWeek <= 4 ? initialWeek : 1);
  const [draft, setDraft] = useState<Map<string, number>>(new Map());
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const [keyword, setKeyword] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setEntryYear(initialYear);
    setEntryMonth(initialMonth >= 1 && initialMonth <= 12 ? initialMonth : dayjs().month() + 1);
    setEntryWeek(initialWeek >= 1 && initialWeek <= 4 ? initialWeek : 1);
    setDraft(new Map());
    setNoteDraft(null);
    setKeyword("");
  }, [open, initialYear, initialMonth, initialWeek]);

  const report = useQuery({
    queryKey: ["cax", entryYear],
    queryFn: () => caxApi.get(entryYear),
    enabled: open,
  });

  const r = report.data;
  const labelOf = useMemo(() => new Map(catalog.caseTypes.map((t) => [t.code, t.label])), [catalog.caseTypes]);
  const types: CaxType[] = useMemo(
    () => (r?.caseTypes || []).map((code) => ({ code, label: labelOf.get(code) ?? code })),
    [r, labelOf],
  );

  const saved = useMemo(() => weekGrid(r, entryMonth, entryWeek), [r, entryMonth, entryWeek]);
  const savedNotes = useMemo(() => weekNotes(r, entryMonth, entryWeek), [r, entryMonth, entryWeek]);
  const savedTotal = useMemo(() => gridTotal(saved), [saved]);
  const changes = draft.size + (noteDraft !== null ? 1 : 0);

  const switchSlot = (y: number, m: number, w: number) => {
    setEntryYear(y);
    setEntryMonth(m);
    setEntryWeek(w);
    setDraft(new Map());
    setNoteDraft(null);
  };

  const mergedGrid = useMemo(() => {
    const g = new Map(saved);
    draft.forEach((n, k) => g.set(k, n));
    return g;
  }, [saved, draft]);

  const { rowTypes, colWards } = useMemo(() => {
    const t = [...types];
    const w = [...(r?.wards || catalog.wards)].filter((x) => x !== NO_WARD);
    for (const k of mergedGrid.keys()) {
      const [code, ward] = k.split("|");
      if (!t.some((x) => x.code === code)) t.push({ code, label: labelOf.get(code) ?? code });
      if (ward !== NO_WARD && !w.includes(ward)) w.push(ward);
    }
    return { rowTypes: t, colWards: w };
  }, [types, r, catalog.wards, mergedGrid, labelOf]);

  const kw = keyword.trim().toLowerCase();
  const filteredTypes = useMemo(
    () => (!kw ? rowTypes : rowTypes.filter((t) => t.label.toLowerCase().includes(kw))),
    [rowTypes, kw],
  );
  const filteredWards = useMemo(() => {
    if (!kw) return colWards;
    const matchedWards = colWards.filter((w) => w.toLowerCase().includes(kw));
    return matchedWards.length && !filteredTypes.length ? matchedWards : colWards;
  }, [colWards, kw, filteredTypes.length]);
  const shownTypes = filteredTypes.length ? filteredTypes : rowTypes;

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

  const moveFocus = (e: KeyboardEvent<HTMLInputElement>) => {
    const step = e.key === "Enter" || e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const el = e.currentTarget;
    const next = document.querySelector<HTMLInputElement>(
      `.cax-entry-input[data-r="${Number(el.dataset.r) + step}"][data-c="${CSS.escape(el.dataset.c || "")}"]`,
    );
    next?.focus();
  };

  const wardTotals = useMemo(() => {
    const m = new Map<string, number>();
    mergedGrid.forEach((n, k) => m.set(k.split("|")[1], (m.get(k.split("|")[1]) || 0) + n));
    return m;
  }, [mergedGrid]);

  const rows: EntryRow[] = shownTypes.map((t) => {
    const row: EntryRow = { key: t.code, label: t.label, total: 0 };
    for (const w of colWards) {
      const n = mergedGrid.get(cellKey(t.code, w)) || 0;
      row[w] = n;
      row.total += n;
    }
    return row;
  });

  const totalAll = gridTotal(mergedGrid);
  const ktSet = new Set(r?.ktWards || []);

  const columns: ColumnsType<EntryRow> = [
    {
      title: "Loại hiện trường / Phường, xã",
      dataIndex: "label",
      fixed: "left",
      width: 220,
      render: (v) => <Text strong>{v}</Text>,
    },
    ...filteredWards.map((w) => ({
      title: <span className="cax-ward-head">{w}</span>,
      className: ktSet.has(w) ? "cax-kt-col" : undefined,
      dataIndex: w,
      width: 78,
      align: "center" as const,
      render: (n: number, row: EntryRow, rowIdx: number) => (
        <input
          className={`cax-input cax-entry-input${draft.has(cellKey(row.key, w)) ? " changed" : ""}`}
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
      ),
    })),
    {
      title: "TC",
      dataIndex: "total",
      fixed: "right",
      width: 64,
      align: "center",
      render: (n: number) => <b>{n || ""}</b>,
    },
  ];

  const handleSave = async () => {
    if (!changes) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      const cells = [...draft].map(([k, n]) => {
        const [t, w] = k.split("|");
        return { t, w, n };
      });
      const data = await caxApi.setCells(entryYear, entryMonth, cells, noteDraft ?? undefined, entryWeek);
      qc.setQueryData(["cax", entryYear], data);
      qc.invalidateQueries({ queryKey: ["cax", entryYear] });
      message.success(`Đã lưu số liệu Tuần ${entryWeek}, Tháng ${entryMonth}/${entryYear} và cộng vào bảng tổng`);
      onSaved(entryYear, entryMonth, entryWeek);
      onClose();
    } catch (e) {
      message.error(getErrorMessage(e, "Không lưu được số liệu"));
    } finally {
      setSaving(false);
    }
  };

  const handleClearWeek = async () => {
    setSaving(true);
    try {
      const data = await caxApi.clearMonth(entryYear, entryMonth, entryWeek);
      qc.setQueryData(["cax", entryYear], data);
      qc.invalidateQueries({ queryKey: ["cax", entryYear] });
      setDraft(new Map());
      setNoteDraft(null);
      message.success(`Đã xoá số liệu Tuần ${entryWeek}, Tháng ${entryMonth}/${entryYear}`);
    } catch (e) {
      message.error(getErrorMessage(e, "Không xoá được số liệu tuần"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={() => !saving && onClose()}
      title={`Nhập số liệu CAX — Tuần ${entryWeek}, Tháng ${entryMonth}/${entryYear}`}
      width={1180}
      style={{ top: 20, maxWidth: "calc(100vw - 24px)" }}
      footer={[
        savedTotal > 0 ? (
          <Popconfirm
            key="clear"
            title={`Xoá toàn bộ số liệu Tuần ${entryWeek}, Tháng ${entryMonth}/${entryYear}?`}
            onConfirm={handleClearWeek}
            okButtonProps={{ danger: true }}
          >
            <Button danger icon={<DeleteOutlined />} disabled={saving} style={{ float: "left" }}>
              Xoá tuần này
            </Button>
          </Popconfirm>
        ) : null,
        <Button key="cancel" onClick={onClose} disabled={saving}>
          Huỷ
        </Button>,
        <Button key="save" type="primary" icon={<SaveOutlined />} loading={saving} disabled={!changes} onClick={handleSave}>
          {changes ? `Lưu (${changes} thay đổi)` : "Lưu"}
        </Button>,
      ].filter(Boolean)}
      destroyOnHidden
    >
      <Flex wrap gap={10} align="center" style={{ marginBottom: 12 }}>
        <Text strong>Mốc nhập:</Text>
        <DatePicker
          picker="year"
          allowClear={false}
          value={dayjs().year(entryYear)}
          disabled={saving}
          onChange={(d) => d && switchSlot(d.year(), entryMonth, entryWeek)}
          style={{ width: 100 }}
        />
        <Select
          value={entryMonth}
          disabled={saving}
          options={MONTHS}
          onChange={(m) => switchSlot(entryYear, m, entryWeek)}
          style={{ width: 125 }}
        />
        <Select
          value={entryWeek}
          disabled={saving}
          options={WEEKS}
          onChange={(w) => switchSlot(entryYear, entryMonth, w)}
          style={{ width: 120 }}
        />
        <Tag color={savedTotal > 0 ? "green" : "default"} style={{ marginInlineEnd: 0 }}>
          {savedTotal > 0 ? `Đã lưu: ${savedTotal} vụ` : "Tuần chưa có số liệu"}
        </Tag>
        <Tag color="blue" style={{ marginInlineEnd: 0 }}>
          Tổng bảng nhập: {totalAll} vụ
        </Tag>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Tìm loại vụ hoặc phường/xã…"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          style={{ width: 220, marginInlineStart: "auto" }}
        />
      </Flex>

      {report.isLoading ? (
        <Skeleton active />
      ) : report.isError ? (
        <Alert type="error" showIcon message={getErrorMessage(report.error, "Không tải được mẫu năm")} />
      ) : (
        <>
          <Table<EntryRow>
            size="small"
            bordered
            rowKey="key"
            columns={columns}
            dataSource={rows}
            pagination={false}
            scroll={{ x: 220 + 64 + filteredWards.length * 78, y: 420 }}
            summary={() => (
              <Table.Summary fixed>
                <Table.Summary.Row className="cax-total-row">
                  <Table.Summary.Cell index={0}>
                    <b>TC</b>
                  </Table.Summary.Cell>
                  {filteredWards.map((w, i) => (
                    <Table.Summary.Cell key={w} index={i + 1} align="center" className={ktSet.has(w) ? "cax-kt-col" : undefined}>
                      <b>{wardTotals.get(w) || ""}</b>
                    </Table.Summary.Cell>
                  ))}
                  <Table.Summary.Cell index={filteredWards.length + 1} align="center">
                    <b>{totalAll || ""}</b>
                  </Table.Summary.Cell>
                </Table.Summary.Row>
              </Table.Summary>
            )}
          />

          <div style={{ marginTop: 12 }}>
            <Text strong style={{ display: "block", marginBottom: 6 }}>
              Ghi chú Tuần {entryWeek}, Tháng {entryMonth}/{entryYear}
            </Text>
            <Input.TextArea
              value={noteDraft ?? savedNotes}
              onChange={(e) => setNoteDraft(e.target.value === savedNotes ? null : e.target.value)}
              autoSize={{ minRows: 2, maxRows: 5 }}
              maxLength={5000}
              placeholder="VD: An Cựu: 01 TNGT đường sắt…"
              className={noteDraft !== null ? "cax-note-changed" : undefined}
            />
          </div>
        </>
      )}
    </Modal>
  );
}
