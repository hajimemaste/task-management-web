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
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  CheckOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  MoreOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { dropboxApi, taskApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { MetaTag, MonthSwitcher, PageHeader, UserAvatar } from "@/components/common";
import TaskForm from "@/components/TaskForm";
import FileList from "@/components/FileList";
import { ASSIGNMENT_STATUS, OPTIONS, TASK_CATEGORY, TASK_STATUS } from "@/constants";
import { useActiveUsers, useUserNameMap } from "@/hooks/useUsers";
import { fmtDate, fmtDateTime, matches, refId, refName } from "@/utils/format";
import { exportToExcel } from "@/utils/excel";
import type { ITask, TaskStatus } from "@/types";

const { Text, Paragraph } = Typography;

const daysLeft = (deadline: string) => dayjs(deadline).startOf("day").diff(dayjs().startOf("day"), "day");

export default function Tasks() {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [month, setMonth] = useState(dayjs());
  const [scope, setScope] = useState<"month" | "all">(params.get("status") ? "all" : "month");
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

  const monthQuery = useQuery({ queryKey: ["tasks", m, y], queryFn: () => taskApi.all(m, y), enabled: scope === "month" });
  const allQuery = useQuery({ queryKey: ["tasks", "all"], queryFn: () => taskApi.filter({}), enabled: scope === "all" });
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

  const exportExcel = () =>
    exportToExcel(
      `nhiem-vu-${scope === "month" ? `${m}-${y}` : "tat-ca"}.xlsx`,
      "Nhiệm vụ",
      scope === "month" ? `DANH SÁCH NHIỆM VỤ THÁNG ${m}/${y}` : "DANH SÁCH NHIỆM VỤ",
      [
        { header: "STT", width: 6, value: (_, i) => i + 1 },
        { header: "Tên nhiệm vụ", width: 40, value: (t) => t.title },
        { header: "Loại công tác", width: 26, value: (t) => TASK_CATEGORY[t.category]?.label },
        { header: "Người thực hiện", width: 34, value: (t) => t.assignments.map((a) => refName(a.userId, nameMap)).join(", ") },
        { header: "Hạn", width: 13, value: (t) => fmtDate(t.deadline) },
        { header: "Trạng thái", width: 18, value: (t) => TASK_STATUS[t.status]?.label },
        { header: "Ngày hoàn thành", width: 16, value: (t) => (t.approvedAt ? fmtDate(t.approvedAt) : "") },
        { header: "Mô tả", width: 40, value: (t) => t.description },
      ],
      rows,
    );

  const rowActions = (t: ITask) => {
    const items = [];
    if (t.status === "PENDING_APPROVAL") items.push({ key: "approve", icon: <CheckOutlined />, label: "Duyệt hoàn thành" });
    if (t.status === "ACTIVE") items.push({ key: "edit", icon: <EditOutlined />, label: "Sửa" });
    items.push({ key: "delete", icon: <DeleteOutlined />, label: "Xoá", danger: true });
    return items;
  };

  const onAction = (t: ITask, key: string) => {
    if (key === "approve") confirmApprove(t);
    if (key === "edit") openEdit(t);
    if (key === "delete") confirmDelete(t);
  };

  return (
    <>
      <PageHeader
        title="Nhiệm vụ"
        subtitle="Giao việc, theo dõi tiến độ và duyệt hoàn thành"
        extra={
          <>
            <Button icon={<DownloadOutlined />} onClick={exportExcel} disabled={!rows.length}>
              Xuất Excel
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              Giao nhiệm vụ
            </Button>
          </>
        }
      />

      <Card styles={{ body: { padding: 0 } }}>
        <Flex wrap gap={12} justify="space-between" style={{ padding: 16 }}>
          <Space wrap>
            <Segmented
              value={scope}
              onChange={(v) => setScope(v as typeof scope)}
              options={[
                { value: "month", label: "Theo tháng" },
                { value: "all", label: "Tất cả" },
              ]}
            />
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
            <Select allowClear placeholder="Loại công tác" options={OPTIONS.taskCategory} value={category} onChange={setCategory} style={{ width: 190 }} />
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Người thực hiện"
              options={userOptions}
              value={assignee}
              onChange={setAssignee}
              style={{ width: 190 }}
            />
          </Space>
        </Flex>

        <Flex gap={8} wrap style={{ padding: "0 16px 12px" }}>
          <Tag.CheckableTag checked={!status} onChange={() => setStatus(undefined)}>
            Tất cả ({source.length})
          </Tag.CheckableTag>
          {(Object.keys(TASK_STATUS) as TaskStatus[])
            .filter((s) => s !== "CANCELLED" || counts[s])
            .map((s) => (
              <Tag.CheckableTag key={s} checked={status === s} onChange={(c) => setStatus(c ? s : undefined)}>
                <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: TASK_STATUS[s].hex, marginRight: 6 }} />
                {TASK_STATUS[s].label} ({counts[s] || 0})
              </Tag.CheckableTag>
            ))}
        </Flex>

        <Table<ITask>
          rowKey="_id"
          loading={loading}
          dataSource={rows}
          scroll={{ x: 1000 }}
          pagination={{ pageSize: 12, showTotal: (t) => `${t} nhiệm vụ`, hideOnSinglePage: true }}
          rowClassName={(t) => (t.status === "OVERDUE" ? "row-overdue" : "")}
          onRow={(t) => ({ onClick: () => setDetailId(t._id), style: { cursor: "pointer" } })}
          locale={{ emptyText: <Empty description="Không có nhiệm vụ" /> }}
          columns={[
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
              render: (s: TaskStatus) => <MetaTag meta={TASK_STATUS[s]} />,
            },
            {
              title: "",
              width: 150,
              align: "right",
              render: (_, t) => (
                <Space onClick={(e) => e.stopPropagation()}>
                  {t.status === "PENDING_APPROVAL" && (
                    <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => confirmApprove(t)}>
                      Duyệt
                    </Button>
                  )}
                  <Dropdown
                    trigger={["click"]}
                    menu={{ items: rowActions(t).filter((i) => i.key !== "approve"), onClick: ({ key }) => onAction(t, key) }}
                  >
                    <Button size="small" type="text" icon={<MoreOutlined />} />
                  </Dropdown>
                </Space>
              ),
            },
          ]}
        />
      </Card>

      <TaskForm open={formOpen} task={editing} onClose={() => setFormOpen(false)} />

      <TaskDetail
        id={detailId}
        nameMap={nameMap}
        onClose={closeDetail}
        onApprove={confirmApprove}
        onEdit={(t) => {
          closeDetail();
          openEdit(t);
        }}
        onDelete={confirmDelete}
      />
    </>
  );
}

function TaskDetail({
  id,
  nameMap,
  onClose,
  onApprove,
  onEdit,
  onDelete,
}: {
  id: string | null;
  nameMap: Map<string, string>;
  onClose: () => void;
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
          <Space>
            {t.status === "PENDING_APPROVAL" && (
              <Button type="primary" icon={<CheckOutlined />} onClick={() => onApprove(t)}>
                Duyệt
              </Button>
            )}
            {t.status === "ACTIVE" && (
              <Button icon={<EditOutlined />} onClick={() => onEdit(t)}>
                Sửa
              </Button>
            )}
            <Button danger icon={<DeleteOutlined />} onClick={() => onDelete(t)}>
              Xoá
            </Button>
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
          <Table
            size="small"
            rowKey={(a) => refId(a.userId)}
            pagination={false}
            dataSource={t.assignments}
            style={{ marginBottom: 24 }}
            columns={[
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
            ]}
          />

          <Typography.Title level={5}>Tệp đính kèm</Typography.Title>
          {t.attachments ? <FileList files={files.data} loading={files.isLoading} /> : <Text type="secondary">Không có tệp đính kèm</Text>}
        </>
      )}
    </Drawer>
  );
}
