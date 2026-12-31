import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import CaseMonthList from "@/components/CaseMonthList";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Grid,
  Button,
  Card,
  Checkbox,
  Col,
  DatePicker,
  Dropdown,
  Empty,
  Flex,
  Form,
  Input,
  InputNumber,
  Modal,
  Radio,
  Row,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  AuditOutlined,
  InboxOutlined,
  DeleteOutlined,
  DownloadOutlined,
  ExclamationCircleOutlined,
  ApartmentOutlined,
  FileDoneOutlined,
  EditOutlined,
  MoreOutlined,
  PlusOutlined,
  SearchOutlined,
  WalletOutlined, MedicineBoxOutlined, ClockCircleOutlined, TeamOutlined, CloseCircleOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { autopsyApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { ExpandableText, MetaTag, MonthSwitcher, OfficerTags, PageHeader, StatCard, stackColumns, POPUP_FIT } from "@/components/common";
import { AUTOPSY_FORM, COORDINATING_UNIT, OPTIONS, PAYMENT_DOCS, TIME_CATEGORY, docsComplete, paymentDocsOf } from "@/constants";
import { useActiveUsers } from "@/hooks/useUsers";
import { useArchive } from "@/hooks/useArchive";
import { autopsyColumns, splitNames } from "@/utils/reportColumns";
import ExportExcelModal, { dayFilter, monthsInValues, type ExportValues } from "@/components/ExportExcelModal";
import { fmtDate, fmtMoney, matches, toNoonISO } from "@/utils/format";
import { useAuth } from "@/auth/AuthContext";
import CaseDetailDrawer, { textOr, type DetailRow } from "@/components/CaseDetailDrawer";
import type { IAutopsyItem, IPaymentDocs } from "@/types";


type DocsFilter = "complete" | "missing" | undefined;


const SignerTags = ({ item }: { item: IAutopsyItem }) => {
  const free = splitNames(item.participants);
  if (!item.officers?.length && !free.length) return <Text type="secondary">—</Text>;
  return (
    <Flex wrap gap={4}>
      {item.officers?.length > 0 && <OfficerTags officers={item.officers} />}
      {free.map((n, k) => (
        <Tag key={k} bordered={false} color="default" style={{ marginInlineEnd: 0, fontStyle: "italic" }}>
          {n}
        </Tag>
      ))}
    </Flex>
  );
};

const { Text } = Typography;

/** Vào trang: danh sách thẻ HS theo tháng; có ?month=&year= thì mở chi tiết tháng đó */
export default function Autopsy() {
  const [params, setParams] = useSearchParams();
  const hasMonth = !!Number(params.get("month")) && !!Number(params.get("year"));
  if (!hasMonth) {
    return <CaseMonthList kind="autopsy" onOpen={(month, year) => setParams({ month: String(month), year: String(year) })} />;
  }
  return <AutopsyMonth />;
}

function AutopsyMonth() {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const { isAdmin } = useAuth();
  // Tháng đang xem lấy từ đường dẫn (?month=&year=) → nút Back trình duyệt, link thông báo đều đúng
  const pm = Number(params.get("month"));
  const py = Number(params.get("year"));
  const month = useMemo(() => dayjs().year(py).month(pm - 1).startOf("month"), [pm, py]);
  const setMonth = (d: Dayjs) => setParams({ month: String(d.month() + 1), year: String(d.year()) });
  const [keyword, setKeyword] = useState("");
  const [debounced, setDebounced] = useState("");
  const [form, setForm] = useState<string[]>([]);
  const [timeCategory, setTimeCategory] = useState<string[]>([]);
  const [coordUnits, setCoordUnits] = useState<string[]>([]);
  const [docsFilter, setDocsFilter] = useState<DocsFilter>();
  const [officerIds, setOfficerIds] = useState<string[]>([]);
  const [editing, setEditing] = useState<IAutopsyItem | null | "new">(null);
  const [exporting, setExporting] = useState(false);
  const { options: userOptions } = useActiveUsers();

  const m = month.month() + 1;
  const y = month.year();

  useEffect(() => {
    const t = setTimeout(() => setDebounced(keyword.trim()), 350);
    return () => clearTimeout(t);
  }, [keyword]);

  const months = useQuery({ queryKey: ["autopsy", "months", y], queryFn: () => autopsyApi.months(y) });
  // Năm đã chốt sổ: chỉ xem; biên bản còn thiếu hồ sơ thanh toán vẫn bổ sung được (backend kiểm tra lại)
  const { isClosed } = useArchive();
  const locked = isClosed(y);
  const canEdit = (i: IAutopsyItem) => !locked || !docsComplete(i);
  const monthCase = months.data?.find((c) => c.caseMonth === m && c.caseYear === y);

  // Tải cả tháng 1 lần rồi lọc ngay trên trình duyệt — đổi bộ lọc không gọi lại API
  const monthAll = useQuery({ queryKey: ["autopsy", "items", m, y], queryFn: () => autopsyApi.filter({ month: m, year: y }) });

  /** Lọc thêm trên trình duyệt: đơn vị phối hợp, hồ sơ thanh toán đủ/thiếu */
  const matchExtra = (i: IAutopsyItem, units: string[], docs: DocsFilter) =>
    (!units.length || (!!i.coordinatingUnit && units.includes(i.coordinatingUnit))) &&
    (!docs || (docs === "complete") === docsComplete(i));

  const rows = useMemo(
    () =>
      (monthAll.data || [])
        .filter(
          (i) =>
            matches(debounced, i.corpseName, i.summary, i.unit) &&
            (!form.length || form.includes(i.form)) &&
            (!timeCategory.length || timeCategory.includes(i.timeCategory)) &&
            (!officerIds.length || (i.officers || []).some((o) => officerIds.includes(o._id))) &&
            matchExtra(i, coordUnits, docsFilter),
        )
        .sort((a, b) => dayjs(b.executionDate).valueOf() - dayjs(a.executionDate).valueOf()),
    [monthAll.data, debounced, form, timeCategory, officerIds, coordUnits, docsFilter],
  );

  // ===== Tổng hợp của tháng =====
  const pay = useMemo(() => {
    const all = monthAll.data || [];
    const sum = (list: IAutopsyItem[]) => list.reduce((s, i) => s + (i.paymentAmount || 0), 0);
    const missing = all.filter((i) => !docsComplete(i));

    type Row = { name: string; cases: number; total: number; complete: number; missing: number };
    const byOfficer = new Map<string, Row>();
    const byUnit = new Map<string, Row>();
    const add = (map: Map<string, Row>, key: string, name: string, i: IAutopsyItem, share: number) => {
      const cur = map.get(key) || { name, cases: 0, total: 0, complete: 0, missing: 0 };
      cur.cases += 1;
      cur.total += share;
      if (docsComplete(i)) cur.complete += 1;
      else cur.missing += 1;
      map.set(key, cur);
    };
    all.forEach((i) => {
      const amount = i.paymentAmount || 0;
      // Chia đều số tiền cho các cán bộ tham gia vụ
      const n = i.officers.length || 1;
      i.officers.forEach((o) => add(byOfficer, o._id, o.name, i, amount / n));
      const unit = (i.unit || "").trim() || "(Chưa ghi đơn vị)";
      add(byUnit, unit, unit, i, amount);
    });

    return {
      count: all.length,
      internal: all.filter((i) => i.form === "INTERNAL").length,
      total: sum(all),
      missingCount: missing.length,
      byOfficer: [...byOfficer.values()].sort((a, b) => b.total - a.total),
      byUnit: [...byUnit.values()].sort((a, b) => b.total - a.total),
    };
  }, [monthAll.data]);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["autopsy"] });

  const remove = useMutation({
    mutationFn: (id: string) => autopsyApi.remove(id),
    onSuccess: () => {
      message.success("Đã xoá biên bản");
      invalidate();
    },
    onError: (e) => message.error(getErrorMessage(e)),
  });

  /** Bấm vào ô trong cột "Hồ sơ thanh toán" để tích / bỏ tích */
  const toggleDoc = async (i: IAutopsyItem, key: keyof IPaymentDocs) => {
    const docs = paymentDocsOf(i);
    try {
      await autopsyApi.update(i._id, { paymentDocs: { ...docs, [key]: !docs[key] } });
      invalidate();
    } catch (e) {
      message.error(getErrorMessage(e));
    }
  };

  const loadExport = async (v: ExportValues) => {
    const list = await Promise.all(
      monthsInValues(v).map(({ m, y }) =>
        autopsyApi.filter({
          month: m,
          year: y,
          keyword: (v.keyword as string)?.trim() || undefined,
          form: v.form as string[],
          timeCategory: v.timeCategory as string[],
          officerIds: v.officerIds as string[],
        }),
      ),
    );
    return list
      .flat()
      .filter((i) => matchExtra(i, (v.coordUnits as string[]) || [], v.docs as DocsFilter))
      .filter(((inDays) => (i: IAutopsyItem) => inDays(i.executionDate))(dayFilter(v)))
      .sort((a, b) => dayjs(a.executionDate).valueOf() - dayjs(b.executionDate).valueOf());
  };

  const hasFilter = !!(debounced || form.length || timeCategory.length || coordUnits.length || docsFilter || officerIds.length);

  const screens = Grid.useBreakpoint();
  const isMobile = !screens.md;
  // ≥ 1200: bảng dạng cột → tiêu đề dính dưới header, thanh cuộn ngang dính đáy màn hình
  const wide = !!screens.xl;
  const [viewing, setViewing] = useState<IAutopsyItem | null>(null);

  // ?view=<id>: mở thẳng chi tiết 1 dòng (bấm từ trang Tổng quan / thông báo)
  const viewId = params.get("view");
  useEffect(() => {
    if (!viewId || !monthAll.data) return;
    const found = monthAll.data.find((i) => i._id === viewId);
    if (found) setViewing(found);
    params.delete("view");
    setParams(params, { replace: true });
  }, [viewId, monthAll.data, params, setParams]);

  const summaryCols = [
    { title: "Tên", dataIndex: "name", ellipsis: true },
    { title: "Số vụ", dataIndex: "cases", width: 80, align: "right" as const },
    { title: "Tổng tiền", dataIndex: "total", width: 140, align: "right" as const, render: fmtMoney },
    { title: "Đủ hồ sơ TT", dataIndex: "complete", width: 120, align: "right" as const },
    {
      title: "Thiếu hồ sơ TT",
      dataIndex: "missing",
      width: 130,
      align: "right" as const,
      render: (v: number) => (v ? <Text type="danger">{v}</Text> : 0),
    },
  ];

  return (
    <>
      <PageHeader
        title={monthCase?.caseCode || `HS-${String(m).padStart(2, "0")}-${y}`}
        subtitle={`Pháp y · Tháng ${m}/${y}`}
        onBack={() => setParams({})}
        extra={
          <>
            <MonthSwitcher value={month} onChange={setMonth} />
            {isAdmin && (
              <Button icon={<DownloadOutlined />} onClick={() => setExporting(true)}>
                Xuất Excel
              </Button>
            )}
            {!locked && (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing("new")}>
                Thêm biên bản
              </Button>
            )}
          </>
        }
      />

      {locked && (
        <Alert
          type="info"
          showIcon
          icon={<InboxOutlined />}
          style={{ marginBottom: 16 }}
          message={`Năm ${y} đã chốt sổ — dữ liệu lưu trữ, chỉ xem`}
          description="Biên bản còn thiếu hồ sơ thanh toán vẫn bổ sung được. Không thêm mới, không xoá."
        />
      )}

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} lg={6}>
          <StatCard label="Số vụ trong tháng" value={pay.count} icon={<AuditOutlined />} color="#6C3BEA" />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard label="Khám trong" value={pay.internal} icon={<MedicineBoxOutlined />} color="#0EA5E9" />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard label="Tổng tiền" value={<span style={{ fontSize: 20 }}>{fmtMoney(pay.total)}</span>} icon={<WalletOutlined />} color="#10B981" />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard
            label="Thiếu hồ sơ thanh toán"
            value={pay.missingCount}
            hint="Bấm để lọc"
            icon={<ExclamationCircleOutlined />}
            color="#EF4444"
            onClick={() => setDocsFilter("missing")}
          />
        </Col>
      </Row>

      <Card styles={{ body: { padding: 0 } }}>
        <Tabs
          className={isMobile ? "tabs-fill" : undefined}
          tabBarStyle={{ padding: "0 16px", marginBottom: 0 }}
          items={[
            {
              key: "list",
              label: isMobile ? "Biên bản" : "Danh sách biên bản",
              children: (
                <>
                  <Flex wrap gap={10} className="filter-bar" style={{ padding: 16 }} align="center">
                    <Input
                      allowClear
                      prefix={<SearchOutlined />}
                      placeholder="Tên tử thi, tóm tắt, đơn vị…"
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                      style={{ width: 240 }}
                    />
                    <Select mode="multiple" allowClear placeholder="Hình thức" prefix={<MedicineBoxOutlined />} options={OPTIONS.autopsyForm} value={form} onChange={setForm} style={{ minWidth: 150 }} maxTagCount="responsive" />
                    <Select mode="multiple" allowClear placeholder="Thời gian" prefix={<ClockCircleOutlined />} options={OPTIONS.timeCategory} value={timeCategory} onChange={setTimeCategory} style={{ minWidth: 170 }} maxTagCount="responsive" />
                    <Select mode="multiple" allowClear placeholder="Đơn vị phối hợp" prefix={<ApartmentOutlined />} options={OPTIONS.coordinatingUnit} value={coordUnits} onChange={setCoordUnits} style={{ minWidth: 190 }} maxTagCount="responsive" />
                    <Select
                      allowClear
                      placeholder="Hồ sơ thanh toán"
                      prefix={<FileDoneOutlined />}
                      options={[
                        { value: "complete", label: "Đủ hồ sơ" },
                        { value: "missing", label: "Thiếu hồ sơ" },
                      ]}
                      value={docsFilter}
                      onChange={setDocsFilter}
                      style={{ minWidth: 170 }}
                    />
                    <Select
                      mode="multiple"
                      allowClear
                      placeholder="Cán bộ" prefix={<TeamOutlined />}
                      options={userOptions}
                      optionFilterProp="label"
                      value={officerIds}
                      onChange={setOfficerIds}
                      style={{ minWidth: 180 }}
                      maxTagCount="responsive"
                    />
                    {hasFilter && (
                      <Button
                        type="text"
                        className="filter-clear"
                        icon={<CloseCircleOutlined />}
                        onClick={() => {
                          setKeyword("");
                          setForm([]);
                          setTimeCategory([]);
                          setCoordUnits([]);
                          setDocsFilter(undefined);
                          setOfficerIds([]);
                        }}
                      >
                        Xoá lọc
                      </Button>
                    )}
                  </Flex>

                  <Table<IAutopsyItem> className="table-stack"
                    rowKey="_id"
                    loading={monthAll.isLoading}
                    dataSource={rows}
                    scroll={{ x: 1770 }}
                    sticky={wide ? { offsetHeader: 72, offsetScroll: 0 } : undefined}
                    rowClassName={() => "row-click"}
                    pagination={{ pageSize: 15, showTotal: (t) => `${t} biên bản`, hideOnSinglePage: true }}
                    onRow={(i) => ({
                      // Bấm vào dòng: xem chi tiết (bỏ qua nút, liên kết, menu, ô tích hồ sơ)
                      onClick: (e) => {
                        if ((e.target as HTMLElement).closest("button, a, .ant-dropdown, .no-row-click")) return;
                        setViewing(i);
                      },
                    })}
                    locale={{ emptyText: <Empty description={hasFilter ? "Không có biên bản phù hợp" : "Tháng này chưa có biên bản"} /> }}
                    columns={stackColumns([
                      { title: "Ngày", dataIndex: "executionDate", width: 112, className: "nowrap", render: fmtDate },
                      {
                        title: "Tử thi",
                        width: 200,
                        render: (_, i) => (
                          <div>
                            <div style={{ fontWeight: 500 }}>{i.corpseName}</div>
                            {i.birthYear && <Text type="secondary" style={{ fontSize: 12 }}>Sinh năm {i.birthYear}</Text>}
                          </div>
                        ),
                      },
                      { title: "Hình thức", dataIndex: "form", width: 130, render: (v) => <MetaTag meta={AUTOPSY_FORM[v as keyof typeof AUTOPSY_FORM]} /> },
                      { title: "Thời gian", dataIndex: "timeCategory", width: 160, className: "wrap-tags", render: (v) => <MetaTag meta={TIME_CATEGORY[v as keyof typeof TIME_CATEGORY]} /> },
                      { title: "Tóm tắt", dataIndex: "summary", width: 260, render: (v: string) => <ExpandableText text={v} lines={2} /> },
                      { title: "Người ký biên bản", key: "signers", width: 220, render: (_, i) => <SignerTags item={i} /> },
                      { title: "Đơn vị", dataIndex: "unit", width: 140, render: (v) => v || "—" },
                      {
                        title: "Đơn vị phối hợp",
                        dataIndex: "coordinatingUnit",
                        width: 170,
                        className: "wrap-tags",
                        render: (v: IAutopsyItem["coordinatingUnit"]) => (v ? <MetaTag meta={COORDINATING_UNIT[v]} /> : "—"),
                      },
                      {
                        title: "Hồ sơ thanh toán",
                        width: 190,
                        render: (_, i) => {
                          const docs = paymentDocsOf(i);
                          return (
                            <Flex gap={4} wrap className="no-row-click">
                              {PAYMENT_DOCS.map((d) => (
                                <Tooltip key={d.key} title={`${d.label}: ${docs[d.key] ? "đã có" : "chưa có"} — bấm để đổi`}>
                                  <Tag
                                    bordered={false}
                                    color={docs[d.key] ? "success" : "default"}
                                    style={{ cursor: canEdit(i) ? "pointer" : "default", marginInlineEnd: 0 }}
                                    onClick={() => canEdit(i) && toggleDoc(i, d.key)}
                                  >
                                    {docs[d.key] ? "✕ " : ""}
                                    {d.short}
                                  </Tag>
                                </Tooltip>
                              ))}
                            </Flex>
                          );
                        },
                      },
                      { title: "Số tiền", dataIndex: "paymentAmount", width: 130, align: "right", render: fmtMoney },
                      {
                        title: "",
                        width: 56,
                        fixed: "right",
                        render: (_, i) =>
                          !canEdit(i) ? null : (
                          <Dropdown
                            trigger={["click"]}
                            menu={{
                              items: [
                                { key: "edit", icon: <EditOutlined />, label: "Sửa" },
                                ...(locked
                                  ? []
                                  : [{ type: "divider" as const }, { key: "delete", icon: <DeleteOutlined />, label: "Xoá", danger: true }]),
                              ],
                              onClick: ({ key }) => {
                                if (key === "edit") setEditing(i);
                                if (key === "delete")
                                  modal.confirm({
                                    title: "Xoá biên bản khám nghiệm?",
                                    content: i.corpseName,
                                    okText: "Xoá",
                                    okButtonProps: { danger: true },
                                    cancelText: "Huỷ",
                                    onOk: () => remove.mutateAsync(i._id).catch(() => {}),
                                  });
                              },
                            }}
                          >
                            <Button size="small" type="text" icon={<MoreOutlined />} />
                          </Dropdown>
                        ),
                      },
                    ], 1)}
                  />
                </>
              ),
            },
            {
              key: "officer",
              label: isMobile ? "Theo cán bộ" : "Tổng hợp theo cán bộ",
              children: (
                <div style={{ padding: 16 }}>
                  <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
                    Số tiền mỗi vụ được chia đều cho các cán bộ tham gia vụ đó.
                  </Text>
                  <Table className="table-stack" rowKey="name" size="middle" loading={monthAll.isLoading} dataSource={pay.byOfficer} columns={stackColumns(summaryCols)} pagination={false} />
                </div>
              ),
            },
            {
              key: "unit",
              label: isMobile ? "Theo đơn vị" : "Tổng hợp theo đơn vị",
              children: (
                <div style={{ padding: 16 }}>
                  <Table className="table-stack" rowKey="name" size="middle" loading={monthAll.isLoading} dataSource={pay.byUnit} columns={stackColumns(summaryCols)} pagination={false} />
                </div>
              ),
            },
          ]}
        />
      </Card>

      <CaseDetailDrawer
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.corpseName || "Biên bản khám nghiệm"}
        subtitle={viewing && `Pháp y · ${fmtDate(viewing.executionDate)}`}
        onEdit={
          viewing && canEdit(viewing)
            ? () => {
                setEditing(viewing);
                setViewing(null);
              }
            : undefined
        }
        rows={viewing ? autopsyDetail(viewing) : []}
      />

      <AutopsyForm
        item={editing}
        defaultDate={month.isSame(dayjs(), "month") ? dayjs() : month.startOf("month")}
        onClose={() => setEditing(null)}
        onSaved={invalidate}
      />

      <ExportExcelModal<IAutopsyItem>
        open={exporting}
        onClose={() => setExporting(false)}
        name="Pháp y"
        templateModule="PY"
        defaultTitle="Báo cáo công tác pháp y"
        fields={[
          { name: "range", label: "Kỳ báo cáo (theo ngày khám nghiệm)", type: "monthRange" },
          { name: "form", label: "Hình thức", type: "multi", options: OPTIONS.autopsyForm },
          { name: "timeCategory", label: "Thời gian", type: "multi", options: OPTIONS.timeCategory },
          { name: "coordUnits", label: "Đơn vị phối hợp", type: "multi", options: OPTIONS.coordinatingUnit },
          {
            name: "docs",
            label: "Hồ sơ thanh toán",
            type: "single",
            options: [
              { value: "complete", label: "Đủ hồ sơ" },
              { value: "missing", label: "Thiếu hồ sơ" },
            ],
          },
          { name: "officerIds", label: "Cán bộ", type: "multi", options: userOptions },
          { name: "keyword", label: "Từ khoá", type: "text", placeholder: "Tên tử thi, nội dung, đơn vị…" },
        ]}
        initialValues={{
          range: [month, month],
          form,
          timeCategory,
          coordUnits,
          docs: docsFilter,
          officerIds,
          keyword: debounced || undefined,
        }}
        columns={autopsyColumns}
        load={loadExport}
        summary={(rows) => {
          const sum = (list: IAutopsyItem[]) => list.reduce((s, i) => s + (i.paymentAmount || 0), 0);
          const complete = rows.filter(docsComplete).length;
          return [
            { label: "Số vụ", value: rows.length },
            { label: "Khám trong", value: rows.filter((i) => i.form === "INTERNAL").length },
            { label: "Tổng tiền (₫)", value: sum(rows) },
            { label: "Đủ hồ sơ thanh toán", value: complete },
            { label: "Thiếu hồ sơ thanh toán", value: rows.length - complete },
          ];
        }}
      />
    </>
  );
}

