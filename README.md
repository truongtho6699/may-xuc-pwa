# Nhật ký máy Nghi Sơn — Bộ tài liệu chuyển đổi D1

Đóng gói ngày **11/12/2026**. Bằng chứng kiểm thử đến 09/12; server localhost được xác nhận HTTP 200 ngày 10/12. Không coi các quan sát cũ là trạng thái trực tiếp hiện tại.

**Chưa chuyển production sang D1.** Đã có bộ chuyển đổi cục bộ và D1 cloud với dữ liệu giả lập. Worker ứng dụng/R2 cloud chưa triển khai, chưa nghiệm thu tải ứng dụng 100 xe.

## Mục lục

1. [Tổng quan và đường dẫn nguồn](docs/01-tong-quan.md)
2. [Kiến trúc, API và bản đồ mã nguồn](docs/02-kien-truc.md)
3. [Dữ liệu, đăng nhập, quyền và tệp](docs/03-du-lieu.md)
4. [Chạy cục bộ và xử lý lỗi localhost](docs/04-van-hanh.md)
5. [Kết quả kiểm thử và giới hạn](docs/05-kiem-thu.md)
6. [Kế hoạch triển khai, backup và rollback](docs/06-trien-khai.md)

## Phạm vi bàn giao

Nhánh này chỉ bổ sung tài liệu vào mã nguồn production làm mốc. Các thư mục migration, staging, tests và package Node của bản chuyển đổi hiện ở máy làm việc, **chưa được xuất bản trong bộ tài liệu này**. Clone nhánh tài liệu không đủ để chạy D1 staging; xem điều kiện tại hướng dẫn vận hành.

Không chứa snapshot, PIN, session token, hash mật khẩu, secret Cloudflare/Supabase hoặc thông tin đăng nhập thử nghiệm. Không sửa nhánh main, không thay URL/UI và không xóa nguồn.

Commit tài liệu dùng tiền tố `[CF-Pages-Skip] [skip ci]`. Cloudflare hỗ trợ bỏ qua build bằng tiền tố này: [tài liệu GitHub integration](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/). Khi merge hoặc tạo commit mới, cần giữ chỉ thị hoặc kiểm tra cấu hình deployment trước.
