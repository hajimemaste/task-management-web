import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Card, Typography } from "antd";
import logo from "@/assets/logo.png";

const { Title, Paragraph, Text } = Typography;

const UPDATED_AT = "11/12/2026";

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section style={{ marginTop: 28 }}>
    <Title level={4} style={{ marginBottom: 8 }}>
      {title}
    </Title>
    {children}
  </section>
);

/** Chính sách quyền riêng tư — trang công khai (không cần đăng nhập), dùng cho App Store / Google Play */
export default function Privacy() {
  return (
    <div style={{ minHeight: "100vh", background: "#F5F7FB", padding: "32px 16px" }}>
      <Card variant="borderless" style={{ maxWidth: 820, margin: "0 auto", borderRadius: 16 }}>
        <div style={{ textAlign: "center", marginBottom: 8 }}>
          <img src={logo} alt="" width={56} height={56} style={{ borderRadius: 16, objectFit: "cover" }} />
          <Title level={2} style={{ margin: "12px 0 4px" }}>
            Chính sách quyền riêng tư
          </Title>
          <Text type="secondary">Ứng dụng Đ1 - KNHT · Cập nhật lần cuối: {UPDATED_AT}</Text>
        </div>

        <Section title="1. Giới thiệu">
          <Paragraph>
            Đ1 - KNHT (sau đây gọi là “Ứng dụng”) gồm ứng dụng di động và website, dùng để quản lý công việc,
            hồ sơ chuyên môn và số liệu thống kê <b>nội bộ</b> của đơn vị. Chính sách này giải thích Ứng dụng thu
            thập những dữ liệu nào, dùng vào việc gì và quyền của bạn đối với dữ liệu đó. Khi sử dụng Ứng dụng,
            bạn đồng ý với các nội dung dưới đây.
          </Paragraph>
        </Section>

        <Section title="2. Dữ liệu chúng tôi thu thập">
          <ul>
            <li>
              <b>Thông tin tài khoản:</b> họ tên, email, số điện thoại, đơn vị/chức vụ, ảnh đại diện và mật khẩu
              (mật khẩu được lưu dưới dạng mã hoá, không ai đọc được).
            </li>
            <li>
              <b>Đăng nhập bằng Google:</b> nếu bạn chọn cách này, Ứng dụng chỉ nhận tên, email và ảnh đại diện
              từ tài khoản Google để tạo/đăng nhập tài khoản.
            </li>
            <li>
              <b>Nội dung công việc:</b> công việc, báo cáo, hồ sơ, số liệu và tệp đính kèm (ảnh, tài liệu) do
              bạn hoặc đồng nghiệp nhập vào trong quá trình làm việc.
            </li>
            <li>
              <b>Mã thông báo thiết bị (push token):</b> dùng để gửi thông báo về công việc được giao, phê duyệt,
              nhắc hạn.
            </li>
            <li>
              <b>Dữ liệu chẩn đoán:</b> báo cáo lỗi khi Ứng dụng gặp sự cố (loại thiết bị, phiên bản hệ điều
              hành, thông tin lỗi) để khắc phục. Dữ liệu này không dùng để nhận dạng bạn.
            </li>
          </ul>
          <Paragraph>
            Ứng dụng <b>không</b> thu thập vị trí, danh bạ, dữ liệu sức khoẻ hay thông tin thanh toán, và{" "}
            <b>không</b> theo dõi hoạt động của bạn trên ứng dụng/website khác.
          </Paragraph>
        </Section>

        <Section title="3. Quyền truy cập trên thiết bị">
          <ul>
            <li>
              <b>Ảnh / Camera / Tệp:</b> chỉ khi bạn chủ động chọn ảnh đại diện hoặc đính kèm tệp vào công việc.
            </li>
            <li>
              <b>Thông báo:</b> để nhận thông báo công việc. Bạn có thể tắt trong cài đặt thiết bị bất kỳ lúc nào.
            </li>
          </ul>
        </Section>

        <Section title="4. Mục đích sử dụng dữ liệu">
          <ul>
            <li>Xác thực và quản lý tài khoản người dùng.</li>
            <li>Giao, theo dõi, báo cáo và phê duyệt công việc trong đơn vị.</li>
            <li>Tổng hợp số liệu, thống kê phục vụ công tác chuyên môn.</li>
            <li>Gửi thông báo liên quan đến công việc của bạn.</li>
            <li>Khắc phục lỗi và nâng cao độ ổn định của Ứng dụng.</li>
          </ul>
          <Paragraph>
            Dữ liệu <b>không</b> được dùng cho quảng cáo và <b>không</b> được bán hay cho thuê cho bất kỳ bên nào.
          </Paragraph>
        </Section>

        <Section title="5. Chia sẻ dữ liệu">
          <Paragraph>
            Dữ liệu chỉ hiển thị cho những người dùng có thẩm quyền trong đơn vị theo phân quyền của Ứng dụng.
            Để vận hành, Ứng dụng sử dụng một số dịch vụ kỹ thuật bên thứ ba, chỉ xử lý dữ liệu theo chỉ dẫn của
            chúng tôi:
          </Paragraph>
          <ul>
            <li>Google Firebase — đăng nhập Google, gửi thông báo đẩy, báo cáo lỗi.</li>
            <li>Dịch vụ máy chủ và cơ sở dữ liệu đám mây — lưu trữ dữ liệu của Ứng dụng.</li>
            <li>Dropbox — lưu trữ tệp đính kèm.</li>
          </ul>
          <Paragraph>
            Chúng tôi chỉ cung cấp dữ liệu cho cơ quan nhà nước khi có yêu cầu hợp pháp theo quy định của pháp luật.
          </Paragraph>
        </Section>

        <Section title="6. Lưu trữ và bảo mật">
          <Paragraph>
            Dữ liệu được truyền qua kết nối mã hoá (HTTPS), mật khẩu được băm (hash) trước khi lưu, và quyền truy
            cập được giới hạn theo vai trò. Dữ liệu được lưu trong thời gian tài khoản còn hoạt động hoặc theo yêu
            cầu lưu trữ hồ sơ công tác của đơn vị.
          </Paragraph>
        </Section>

        <Section title="7. Quyền của bạn">
          <ul>
            <li>Xem và chỉnh sửa thông tin cá nhân trong mục Hồ sơ của Ứng dụng.</li>
            <li>Đổi mật khẩu, đăng xuất khỏi thiết bị bất kỳ lúc nào.</li>
            <li>
              <b>Xoá tài khoản:</b> trong ứng dụng di động, vào <i>Menu → Bảo mật → Xoá tài khoản</i>. Thông tin
              cá nhân (họ tên, email, số điện thoại, ảnh đại diện) bị xoá ngay và tài khoản không thể đăng nhập lại;
              dữ liệu công việc thuộc hồ sơ của đơn vị được giữ lại dưới tên “Tài khoản đã xoá”. Bạn cũng có thể
              liên hệ quản trị viên của đơn vị để yêu cầu xoá.
            </li>
          </ul>
        </Section>

        <Section title="8. Trẻ em">
          <Paragraph>
            Ứng dụng dành cho cán bộ của đơn vị, không dành cho người dưới 18 tuổi và không cố ý thu thập dữ liệu
            của trẻ em.
          </Paragraph>
        </Section>

        <Section title="9. Thay đổi chính sách">
          <Paragraph>
            Chính sách có thể được cập nhật khi Ứng dụng thay đổi. Phiên bản mới sẽ được đăng tại trang này kèm
            ngày cập nhật.
          </Paragraph>
        </Section>

        <Section title="10. Liên hệ">
          <Paragraph>
            Mọi câu hỏi về quyền riêng tư hoặc yêu cầu liên quan đến dữ liệu, vui lòng liên hệ quản trị viên của
            đơn vị hoặc gửi email tới <a href="mailto:daihung.dev@gmail.com">daihung.dev@gmail.com</a>.
          </Paragraph>
        </Section>

        <div style={{ textAlign: "center", marginTop: 32 }}>
          <Link to="/login">Về trang đăng nhập</Link>
        </div>
      </Card>
    </div>
  );
}
