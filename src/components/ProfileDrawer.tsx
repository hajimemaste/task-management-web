import { useQuery } from "@tanstack/react-query";
import { Card, Col, Descriptions, Drawer, Empty, Flex, Row, Typography } from "antd";
import { userApi } from "@/api";
import { getErrorMessage } from "@/api/http";
import { UserAvatar } from "@/components/common";
import { GENDER } from "@/constants";
import { fmtDate } from "@/utils/format";

const { Text } = Typography;

/** Bốn chỉ số thành tích, cùng cách gọi tên với app mobile */
export const AchievementCards = ({
  data,
  loading,
}: {
  data?: { thamGiaVuViec: number; tongHoSo: number; hoanThanhHoSo: number; thamMuuVanBan: number; treHan: number };
  loading?: boolean;
}) => (
  <Row gutter={[12, 12]}>
    {[
      ["Vụ việc tham gia", data?.thamGiaVuViec ?? 0],
      ["Hồ sơ hoàn thành", `${data?.hoanThanhHoSo ?? 0}/${data?.tongHoSo ?? 0}`],
      ["Tham mưu (văn bản)", data?.thamMuuVanBan ?? 0],
      ["Chậm / không hoàn thành", data?.treHan ?? 0],
    ].map(([label, v]) => (
      <Col xs={12} key={label as string}>
        <Card size="small" loading={loading}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {label}
          </Text>
          <div className="stat-value" style={{ fontSize: 22 }}>
            {v}
          </div>
        </Card>
      </Col>
    ))}
  </Row>
);

/** Hồ sơ của một cán bộ khác (xem từ Thống kê / Cán bộ) */
export default function ProfileDrawer({ userId, onClose }: { userId: string | null; onClose: () => void }) {
  const profile = useQuery({ queryKey: ["users", "profile", userId], queryFn: () => userApi.byId(userId!), enabled: !!userId });
  const stats = useQuery({
    queryKey: ["users", "summary", userId],
    queryFn: () => userApi.completedStats(userId!),
    enabled: !!userId,
  });
  const u = profile.data;

  return (
    <Drawer open={!!userId} onClose={onClose} width={480} title="Hồ sơ cán bộ" loading={profile.isLoading}>
      {profile.isError && <Empty description={getErrorMessage(profile.error, "Không tải được hồ sơ")} />}
      {u && (
        <>
          <Flex vertical align="center" gap={8} style={{ marginBottom: 24 }}>
            <UserAvatar name={u.name} avatar={u.avatar} size={88} />
            <Typography.Title level={4} style={{ margin: 0 }}>
              {u.name}
            </Typography.Title>
            <Text type="secondary">{u.email}</Text>
          </Flex>

          <Descriptions column={1} size="small" bordered style={{ marginBottom: 24 }}>
            <Descriptions.Item label="Ngày sinh">{u.dateOfBirth ? fmtDate(u.dateOfBirth) : "Chưa cập nhật"}</Descriptions.Item>
            <Descriptions.Item label="Giới tính">{u.gender !== undefined ? GENDER[u.gender] || "—" : "Chưa cập nhật"}</Descriptions.Item>
            <Descriptions.Item label="Cấp bậc">{u.rank || "Chưa cập nhật"}</Descriptions.Item>
            <Descriptions.Item label="Chức vụ">{u.position || "Chưa cập nhật"}</Descriptions.Item>
          </Descriptions>

          <Typography.Title level={5}>Nhiệm vụ đã tham gia</Typography.Title>
          <AchievementCards data={stats.data} loading={stats.isLoading} />
        </>
      )}
    </Drawer>
  );
}
