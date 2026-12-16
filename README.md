# Vitera Work — Ứng dụng Quản lý Công việc Công ty TNHH Vitera

Ứng dụng Web/Mobile **PWA** quản lý công việc nội bộ dành cho nhân viên **Công ty TNHH Vitera**:
- Cài đặt trực tiếp lên màn hình chính điện thoại **Android** & **iPhone** như ứng dụng gốc.
- Hỗ trợ **03 tài khoản Quản lý** (`admin1` Quản trị tối cao, `admin2`, `admin3`).
- Mỗi nhân viên có **tên đăng nhập & mật khẩu riêng** do Ban Quản lý cấp phát, đổi mật khẩu, khóa/mở khóa và thu hồi phiên tức thì.
- Đồng bộ thời gian thực (Server-Sent Events) giữa mọi điện thoại, bảng Kanban, Danh sách, Checklist, ảnh nghiệm thu, nhắc việc **Zalo 07:30**, xuất Excel (`.csv`) và sao lưu JSON.

## Triển khai lấy link HTTPS cho nhân viên cài lên điện thoại (Miễn phí)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/nguoiphieulangmp-tech/vitera-work-app)

Hoặc triển khai thủ công trên [render.com](https://render.com):
1. Chọn **New + → Web Service** → chọn repo `nguoiphieulangmp-tech/vitera-work-app`.
2. **Runtime:** Node · **Start Command:** `node server.js`.
3. Bấm **Create Web Service** → nhận link dạng `https://vitera-work-app.onrender.com` để gửi cho toàn bộ nhân viên.

## Chạy nhanh trên máy chủ nội bộ

```bash
node server.js
```

Mở `http://localhost:3000`. Xem hướng dẫn chi tiết và tài khoản mặc định tại [HUONG_DAN_CAI_DAT.md](./HUONG_DAN_CAI_DAT.md).
