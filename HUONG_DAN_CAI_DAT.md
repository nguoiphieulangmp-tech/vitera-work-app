# Vitera Work — Ứng dụng Quản lý Công việc Công ty TNHH Vitera (PWA)

Ứng dụng cho phép toàn bộ nhân viên **cài đặt trực tiếp lên điện thoại Android & iPhone**, đăng nhập bằng **tên đăng nhập và mật khẩu riêng** do Ban Quản lý cấp phát, hỗ trợ **03 tài khoản Quản lý** và đồng bộ trực tuyến thời gian thực.

---

## 1. Tài khoản khởi tạo mặc định

### 03 Tài khoản Quản lý
| Cấp độ | Vai trò | Tên đăng nhập | Mật khẩu mặc định | Quyền hạn |
|---|---|---|---|---|
| **Quản lý 1** | Giám đốc (Quản trị tối cao) | `admin1` | `Vitera@111` | Toàn quyền + quản lý tài khoản của Quản lý 2 & 3 và toàn bộ nhân viên |
| **Quản lý 2** | Phó Giám đốc Điều hành | `admin2` | `Vitera@222` | Giao/duyệt/xóa việc toàn công ty + tạo/đổi MK/khóa tài khoản nhân viên |
| **Quản lý 3** | Trưởng điều hành | `admin3` | `Vitera@333` | Giao/duyệt/xóa việc toàn công ty + tạo/đổi MK/khóa tài khoản nhân viên |

### 06 Tài khoản Nhân viên mẫu (mật khẩu mặc định: `123456`)
- `quan.nm` — Nguyễn Minh Quân (Kinh doanh)
- `ha.tt` — Trần Thu Hà (Hành chính - Nhân sự)
- `nam.lh` — Lê Hoàng Nam (Kỹ thuật & IT)
- `linh.pn` — Phạm Ngọc Linh (Marketing)
- `dat.vt` — Võ Thành Đạt (Vận hành & Kho lạnh)
- `dung.dm` — Đặng Mỹ Dung (Kế toán - Tài chính)

> **Quan trọng:** Sau lần đăng nhập đầu tiên bằng `admin1`, vào mục **Nhân sự & TK** để đổi mật khẩu của cả 03 quản lý và cấp tài khoản thật cho nhân viên công ty.

---

## 2. Cách đưa ứng dụng lên mạng để nhân viên tải về điện thoại

### Cách A — Triển khai miễn phí trên Render / Railway (Khuyên dùng)
1. Đưa thư mục `vitera-work-app/` lên 1 repository GitHub (riêng tư hoặc công khai).
2. Vào [render.com](https://render.com) → chọn **New + → Web Service** → kết nối repository vừa tạo.
3. Cấu hình:
   - **Runtime:** Node
   - **Build Command:** để trống
   - **Start Command:** `node server.js`
4. Sau 1 phút sẽ có đường link HTTPS riêng (ví dụ: `https://vitera-work.onrender.com`).

> Lưu ý lưu trữ lâu dài trên Render gói miễn phí: nên gắn Persistent Disk vào đường dẫn `/app/data` (hoặc dùng nút **Sao lưu JSON** định kỳ trong mục Tài khoản của Quản lý).

### Cách B — Chạy ngay trên máy tính công ty (Mạng Wi-Fi nội bộ / VPS)
Chỉ cần cài **Node.js 18+**, mở Terminal trong thư mục `vitera-work-app/` và chạy:

```bash
node server.js
```

Ứng dụng chạy tại `http://localhost:3000` (hoặc `http://<IP-máy-chủ>:3000` cho điện thoại cùng mạng Wi-Fi).

---

## 3. Hướng dẫn nhân viên cài App về màn hình chính điện thoại

1. Quản lý vào **Nhân sự & TK → + Cấp tài khoản nhân viên**, nhập tên nhân viên rồi bấm **Tạo & Copy gửi Zalo** — hệ thống tự soạn sẵn tin nhắn chứa link App + tên đăng nhập + mật khẩu để gửi Zalo cho từng người.
2. **Trên Android (Google Chrome):** Mở link → bấm nút **📲 Cài App** (hoặc dấu `⋮` → **Cài đặt ứng dụng**).
3. **Trên iPhone (Safari):** Mở link bằng Safari → nhấn nút **Chia sẻ (⬆️)** → chọn **Thêm vào MH chính (Add to Home Screen)** → **Thêm**.
