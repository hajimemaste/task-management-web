import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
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
  userId,
  onNavigate,
}: {
  data?: { thamGiaVuViec: number; tongHoSo: number; hoanThanhHoSo: number; thamMuuVanBan: number; treHan: number };
  loading?: boolean;
  userId?: string;
  onNavigate?: () => void;
}) => {
  const navigate = useNavigate();
  const openLate = () => {
    onNavigate?.();
    navigate(userId ? `/late-items?userId=${encodeURIComponent(userId)}&mode=all` : "/late-items?mode=all");
  };
  return (
    <Row gutter={[12, 12]}>
      {[
        { label: "Vụ việc tham gia", value: data?.thamGiaVuViec ?? 0, late: false },
        { label: "Hồ sơ KNHT đã hoàn thành", value: `${data?.hoanThanhHoSo ?? 0}/${data?.tongHoSo ?? 0}`, late: false },
        { label: "Tham mưu (văn bản)", value: data?.thamMuuVanBan ?? 0, late: false },
        { label: "Chậm / không hoàn thành", value: data?.treHan ?? 0, late: true },
      ].map(({ label, value, late }) => (
        <Col xs={12} key={label}>
          <Card
            size="small"
            loading={loading}
            hoverable={late}
            onClick={late ? openLate : undefined}
            style={late ? { cursor: "pointer" } : undefined}
          >
            <Text type="secondary" style={{ fontSize: 12 }}>
              {label}
              {late ? " ›" : ""}
            </Text>
            <div className="stat-value" style={{ fontSize: 22, color: late ? "#EF4444" : undefined }}>
              {value}
            </div>
          </Card>
        </Col>
      ))}
    </Row>
  );
};

/** Hồ sơ của một cán bộ khác (xem từ Thống kê / Cán bộ) */
export default function ProfileDrawer({ userId, onClose }: { userId: string | null; onClose: () => void }) {
  const navigate = useNavigate();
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
              { label: "Vụ việc tham gia", value: stats.data?.thamGiaVuViec ?? 0, color: "#6C3BEA", late: false },
              {
                label: "Hồ sơ KNHT đã hoàn thành",
                value: `${stats.data?.hoanThanhHoSo ?? 0}/${stats.data?.tongHoSo ?? 0}`,
                color: "#10B981",
                late: false,
              },
              { label: "Tham mưu (văn bản)", value: stats.data?.thamMuuVanBan ?? 0, color: "#0EA5E9", late: false },
              { label: "Chậm / không hoàn thành", value: stats.data?.treHan ?? 0, color: "#EF4444", late: true },
            ].map(({ label, value, color, late }) => (
              <div
                className="pd-stat"
                key={label}
                role={late ? "button" : undefined}
                tabIndex={late ? 0 : undefined}
                onClick={
                  late
                    ? () => {
                        onClose();
                        navigate(`/late-items?userId=${encodeURIComponent(u._id)}&mode=all`);
                      }
                    : undefined
                }
                onKeyDown={
                  late
                    ? (e) => {
                        if (e.key === "Enter") {
                          onClose();
                          navigate(`/late-items?userId=${encodeURIComponent(u._id)}&mode=all`);
                        }
                      }
                    : undefined
                }
                style={{ ["--c" as string]: color, cursor: late ? "pointer" : undefined }}
              >
                <div className="pd-stat-value">{stats.isLoading ? "…" : value}</div>
                <div className="pd-stat-label">
                  {label}
                  {late ? " ›" : ""}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </Drawer>
  );
}
