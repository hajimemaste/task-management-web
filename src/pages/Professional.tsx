import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import CaseMonthList from "@/components/CaseMonthList";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  AutoComplete,
  Button,
  Card,
  Checkbox,
  Col,
  DatePicker,
  Dropdown,
  Empty,
  Flex,
  Form,
  Grid,
  Input,
  InputNumber,
  Modal,
  Radio,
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
  InboxOutlined,
  MoreOutlined,
  PictureOutlined,
  PlusOutlined,
  SearchOutlined, TagOutlined, FlagOutlined, TeamOutlined, CloseCircleOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { professionalApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { ExpandableText, MetaTag, MonthSwitcher, OfficerTags, PageHeader, StatCard, stackColumns, POPUP_FIT } from "@/components/common";
import { CASE_INVOLVEMENT, CASE_PROGRESS, CASE_TYPE, DONE_PROGRESS, LEGACY_CASE_TYPES, OPTIONS, PROCEDURE, RECORD_PARTS } from "@/constants";
import { useArchive } from "@/hooks/useArchive";
import { useCatalog } from "@/hooks/useCatalog";
import { useActiveUsers, useUserNameMap } from "@/hooks/useUsers";
import { professionalColumns, recordNames } from "@/utils/reportColumns";
import ExportExcelModal, { dayFilter, monthsInValues, type ExportValues } from "@/components/ExportExcelModal";
import { fmtDate, matches, refId, toNoonISO } from "@/utils/format";
import { useAuth } from "@/auth/AuthContext";
import CaseDetailDrawer, { textOr, type DetailRow } from "@/components/CaseDetailDrawer";
import type { IProfessionalItem, Procedure } from "@/types";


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

/** Vào trang: danh sách thẻ HS theo tháng; có ?month=&year= thì mở chi tiết tháng đó */
export default function Professional() {
  const [params, setParams] = useSearchParams();
  const hasMonth = !!Number(params.get("month")) && !!Number(params.get("year"));
  if (!hasMonth) {
    return <CaseMonthList kind="professional" onOpen={(month, year) => setParams({ month: String(month), year: String(year) })} />;
  }
  return <ProfessionalMonth />;
}

function ProfessionalMonth() {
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
  const [caseTypes, setCaseTypes] = useState<string[]>([]);
  const [progressList, setProgressList] = useState<string[]>([]);
  const [officerIds, setOfficerIds] = useState<string[]>([]);
  const [hasImages, setHasImages] = useState<boolean | undefined>();
  const [editing, setEditing] = useState<IProfessionalItem | null | "new">(null);
  const [deadlineFor, setDeadlineFor] = useState<IProfessionalItem | null>(null);
  const [exporting, setExporting] = useState(false); // popup xuất Excel
  const { options: userOptions } = useActiveUsers();
  const catalog = useCatalog();
  const nameMap = useUserNameMap();
  const columnsForExport = useMemo(() => professionalColumns(nameMap), [nameMap]);

  const m = month.month() + 1;
  const y = month.year();

  useEffect(() => {
    const t = setTimeout(() => setDebounced(keyword.trim()), 350);
    return () => clearTimeout(t);
  }, [keyword]);

  const months = useQuery({ queryKey: ["professional", "months", y], queryFn: () => professionalApi.months(y) });
  // Năm đã chốt sổ: chỉ xem; hồ sơ còn "Đang chờ" vẫn sửa được (backend kiểm tra lại)
  const { isClosed } = useArchive();
  const locked = isClosed(y);
  const canEdit = (i: IProfessionalItem) => !locked || i.progress === "PENDING";
  const [viewing, setViewing] = useState<IProfessionalItem | null>(null);
  // ≥ 1200: bảng dạng cột → tiêu đề dính dưới header, thanh cuộn ngang dính đáy màn hình
  const wide = !!Grid.useBreakpoint().xl;
  const monthCase = months.data?.find((c) => c.caseMonth === m && c.caseYear === y);

  // Tải cả tháng 1 lần (vài chục dòng) rồi lọc ngay trên trình duyệt — đổi bộ lọc không gọi lại API
  const monthAll = useQuery({
    queryKey: ["professional", "items", m, y],
    queryFn: () => professionalApi.filter({ month: m, year: y }),
  });

  // ?view=<id>: mở thẳng chi tiết 1 dòng (bấm từ trang Tổng quan / thông báo)
  const viewId = params.get("view");
  useEffect(() => {
    if (!viewId || !monthAll.data) return;
    const found = monthAll.data.find((i) => i._id === viewId);
    if (found) setViewing(found);
    params.delete("view");
    setParams(params, { replace: true });
  }, [viewId, monthAll.data, params, setParams]);

  const rows = useMemo(
    () =>
      (monthAll.data || [])
        .filter(
          (i) =>
            matches(debounced, i.content, i.traces, i.unit) &&
            (!caseTypes.length || caseTypes.includes(i.caseType)) &&
            (!progressList.length || progressList.includes(i.progress)) &&
            (!officerIds.length || (i.officers || []).some((o) => officerIds.includes(o._id))) &&
            (hasImages === undefined || !!i.hasImages === hasImages),
        )
        .sort((a, b) => dayjs(b.workDate).valueOf() - dayjs(a.workDate).valueOf()),
    [monthAll.data, debounced, caseTypes, progressList, officerIds, hasImages],
  );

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

  const loadExport = async (v: ExportValues) => {
    const list = await Promise.all(
      monthsInValues(v).map(({ m, y }) =>
        professionalApi.filter({
          month: m,
          year: y,
          keyword: (v.keyword as string)?.trim() || undefined,
          caseTypes: v.caseTypes as string[],
          progressList: v.progressList as string[],
          officerIds: v.officerIds as string[],
          hasImages: v.hasImages === undefined ? undefined : v.hasImages === "yes",
        }),
      ),
    );
    const inDays = dayFilter(v);
    const wards = (v.wards as string[]) || [];
    const involvements = (v.involvements as string[]) || [];
    const procedures = (v.procedures as string[]) || [];
    return list
      .flat()
      .filter((i) => inDays(i.workDate))
      .filter((i) => !wards.length || (!!i.ward && wards.includes(i.ward)))
      .filter((i) => !involvements.length || (!!i.involvement && involvements.includes(i.involvement)))
      .filter((i) => !procedures.length || (i.procedures || []).some((p) => procedures.includes(p)))
      .sort((a, b) => dayjs(a.workDate).valueOf() - dayjs(b.workDate).valueOf());
  };

  const hasFilter = !!(debounced || caseTypes.length || progressList.length || officerIds.length || hasImages !== undefined);

  return (
    <>
      <PageHeader
        title={monthCase?.caseCode || `HS-${String(m).padStart(2, "0")}-${y}`}
        subtitle={`Chuyên môn · Tháng ${m}/${y}`}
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
                Thêm hồ sơ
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
          description="Hồ sơ còn “Đang chờ” vẫn cập nhật được (tiến độ, hạn nộp…). Không thêm mới, không xoá."
        />
      )}

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} lg={6}>
          <StatCard label="Tổng hồ sơ" value={summary.total} icon={<FileSearchOutlined />} color="#6C3BEA" />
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
        <Flex wrap gap={10} className="filter-bar" style={{ padding: 16 }}>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Nội dung, dấu vết, đơn vị…"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            style={{ width: 240 }}
          />
          <Select mode="multiple" allowClear placeholder="Loại vụ" prefix={<TagOutlined />} options={OPTIONS.caseTypeSelectable} value={caseTypes} onChange={setCaseTypes} style={{ minWidth: 170 }} maxTagCount="responsive" />
          <Select mode="multiple" allowClear placeholder="Tiến độ" prefix={<FlagOutlined />} options={OPTIONS.caseProgress} value={progressList} onChange={setProgressList} style={{ minWidth: 200 }} maxTagCount="responsive" />
          <Select
            mode="multiple"
            allowClear
            placeholder="Cán bộ" prefix={<TeamOutlined />}
            options={userOptions}
            optionFilterProp="label"
            value={officerIds}
            onChange={setOfficerIds}
            style={{ minWidth: 190 }}
            maxTagCount="responsive"
          />
          <Select
            allowClear
            placeholder="Hình ảnh" prefix={<PictureOutlined />}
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
              type="text"
              className="filter-clear"
              icon={<CloseCircleOutlined />}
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

        <Table<IProfessionalItem> className="table-stack"
          rowKey="_id"
          loading={monthAll.isLoading}
          dataSource={rows}
          scroll={{ x: 3060 }}
          sticky={wide ? { offsetHeader: 72, offsetScroll: 0 } : undefined}
          pagination={{ pageSize: 15, showTotal: (t) => `${t} hồ sơ`, hideOnSinglePage: true }}
          rowClassName={(i) => "row-click" + (deadlineInfo(i)?.late && !deadlineInfo(i)?.done ? " row-overdue" : "")}
          locale={{ emptyText: <Empty description={hasFilter ? "Không có hồ sơ phù hợp" : "Tháng này chưa có hồ sơ"} /> }}
          onRow={(i) => ({
            // Bấm vào dòng: xem chi tiết (bỏ qua nút, liên kết, menu thao tác)
            onClick: (e) => {
              if ((e.target as HTMLElement).closest("button, a, .ant-dropdown, .no-row-click")) return;
              setViewing(i);
            },
          })}
          columns={stackColumns([
            {
              title: "Ngày làm",
              dataIndex: "workDate",
              width: 108,
              fixed: "left",
              className: "nowrap",
              render: (v: string) => fmtDate(v),
            },
            {
              title: "Hỗ trợ / Trực tiếp",
              dataIndex: "involvement",
              width: 140,
              render: (v: IProfessionalItem["involvement"]) => (v ? CASE_INVOLVEMENT[v]?.label : <Text type="secondary">—</Text>),
            },
            { title: "Đơn vị", dataIndex: "unit", width: 170, render: (v: string) => <ExpandableText text={v} lines={2} /> },
            {
              title: "Loại vụ",
              dataIndex: "caseType",
              width: 160,
              className: "wrap-tags",
              render: (v) => <MetaTag meta={CASE_TYPE[v as keyof typeof CASE_TYPE]} />,
            },
            { title: "Địa bàn", dataIndex: "ward", width: 130, render: (v: string) => v || <Text type="secondary">—</Text> },
            {
              title: "Thủ tục thực hiện",
              dataIndex: "procedures",
              width: 170,
              className: "wrap-tags",
              render: (v: IProfessionalItem["procedures"]) =>
                v?.length ? (
                  <Flex wrap gap={4}>
                    {v.map((p) => (
                      <MetaTag key={p} meta={PROCEDURE[p]} />
                    ))}
                  </Flex>
                ) : (
                  <Text type="secondary">—</Text>
                ),
            },
            {
              title: "Nội dung",
              dataIndex: "content",
              width: 320,
              render: (v: string) => <ExpandableText text={v} lines={2} className="cell-content" />,
            },
            { title: "Dấu vết thu được", dataIndex: "traces", width: 240, render: (v: string) => <ExpandableText text={v} lines={2} /> },
            { title: "Cán bộ thực hiện", dataIndex: "officers", width: 190, render: (o) => <OfficerTags officers={o} max={50} /> },
            { title: "Người tham gia khác", dataIndex: "participants", width: 180, render: (v: string) => <ExpandableText text={v} lines={2} /> },
            ...RECORD_PARTS.map((p) => ({
              title: p.label,
              key: `record-${p.key}`,
              width: 150,
              render: (_: unknown, i: IProfessionalItem) => {
                const names = recordNames(i, p.key, nameMap);
                return names.length ? <ExpandableText text={names.join(", ")} lines={2} /> : <Text type="secondary">—</Text>;
              },
            })),
            {
              title: "Tiến độ",
              dataIndex: "progress",
              width: 190,
              className: "wrap-tags",
              render: (v) => <MetaTag meta={CASE_PROGRESS[v as keyof typeof CASE_PROGRESS]} />,
            },
            {
              title: "Hình ảnh",
              width: 96,
              className: "nowrap",
              align: "center",
              render: (_, i) =>
                i.hasImages ? (
                  <Tag icon={<PictureOutlined />} bordered={false}>
                    {i.imageCount ? `${i.imageCount} ảnh` : "Có"}
                  </Tag>
                ) : (
                  <Text type="secondary">Không</Text>
                ),
            },
            { title: "Ghi chú", dataIndex: "note", width: 220, render: (v: string) => <ExpandableText text={v} lines={2} /> },
            {
              title: "Hạn nộp",
              width: 120,
              className: "nowrap",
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
              title: "Hoàn thành",
              width: 116,
              className: "nowrap",
              render: (_, i) => (DONE_PROGRESS.includes(i.progress) && i.completedAt ? fmtDate(i.completedAt) : <Text type="secondary">—</Text>),
            },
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
                      // Đặt hạn nộp chỉ dành cho admin (giống app, backend requireAdmin)
                      ...(isAdmin ? [{ key: "deadline", icon: <CalendarOutlined />, label: "Đặt hạn nộp" }] : []),
                      ...(locked
                        ? []
                        : [{ type: "divider" as const }, { key: "delete", icon: <DeleteOutlined />, label: "Xoá", danger: true }]),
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
          ], 1)}
        />
      </Card>

      <CaseDetailDrawer
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing ? CASE_TYPE[viewing.caseType]?.label || "Hồ sơ chuyên môn" : ""}
        subtitle={viewing && `Chuyên môn · ${fmtDate(viewing.workDate)}`}
        onEdit={
          viewing && canEdit(viewing)
            ? () => {
                setEditing(viewing);
                setViewing(null);
              }
            : undefined
        }
        rows={viewing ? professionalDetail(viewing, nameMap) : []}
      />

      <ProfessionalForm
        item={editing}
        defaultDate={month.isSame(dayjs(), "month") ? dayjs() : month.startOf("month")}
        wardSuggestions={monthAll.data}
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

      <ExportExcelModal<IProfessionalItem>
        open={exporting}
        onClose={() => setExporting(false)}
        name="Chuyên môn"
        templateModule="CM"
        defaultTitle="Báo cáo công tác chuyên môn"
        fields={[
          { name: "range", label: "Kỳ báo cáo (theo ngày làm)", type: "monthRange" },
          { name: "caseTypes", label: "Loại vụ việc", type: "multi", options: OPTIONS.caseTypeSelectable },
          { name: "progressList", label: "Tiến độ", type: "multi", options: OPTIONS.caseProgress },
          { name: "officerIds", label: "Cán bộ thực hiện", type: "multi", options: userOptions },
          { name: "wards", label: "Địa bàn (Phường/xã)", type: "multi", options: catalog.wards.map((w) => ({ value: w, label: w })) },
          { name: "involvements", label: "Hỗ trợ / Trực tiếp", type: "multi", options: OPTIONS.caseInvolvement },
          { name: "procedures", label: "Thủ tục thực hiện", type: "multi", options: OPTIONS.procedure },
          {
            name: "hasImages",
            label: "Hình ảnh",
            type: "single",
            options: [
              { value: "yes", label: "Có ảnh" },
              { value: "no", label: "Không có ảnh" },
            ],
          },
          { name: "keyword", label: "Từ khoá", type: "text", placeholder: "Nội dung, dấu vết, đơn vị…" },
        ]}
        initialValues={{
          range: [month, month],
          caseTypes,
          progressList,
          officerIds,
          hasImages: hasImages === undefined ? undefined : hasImages ? "yes" : "no",
          keyword: debounced || undefined,
        }}
        columns={columnsForExport}
        hiddenColumns={["completedAt", "note", "rec_report", "rec_diagram", "rec_photos"]}
        load={loadExport}
        summary={(rows) => {
          const done = rows.filter((i) => DONE_PROGRESS.includes(i.progress)).length;
          return [
            { label: "Tổng hồ sơ", value: rows.length },
            { label: "Đã hoàn thành", value: done },
            { label: "Đang chờ", value: rows.length - done },
            { label: "Trễ hạn nộp", value: rows.filter((i) => deadlineInfo(i)?.late).length },
            { label: "Tổng số ảnh", value: rows.reduce((s, i) => s + (i.hasImages ? i.imageCount || 0 : 0), 0) },
          ];
        }}
      />
    </>
  );
}

