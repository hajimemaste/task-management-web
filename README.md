# Task Manager — Web quản trị

React + Vite + Ant Design. Dùng chung backend `task-management-be` với app mobile.

## Chạy

```bash
npm install
cp .env.example .env   # sửa VITE_API_URL nếu cần
npm run dev            # http://localhost:5173
npm run build          # xuất ra dist/
```

Chỉ tài khoản có `role = admin` mới đăng nhập được.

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

| Đường dẫn | Chức năng |
|---|---|
| `/` | Tổng quan: số liệu, biểu đồ, việc cần duyệt / gấp, hồ sơ sắp hết hạn, bảng thành tích cán bộ |
| `/users` | Duyệt / từ chối, khoá / mở khoá, xoá tài khoản, xem hồ sơ & thành tích cán bộ, xuất Excel |
| `/tasks` | Giao / sửa / duyệt / xoá nhiệm vụ, tải tệp đính kèm, lọc, xuất Excel |
| `/professional` | Hồ sơ nghiệp vụ theo tháng: thêm / sửa / xoá, đặt hạn nộp, lọc, xuất Excel |
| `/autopsy` | Khám nghiệm tử thi: thêm / sửa / xoá, tổng hợp thanh toán theo cán bộ / đơn vị, đánh dấu đã trả hàng loạt |
| `/notifications` | Nhật ký thông báo toàn hệ thống + thông báo của admin (realtime qua socket) |
| `/files` | Duyệt thư mục Dropbox, tải lên, đổi tên, xoá |
| `/settings` | Thông tin cá nhân, đổi mật khẩu, giao diện sáng / tối, danh mục hệ thống |
