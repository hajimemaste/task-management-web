import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import CaseMonthList from "@/components/CaseMonthList";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Grid,
  Button,
  Card,
  Col,
  DatePicker,
  Dropdown,
  Empty,
  Flex,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Typography,
} from "antd";
import {
  AuditOutlined,
  CheckOutlined,
  DeleteOutlined,
  DollarOutlined,
  DownloadOutlined,
  EditOutlined,
  MoreOutlined,
  PlusOutlined,
  SearchOutlined,
  WalletOutlined, MedicineBoxOutlined, ClockCircleOutlined, TeamOutlined, CloseCircleOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { autopsyApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { MetaTag, MonthSwitcher, OfficerTags, PageHeader, StatCard, stackColumns, POPUP_FIT } from "@/components/common";
import { AUTOPSY_FORM, OPTIONS, PAYMENT_STATUS, TIME_CATEGORY } from "@/constants";
import { useActiveUsers } from "@/hooks/useUsers";
import { DATE_FMT, MONEY_FMT, xlDate, type ExcelColumn } from "@/utils/excel";
import ExportExcelModal, { monthsInRange, type ExportValues } from "@/components/ExportExcelModal";
import { fmtDate, fmtMoney, toNoonISO } from "@/utils/format";
import { useAuth } from "@/auth/AuthContext";
import type { IAutopsyItem } from "@/types";

const EXPORT_COLUMNS: ExcelColumn<IAutopsyItem>[] = [
  { key: "executionDate", header: "Ngày", width: 13, align: "center", numFmt: DATE_FMT, value: (i) => xlDate(i.executionDate) },
  { key: "corpse", header: "Tử thi", width: 26, value: (i) => (i.birthYear ? `${i.corpseName} (${i.birthYear})` : i.corpseName) },
  { key: "form", header: "Hình thức", width: 14, align: "center", value: (i) => AUTOPSY_FORM[i.form]?.label ?? i.form },
  { key: "timeCategory", header: "Thời gian", width: 18, align: "center", value: (i) => TIME_CATEGORY[i.timeCategory]?.label ?? i.timeCategory },
  { key: "summary", header: "Nội dung", width: 40, value: (i) => i.summary },
  { key: "officers", header: "Cán bộ", width: 26, value: (i) => (i.officers || []).map((o) => o?.name).filter(Boolean).join(", ") },
  { key: "participants", header: "Cán bộ tham gia", width: 24, value: (i) => i.participants },
  { key: "hasAssignment", header: "Phân công", width: 12, align: "center", value: (i) => (i.hasAssignment ? "Có" : "Không") },
  { key: "unit", header: "Đơn vị", width: 18, align: "center", value: (i) => i.unit },
  { key: "paymentAmount", header: "Số tiền", width: 16, numFmt: MONEY_FMT, total: "sum", value: (i) => i.paymentAmount || 0 },
  { key: "paymentStatus", header: "Thanh toán", width: 16, align: "center", value: (i) => PAYMENT_STATUS[i.paymentStatus || "UNPAID"]?.label },
];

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
  const [paymentStatus, setPaymentStatus] = useState<string[]>([]);
  const [officerIds, setOfficerIds] = useState<string[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([]);
  const [editing, setEditing] = useState<IAutopsyItem | null | "new">(null);
  const [exporting, setExporting] = useState(false);
  const [bulkPaying, setBulkPaying] = useState(false);
  const { options: userOptions } = useActiveUsers();

  const m = month.month() + 1;
  const y = month.year();

  useEffect(() => {
    const t = setTimeout(() => setDebounced(keyword.trim()), 350);
    return () => clearTimeout(t);
  }, [keyword]);

  useEffect(() => setSelectedKeys([]), [m, y]);

  const months = useQuery({ queryKey: ["autopsy", "months"], queryFn: autopsyApi.months });
  const monthCase = months.data?.find((c) => c.caseMonth === m && c.caseYear === y);

  const filters = { month: m, year: y, keyword: debounced || undefined, form, timeCategory, paymentStatus, officerIds };
  const items = useQuery({ queryKey: ["autopsy", "items", m, y, filters], queryFn: () => autopsyApi.filter(filters) });
  const monthAll = useQuery({ queryKey: ["autopsy", "items", m, y], queryFn: () => autopsyApi.filter({ month: m, year: y }) });

  const rows = useMemo(
    () => [...(items.data || [])].sort((a, b) => dayjs(b.executionDate).valueOf() - dayjs(a.executionDate).valueOf()),
    [items.data],
  );

  // ===== Tổng hợp thanh toán của tháng =====
  const pay = useMemo(() => {
    const all = monthAll.data || [];
    const sum = (list: IAutopsyItem[]) => list.reduce((s, i) => s + (i.paymentAmount || 0), 0);
    const paid = all.filter((i) => i.paymentStatus === "PAID");
    const unpaid = all.filter((i) => i.paymentStatus !== "PAID");

    const byOfficer = new Map<string, { name: string; cases: number; total: number; paid: number; unpaid: number }>();
    const byUnit = new Map<string, { name: string; cases: number; total: number; paid: number; unpaid: number }>();
    const add = (
      map: typeof byOfficer,
      key: string,
      name: string,
      i: IAutopsyItem,
      share: number,
    ) => {
      const cur = map.get(key) || { name, cases: 0, total: 0, paid: 0, unpaid: 0 };
      cur.cases += 1;
      cur.total += share;
      if (i.paymentStatus === "PAID") cur.paid += share;
      else cur.unpaid += share;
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
      total: sum(all),
      paid: sum(paid),
      unpaid: sum(unpaid),
      unpaidCount: unpaid.length,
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

  const markPaid = async (ids: string[]) => {
    setBulkPaying(true);
    const results = await Promise.allSettled(ids.map((id) => autopsyApi.update(id, { paymentStatus: "PAID" })));
    const failed = results.filter((r) => r.status === "rejected").length;
    setBulkPaying(false);
    setSelectedKeys([]);
    invalidate();
    if (failed) message.warning(`Đã cập nhật ${ids.length - failed}/${ids.length} vụ, ${failed} vụ lỗi`);
    else message.success(`Đã đánh dấu ${ids.length} vụ là đã thanh toán`);
  };

  const togglePayment = async (i: IAutopsyItem) => {
    try {
      await autopsyApi.update(i._id, { paymentStatus: i.paymentStatus === "PAID" ? "UNPAID" : "PAID" });
      invalidate();
    } catch (e) {
      message.error(getErrorMessage(e));
    }
  };

  const loadExport = async (v: ExportValues) => {
    const list = await Promise.all(
      monthsInRange(v.range as [Dayjs, Dayjs]).map(({ m, y }) =>
        autopsyApi.filter({
          month: m,
          year: y,
          keyword: (v.keyword as string)?.trim() || undefined,
          form: v.form as string[],
          timeCategory: v.timeCategory as string[],
          paymentStatus: v.paymentStatus as string[],
          officerIds: v.officerIds as string[],
        }),
      ),
    );
    return list.flat().sort((a, b) => dayjs(a.executionDate).valueOf() - dayjs(b.executionDate).valueOf());
  };

  const unpaidSelected = rows.filter((r) => selectedKeys.includes(r._id) && r.paymentStatus !== "PAID");
  const hasFilter = !!(debounced || form.length || timeCategory.length || paymentStatus.length || officerIds.length);

  const isMobile = !Grid.useBreakpoint().md;
  const summaryCols = [
    { title: "Tên", dataIndex: "name", ellipsis: true },
    { title: "Số vụ", dataIndex: "cases", width: 80, align: "right" as const },
    { title: "Tổng tiền", dataIndex: "total", width: 140, align: "right" as const, render: fmtMoney },
    { title: "Đã trả", dataIndex: "paid", width: 140, align: "right" as const, render: fmtMoney },
    {
      title: "Còn nợ",
      dataIndex: "unpaid",
      width: 140,
      align: "right" as const,
      render: (v: number) => (v ? <Text type="danger">{fmtMoney(v)}</Text> : fmtMoney(0)),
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
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing("new")}>
              Thêm biên bản
            </Button>
          </>
        }
      />

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} lg={6}>
          <StatCard label="Số vụ trong tháng" value={pay.count} icon={<AuditOutlined />} color="#6C3BEA" />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard label="Tổng tiền" value={<span style={{ fontSize: 20 }}>{fmtMoney(pay.total)}</span>} icon={<WalletOutlined />} color="#0EA5E9" />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard label="Đã thanh toán" value={<span style={{ fontSize: 20 }}>{fmtMoney(pay.paid)}</span>} icon={<CheckOutlined />} color="#10B981" />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard
            label="Chưa thanh toán"
            value={<span style={{ fontSize: 20 }}>{fmtMoney(pay.unpaid)}</span>}
            hint={`${pay.unpaidCount} vụ`}
            icon={<DollarOutlined />}
            color="#EF4444"
            onClick={() => setPaymentStatus(["UNPAID"])}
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
                    <Select mode="multiple" allowClear placeholder="Thanh toán" prefix={<WalletOutlined />} options={OPTIONS.paymentStatus} value={paymentStatus} onChange={setPaymentStatus} style={{ minWidth: 170 }} maxTagCount="responsive" />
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
                          setPaymentStatus([]);
                          setOfficerIds([]);
                        }}
                      >
                        Xoá lọc
                      </Button>
                    )}
                    {unpaidSelected.length > 0 && (
                      <Button
                        type="primary"
                        icon={<CheckOutlined />}
                        loading={bulkPaying}
                        style={{ marginInlineStart: "auto" }}
                        onClick={() =>
                          modal.confirm({
                            title: `Đánh dấu ${unpaidSelected.length} vụ đã thanh toán?`,
                            content: `Tổng: ${fmtMoney(unpaidSelected.reduce((s, i) => s + (i.paymentAmount || 0), 0))}`,
                            okText: "Xác nhận",
                            cancelText: "Huỷ",
                            onOk: () => markPaid(unpaidSelected.map((i) => i._id)),
                          })
                        }
                      >
                        Đã thanh toán ({unpaidSelected.length})
                      </Button>
                    )}
                  </Flex>

                  <Table<IAutopsyItem> className="table-stack"
                    rowKey="_id"
                    loading={items.isLoading}
                    dataSource={rows}
                    scroll={{ x: 1300 }}
                    rowSelection={{ selectedRowKeys: selectedKeys, onChange: setSelectedKeys }}
                    pagination={{ pageSize: 15, showTotal: (t) => `${t} biên bản`, hideOnSinglePage: true }}
                    onRow={(i) => ({ onDoubleClick: () => setEditing(i) })}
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
                      { title: "Hình thức", dataIndex: "form", width: 120, render: (v) => <MetaTag meta={AUTOPSY_FORM[v as keyof typeof AUTOPSY_FORM]} /> },
                      { title: "Thời gian", dataIndex: "timeCategory", width: 150, render: (v) => <MetaTag meta={TIME_CATEGORY[v as keyof typeof TIME_CATEGORY]} /> },
                      { title: "Tóm tắt", dataIndex: "summary", width: 240, ellipsis: true, render: (v) => v || "—" },
                      { title: "Cán bộ", dataIndex: "officers", width: 190, render: (o) => <OfficerTags officers={o} /> },
                      { title: "Đơn vị", dataIndex: "unit", width: 130, ellipsis: true, render: (v) => v || "—" },
                      { title: "Số tiền", dataIndex: "paymentAmount", width: 130, align: "right", render: fmtMoney },
                      {
                        title: "Thanh toán",
                        dataIndex: "paymentStatus",
                        width: 150,
                        render: (v, i) => (
                          <span style={{ cursor: "pointer" }} onClick={() => togglePayment(i)} title="Bấm để đổi trạng thái">
                            <MetaTag meta={PAYMENT_STATUS[(v as keyof typeof PAYMENT_STATUS) || "UNPAID"]} />
                          </span>
                        ),
                      },
                      {
                        title: "",
                        width: 56,
                        fixed: "right",
                        render: (_, i) => (
                          <Dropdown
                            trigger={["click"]}
                            menu={{
                              items: [
                                { key: "edit", icon: <EditOutlined />, label: "Sửa" },
                                { type: "divider" },
                                { key: "delete", icon: <DeleteOutlined />, label: "Xoá", danger: true },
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
              label: isMobile ? "Theo cán bộ" : "Thanh toán theo cán bộ",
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
              label: isMobile ? "Theo đơn vị" : "Thanh toán theo đơn vị",
              children: (
                <div style={{ padding: 16 }}>
                  <Table className="table-stack" rowKey="name" size="middle" loading={monthAll.isLoading} dataSource={pay.byUnit} columns={stackColumns(summaryCols)} pagination={false} />
                </div>
              ),
            },
          ]}
        />
      </Card>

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
        defaultTitle="Báo cáo công tác pháp y"
        fields={[
          { name: "range", label: "Kỳ báo cáo (theo tháng)", type: "monthRange" },
          { name: "form", label: "Hình thức", type: "multi", options: OPTIONS.autopsyForm },
          { name: "timeCategory", label: "Thời gian", type: "multi", options: OPTIONS.timeCategory },
          { name: "paymentStatus", label: "Thanh toán", type: "multi", options: OPTIONS.paymentStatus },
          { name: "officerIds", label: "Cán bộ", type: "multi", options: userOptions },
          { name: "keyword", label: "Từ khoá", type: "text", placeholder: "Tên tử thi, nội dung, đơn vị…" },
        ]}
        initialValues={{
          range: [month, month],
          form,
          timeCategory,
          paymentStatus,
          officerIds,
          keyword: debounced || undefined,
        }}
        columns={EXPORT_COLUMNS}
        load={loadExport}
        summary={(rows) => {
          const paid = rows.filter((i) => i.paymentStatus === "PAID");
          const sum = (list: IAutopsyItem[]) => list.reduce((s, i) => s + (i.paymentAmount || 0), 0);
          return [
            { label: "Số vụ", value: rows.length },
            { label: "Khám trong", value: rows.filter((i) => i.form === "INTERNAL").length },
            { label: "Tổng tiền (₫)", value: sum(rows) },
            { label: "Đã thanh toán (₫)", value: sum(paid) },
            { label: "Chưa thanh toán (₫)", value: sum(rows) - sum(paid) },
          ];
        }}
      />
    </>
  );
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
  const { options } = useActiveUsers();
  const [saving, setSaving] = useState(false);
  const isEdit = !!item && item !== "new";

  useEffect(() => {
    if (!item) return;
    form.resetFields();
    if (item === "new") {
      form.setFieldsValue({ executionDate: defaultDate, form: "EXTERNAL", timeCategory: "UNDER_48H", paymentStatus: "UNPAID", paymentAmount: 0, hasAssignment: false });
    } else {
      form.setFieldsValue({
        ...item,
        executionDate: dayjs(item.executionDate),
        officers: item.officers.map((o) => o._id),
      });
    }
  }, [item, form, defaultDate]);

  const submit = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      const payload = { ...v, executionDate: toNoonISO(v.executionDate), corpseName: v.corpseName.trim() };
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
              <DatePicker popupAlign={POPUP_FIT} format="DD/MM/YYYY" style={{ width: "100%" }} />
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
        <Form.Item name="officers" label="Cán bộ thực hiện" rules={[{ required: true, message: "Chọn ít nhất 1 cán bộ" }]}>
          <Select mode="multiple" options={options} optionFilterProp="label" placeholder="Chọn cán bộ" />
        </Form.Item>
        <Form.Item name="participants" label="Người tham gia khác">
          <Input />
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
          <Col xs={24} sm={8}>
            <Form.Item name="paymentStatus" label="Thanh toán">
              <Select options={OPTIONS.paymentStatus} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="hasAssignment" label="Có danh sách phân công" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Col>
        </Row>
      </Form>
      <Space />
    </Modal>
  );
}
