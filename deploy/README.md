# Triển khai nhatky.locphat.my (Cloudflare Worker + D1)

- `src/`: Worker API (chuyển từ `staging/` của bản làm việc) + `index.mjs` phục vụ UI tĩnh và `/api/*`.
- `build.mjs`: tạo `public/` từ UI ở thư mục gốc repo (đổi URL Supabase → `/api/`, bọc phân trang Nhật ký/phiên, cache PWA mới). File UI gốc không sửa.
- `schema/0001_schema.sql`: schema D1.
- `src/import.mjs`: nạp dữ liệu từ bản xuất Supabase (chỉ bật khi có `IMPORT_TOKEN_SHA256`).

Cloudflare Workers Builds: root directory `deploy`, build `npm ci`, deploy `npx wrangler deploy`.
Không có dữ liệu thật, PIN, token hay secret trong thư mục này.
