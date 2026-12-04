import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Card,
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
  SearchOutlined, AppstoreOutlined, UserOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { dropboxApi, taskApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { FilterChips, MetaTag, MonthSwitcher, PageHeader, UserAvatar, stackColumns } from "@/components/common";
import TaskForm from "@/components/TaskForm";
import FileList from "@/components/FileList";
import { ASSIGNMENT_STATUS, OPTIONS, TASK_CATEGORY, TASK_STATUS } from "@/constants";
import { useActiveUsers, useUserNameMap } from "@/hooks/useUsers";
import { fmtDate, fmtDateTime, matches, refId, refName } from "@/utils/format";
import { DATE_FMT, xlDate, type ExcelColumn } from "@/utils/excel";
import ExportExcelModal, { monthsInRange, type ExportValues } from "@/components/ExportExcelModal";
import { useAuth } from "@/auth/AuthContext";
import type { ITask, TaskStatus } from "@/types";

const { Text, Paragraph } = Typography;

const daysLeft = (deadline: string) => dayjs(deadline).startOf("day").diff(dayjs().startOf("day"), "day");

/** Phần việc của người đang đăng nhập trong nhiệm vụ (nếu được giao) */
const myAssignment = (t: ITask, userId?: string) => t.assignments.find((a) => refId(a.userId) === userId);
/** Quy tắc giống backend: nhận khi phần việc đang chờ nhận; báo cáo khi đã nhận và nhiệm vụ đang thực hiện */
const canAccept = (t: ITask, userId?: string) => myAssignment(t, userId)?.status === "PENDING";
const canReport = (t: ITask, userId?: string) => t.status === "ACTIVE" && myAssignment(t, userId)?.status === "ACCEPTED";

export default function Tasks() {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const { user, isAdmin } = useAuth();
  const me = user?._id;
  const [params, setParams] = useSearchParams();
  const [month, setMonth] = useState(dayjs());
  // "Tất cả" chỉ dành cho admin; cán bộ xem nhiệm vụ của mình theo tháng (giống app)
  const [scope, setScope] = useState<"month" | "all">(isAdmin && params.get("status") ? "all" : "month");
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
    queryKey: ["tasks", isAdmin ? "admin" : "mine", m, y],
    queryFn: () => (isAdmin ? taskApi.all(m, y) : taskApi.mine(m, y)),
    enabled: scope === "month",
  });
  const allQuery = useQuery({ queryKey: ["tasks", "all"], queryFn: () => taskApi.filter({}), enabled: isAdmin && scope === "all" });
  const source = useMemo(() => (scope === "month" ? monthQuery.data : allQuery.data) || [], [scope, monthQuery.data, allQuery.data]);
  const loading = scope === "month" ? monthQuery.isLoading : allQuery.isLoading;

  const rows = useMemo(
    () =>
      source
        .filter((t) => !status || t.status === status)
        .filter((t) => !category || t.category === category)
        .filter((t) => !assignee || t.assignments.some((a) => refId(a.userId) === assignee))
        .filter((t) => matches(keyword, t.title, t.description)),
    [source, status, category, assignee, keyword],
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
      message.success("Đã nhận nhiệm vụ");
      invalidate();
    },
    onError: (e) => message.error(getErrorMessage(e, "Nhận nhiệm vụ thất bại")),
  });

  const report = useMutation({
    mutationFn: (id: string) => taskApi.complete(id),
    onSuccess: () => {
      message.success("Đã báo cáo nhiệm vụ, chờ quản trị viên duyệt");
      invalidate();
    },
    onError: (e) => message.error(getErrorMessage(e, "Báo cáo thất bại")),
  });

  const confirmReport = (t: ITask) =>
    modal.confirm({
      title: "Báo cáo hoàn thành nhiệm vụ?",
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
      message.success("Đã xoá nhiệm vụ");
      setDetailId(null);
      invalidate();
    },
    onError: (e) => message.error(getErrorMessage(e)),
  });

  const confirmDelete = (t: ITask) =>
    modal.confirm({
      title: "Xoá vĩnh viễn nhiệm vụ?",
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
      title: "Duyệt hoàn thành nhiệm vụ?",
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
  const exportColumns: ExcelColumn<ITask>[] = [
    { key: "title", header: "Tên nhiệm vụ", width: 42, value: (t) => t.title },
    { key: "category", header: "Loại công tác", width: 24, value: (t) => TASK_CATEGORY[t.category]?.label },
    { key: "assignees", header: "Người thực hiện", width: 32, value: (t) => t.assignments.map((a) => refName(a.userId, nameMap)).join(", ") },
    { key: "createdAt", header: "Ngày giao", width: 13, align: "center", numFmt: DATE_FMT, value: (t) => xlDate(t.createdAt) },
    { key: "deadline", header: "Hạn hoàn thành", width: 14, align: "center", numFmt: DATE_FMT, value: (t) => xlDate(t.deadline) },
    { key: "status", header: "Trạng thái", width: 17, align: "center", value: (t) => TASK_STATUS[t.status]?.label },
    { key: "approvedAt", header: "Ngày hoàn thành", width: 14, align: "center", numFmt: DATE_FMT, value: (t) => xlDate(t.approvedAt) },
    { key: "description", header: "Mô tả", width: 40, value: (t) => t.description },
  ];
  const loadExport = async (v: ExportValues) => {
    const lists = await Promise.all(
      monthsInRange(v.range as [Dayjs, Dayjs]).map(({ m, y }) => (isAdmin ? taskApi.all(m, y) : taskApi.mine(m, y))),
    );
    const statuses = (v.status as string[]) || [];
    const categories = (v.category as string[]) || [];
    const users = (v.assignee as string[]) || [];
    const seen = new Set<string>();
    return lists
      .flat()
      .filter((t) => (seen.has(t._id) ? false : (seen.add(t._id), true)))
      .filter((t) => !statuses.length || statuses.includes(t.status))
      .filter((t) => !categories.length || categories.includes(t.category))
      .filter((t) => !users.length || t.assignments.some((a) => users.includes(refId(a.userId))))
      .filter((t) => matches(String(v.keyword || ""), t.title, t.description))
      .sort((a, b) => dayjs(a.deadline).valueOf() - dayjs(b.deadline).valueOf());
  };

  const rowActions = (t: ITask) => {
    const items = [];
    if (canAccept(t, me)) items.push({ key: "accept", icon: <LoginOutlined />, label: "Nhận nhiệm vụ" });
    if (canReport(t, me)) items.push({ key: "report", icon: <FlagOutlined />, label: "Báo cáo hoàn thành" });
    if (isAdmin && t.status === "PENDING_APPROVAL") items.push({ key: "approve", icon: <CheckOutlined />, label: "Duyệt hoàn thành" });
    if (t.status === "ACTIVE") items.push({ key: "edit", icon: <EditOutlined />, label: "Sửa" });
    if (isAdmin) items.push({ key: "delete", icon: <DeleteOutlined />, label: "Xoá", danger: true });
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
        title="Tham mưu"
        subtitle={isAdmin ? "Giao việc, theo dõi tiến độ và duyệt hoàn thành" : "Nhiệm vụ được giao cho bạn: nhận việc và báo cáo hoàn thành"}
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
              {isAdmin ? "Giao nhiệm vụ" : "Tạo nhiệm vụ"}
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
                  { value: "all", label: "Tất cả" },
                ]}
              />
            )}
            {scope === "month" && <MonthSwitcher value={month} onChange={setMonth} />}
          </Space>
          <Space wrap>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder="Tìm nhiệm vụ…"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              style={{ width: 200 }}
            />
            <Select allowClear placeholder="Loại công tác" prefix={<AppstoreOutlined />} options={OPTIONS.taskCategory} value={category} onChange={setCategory} style={{ width: 190 }} />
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
          pagination={{ pageSize: 12, showTotal: (t) => `${t} nhiệm vụ`, hideOnSinglePage: true }}
          rowClassName={(t) => (t.status === "OVERDUE" ? "row-overdue" : "")}
          onRow={(t) => ({ onClick: () => setDetailId(t._id), style: { cursor: "pointer" } })}
          locale={{ emptyText: <Empty description="Không có nhiệm vụ" /> }}
          columns={stackColumns([
            {
              title: "Nhiệm vụ",
              render: (_, t) => (
                <div style={{ minWidth: 220 }}>
                  <div style={{ fontWeight: 500 }}>{t.title}</div>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {TASK_CATEGORY[t.category]?.label}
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

      <TaskForm open={formOpen} task={editing} onClose={() => setFormOpen(false)} />

      <TaskDetail
        id={detailId}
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
        name="Tham mưu"
        defaultTitle="Báo cáo công tác tham mưu"
        fields={[
          { name: "range", label: "Kỳ báo cáo (theo tháng của hạn hoàn thành)", type: "monthRange" },
          { name: "status", label: "Trạng thái", type: "multi", options: OPTIONS.taskStatus },
          { name: "category", label: "Loại công tác", type: "multi", options: OPTIONS.taskCategory },
          ...(isAdmin ? [{ name: "assignee", label: "Người thực hiện", type: "multi" as const, options: userOptions }] : []),
          { name: "keyword", label: "Từ khoá", type: "text", placeholder: "Tên, mô tả nhiệm vụ…" },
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
          { label: "Tổng nhiệm vụ", value: list.length },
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
      title="Chi tiết nhiệm vụ"
      loading={detail.isLoading}
      extra={
        t && (
          <Space wrap>
            {canAccept(t, me) && (
              <Button type="primary" icon={<LoginOutlined />} loading={accepting} onClick={() => onAccept(t)}>
                Nhận nhiệm vụ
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
            {t.status === "ACTIVE" && (
              <Button icon={<EditOutlined />} onClick={() => onEdit(t)}>
                Sửa
              </Button>
            )}
            {isAdmin && (
              <Button danger icon={<DeleteOutlined />} onClick={() => onDelete(t)}>
                Xoá
              </Button>
            )}
          </Space>
        )
      }
    >
      {detail.isError && <Empty description={getErrorMessage(detail.error, "Không tải được nhiệm vụ")} />}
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