/** Các trường hiển thị trong ngăn xem chi tiết */
function autopsyDetail(i: IAutopsyItem): DetailRow[] {
  const docs = paymentDocsOf(i);
  return [
    { label: "Ngày khám nghiệm", value: fmtDate(i.executionDate) },
    { label: "Tử thi", value: textOr(i.corpseName) },
    { label: "Năm sinh", value: textOr(i.birthYear) },
    { label: "Hình thức", value: <MetaTag meta={AUTOPSY_FORM[i.form]} /> },
    { label: "Thời gian", value: <MetaTag meta={TIME_CATEGORY[i.timeCategory]} /> },
    { label: "Nội dung", value: textOr(i.summary) },
    { label: "Người ký biên bản", value: <SignerTags item={i} /> },
    { label: "Đơn vị", value: textOr(i.unit) },
    { label: "Đơn vị phối hợp", value: i.coordinatingUnit ? <MetaTag meta={COORDINATING_UNIT[i.coordinatingUnit]} /> : textOr("") },
    {
      label: "Hồ sơ thanh toán",
      value: (
        <Flex gap={6} wrap>
          {PAYMENT_DOCS.map((d) => (
            <Tag key={d.key} bordered={false} color={docs[d.key] ? "success" : "default"} style={{ marginInlineEnd: 0 }}>
              {docs[d.key] ? "✓" : "○"} {d.label}
            </Tag>
          ))}
        </Flex>
      ),
    },
    { label: "Số tiền", value: textOr(i.paymentAmount ? fmtMoney(i.paymentAmount) : "") },
  ];
}

