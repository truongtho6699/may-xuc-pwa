# Tổng quan và đường dẫn nguồn

Ứng dụng quản lý xe/máy, tài xế, chuyến vận chuyển, ca vận hành, nhiên liệu, sự cố, bảo dưỡng và báo cáo. Mục tiêu là giữ URL và UI hiện tại, thay backend Supabase bằng Worker + D1.

| Nguồn | Địa chỉ |
|---|---|
| Production | https://nhat-ky-may-nghi-son.pages.dev/#/journal |
| Repository | https://github.com/truongtho6699/may-xuc-pwa |
| Commit production làm mốc | [7a29127179d26db9d781762ecb9bc6240f3c54eb](https://github.com/truongtho6699/may-xuc-pwa/commit/7a29127179d26db9d781762ecb9bc6240f3c54eb) |
| Supabase project | https://supabase.com/dashboard/project/dnqhikwqihfxvezqzqzn |
| Supabase API | https://dnqhikwqihfxvezqzqzn.supabase.co |
| Cloudflare quản trị | https://dash.cloudflare.com/ |
| Pages project | nhat-ky-may-nghi-son |
| D1 thử nghiệm | nghi-son-d1-staging |
| Nhánh chuyển đổi cục bộ | migration/d1-staging |
| Localhost | http://127.0.0.1:8788/#/journal |

Bản làm việc nằm trong thư mục `Documents/ChatGPT/Nghi Sơn/may-xuc-pwa` trên máy chủ dự án. Localhost chỉ có nghĩa trên máy đang chạy server; mở cùng địa chỉ từ điện thoại sẽ trỏ về điện thoại.

Pages dùng main cho production và đã quan sát bật preview cho mọi nhánh. Repo công khai. Không tìm thấy Agent Hub/AGENTS.md trong repo; không tự tạo hub.

## Tiến độ

- Đã kiểm kê schema, 10 Edge Functions, auth, storage và tích hợp.
- Đã xuất dữ liệu sau phê duyệt và đối chiếu khôi phục cục bộ.
- Đã xây dựng API staging và bộ kiểm thử.
- Đã tạo D1 cloud riêng, chỉ nạp dữ liệu giả lập.
- Đã kiểm tra bcrypt trên Worker thật, đóng endpoint sau thử.
- Chưa triển khai Worker ứng dụng, R2 cloud, nhập dữ liệu thật lên cloud hoặc cutover.
