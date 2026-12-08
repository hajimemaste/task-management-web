import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, Col, Empty, Flex, Input, Row, Skeleton, Tag, Typography } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import { PageHeader, UserAvatar } from "@/components/common";
import ProfileDrawer from "@/components/ProfileDrawer";
import { useActiveUsers } from "@/hooks/useUsers";
import { useAuth } from "@/auth/AuthContext";
import { matches } from "@/utils/format";

const { Text } = Typography;

/** Danh sách cán bộ đang hoạt động (mục "Bạn bè" trên app mobile) */
export default function Colleagues() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: all, isLoading } = useActiveUsers();
  // Tài khoản master chỉ để quản trị hệ thống — không phải cán bộ
  const data = useMemo(() => (all || []).filter((u) => !u.isMaster), [all]);
  const [keyword, setKeyword] = useState("");
  const [profileId, setProfileId] = useState<string | null>(null);

  const list = useMemo(
    () => (data || []).filter((u) => matches(keyword, u.name, u.email, u.rank, u.position)),
    [data, keyword],
  );

  return (
    <>
      <PageHeader
        title="Cán bộ"
        subtitle={`${data?.length ?? 0} cán bộ đang hoạt động`}
        extra={
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Tìm theo tên hoặc email"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            style={{ width: 260 }}
          />
        }
      />

      {isLoading ? (
        <Row gutter={[16, 16]}>
          {Array.from({ length: 8 }).map((_, i) => (
            <Col xs={24} sm={12} lg={8} xxl={6} key={i}>
              <Card>
                <Skeleton avatar active paragraph={{ rows: 1 }} />
              </Card>
            </Col>
          ))}
        </Row>
      ) : list.length === 0 ? (
        <Card>
          <Empty description="Không tìm thấy cán bộ" />
        </Card>
      ) : (
        <Row gutter={[16, 16]}>
          {list.map((u) => (
            <Col xs={24} sm={12} lg={8} xxl={6} key={u._id}>
              <Card
                className="stat-card clickable"
                styles={{ body: { padding: 16 } }}
                onClick={() => (u._id === user?._id ? navigate("/settings") : setProfileId(u._id))}
              >
                <Flex align="center" gap={12}>
                  <UserAvatar name={u.name} avatar={u.avatar} size={44} />
                  <div style={{ minWidth: 0 }}>
                    <div className="truncate" style={{ fontWeight: 600 }}>
                      {u.name}
                      {u._id === user?._id && (
                        <Tag bordered={false} color="purple" style={{ marginInlineStart: 6 }}>
                          Bạn
                        </Tag>
                      )}
                    </div>
                    <Text type="secondary" className="truncate" style={{ fontSize: 12, display: "block" }}>
                      {u.email || [u.rank, u.position].filter(Boolean).join(" · ") || "—"}
                    </Text>
                  </div>
                </Flex>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      <ProfileDrawer userId={profileId} onClose={() => setProfileId(null)} />
    </>
  );
}
