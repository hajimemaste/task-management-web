import { useQuery } from "@tanstack/react-query";
import { GiftOutlined, IdcardOutlined, SafetyOutlined, UserOutlined } from "@ant-design/icons";
import { Card, Col, Drawer, Empty, Row, Typography } from "antd";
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
      ["Hồ sơ KNHT đã hoàn thành", `${data?.hoanThanhHoSo ?? 0}/${data?.tongHoSo ?? 0}`],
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
    <Drawer open={!!userId} onClose={onClose} width={480} title="Hồ sơ cán bộ" loading={profile.isLoading} className="pd-drawer">
      {profile.isError && <Empty description={getErrorMessage(profile.error, "Không tải được hồ sơ")} />}
      {u && (
        <>
          <div className="pd-hero">
            <UserAvatar name={u.name} avatar={u.avatar} size={72} />
            <div className="pd-hero-info">
              <div className="pd-name">{u.name}</div>
              {u.email && <div className="pd-email">{u.email}</div>}
              {(u.rank || u.position) && (
                <div className="pd-email" style={{ marginTop: 6 }}>
                  {[u.rank, u.position].filter(Boolean).join(" · ")}
                </div>
              )}
            </div>
          </div>

          <div className="pd-section-title">Thông tin</div>
          <div className="pd-info">
            {[
              [<SafetyOutlined key="i" />, "Cấp bậc", u.rank],
              [<IdcardOutlined key="i" />, "Chức vụ", u.position],
              [<UserOutlined key="i" />, "Giới tính", u.gender !== undefined ? GENDER[u.gender] : undefined],
              [<GiftOutlined key="i" />, "Ngày sinh", u.dateOfBirth ? fmtDate(u.dateOfBirth) : undefined],
            ].map(([icon, label, v]) => (
              <div className="pd-info-item" key={label as string}>
                <span className="pd-info-icon">{icon}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="pd-info-label">{label}</div>
                  <div className={v ? "pd-info-value" : "pd-info-value empty"}>{v || "Chưa cập nhật"}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="pd-section-title">Nhiệm vụ đã tham gia</div>
          <div className="pd-stats pd-stats-2">
            {[
              ["Vụ việc tham gia", stats.data?.thamGiaVuViec ?? 0, "#6C3BEA"],
              ["Hồ sơ KNHT đã hoàn thành", `${stats.data?.hoanThanhHoSo ?? 0}/${stats.data?.tongHoSo ?? 0}`, "#10B981"],
              ["Tham mưu (văn bản)", stats.data?.thamMuuVanBan ?? 0, "#0EA5E9"],
              ["Chậm / không hoàn thành", stats.data?.treHan ?? 0, "#EF4444"],
            ].map(([label, v, color]) => (
              <div className="pd-stat" key={label as string} style={{ ["--c" as string]: color as string }}>
                <div className="pd-stat-value">{stats.isLoading ? "…" : v}</div>
                <div className="pd-stat-label">{label}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </Drawer>
  );
}
