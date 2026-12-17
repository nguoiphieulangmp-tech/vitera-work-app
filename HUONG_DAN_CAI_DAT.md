# Vitera Work — Ứng dụng Quản lý Công việc Công ty TNHH Vitera (v2.1)

Ứng dụng Web/Mobile **PWA** cho phép toàn bộ nhân viên cài đặt trực tiếp lên điện thoại **Android & iPhone**, đăng nhập bằng **tên đăng nhập & mật khẩu riêng**, hỗ trợ **03 Quản lý**, **tự động lưu mọi chỉnh sửa (không mất dữ liệu khi thoát)** và **đồng bộ thời gian thực giữa điện thoại và máy tính**.

---

## 1. QUAN TRỌNG: Gắn Database miễn phí vĩnh viễn trên Render (Không bao giờ mất dữ liệu!)

Trên gói miễn phí của Render, ổ đĩa cục bộ sẽ tự động bị xóa mỗi khi máy chủ ngủ sau 15 phút không sử dụng. Để **dữ liệu tài khoản, mật khẩu và công việc lưu vĩnh viễn 100% miễn phí**:

1. Truy cập **[https://neon.tech](https://neon.tech)** → đăng nhập bằng tài khoản GitHub → tạo 1 Project mới (tên `vitera-work`).
2. Copy chuỗi **Connection string** (có dạng `postgresql://neondb_owner:...@ep-xxx.neon.tech/neondb?sslmode=require`).
3. Mở dịch vụ trên **Render Dashboard** → chọn tab **Environment** → **Add Environment Variable**:
   - **Key:** `DATABASE_URL`
   - **Value:** dán chuỗi `postgresql://...` vừa copy.
4. Bấm **Save, rebuild, and deploy**.
5. Khi chạy xong, dưới logo Vitera Work sẽ hiện **`Cloud DB PostgreSQL (Vĩnh viễn)`** — từ lúc này mọi chỉnh sửa, tài khoản mới, đổi mật khẩu, ảnh nghiệm thu sẽ lưu bền vững mãi mãi và không bị đăng xuất khi Render ngủ!

---

## 2. Tài khoản khởi tạo mặc định

### 03 Tài khoản Quản lý
| Cấp độ | Vai trò | Tên đăng nhập | Mật khẩu mặc định | Quyền hạn |
|---|---|---|---|---|
| **Quản lý 1** | Giám đốc (Quản trị tối cao) | `admin1` | `Vitera@111` | Toàn quyền + quản trị tài khoản Quản lý 2, 3 và toàn bộ nhân viên + khôi phục sao lưu |
| **Quản lý 2** | Phó Giám đốc Điều hành | `admin2` | `Vitera@222` | Giao/duyệt/xóa việc toàn công ty + tạo/đổi MK/khóa tài khoản nhân viên |
| **Quản lý 3** | Trưởng điều hành | `admin3` | `Vitera@333` | Giao/duyệt/xóa việc toàn công ty + tạo/đổi MK/khóa tài khoản nhân viên |

### 06 Tài khoản Nhân viên mẫu (mật khẩu mặc định: `123456`)
`quan.nm`, `ha.tt`, `nam.lh`, `linh.pn`, `dat.vt`, `dung.dm`

---

## 3. Đồng bộ thời gian thực Điện thoại ↔ Máy tính & Tự động lưu
- **Tự động lưu tức thì:** Mọi thay đổi tiêu đề, mô tả, trạng thái, hạn chót, checklist, ảnh nghiệm thu được tự động lưu ngay lập tức (kể cả khi người dùng bấm thoát ứng dụng hoặc chuyển sang Zalo).
- **Đồng bộ 3 lớp:** Server-Sent Events (SSE tức thì < 1 giây) + tự đồng bộ lại ngay khi mở khóa màn hình điện thoại (`visibilitychange`/`focus`) + kiểm tra chênh lệch nhẹ mỗi 4 giây.
- **Giữ phiên đăng nhập bền vững:** Token ký số HMAC-SHA256 giữ người dùng đăng nhập xuyên suốt 30 ngày ngay cả khi máy chủ khởi động lại, nhưng thu hồi tức thì nếu Quản lý khóa tài khoản hoặc đổi mật khẩu.

---

## 4. Chạy trên máy chủ nội bộ

```bash
npm install
node server.js
```
