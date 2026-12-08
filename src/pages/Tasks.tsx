import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Card,
  DatePicker,
  Descriptions,
  Drawer,
  Dropdown,
  Empty,
  Flex,
  Input,
  Progress,
  Segmented,
  Select,
  Space,
  Steps,
  Table,
  Tooltip,
  Typography,
} from "antd";
import {
  CheckOutlined,
  DeleteOutlined,
  FlagOutlined,
  LoginOutlined,
  DownloadOutlined,
  EditOutlined,
  MoreOutlined,
  PlusOutlined,
  SearchOutlined, AppstoreOutlined, UserOutlined, LeftOutlined, RightOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { dropboxApi, taskApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { FilterChips, MetaTag, MonthSwitcher, PageHeader, UserAvatar, stackColumns, POPUP_FIT } from "@/components/common";
import TaskForm from "@/components/TaskForm";
import FileList from "@/components/FileList";
import { ASSIGNMENT_STATUS, OPTIONS, TASK_CATEGORY, TASK_LEVEL, TASK_MODULE, TASK_STATUS } from "@/constants";
import { useActiveUsers, useUserNameMap } from "@/hooks/useUsers";
import { fmtDate, fmtDateTime, matches, refId, refName } from "@/utils/format";
import { taskColumns } from "@/utils/reportColumns";
import ExportExcelModal, { dayFilter, monthsInRange, type ExportValues } from "@/components/ExportExcelModal";
import { useArchive } from "@/hooks/useArchive";
import { useAuth } from "@/auth/AuthContext";
import type { ITask, TaskModule, TaskStatus } from "@/types";

const { Text, Paragraph } = Typography;

const daysLeft = (deadline: string) => dayjs(deadline).startOf("day").diff(dayjs().startOf("day"), "day");

/** Phần việc của người đang đăng nhập trong nhiệm vụ (nếu được giao) */
const myAssignment = (t: ITask, userId?: string) => t.assignments.find((a) => refId(a.userId) === userId);
/** Quy tắc giống backend: nhận khi phần việc đang chờ nhận; báo cáo khi đã nhận và nhiệm vụ đang thực hiện */
const canAccept = (t: ITask, userId?: string) => myAssignment(t, userId)?.status === "PENDING";
/** Nhiệm vụ đang làm hoặc đã quá hạn (vẫn báo cáo / sửa được, backend tính trễ hạn) */
const isOpen = (t: ITask) => t.status === "ACTIVE" || t.status === "OVERDUE";
const canReport = (t: ITask, userId?: string) => isOpen(t) && myAssignment(t, userId)?.status === "ACCEPTED";

/** Nhãn khác nhau giữa 2 tab dùng chung trang này */
const UI: Record<TaskModule, { noun: string; categoryLabel: string; categoryOptions: { value: string; label: string }[] }> = {
  TM: { noun: "nhiệm vụ", categoryLabel: "Loại công tác", categoryOptions: OPTIONS.taskCategory },
  GD: { noun: "việc giám định", categoryLabel: "Lĩnh vực", categoryOptions: OPTIONS.gdField },
};

/** Tab "Công tác tham mưu, tổng hợp" (module TM) và "Trợ lý giám định" (module GD) — cùng cơ chế giao việc */
export default function Tasks({ module = "TM" }: { module?: TaskModule }) {
  const ui = UI[module];
  const isGd = module === "GD";
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const { user, isAdmin } = useAuth();
  const me = user?._id;
  const [params, setParams] = useSearchParams();
  const [month, setMonth] = useState(dayjs());
  // "Cả năm" chỉ dành cho admin; cán bộ xem nhiệm vụ của mình theo tháng (giống app)
  const [scope, setScope] = useState<"month" | "all">(isAdmin && params.get("status") ? "all" : "month");
  const [year, setYear] = useState(dayjs().year());
  const { isClosed } = useArchive();
  /** Việc đã hoàn thành của năm đã chốt sổ: không xoá được (backend cũng chặn) */
  const canDelete = (t: ITask) => isAdmin && !(t.status === "COMPLETED" && isClosed(t.deadline));
  const [status, setStatus] = useState<TaskStatus | undefined>((params.get("status") as TaskStatus) || undefined);
  const [category, setCategory] = useState<string>();
  const [assignee, setAssignee] = useState<string>();
  const [keyword, setKeyword] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ITask | null>(null);
  const [detailId, setDetailId] = useState<string | null>(params.get("open"));

  const nameMap = useUserNameMap();
  const { options: userOptions } = useActiveUsers();
  const m = month.month() + 1;
  const y = month.year();

  useEffect(() => {
    const open = params.get("open");
    if (open) setDetailId(open);
  }, [params]);

  const monthQuery = useQuery({
    queryKey: ["tasks", module, isAdmin ? "admin" : "mine", m, y],
    queryFn: () => (isAdmin ? taskApi.all(m, y, module) : taskApi.mine(m, y, module)),
    enabled: scope === "month",
  });
  // "Cả năm": việc có hạn trong năm đang chọn + mọi việc CHƯA XONG của các năm khác
  // (không tải toàn bộ lịch sử → không chậm dần theo năm)
  const allQuery = useQuery({
    queryKey: ["tasks", module, "year", year],
    queryFn: async () => {
      const lists = await Promise.all([
        taskApi.filter({ module, fromDate: `${year}-01-01`, toDate: `${year}-12-31` }),
        ...(["ACTIVE", "OVERDUE", "PENDING_APPROVAL"] as const).map((status) => taskApi.filter({ module, status })),
      ]);
      const map = new Map<string, ITask>();
      lists.flat().forEach((t) => map.set(t._id, t));
      return [...map.values()].sort((a, b) => dayjs(a.deadline).valueOf() - dayjs(b.deadline).valueOf());
    },
    enabled: isAdmin && scope === "all",
  });
  const source = useMemo(() => (scope === "month" ? monthQuery.data : allQuery.data) || [], [scope, monthQuery.data, allQuery.data]);
  const loading = scope === "month" ? monthQuery.isLoading : allQuery.isLoading;

  const rows = useMemo(
    () =>
      source
        .filter((t) => !status || t.status === status)
        .filter((t) => !category || t.category === category)
        .filter((t) => !assignee || t.assignments.some((a) => refId(a.userId) === assignee))
        .filter((t) => matches(keyword, t.title, t.description, t.requestingUnit)),
    [source, status, category, assignee, keyword],
  );

  /** Gợi ý "Đơn vị trưng cầu" từ các việc đã nhập */
  const unitSuggestions = useMemo(
    () => [...new Set(source.map((t) => t.requestingUnit?.trim()).filter((u): u is string => !!u))].sort(),
    [source],
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    source.forEach((t) => (c[t.status] = (c[t.status] || 0) + 1));
    return c;
  }, [source]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["tasks"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["statistics"] });
  };

  const approve = useMutation({
    mutationFn: (id: string) => taskApi.approve(id),
    onSuccess: () => {
      message.success("Đã duyệt hoàn thành");
      invalidate();
    },
    onError: (e) => message.error(getErrorMessage(e)),
  });

  const accept = useMutation({
    mutationFn: (id: string) => taskApi.accept(id),
    onSuccess: () => {
      message.success(`Đã nhận ${ui.noun}`);
      invalidate();
    },
    onError: (e) => message.error(getErrorMessage(e, `Nhận ${ui.noun} thất bại`)),
  });

  const report = useMutation({
    mutationFn: (id: string) => taskApi.complete(id),
    onSuccess: () => {
      message.success(`Đã báo cáo ${ui.noun}, chờ quản trị viên duyệt`);
      invalidate();
    },
    onError: (e) => message.error(getErrorMessage(e, "Báo cáo thất bại")),
  });

  const confirmReport = (t: ITask) =>
    modal.confirm({
      title: `Báo cáo hoàn thành ${ui.noun}?`,
      content: (
        <>
          <b>{t.title}</b> sẽ chuyển sang trạng thái chờ quản trị viên duyệt.
        </>
      ),
      okText: "Báo cáo",
      cancelText: "Huỷ",
      onOk: () => report.mutateAsync(t._id).catch(() => {}),
    });

  const remove = useMutation({
    mutationFn: (id: string) => taskApi.remove(id),
    onSuccess: () => {
      message.success(`Đã xoá ${ui.noun}`);
      setDetailId(null);
      invalidate();
    },
    onError: (e) => message.error(getErrorMessage(e)),
  });

  const confirmDelete = (t: ITask) =>
    modal.confirm({
      title: `Xoá vĩnh viễn ${ui.noun}?`,
      content: (
        <>
          <b>{t.title}</b> sẽ bị xoá hẳn khỏi hệ thống, kèm toàn bộ tệp đính kèm, và không còn được tính vào thống kê. Không thể
          hoàn tác.
        </>
      ),
      okText: "Xoá",
      okButtonProps: { danger: true },
      cancelText: "Huỷ",
      onOk: () => remove.mutateAsync(t._id).catch(() => {}),
    });

  const confirmApprove = (t: ITask) =>
    modal.confirm({
      title: `Duyệt hoàn thành ${ui.noun}?`,
      content: t.title,
      okText: "Duyệt",
      cancelText: "Huỷ",
      onOk: () => approve.mutateAsync(t._id).catch(() => {}),
    });

  const openEdit = (t: ITask) => {
    setEditing(t);
    setFormOpen(true);
  };

  const closeDetail = () => {
    setDetailId(null);
    if (params.get("open")) {
      params.delete("open");
      setParams(params, { replace: true });
    }
  };

  const [exportOpen, setExportOpen] = useState(false);
  const exportColumns = useMemo(() => taskColumns(module, nameMap), [module, nameMap]);
  const loadExport = async (v: ExportValues) => {
    const lists = await Promise.all(
      monthsInRange(v.range as [Dayjs, Dayjs]).map(({ m, y }) => (isAdmin ? taskApi.all(m, y, module) : taskApi.mine(m, y, module))),
    );
    const statuses = (v.status as string[]) || [];
    const categories = (v.category as string[]) || [];
    const users = (v.assignee as string[]) || [];
    const levels = (v.level as string[]) || [];
    const seen = new Set<string>();
    const inDays = dayFilter(v);
    return lists
      .flat()
      .filter((t) => (seen.has(t._id) ? false : (seen.add(t._id), true)))
      .filter((t) => inDays(t.deadline))
      .filter((t) => !statuses.length || statuses.includes(t.status))
      .filter((t) => !categories.length || categories.includes(t.category))
      .filter((t) => !users.length || t.assignments.some((a) => users.includes(refId(a.userId))))
      .filter((t) => !levels.length || (!!t.level && levels.includes(t.level)))
      .filter((t) => matches(String(v.keyword || ""), t.title, t.description, t.requestingUnit))
      .sort((a, b) => dayjs(a.deadline).valueOf() - dayjs(b.deadline).valueOf());
  };

  const rowActions = (t: ITask) => {
    const items = [];
    if (canAccept(t, me)) items.push({ key: "accept", icon: <LoginOutlined />, label: `Nhận ${ui.noun}` });
    if (canReport(t, me)) items.push({ key: "report", icon: <FlagOutlined />, label: "Báo cáo hoàn thành" });
    if (isAdmin && t.status === "PENDING_APPROVAL") items.push({ key: "approve", icon: <CheckOutlined />, label: "Duyệt hoàn thành" });
    if (isOpen(t)) items.push({ key: "edit", icon: <EditOutlined />, label: "Sửa" });
    if (canDelete(t)) items.push({ key: "delete", icon: <DeleteOutlined />, label: "Xoá", danger: true });
    return items;
  };

  const onAction = (t: ITask, key: string) => {
    if (key === "accept") accept.mutate(t._id);
    if (key === "report") confirmReport(t);
    if (key === "approve") confirmApprove(t);
    if (key === "edit") openEdit(t);
    if (key === "delete") confirmDelete(t);
  };

  /** Nút chính hiển thị ngay trên dòng; phần còn lại nằm trong menu "..." */
  const primaryAction = (t: ITask) =>
    canAccept(t, me) ? "accept" : canReport(t, me) ? "report" : isAdmin && t.status === "PENDING_APPROVAL" ? "approve" : null;

  return (
    <>
      <PageHeader
        title={TASK_MODULE[module].label}
        subtitle={isAdmin ? "Giao việc, theo dõi tiến độ và duyệt hoàn thành" : `Việc được giao cho bạn: nhận việc và báo cáo hoàn thành`}
        extra={
          <>
            {isAdmin && (
              <Button icon={<DownloadOutlined />} onClick={() => setExportOpen(true)}>
                Xuất Excel
              </Button>
            )}
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              {isAdmin ? `Giao ${ui.noun}` : `Tạo ${ui.noun}`}
            </Button>
          </>
        }
      />

      <Card styles={{ body: { padding: 0 } }}>
        <Flex wrap gap={12} className="filter-bar" justify="space-between" style={{ padding: 16 }}>
          <Space wrap>
            {isAdmin && (
              <Segmented
                value={scope}
                onChange={(v) => setScope(v as typeof scope)}
                options={[
                  { value: "month", label: "Theo tháng" },
                  { value: "all", label: "Cả năm" },
                ]}
              />
            )}
            {scope === "month" && <MonthSwitcher value={month} onChange={setMonth} />}
            {scope === "all" && (
              <Tooltip title="Gồm việc có hạn trong năm và mọi việc chưa xong của các năm khác">
                <Space.Compact>
                  <Button icon={<LeftOutlined />} onClick={() => setYear((v) => v - 1)} />
                  <DatePicker
                    popupAlign={POPUP_FIT}
                    picker="year"
                    value={dayjs().year(year)}
                    allowClear={false}
                    format="[Năm] YYYY"
                    onChange={(d) => d && setYear(d.year())}
                    style={{ width: 130 }}
                  />
                  <Button icon={<RightOutlined />} onClick={() => setYear((v) => v + 1)} />
                </Space.Compact>
              </Tooltip>
            )}
          </Space>
          <Space wrap>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder={isGd ? "Tìm nội dung, đơn vị…" : "Tìm nhiệm vụ…"}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              style={{ width: 200 }}
            />
            <Select allowClear placeholder={ui.categoryLabel} prefix={<AppstoreOutlined />} options={ui.categoryOptions} value={category} onChange={setCategory} style={{ width: 190 }} />
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Người thực hiện" prefix={<UserOutlined />}
              options={userOptions}
              value={assignee}
              onChange={setAssignee}
              style={{ width: 190 }}
            />
          </Space>
        </Flex>

        <div style={{ padding: "0 16px 14px" }}>
          <FilterChips<TaskStatus | "all">
            value={status || "all"}
            onChange={(v) => setStatus(v === "all" ? undefined : v)}
            options={[
              { value: "all", label: "Tất cả", count: source.length },
              ...(Object.keys(TASK_STATUS) as TaskStatus[])
                .filter((s) => s !== "CANCELLED" || counts[s])
                .map((s) => ({ value: s, label: TASK_STATUS[s].label, count: counts[s] || 0, color: TASK_STATUS[s].hex })),
            ]}
          />
        </div>

        <Table<ITask> className="table-stack"
          rowKey="_id"
          loading={loading}
          dataSource={rows}
          scroll={{ x: 1000 }}
          pagination={{ pageSize: 12, showTotal: (t) => `${t} ${ui.noun}`, hideOnSinglePage: true }}
          rowClassName={(t) => (t.status === "OVERDUE" ? "row-overdue" : "")}
          onRow={(t) => ({ onClick: () => setDetailId(t._id), style: { cursor: "pointer" } })}
          locale={{ emptyText: <Empty description={`Không có ${ui.noun}`} /> }}
          columns={stackColumns([
            {
              title: isGd ? "Việc giám định" : "Nhiệm vụ",
              render: (_, t) => (
                <div style={{ minWidth: 220 }}>
                  <div style={{ fontWeight: 500 }}>{t.title}</div>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {[
                      TASK_CATEGORY[t.category]?.label,
                      isGd ? t.requestingUnit : t.level && TASK_LEVEL[t.level]?.label,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </div>
              ),
            },
            {
              title: "Người thực hiện",
              width: 240,
              render: (_, t) => {
                const total = t.assignments.length;
                const done = t.assignments.filter((a) => a.status === "DONE").length;
                return (
                  <Flex vertical gap={4}>
                    <Text style={{ fontSize: 13 }} ellipsis={{ tooltip: true }}>
                      {t.assignments.map((a) => refName(a.userId, nameMap)).join(", ")}
                    </Text>
                    <Tooltip title={`${done}/${total} người đã báo hoàn thành`}>
                      <Progress percent={total ? Math.round((done / total) * 100) : 0} size="small" showInfo={false} />
                    </Tooltip>
                  </Flex>
                );
              },
            },
            {
              title: "Hạn",
              dataIndex: "deadline",
              width: 140,
              sorter: (a, b) => dayjs(a.deadline).valueOf() - dayjs(b.deadline).valueOf(),
              render: (d: string, t) => {
                const left = daysLeft(d);
                const open = t.status === "ACTIVE" || t.status === "OVERDUE";
                return (
                  <div>
                    <div>{fmtDate(d)}</div>
                    {open && (
                      <Text type={left < 0 ? "danger" : left <= 2 ? "warning" : "secondary"} style={{ fontSize: 12 }}>
                        {left < 0 ? `Trễ ${-left} ngày` : left === 0 ? "Hôm nay" : `Còn ${left} ngày`}
                      </Text>
                    )}
                  </div>
                );
              },
            },
            {
              title: "Trạng thái",
              dataIndex: "status",
              width: 150,
              render: (s: TaskStatus, t) => {
                const mine = myAssignment(t, me);
                return (
                  <Flex vertical gap={2} align="flex-start">
                    <MetaTag meta={TASK_STATUS[s]} />
                    {mine && !isAdmin && (
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        Bạn: {ASSIGNMENT_STATUS[mine.status]?.label}
                      </Text>
                    )}
                  </Flex>
                );
              },
            },
            {
              title: "",
              width: 170,
              align: "right",
              render: (_, t) => {
                const primary = primaryAction(t);
                const rest = rowActions(t).filter((i) => i.key !== primary);
                const label = { accept: "Nhận", report: "Báo cáo", approve: "Duyệt" } as const;
                const icon = { accept: <LoginOutlined />, report: <FlagOutlined />, approve: <CheckOutlined /> } as const;
                return (
                  <Space onClick={(e) => e.stopPropagation()}>
                    {primary && (
                      <Button
                        size="small"
                        type="primary"
                        icon={icon[primary]}
                        loading={primary === "accept" && accept.isPending && accept.variables === t._id}
                        onClick={() => onAction(t, primary)}
                      >
                        {label[primary]}
                      </Button>
                    )}
                    {rest.length > 0 && (
                      <Dropdown trigger={["click"]} menu={{ items: rest, onClick: ({ key }) => onAction(t, key) }}>
                        <Button size="small" type="text" icon={<MoreOutlined />} />
                      </Dropdown>
                    )}
                  </Space>
                );
              },
            },
          ])}
        />
      </Card>

      <TaskForm
        open={formOpen}
        task={editing}
        module={module}
        unitSuggestions={unitSuggestions}
        onClose={() => setFormOpen(false)}
      />

      <TaskDetail
        id={detailId}
        noun={ui.noun}
        nameMap={nameMap}
        me={me}
        isAdmin={isAdmin}
        accepting={accept.isPending}
        onClose={closeDetail}
        onAccept={(t) => accept.mutate(t._id)}
        onReport={confirmReport}
        onApprove={confirmApprove}
        onEdit={(t) => {
          closeDetail();
          openEdit(t);
        }}
        onDelete={confirmDelete}
      />

      <ExportExcelModal<ITask>
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        name={TASK_MODULE[module].label}
        defaultTitle={isGd ? "Báo cáo công tác trợ lý giám định" : "Báo cáo công tác tham mưu, tổng hợp"}
        fields={[
          { name: "range", label: "Kỳ báo cáo (theo hạn hoàn thành)", type: "monthRange" },
          { name: "status", label: "Trạng thái", type: "multi", options: OPTIONS.taskStatus },
          { name: "category", label: ui.categoryLabel, type: "multi", options: ui.categoryOptions },
          ...(isGd ? [] : [{ name: "level", label: "Cấp tham mưu", type: "multi" as const, options: OPTIONS.taskLevel }]),
          ...(isAdmin ? [{ name: "assignee", label: "Người thực hiện", type: "multi" as const, options: userOptions }] : []),
          { name: "keyword", label: "Từ khoá", type: "text", placeholder: isGd ? "Nội dung, đơn vị trưng cầu…" : "Tên, mô tả nhiệm vụ…" },
        ]}
        initialValues={{
          range: [month, month],
          status: status ? [status] : [],
          category: category ? [category] : [],
          assignee: assignee ? [assignee] : [],
          keyword: keyword.trim() || undefined,
        }}
        columns={exportColumns}
        hiddenColumns={["description"]}
        load={loadExport}
        summary={(list) => [
          { label: `Tổng ${ui.noun}`, value: list.length },
          { label: "Hoàn thành", value: list.filter((t) => t.status === "COMPLETED").length },
          { label: "Đang thực hiện", value: list.filter((t) => t.status === "ACTIVE").length },
          { label: "Chờ phê duyệt", value: list.filter((t) => t.status === "PENDING_APPROVAL").length },
          { label: "Quá hạn", value: list.filter((t) => t.status === "OVERDUE").length },
        ]}
      />
    </>
  );
}

function TaskDetail({
  id,
  noun,
  nameMap,
  me,
  isAdmin,
  accepting,
  onClose,
  onAccept,
  onReport,
  onApprove,
  onEdit,
  onDelete,
}: {
  id: string | null;
  noun: string;
  nameMap: Map<string, string>;
  me?: string;
  isAdmin: boolean;
  accepting: boolean;
  onClose: () => void;
  onAccept: (t: ITask) => void;
  onReport: (t: ITask) => void;
  onApprove: (t: ITask) => void;
  onEdit: (t: ITask) => void;
  onDelete: (t: ITask) => void;
}) {
  const detail = useQuery({ queryKey: ["tasks", "detail", id], queryFn: () => taskApi.detail(id!), enabled: !!id });
  const t = detail.data;
  const { isClosed } = useArchive();
  const files = useQuery({
    queryKey: ["dropbox", "files", t?.attachments],
    queryFn: () => dropboxApi.filesWithUrl(t!.attachments!),
    enabled: !!t?.attachments,
  });

  const stepIndex = !t ? 0 : t.status === "COMPLETED" ? 3 : t.status === "PENDING_APPROVAL" ? 2 : 1;

  return (
    <Drawer
      open={!!id}
      onClose={onClose}
      width={600}
      title={t?.module === "GD" ? "Chi tiết việc giám định" : `Chi tiết ${noun}`}
      loading={detail.isLoading}
      extra={
        t && (
          <Space wrap>
            {canAccept(t, me) && (
              <Button type="primary" icon={<LoginOutlined />} loading={accepting} onClick={() => onAccept(t)}>
                Nhận việc
              </Button>
            )}
            {canReport(t, me) && (
              <Button type="primary" icon={<FlagOutlined />} onClick={() => onReport(t)}>
                Báo cáo
              </Button>
            )}
            {isAdmin && t.status === "PENDING_APPROVAL" && (
              <Button type="primary" icon={<CheckOutlined />} onClick={() => onApprove(t)}>
                Duyệt
              </Button>
            )}
            {isOpen(t) && (
              <Button icon={<EditOutlined />} onClick={() => onEdit(t)}>
                Sửa
              </Button>
            )}
            {isAdmin && !(t.status === "COMPLETED" && isClosed(t.deadline)) && (
              <Button danger icon={<DeleteOutlined />} onClick={() => onDelete(t)}>
                Xoá
              </Button>
            )}
          </Space>
        )
      }
    >
      {detail.isError && <Empty description={getErrorMessage(detail.error, `Không tải được ${noun}`)} />}
      {t && (
        <>
          <Typography.Title level={4} style={{ marginTop: 0 }}>
            {t.title}
          </Typography.Title>
          <Space style={{ marginBottom: 16 }}>
            <MetaTag meta={TASK_STATUS[t.status]} />
            <MetaTag meta={TASK_CATEGORY[t.category]} />
          </Space>

          <Steps
            size="small"
            current={stepIndex}
            status={t.status === "OVERDUE" ? "error" : undefined}
            style={{ marginBottom: 24 }}
            items={[
              { title: "Giao việc", description: fmtDate(t.createdAt) },
              { title: t.status === "OVERDUE" ? "Quá hạn" : "Thực hiện", description: `Hạn ${fmtDate(t.deadline)}` },
              { title: "Chờ duyệt" },
              { title: "Hoàn thành", description: t.approvedAt ? fmtDate(t.approvedAt) : undefined },
            ]}
          />

          {t.description && <Paragraph style={{ whiteSpace: "pre-wrap" }}>{t.description}</Paragraph>}

          <Descriptions size="small" column={1} bordered style={{ marginBottom: 24 }}>
            {t.module === "GD" ? (
              <Descriptions.Item label="Đơn vị trưng cầu">{t.requestingUnit || "—"}</Descriptions.Item>
            ) : (
              <Descriptions.Item label="Cấp tham mưu">{t.level ? TASK_LEVEL[t.level]?.label : "—"}</Descriptions.Item>
            )}
            <Descriptions.Item label="Người giao">{refName(t.createdBy, nameMap)}</Descriptions.Item>
            <Descriptions.Item label="Hạn hoàn thành">{fmtDate(t.deadline)}</Descriptions.Item>
            <Descriptions.Item label="Cập nhật lần cuối">{fmtDateTime(t.updatedAt)}</Descriptions.Item>
          </Descriptions>

          <Typography.Title level={5}>Người thực hiện ({t.assignments.length})</Typography.Title>
          <Table<ITask["assignments"][number]> className="table-stack"
            size="small"
            rowKey={(a) => refId(a.userId)}
            pagination={false}
            dataSource={t.assignments}
            style={{ marginBottom: 24 }}
            columns={stackColumns([
              {
                title: "Cán bộ",
                render: (_, a) => {
                  const u = typeof a.userId === "string" ? undefined : a.userId;
                  return (
                    <Flex align="center" gap={8}>
                      <UserAvatar name={refName(a.userId, nameMap)} avatar={u?.avatar} size={26} />
                      {refName(a.userId, nameMap)}
                    </Flex>
                  );
                },
              },
              { title: "Tiến độ", width: 110, render: (_, a) => <MetaTag meta={ASSIGNMENT_STATUS[a.status]} /> },
              { title: "Nhận lúc", width: 140, render: (_, a) => fmtDateTime(a.acceptedAt) },
              { title: "Xong lúc", width: 140, render: (_, a) => fmtDateTime(a.completedAt) },
            ])}
          />

          <Typography.Title level={5}>Tệp đính kèm</Typography.Title>
          {t.attachments ? <FileList files={files.data} loading={files.isLoading} /> : <Text type="secondary">Không có tệp đính kèm</Text>}
        </>
      )}
    </Drawer>
  );
}