/** Các trường hiển thị trong ngăn xem chi tiết */
function professionalDetail(i: IProfessionalItem, nameMap: Map<string, string>): DetailRow[] {
  const info = deadlineInfo(i);
  return [
    { label: "Ngày làm", value: fmtDate(i.workDate) },
    { label: "Hỗ trợ / Trực tiếp", value: textOr(i.involvement ? CASE_INVOLVEMENT[i.involvement]?.label : "") },
    { label: "Loại vụ việc", value: <MetaTag meta={CASE_TYPE[i.caseType]} /> },
    {
      label: "Thủ tục thực hiện",
      value: i.procedures?.length ? (
        <Flex wrap gap={6}>
          {i.procedures.map((p) => (
            <MetaTag key={p} meta={PROCEDURE[p]} />
          ))}
        </Flex>
      ) : (
        textOr("")
      ),
    },
    { label: "Tiến độ", value: <MetaTag meta={CASE_PROGRESS[i.progress]} /> },
    { label: "Nội dung vụ việc", value: textOr(i.content) },
    { label: "Dấu vết", value: textOr(i.traces) },
    { label: "Cán bộ thực hiện", value: <OfficerTags officers={i.officers} max={50} /> },
    { label: "Cán bộ tham gia", value: textOr(i.participants) },
    ...RECORD_PARTS.map((p) => ({ label: p.label, value: textOr(recordNames(i, p.key, nameMap).join(", ")) })),
    { label: "Đơn vị", value: textOr(i.unit) },
    { label: "Địa bàn", value: textOr(i.ward) },
    { label: "Hình ảnh", value: i.hasImages ? `Có${i.imageCount ? ` · ${i.imageCount} ảnh` : ""}` : "Không" },
    {
      label: "Hạn nộp",
      value: !info ? (
        textOr("")
      ) : (
        <span>
          {fmtDate(i.submissionDeadline)}{" "}
          {info.done ? (
            info.late && <Text type="danger">· Nộp trễ</Text>
          ) : (
            <Text type={info.left < 0 ? "danger" : info.left <= 3 ? "warning" : "secondary"}>
              · {info.left < 0 ? `Trễ ${-info.left} ngày` : info.left === 0 ? "Hôm nay" : `Còn ${info.left} ngày`}
            </Text>
          )}
        </span>
      ),
    },
    { label: "Ngày hoàn thành", value: textOr(DONE_PROGRESS.includes(i.progress) && i.completedAt ? fmtDate(i.completedAt) : "") },
    { label: "Ghi chú", value: textOr(i.note) },
  ];
}