function AutopsyForm({
  item,
  defaultDate,
  onClose,
  onSaved,
}: {
  item: IAutopsyItem | null | "new";
  defaultDate: Dayjs;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form] = Form.useForm();
  const { message } = App.useApp();
  const { options: activeOptions } = useActiveUsers();
  const { disabledClosedDate } = useArchive();
  const [saving, setSaving] = useState(false);
  const isEdit = !!item && item !== "new";

  // Thêm cán bộ cũ của biên bản (có thể đã bị khoá) để vẫn hiện tên, không bị coi là tên tự nhập
  const signerOptions = useMemo(() => {
    const list = [...activeOptions];
    if (item && item !== "new")
      item.officers.forEach((o) => {
        if (!list.some((x) => x.value === o._id)) list.push({ value: o._id, label: o.name, name: o.name });
      });
    return list;
  }, [activeOptions, item]);

  useEffect(() => {
    if (!item) return;
    form.resetFields();
    if (item === "new") {
      form.setFieldsValue({
        executionDate: defaultDate,
        form: "EXTERNAL",
        timeCategory: "UNDER_48H",
        paymentAmount: 0,
        paymentDocs: [],
      });
    } else {
      form.setFieldsValue({
        ...item,
        executionDate: dayjs(item.executionDate),
        signers: [...item.officers.map((o) => o._id), ...splitNames(item.participants)],
        // Form dùng Checkbox.Group → mảng các mục đã tích
        paymentDocs: PAYMENT_DOCS.filter((d) => paymentDocsOf(item)[d.key]).map((d) => d.key),
      });
    }
  }, [item, form, defaultDate]);

  const submit = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      const checked: string[] = v.paymentDocs || [];
      const paymentDocs = Object.fromEntries(PAYMENT_DOCS.map((d) => [d.key, checked.includes(d.key)])) as unknown as IPaymentDocs;
      // Tách "Người ký biên bản": giá trị là id cán bộ → officers; còn lại (gõ tay) → participants
      const officers: string[] = [];
      const free: string[] = [];
      for (const raw of (v.signers || []) as string[]) {
        const s = raw.trim();
        if (!s) continue;
        const byId = signerOptions.find((o) => o.value === s);
        const byName = signerOptions.find((o) => String(o.label).toLowerCase() === s.toLowerCase());
        const id = (byId || byName)?.value as string | undefined;
        if (id) {
          if (!officers.includes(id)) officers.push(id);
        } else if (!free.includes(s)) free.push(s.replace(/,/g, " "));
      }
      const rest = { ...v };
      delete rest.signers;
      const payload = {
        ...rest,
        officers,
        participants: free.join(", "),
        executionDate: toNoonISO(v.executionDate),
        corpseName: v.corpseName.trim(),
        coordinatingUnit: v.coordinatingUnit ?? null,
        paymentDocs,
      };
      if (isEdit) await autopsyApi.update((item as IAutopsyItem)._id, payload);
      else await autopsyApi.add(payload);
      message.success(isEdit ? "Đã cập nhật biên bản" : "Đã thêm biên bản");
      onSaved();
      onClose();
    } catch (e) {
      message.error(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!item}
      title={isEdit ? "Sửa biên bản khám nghiệm" : "Thêm biên bản khám nghiệm"}
      onCancel={onClose}
      onOk={submit}
      okText="Lưu"
      cancelText="Huỷ"
      confirmLoading={saving}
      width={720}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" requiredMark="optional" style={{ marginTop: 12 }}>
        <Row gutter={12}>
          <Col xs={24} sm={8}>
            <Form.Item name="executionDate" label="Ngày khám nghiệm" rules={[{ required: true, message: "Chọn ngày" }]}>
              <DatePicker popupAlign={POPUP_FIT} format="DD/MM/YYYY" style={{ width: "100%" }} disabledDate={disabledClosedDate} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={10}>
            <Form.Item name="corpseName" label="Tên tử thi" rules={[{ required: true, whitespace: true, message: "Nhập tên" }]}>
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} sm={6}>
            <Form.Item name="birthYear" label="Năm sinh">
              <InputNumber min={1900} max={dayjs().year()} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={12}>
          <Col xs={24} sm={8}>
            <Form.Item name="form" label="Hình thức" rules={[{ required: true }]}>
              <Select options={OPTIONS.autopsyForm} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="timeCategory" label="Thời gian" rules={[{ required: true }]}>
              <Select options={OPTIONS.timeCategory} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="unit" label="Đơn vị">
              <Input />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="summary" label="Tóm tắt">
          <Input.TextArea rows={3} />
        </Form.Item>
        <Form.Item
          name="signers"
          label="Người ký biên bản"
          extra="Chọn cán bộ trong danh sách, hoặc gõ tên người ngoài rồi nhấn Enter"
          rules={[{ required: true, type: "array", min: 1, message: "Nhập ít nhất 1 người ký" }]}
        >
          <Select
            mode="tags"
            options={signerOptions}
            optionFilterProp="label"
            tokenSeparators={[","]}
            placeholder="Chọn cán bộ hoặc gõ tên"
          />
        </Form.Item>
        <Form.Item name="coordinatingUnit" label="Đơn vị phối hợp">
          <Radio.Group options={OPTIONS.coordinatingUnit} optionType="button" />
        </Form.Item>
        <Form.Item name="paymentDocs" label="Hồ sơ thanh toán">
          <Checkbox.Group options={PAYMENT_DOCS.map((d) => ({ value: d.key, label: d.label }))} />
        </Form.Item>
        <Row gutter={12}>
          <Col xs={24} sm={8}>
            <Form.Item name="paymentAmount" label="Số tiền (VNĐ)">
              <InputNumber
                min={0}
                step={50000}
                style={{ width: "100%" }}
                formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}
                parser={(v) => Number((v || "").replace(/\./g, "")) as 0}
              />
            </Form.Item>
          </Col>
        </Row>
      </Form>
      <Space />
    </Modal>
  );
}
