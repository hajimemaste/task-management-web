import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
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
  Tag,
  Typography,
} from "antd";
import {
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  ExclamationCircleOutlined,
  FileSearchOutlined,
  MoreOutlined,
  PictureOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { professionalApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { MetaTag, MonthSwitcher, OfficerTags, PageHeader, StatCard } from "@/components/common";
import { CASE_PROGRESS, CASE_TYPE, DONE_PROGRESS, OPTIONS } from "@/constants";
import { useActiveUsers } from "@/hooks/useUsers";
import { downloadBlob } from "@/utils/excel";
import { fmtDate, toNoonISO } from "@/utils/format";
import type { IProfessionalItem } from "@/types";

const { Text } = Typography;

const deadlineInfo = (i: IProfessionalItem) => {
  if (!i.submissionDeadline) return null;
  const left = dayjs(i.submissionDeadline).startOf("day").diff(dayjs().startOf("day"), "day");
  const done = DONE_PROGRESS.includes(i.progress);
  const late = done
    ? !!i.completedAt && dayjs(i.completedAt).startOf("day").isAfter(dayjs(i.submissionDeadline).startOf("day"))
    : left < 0;
  return { left, done, late };
};

export default function Professional() {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const [month, setMonth] = useState(dayjs());
  const [keyword, setKeyword] = useState("");
  const [debounced, setDebounced] = useState("");
  const [caseTypes, setCaseTypes] = useState<string[]>([]);
  const [progressList, setProgressList] = useState<string[]>([]);
  const [officerIds, setOfficerIds] = useState<string[]>([]);
  const [hasImages, setHasImages] = useState<boolean | undefined>();
  const [editing, setEditing] = useState<IProfessionalItem | null | "new">(null);
  const [deadlineFor, setDeadlineFor] = useState<IProfessionalItem | null>(null);
  const [exporting, setExporting] = useState(false);
  const { options: userOptions } = useActiveUsers();

  const m = month.month() + 1;
  const y = month.year();

  useEffect(() => {
    const t = setTimeout(() => setDebounced(keyword.trim()), 350);
    return () => clearTimeout(t);
  }, [keyword]);

  const months = useQuery({ queryKey: ["professional", "months"], queryFn: professionalApi.months });
  const monthCase = months.data?.find((c) => c.caseMonth === m && c.caseYear === y);

  const filters = { month: m, year: y, keyword: debounced || undefined, caseTypes, progressList, officerIds, hasImages };
  const items = useQuery({
    queryKey: ["professional", "items", m, y, filters],
    queryFn: () => professionalApi.filter(filters),
  });
  // Số liệu tổng của tháng (không phụ thuộc bộ lọc)
  const monthAll = useQuery({
    queryKey: ["professional", "items", m, y],
    queryFn: () => professionalApi.filter({ month: m, year: y }),
  });

  const rows = useMemo(() => [...(items.data || [])].sort((a, b) => dayjs(b.workDate).valueOf() - dayjs(a.workDate).valueOf()), [items.data]);

  const summary = useMemo(() => {
    const all = monthAll.data || [];
    const done = all.filter((i) => DONE_PROGRESS.includes(i.progress)).length;
    const late = all.filter((i) => deadlineInfo(i)?.late).length;
    return { total: all.length, done, pending: all.length - done, late };
  }, [monthAll.data]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["professional"] });
    qc.invalidateQueries({ queryKey: ["statistics"] });
  };

  const remove = useMutation({
    mutationFn: (id: string) => professionalApi.remove(id),
    onSuccess: () => {
      message.success("Đã xoá hồ sơ");
      invalidate();
    },
    onError: (e) => message.error(getErrorMessage(e)),
  });

  const confirmDelete = (i: IProfessionalItem) =>
    modal.confirm({
      title: "Xoá dòng hồ sơ?",
      content: i.content,
      okText: "Xoá",
      okButtonProps: { danger: true },
      cancelText: "Huỷ",
      onOk: () => remove.mutateAsync(i._id).catch(() => {}),
    });

  const exportExcel = async () => {
    if (!monthCase) return;
    setExporting(true);
    try {
      const blob = await professionalApi.exportExcel(monthCase._id);
      downloadBlob(blob, `ho-so-nghiep-vu-${String(m).padStart(2, "0")}-${y}.xlsx`);
    } catch (e) {
      message.error(getErrorMessage(e, "Xuất Excel thất bại"));
    } finally {
      setExporting(false);
    }
  };

  const hasFilter = !!(debounced || caseTypes.length || progressList.length || officerIds.length || hasImages !== undefined);

  return (
    <>
      <PageHeader
        title="Hồ sơ nghiệp vụ"
        subtitle={monthCase ? `Mã hồ sơ: ${monthCase.caseCode}` : `Tháng ${m}/${y} chưa có hồ sơ`}
        extra={
          <>
            <MonthSwitcher value={month} onChange={setMonth} />
            <Button icon={<DownloadOutlined />} onClick={exportExcel} loading={exporting} disabled={!monthCase}>
              Xuất Excel
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing("new")}>
              Thêm hồ sơ
            </Button>
          </>
        }
      />

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} lg={6}>
          <StatCard label="Tổng hồ sơ" value={summary.total} icon={<FileSearchOutlined />} color="#4F46E5" />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard label="Đã hoàn thành" value={summary.done} icon={<CheckCircleOutlined />} color="#10B981" />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard label="Đang chờ" value={summary.pending} icon={<ClockCircleOutlined />} color="#F59E0B" />
        </Col>
        <Col xs={12} lg={6}>
          <StatCard label="Trễ hạn nộp" value={summary.late} icon={<ExclamationCircleOutlined />} color="#EF4444" />
        </Col>
      </Row>

      <Card styles={{ body: { padding: 0 } }}>
        <Flex wrap gap={10} style={{ padding: 16 }}>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Nội dung, dấu vết, đơn vị…"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            style={{ width: 240 }}
          />
          <Select mode="multiple" allowClear placeholder="Loại vụ" options={OPTIONS.caseType} value={caseTypes} onChange={setCaseTypes} style={{ minWidth: 170 }} maxTagCount="responsive" />
          <Select mode="multiple" allowClear placeholder="Tiến độ" options={OPTIONS.caseProgress} value={progressList} onChange={setProgressList} style={{ minWidth: 200 }} maxTagCount="responsive" />
          <Select
            mode="multiple"
            allowClear
            placeholder="Cán bộ"
            options={userOptions}
            optionFilterProp="label"
            value={officerIds}
            onChange={setOfficerIds}
            style={{ minWidth: 190 }}
            maxTagCount="responsive"
          />
          <Select
            allowClear
            placeholder="Hình ảnh"
            value={hasImages === undefined ? undefined : String(hasImages)}
            onChange={(v) => setHasImages(v === undefined ? undefined : v === "true")}
            options={[
              { value: "true", label: "Có ảnh" },
              { value: "false", label: "Không có ảnh" },
            ]}
            style={{ width: 140 }}
          />
          {hasFilter && (
            <Button
              type="link"
              onClick={() => {
                setKeyword("");
                setCaseTypes([]);
                setProgressList([]);
                setOfficerIds([]);
                setHasImages(undefined);
              }}
            >
              Xoá lọc
            </Button>
          )}
        </Flex>

        <Table<IProfessionalItem>
          rowKey="_id"
          loading={items.isLoading}
          dataSource={rows}
          scroll={{ x: 1300 }}
          pagination={{ pageSize: 15, showTotal: (t) => `${t} hồ sơ`, hideOnSinglePage: true }}
          rowClassName={(i) => (deadlineInfo(i)?.late && !deadlineInfo(i)?.done ? "row-overdue" : "")}
          locale={{ emptyText: <Empty description={hasFilter ? "Không có hồ sơ phù hợp" : "Tháng này chưa có hồ sơ"} /> }}
          onRow={(i) => ({ onDoubleClick: () => setEditing(i) })}
          columns={[
            { title: "Ngày", dataIndex: "workDate", width: 105, fixed: "left", render: fmtDate },
            {
              title: "Nội dung",
              dataIndex: "content",
              width: 280,
              render: (v: string, i) => (
                <div>
                  <div style={{ fontWeight: 500 }}>{v}</div>
                  {i.note && <Text type="secondary" style={{ fontSize: 12 }}>Ghi chú: {i.note}</Text>}
                </div>
              ),
            },
            { title: "Dấu vết", dataIndex: "traces", width: 180, ellipsis: true, render: (v) => v || "—" },
            { title: "Loại vụ", dataIndex: "caseType", width: 140, render: (v) => <MetaTag meta={CASE_TYPE[v as keyof typeof CASE_TYPE]} /> },
            { title: "Cán bộ", dataIndex: "officers", width: 200, render: (o) => <OfficerTags officers={o} /> },
            { title: "Đơn vị", dataIndex: "unit", width: 130, ellipsis: true, render: (v) => v || "—" },
            {
              title: "Tiến độ",
              dataIndex: "progress",
              width: 200,
              render: (v) => <MetaTag meta={CASE_PROGRESS[v as keyof typeof CASE_PROGRESS]} />,
            },
            {
              title: "Hạn nộp",
              width: 140,
              render: (_, i) => {
                const info = deadlineInfo(i);
                if (!info) return <Text type="secondary">—</Text>;
                return (
                  <div>
                    <div>{fmtDate(i.submissionDeadline)}</div>
                    {info.done ? (
                      info.late && <Text type="danger" style={{ fontSize: 12 }}>Nộp trễ</Text>
                    ) : (
                      <Text type={info.left < 0 ? "danger" : info.left <= 3 ? "warning" : "secondary"} style={{ fontSize: 12 }}>
                        {info.left < 0 ? `Trễ ${-info.left} ngày` : info.left === 0 ? "Hôm nay" : `Còn ${info.left} ngày`}
                      </Text>
                    )}
                  </div>
                );
              },
            },
            {
              title: "Ảnh",
              width: 70,
              align: "center",
              render: (_, i) => (i.hasImages ? <Tag icon={<PictureOutlined />} bordered={false}>{i.imageCount || ""}</Tag> : "—"),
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
                      { key: "deadline", icon: <CalendarOutlined />, label: "Đặt hạn nộp" },
                      { type: "divider" },
                      { key: "delete", icon: <DeleteOutlined />, label: "Xoá", danger: true },
                    ],
                    onClick: ({ key }) => {
                      if (key === "edit") setEditing(i);
                      if (key === "deadline") setDeadlineFor(i);
                      if (key === "delete") confirmDelete(i);
                    },
                  }}
                >
                  <Button size="small" type="text" icon={<MoreOutlined />} />
                </Dropdown>
              ),
            },
          ]}
        />
      </Card>

      <ProfessionalForm
        item={editing}
        defaultDate={month.isSame(dayjs(), "month") ? dayjs() : month.startOf("month")}
        onClose={() => setEditing(null)}
        onSaved={invalidate}
      />

      <DeadlineModal
        item={deadlineFor}
        caseId={monthCase?._id}
        months={months.data || []}
        onClose={() => setDeadlineFor(null)}
        onSaved={invalidate}
      />
    </>
  );
}