function ProfessionalForm({
  item,
  defaultDate,
  wardSuggestions,
  onClose,
  onSaved,
}: {
  item: IProfessionalItem | null | "new";
  defaultDate: Dayjs;
  /** Các dòng đã có — gợi ý địa bàn khi chưa có danh sách 40 phường/xã */
  wardSuggestions?: IProfessionalItem[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form] = Form.useForm();
  const { message } = App.useApp();
  const { isAdmin } = useAuth();
  const { options } = useActiveUsers();
  const { disabledClosedDate } = useArchive();
  const { wards } = useCatalog();
  const wardOptions = useMemo(() => {
    const names = wards.length ? wards : [...new Set((wardSuggestions || []).map((i) => i.ward?.trim()).filter((w): w is string => !!w))].sort();
    return names.map((w) => ({ value: w }));
  }, [wardSuggestions, wards]);
  const [saving, setSaving] = useState(false);
  const [deadlineTouched, setDeadlineTouched] = useState(false);
  const isEdit = !!item && item !== "new";
  const hasImages = Form.useWatch("hasImages", form);
  const watchedWorkDate = Form.useWatch("workDate", form) as Dayjs | undefined;
  const watchedDeadline = Form.useWatch("submissionDeadline", form) as Dayjs | undefined;
  // Hồ sơ cũ đang mang loại vụ đã tách → vẫn hiện nhãn trong ô chọn (đánh dấu "cũ") để người dùng đổi sang loại khác
  const legacyType = isEdit && LEGACY_CASE_TYPES.includes((item as IProfessionalItem).caseType) ? (item as IProfessionalItem).caseType : null;
  const caseTypeOptions = legacyType
    ? [...OPTIONS.caseTypeSelectable, { value: legacyType, label: `${CASE_TYPE[legacyType].label} (cũ — chọn lại loại vụ)` }]
    : OPTIONS.caseTypeSelectable;

  useEffect(() => {
    if (!item) return;
    form.resetFields();
    setDeadlineTouched(false);
    if (item === "new") {
      form.setFieldsValue({
        workDate: defaultDate,
        submissionDeadline: defaultDate.add(5, "day"),
        progress: "PENDING",
        hasImages: false,
        imageCount: 0,
      });
    } else {
      form.setFieldsValue({
        ...item,
        workDate: dayjs(item.workDate),
        submissionDeadline: item.submissionDeadline ? dayjs(item.submissionDeadline) : undefined,
        // Hồ sơ cũ mang loại vụ "Thực nghiệm điều tra" / "Dựng hiện trường" → tích sẵn thủ tục tương ứng
        procedures: item.procedures?.length
          ? item.procedures
          : LEGACY_CASE_TYPES.includes(item.caseType)
            ? [item.caseType as Procedure]
            : [],
        officers: item.officers.map((o) => o._id),
        recordOfficers: {
          report: (item.recordOfficers?.report || []).map(refId),
          diagram: (item.recordOfficers?.diagram || []).map(refId),
          photos: (item.recordOfficers?.photos || []).map(refId),
        },
      });
    }
  }, [item, form, defaultDate]);

  useEffect(() => {
    if (!item || isEdit || deadlineTouched || !watchedWorkDate) return;
    form.setFieldValue("submissionDeadline", watchedWorkDate.add(5, "day"));
  }, [item, isEdit, deadlineTouched, watchedWorkDate, form]);

  const shiftDeadline = (days: number) => {
    const base = watchedDeadline || (watchedWorkDate ? watchedWorkDate.add(5, "day") : dayjs());
    setDeadlineTouched(true);
    form.setFieldValue("submissionDeadline", base.add(days, "day"));
  };

  const submit = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      const payload = {
        ...v,
        workDate: toNoonISO(v.workDate),
        ...(isAdmin && v.submissionDeadline ? { submissionDeadline: toNoonISO(v.submissionDeadline) } : {}),
        content: v.content.trim(),
        traces: v.traces || "",
        unit: v.unit || "",
        ward: v.ward?.trim() || "",
        note: v.note || "",
        imageCount: v.hasImages ? v.imageCount || 0 : 0,
        involvement: v.involvement ?? null,
        procedures: v.procedures || [],
        recordOfficers: {
          report: v.recordOfficers?.report || [],
          diagram: v.recordOfficers?.diagram || [],
          photos: v.recordOfficers?.photos || [],
        },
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
      title={isEdit ? "Sửa hồ sơ chuyên môn" : "Thêm hồ sơ chuyên môn"}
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
              <DatePicker popupAlign={POPUP_FIT} format="DD/MM/YYYY" style={{ width: "100%" }} disabledDate={disabledClosedDate} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="involvement" label="Hỗ trợ / Trực tiếp">
              <Radio.Group options={OPTIONS.caseInvolvement} optionType="button" />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="unit" label="Đơn vị">
              <Input placeholder="VD: CA phường…" />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={12}>
          <Col xs={24} sm={14}>
            <Form.Item name="caseType" label="Loại vụ" rules={[{ required: true, message: "Chọn loại vụ" }]}>
              <Select options={caseTypeOptions} placeholder="Chọn loại vụ" showSearch optionFilterProp="label" />
            </Form.Item>
          </Col>
          <Col xs={24} sm={10}>
            <Form.Item name="ward" label="Địa bàn (phường/xã)">
              <AutoComplete
                options={wardOptions}
                allowClear
                placeholder="Chọn hoặc nhập phường/xã"
                filterOption={(input, o) => String(o?.value ?? "").toLowerCase().includes(input.trim().toLowerCase())}
              />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="procedures" label="Thủ tục thực hiện">
          <Checkbox.Group options={OPTIONS.procedure} className="proc-checks" />
        </Form.Item>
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
        <Typography.Text strong style={{ display: "block", marginBottom: 8 }}>
          Cán bộ làm hồ sơ
        </Typography.Text>
        <Row gutter={12}>
          {RECORD_PARTS.map((p) => (
            <Col xs={24} sm={8} key={p.key}>
              <Form.Item name={["recordOfficers", p.key]} label={p.label}>
                <Select mode="multiple" allowClear options={options} optionFilterProp="label" placeholder="Chọn cán bộ" maxTagCount="responsive" />
              </Form.Item>
            </Col>
          ))}
        </Row>
        <Row gutter={12}>
          <Col xs={24} sm={12}>
            <Form.Item name="progress" label="Tiến độ">
              <Select options={OPTIONS.caseProgress} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            {/* Gộp "có ảnh" + "số ảnh" vào một ô để nhãn không chen chúc */}
            <Form.Item label="Hình ảnh">
              <Flex align="center" gap={12}>
                <Form.Item name="hasImages" valuePropName="checked" noStyle>
                  <Switch checkedChildren="Có" unCheckedChildren="Không" />
                </Form.Item>
                <Form.Item name="imageCount" noStyle>
                  <InputNumber
                    min={0}
                    style={{ flex: 1 }}
                    disabled={!hasImages}
                    placeholder="Số ảnh"
                    addonAfter="ảnh"
                  />
                </Form.Item>
              </Flex>
            </Form.Item>
          </Col>
        </Row>
        {isAdmin ? (
          <Form.Item
            label="Hạn nộp hồ sơ"
            extra="Mặc định 5 ngày từ ngày làm; admin có thể thêm hoặc bớt ngày tuỳ ý."
          >
            <Flex gap={8} align="center" wrap>
              <Form.Item name="submissionDeadline" noStyle>
                <DatePicker
                  popupAlign={POPUP_FIT}
                  format="DD/MM/YYYY"
                  style={{ flex: 1, minWidth: 160 }}
                  onChange={() => setDeadlineTouched(true)}
                />
              </Form.Item>
              <Button size="small" onClick={() => shiftDeadline(-1)}>-1 ngày</Button>
              <Button size="small" onClick={() => shiftDeadline(1)}>+1 ngày</Button>
              {watchedWorkDate && (
                <Button
                  size="small"
                  onClick={() => {
                    setDeadlineTouched(true);
                    form.setFieldValue("submissionDeadline", watchedWorkDate.add(5, "day"));
                  }}
                >
                  +5 ngày (mặc định)
                </Button>
              )}
            </Flex>
          </Form.Item>
        ) : (
          !isEdit &&
          watchedWorkDate && (
            <div style={{ marginBottom: 16, padding: "8px 12px", borderRadius: 8, background: "var(--bg)" }}>
              <Text type="secondary" style={{ fontSize: 12.5 }}>
                Hạn nộp hồ sơ tự động (+5 ngày):{" "}
                <b style={{ color: "var(--text)" }}>{watchedWorkDate.add(5, "day").format("DD/MM/YYYY")}</b>
              </Text>
            </div>
          )
        )}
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
    setValue(
      item?.submissionDeadline
        ? dayjs(item.submissionDeadline)
        : item
          ? dayjs(item.workDate).add(5, "day")
          : null,
    );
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
      title="Điều chỉnh hạn nộp hồ sơ"
      onCancel={onClose}
      onOk={save}
      okText="Lưu"
      cancelText="Huỷ"
      okButtonProps={{ disabled: !value }}
      confirmLoading={saving}
    >
      <Space direction="vertical" style={{ width: "100%" }}>
        <Text type="secondary">{item?.content}</Text>
        <DatePicker popupAlign={POPUP_FIT} value={value} onChange={setValue} format="DD/MM/YYYY" style={{ width: "100%" }} />
        <Flex gap={8} wrap>
          <Button size="small" onClick={() => value && setValue(value.subtract(1, "day"))}>-1 ngày</Button>
          <Button size="small" onClick={() => value && setValue(value.add(1, "day"))}>+1 ngày</Button>
          {item && (
            <Button size="small" onClick={() => setValue(dayjs(item.workDate).add(5, "day"))}>
              Mặc định (+5 ngày)
            </Button>
          )}
        </Flex>
        <Text type="secondary" style={{ fontSize: 12 }}>
          Cán bộ tham gia hồ sơ sẽ nhận thông báo về hạn nộp mới.
        </Text>
      </Space>
    </Modal>
  );
}
