# Đ1 - KNHT — Web

React + Vite + Ant Design. Dùng chung backend `task-management-be` với app mobile.

## Chạy

```bash
npm install
cp .env.example .env   # sửa VITE_API_URL nếu cần
npm run dev            # http://localhost:5173
npm run build          # xuất ra dist/
```

Mọi tài khoản đã được duyệt đều đăng nhập được (email/mật khẩu hoặc Google), có đủ chức năng như app mobile.
Menu và nút thao tác hiển thị theo quyền lấy từ token (`role`): `admin` thấy thêm phần quản trị.

Đăng nhập Google và ảnh đại diện dùng Firebase (cùng project với app). Khi deploy, thêm domain web vào
**Firebase Console → Authentication → Settings → Authorized domains**, nếu không popup Google sẽ báo lỗi.

## Cấu hình backend (bắt buộc khi deploy)

Backend chỉ cho phép trình duyệt gọi API từ các domain trong biến môi trường `CORS_ORIGINS`
(phân tách bằng dấu phẩy). Ví dụ trên Railway:

```
CORS_ORIGINS=https://admin.ten-mien-cua-ban.com,http://localhost:5173
```

- Nếu không đặt: môi trường dev cho phép `localhost:5173`, production **chặn mọi domain web**.
- App mobile không gửi header `Origin` nên không bị ảnh hưởng.

Khi deploy web dạng SPA (Vercel, Netlify…), cấu hình rewrite mọi đường dẫn về `index.html`.

## Các màn hình

| Đường dẫn | Cán bộ (user) | Thêm cho admin |
|---|---|---|
| `/login`, `/register`, `/verify-otp`, `/forgot-password`, `/reset-password` | Đăng nhập (email, Google), đăng ký + OTP, quên mật khẩu | — |
| `/` | Tổng quan nhiệm vụ của mình, việc chờ duyệt / sắp hạn, thông báo gần đây, biểu đồ | Số liệu toàn hệ thống, tài khoản chờ duyệt |
| `/tasks` | Nhiệm vụ được giao theo tháng: tạo, sửa (khi đang thực hiện), **nhận nhiệm vụ**, **báo cáo hoàn thành**, xem tệp | Xem tất cả, duyệt hoàn thành, xoá, xuất Excel |
| `/professional` | Hồ sơ nghiệp vụ theo tháng: thêm / sửa / xoá, lọc | Đặt hạn nộp, xuất Excel |
| `/autopsy` | Khám nghiệm tử thi: thêm / sửa / xoá, tổng hợp thanh toán, đánh dấu đã trả | Xuất Excel |
| `/statistics` | Thống kê theo tháng: bảng và biểu đồ thành tích từng cán bộ | — |
| `/colleagues` | Danh sách cán bộ, xem hồ sơ + thành tích | — |
| `/notifications` | Thông báo của mình (realtime), bấm để mở đúng nhiệm vụ / hồ sơ | Nhật ký toàn hệ thống |
| `/settings` | Hồ sơ cá nhân, đổi ảnh đại diện, thành tích, đổi mật khẩu, giao diện sáng / tối | Danh mục hệ thống |
| `/users` | — | Duyệt / từ chối, khoá / mở khoá, xoá tài khoản, xuất Excel |
| `/files` | — | Duyệt thư mục Dropbox, tải lên, đổi tên, xoá |

## Tài khoản Dev / Test

Tài khoản có `role = dev` dùng để kiểm thử: có đủ quyền admin nhưng **chỉ trên vùng dữ liệu test**.
Backend tự tách (plugin `testScope` trong `task-management-be`):

- Nhiệm vụ, hồ sơ, khám nghiệm, thông báo do tài khoản dev tạo được gắn `isTest = true`, người thật không bao giờ thấy.
- Không tính vào thống kê, không gửi thông báo cho cán bộ / admin thật; tệp Dropbox nằm trong `/dev-test`.
- Admin thấy tài khoản dev trong "Quản lý tài khoản" với nhãn **Dev / Test** nhưng không duyệt / khoá / xoá được.

Tạo tài khoản (chạy trong `task-management-be`, **sau khi** đã deploy bản backend có plugin):

```powershell
$env:DEV_ACCOUNT_EMAIL="email-dev@gmail.com"; $env:DEV_ACCOUNT_PASSWORD="<mật khẩu>"; npm run setup:dev-account
```


### Test trên bản sao dữ liệu thật (database riêng)

Không đụng dữ liệu thật, không bị nhân đôi HS trên bản đang chạy:

```bash
# 1. Chép dữ liệu thật sang database <db>-test (chỉ đọc db thật; chạy lại = làm mới bản sao)
cd task-management-be && npm run sandbox:clone

# 2. Chạy backend trên bản sao: URL_MONGODB trỏ tới <db>-test và bật SANDBOX_DB=true
#    SANDBOX_DB=true → tắt tách test/thật, KHÔNG gửi push / email, Dropbox chỉ ghi vào /dev-test

# 3. Web trỏ vào backend local: task-management-web/.env.local
VITE_API_URL=http://localhost:8080
```

⚠️ Không chạy backend local trên database thật bằng tài khoản dev khi Railway còn chạy backend cũ
(backend cũ không lọc `isTest` → người dùng thật thấy HS bị nhân đôi).
