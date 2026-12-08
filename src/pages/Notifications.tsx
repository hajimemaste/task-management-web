import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Badge, Button, Card, Empty, Flex, Input, Select, Segmented, Table, Typography } from "antd";
import { CheckOutlined, ReloadOutlined, SearchOutlined, BellOutlined, UserOutlined, EyeOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { notificationApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { MetaTag, PageHeader, stackColumns } from "@/components/common";
import { NOTIFICATION_TYPE, OPTIONS } from "@/constants";
import { useActiveUsers, useUserNameMap } from "@/hooks/useUsers";
import { fmtDateTime, matches } from "@/utils/format";
import { notificationLink } from "@/utils/notification";
import { useAuth } from "@/auth/AuthContext";
import { UNREAD_KEY, useUnreadCount } from "@/hooks/useRealtime";
import type { INotification } from "@/types";

const { Text } = Typography;

export default function Notifications() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  // "Toàn hệ thống" chỉ admin xem được (backend requireAdmin)
  const [scope, setScope] = useState<"all" | "mine">(isAdmin ? "all" : "mine");
  const [types, setTypes] = useState<string[]>([]);
  const [recipient, setRecipient] = useState<string>();
  const [read, setRead] = useState<"all" | "unread" | "read">("all");
  const [keyword, setKeyword] = useState("");
  const nameMap = useUserNameMap();
  const { options: userOptions } = useActiveUsers();

  const q = useQuery({
    queryKey: ["notifications", scope],
    queryFn: scope === "all" ? notificationApi.all : notificationApi.mine,
    refetchInterval: 60_000,
  });

  const rows = useMemo(
    () =>
      (q.data || [])
        .filter((n) => !types.length || types.includes(n.type))
        .filter((n) => scope === "mine" || !recipient || n.userId === recipient)
        .filter((n) => read === "all" || (read === "unread" ? !n.isRead : n.isRead))
        .filter((n) => matches(keyword, n.title, n.body)),
    [q.data, types, recipient, read, keyword, scope],
  );

  const markRead = async (ids: string[]) => {
    try {
      await Promise.all(ids.map((id) => notificationApi.markRead(id)));
      qc.invalidateQueries({ queryKey: ["notifications"] });
    } catch (e) {
      message.error(getErrorMessage(e));
    }
  };

  const goTo = (n: INotification) => {
    if (scope === "mine" && !n.isRead) markRead([n._id]);
    const link = notificationLink(n);
    if (link) navigate(link);
  };

  const { data: unreadTotal = 0 } = useUnreadCount();
  const [markingAll, setMarkingAll] = useState(false);
  const markAllRead = async () => {
    setMarkingAll(true);
    try {
      await notificationApi.markAllRead();
      qc.setQueryData(UNREAD_KEY, 0);
      qc.invalidateQueries({ queryKey: ["notifications"] });
      message.success("Đã đánh dấu tất cả thông báo là đã đọc");
    } catch (e) {
      message.error(getErrorMessage(e));
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Thông báo"
        subtitle={
          scope === "all"
            ? "Nhật ký hoạt động: 100 thông báo gần nhất gửi tới mọi tài khoản"
            : "Thông báo gửi tới tài khoản của bạn"
        }
        extra={
          <>
            {unreadTotal > 0 && (
              <Button icon={<CheckOutlined />} loading={markingAll} onClick={markAllRead}>
                Đánh dấu tất cả đã đọc ({unreadTotal > 99 ? "99+" : unreadTotal})
              </Button>
            )}
            <Button icon={<ReloadOutlined />} onClick={() => q.refetch()} loading={q.isFetching}>
              Làm mới
            </Button>
          </>
        }
      />

      <Card styles={{ body: { padding: 0 } }}>
        <Flex wrap gap={10} className="filter-bar" style={{ padding: 16 }}>
          {isAdmin && (
            <Segmented
              value={scope}
              onChange={(v) => setScope(v as typeof scope)}
              options={[
                { value: "all", label: "Toàn hệ thống" },
                { value: "mine", label: "Của tôi" },
              ]}
            />
          )}
          <Input allowClear prefix={<SearchOutlined />} placeholder="Tìm tiêu đề, nội dung…" value={keyword} onChange={(e) => setKeyword(e.target.value)} style={{ width: 220 }} />
          <Select mode="multiple" allowClear placeholder="Loại thông báo" prefix={<BellOutlined />} options={OPTIONS.notificationType} value={types} onChange={setTypes} style={{ minWidth: 200 }} maxTagCount="responsive" />
          {scope === "all" && (
            <Select allowClear showSearch optionFilterProp="label" placeholder="Người nhận" prefix={<UserOutlined />} options={userOptions} value={recipient} onChange={setRecipient} style={{ width: 190 }} />
          )}
          <Select
            value={read}
            prefix={<EyeOutlined />}
            className={read === "all" ? "filter-idle" : undefined}
            onChange={setRead}
            style={{ width: 130 }}
            options={[
              { value: "all", label: "Tất cả" },
              { value: "unread", label: "Chưa đọc" },
              { value: "read", label: "Đã đọc" },
            ]}
          />
        </Flex>

        <Table<INotification> className="table-stack"
          rowKey="_id"
          loading={q.isLoading}
          dataSource={rows}
          scroll={{ x: 900 }}
          pagination={{ pageSize: 20, showTotal: (t) => `${t} thông báo`, hideOnSinglePage: true }}
          onRow={(n) => ({ onClick: () => goTo(n), style: { cursor: "pointer" } })}
          locale={{ emptyText: <Empty description="Không có thông báo" /> }}
          columns={stackColumns([
            {
              title: "Thông báo",
              render: (_, n) => (
                <Flex gap={10} align="flex-start">
                  <Badge dot={!n.isRead} offset={[-2, 8]}>
                    <span style={{ display: "inline-block", width: 6 }} />
                  </Badge>
                  <div>
                    <div style={{ fontWeight: n.isRead ? 400 : 600 }}>{n.title}</div>
                    <Text type="secondary" style={{ fontSize: 13 }}>
                      {n.body}
                    </Text>
                  </div>
                </Flex>
              ),
            },
            { title: "Loại", dataIndex: "type", width: 190, render: (t) => <MetaTag meta={NOTIFICATION_TYPE[t as keyof typeof NOTIFICATION_TYPE]} /> },
            ...(scope === "all"
              ? [{ title: "Người nhận", dataIndex: "userId", width: 170, render: (id: string) => nameMap.get(id) || <Text type="secondary">Tài khoản đã xoá</Text> }]
              : []),
            {
              title: "Thời gian",
              dataIndex: "createdAt",
              width: 170,
              render: (v: string) => (
                <div>
                  <div>{dayjs(v).fromNow()}</div>
                  <Text type="secondary" style={{ fontSize: 12 }}>{fmtDateTime(v)}</Text>
                </div>
              ),
            },
          ])}
        />
      </Card>
    </>
  );
}