function ProfessionalForm({
  item,
  defaultDate,
  onClose,
  onSaved,
}: {
  item: IProfessionalItem | null | "new";
  defaultDate: Dayjs;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form] = Form.useForm();
  const { message } = App.useApp();
  const { options } = useActiveUsers();
  const [saving, setSaving] = useState(false);
  const isEdit = !!item && item !== "new";
  const hasImages = Form.useWatch("hasImages", form);

  useEffect(() => {
    if (!item) return;
    form.resetFields();
    if (item === "new") {
      form.setFieldsValue({ workDate: defaultDate, progress: "PENDING", hasImages: false, imageCount: 0 });
    } else {
      form.setFieldsValue({
        ...item,
        workDate: dayjs(item.workDate),
        officers: item.officers.map((o) => o._id),
      });
    }
  }, [item, form, defaultDate]);

  const submit = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      const payload = {
        ...v,
        workDate: toNoonISO(v.workDate),
        content: v.content.trim(),
        traces: v.traces || "",
        unit: v.unit || "",
        note: v.note || "",
        imageCount: v.hasImages ? v.imageCount || 0 : 0,
      };
      if (isEdit) await professionalApi.update((item as IProfessionalItem)._id, payload);
      else await professionalApi.add(payload);
      message.success(isEdit ? "Đã cập nhật hồ sơ" : "Đã thêm hồ sơ");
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
      title={isEdit ? "Sửa hồ sơ nghiệp vụ" : "Thêm hồ sơ nghiệp vụ"}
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
            <Form.Item name="workDate" label="Ngày làm" rules={[{ required: true, message: "Chọn ngày" }]}>
              <DatePicker format="DD/MM/YYYY" style={{ width: "100%" }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="caseType" label="Loại vụ" rules={[{ required: true, message: "Chọn loại vụ" }]}>
              <Select options={OPTIONS.caseType} placeholder="Chọn loại vụ" />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="unit" label="Đơn vị">
              <Input placeholder="VD: CA phường…" />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="content" label="Nội dung" rules={[{ required: true, whitespace: true, message: "Nhập nội dung" }]}>
          <Input.TextArea rows={2} />
        </Form.Item>
        <Form.Item name="traces" label="Dấu vết thu được">
          <Input.TextArea rows={2} />
        </Form.Item>
        <Form.Item name="officers" label="Cán bộ thực hiện" rules={[{ required: true, message: "Chọn ít nhất 1 cán bộ" }]}>
          <Select mode="multiple" options={options} optionFilterProp="label" placeholder="Chọn cán bộ" />
        </Form.Item>
        <Form.Item name="participants" label="Người tham gia khác">
          <Input placeholder="Tên người tham gia ngoài hệ thống" />
        </Form.Item>
        <Row gutter={12}>
          <Col xs={24} sm={12}>
            <Form.Item name="progress" label="Tiến độ">
              <Select options={OPTIONS.caseProgress} />
            </Form.Item>
          </Col>
          <Col xs={12} sm={6}>
            <Form.Item name="hasImages" label="Có hình ảnh" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Col>
          <Col xs={12} sm={6}>
            <Form.Item name="imageCount" label="Số ảnh">
              <InputNumber min={0} style={{ width: "100%" }} disabled={!hasImages} />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="note" label="Ghi chú">
          <Input.TextArea rows={2} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

function DeadlineModal({
  item,
  caseId,
  months,
  onClose,
  onSaved,
}: {
  item: IProfessionalItem | null;
  caseId?: string;
  months: { _id: string; caseMonth: number; caseYear: number }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { message } = App.useApp();
  const [value, setValue] = useState<Dayjs | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setValue(item?.submissionDeadline ? dayjs(item.submissionDeadline) : null);
  }, [item]);

  // Dòng hồ sơ thuộc hồ sơ tháng theo ngày làm
  const targetCaseId = useMemo(() => {
    if (!item) return caseId;
    const d = dayjs(item.workDate);
    return months.find((c) => c.caseMonth === d.month() + 1 && c.caseYear === d.year())?._id || caseId;
  }, [item, months, caseId]);

  const save = async () => {
    if (!item || !value || !targetCaseId) return;
    setSaving(true);
    try {
      await professionalApi.setDeadline(targetCaseId, item._id, toNoonISO(value));
      message.success("Đã đặt hạn nộp và thông báo cho cán bộ");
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
      title="Đặt hạn nộp hồ sơ"
      onCancel={onClose}
      onOk={save}
      okText="Lưu"
      cancelText="Huỷ"
      okButtonProps={{ disabled: !value }}
      confirmLoading={saving}
    >
      <Space direction="vertical" style={{ width: "100%" }}>
        <Text type="secondary">{item?.content}</Text>
        <DatePicker value={value} onChange={setValue} format="DD/MM/YYYY" style={{ width: "100%" }} />
        <Text type="secondary" style={{ fontSize: 12 }}>
          Cán bộ tham gia hồ sơ sẽ nhận thông báo về hạn nộp mới.
        </Text>
      </Space>
    </Modal>
  );
}
