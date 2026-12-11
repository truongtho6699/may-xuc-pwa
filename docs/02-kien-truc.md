# Kiến trúc, API và bản đồ mã nguồn

## Luồng hiện tại và mục tiêu

```mermaid
flowchart LR
  UI["Pages / PWA giữ nguyên"] --> API["API nghiệp vụ"]
  API --> OLD["Nguồn: Supabase Edge Functions + PostgreSQL"]
  API -. "mục tiêu, chưa cutover" .-> NEW["Cloudflare Worker"]
  NEW --> D1["D1"]
  NEW -. "ảnh, chưa triển khai cloud" .-> R2["R2 riêng tư"]
```

Đăng nhập điện thoại/PIN là cơ chế riêng, không dùng Supabase Auth. Worker cần kiểm tra phiên, tổ chức, membership và quyền ở mọi API vì D1 không cung cấp RLS PostgreSQL.

## Mã nguồn hiện có trên GitHub

- [index.html](../index.html): điểm vào UI.
- [js](../js): màn hình, gọi API và nghiệp vụ giao diện.
- [css](../css): giao diện.
- [service-worker.js](../service-worker.js), [manifest.json](../manifest.json): PWA/cache.
- [apps-script](../apps-script): tích hợp Google.

## Mã chuyển đổi hiện chỉ có tại máy làm việc

| Đường dẫn tương đối | Nội dung |
|---|---|
| migration/source-manifest.json | Kiểm kê và hash phiên bản nguồn |
| migration/source-schema.json | Schema nguồn |
| migration/d1/0001_schema.sql | Schema D1 |
| migration/build-schema.mjs, convert.mjs | Sinh schema, chuyển dữ liệu |
| migration/restore-local.mjs, verify.mjs, verify-local-d1.mjs | Khôi phục và đối chiếu |
| staging/worker.mjs | Auth và điều phối API |
| staging/admin-write.mjs | Quản trị tài khoản, xe, tuyến, lập chuyến |
| staging/operations-write.mjs | Ghi nghiệp vụ |
| staging/read-adapter.mjs, readers/ | Bộ đọc tương thích phản hồi nguồn |
| staging/history.mjs, report.mjs | Phân trang nhật ký, tổng hợp SQL |
| staging/media.mjs | Ảnh và quyền truy cập |
| staging/history-client.mjs, session-client.mjs | Tương thích UI, phiên hết hạn |
| staging/runtime.mjs, fixture.mjs, serve.mjs | D1/R2 giả lập, dữ liệu thử, server |
| tests/ | Kiểm thử |
| reports/ | Bằng chứng chi tiết cục bộ |

Các nhóm API gồm đăng nhập/đăng xuất/đổi PIN, tài khoản và thu hồi phiên; chọn xe; chuyến và ca; nhiên liệu/sự cố/bơm mỡ/ảnh; sửa chữa; danh mục/quản trị; nhật ký/dashboard/báo cáo; xuất Sheets có token.

Đã có transaction, receipt chống gửi trùng, chặn tranh xe/chuyến đang mở. Nhật ký phân trang 200 mục, thứ tự ổn định; UI tải tối đa 10.000 mục/50 trang và báo lỗi nếu vượt. Chưa nghiệm thu nhất quán khi có ghi mới giữa nhiều trang.

Staging thay API khi phục vụ localhost, giữ file UI nguồn. Service worker bị vô hiệu riêng cho localhost nhằm tránh cache API production.
