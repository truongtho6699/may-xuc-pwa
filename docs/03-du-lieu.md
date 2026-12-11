# Dữ liệu, đăng nhập, phân quyền và tệp

## Nguồn và khôi phục

Nguồn từng INACTIVE, sau đó quan sát RESTORING → ACTIVE_HEALTHY mà phiên làm việc không gọi restore/resume. Đây là trạng thái tại thời điểm xuất, chưa kiểm tra lại ngày đóng gói.

Đã xuất snapshot nhất quán sau phê duyệt: **23 bảng, 296 cột, 267 dòng**. Dữ liệu thật chỉ lưu riêng trên máy, không kèm tài liệu GitHub.

| Nhóm | Bảng và số dòng |
|---|---|
| Tổ chức/quyền | organizations 1; profiles 4; organization_memberships 4; modules 6; module_access 6 |
| Tài khoản | app_accounts 4; app_sessions 7; sheet_sync_tokens 1 |
| Danh mục | assets 14; asset_categories 20; routes 3; work_types 8; sites 0 |
| Vận hành | transport_trips 51; trip_events 62; fuel_logs 28; maintenance_logs 46; operating_context 2 |
| Trống | operation_sessions; attendance_logs; sync_events; weighbridge_logs; attachments |

23/23 bảng khớp số dòng và SHA-256 dữ liệu chuẩn hóa khi khôi phục SQLite và D1 cục bộ; 0 lỗi khóa ngoại. SQLite integrity_check đạt; không tuyên bố phép kiểm này đạt trên D1 vì binding không hỗ trợ.

## Chuyển kiểu

UUID → TEXT; boolean → INTEGER; JSONB → JSON text; NUMERIC → chuỗi chính xác. Có FK/CHECK/unique/index, updated_at, biển số chuẩn hóa duy nhất, điều kiện xe ACTIVE và giới hạn chuyến/ca mở. Không chuyển FK auth.users do nguồn trống; importer từ chối auth_user_id khác null. Chưa chứng minh mọi ngữ nghĩa PostgreSQL đều tương đương.

## Auth và quyền

Điện thoại/PIN bcrypt; session token lưu SHA-256. Bốn hash tài khoản thật được bảo toàn định dạng nhưng chưa thử PIN thật. API kiểm tra account/profile/membership/organization hoạt động, vai trò và phạm vi tổ chức.

Nguồn có RLS, nhưng Edge Functions dùng service-role và verify_jwt=false; không được suy ra D1 tự bảo vệ quyền. Đã thử bảy vai trò trong các luồng chính, chưa bao phủ mọi endpoint. OWNER giữ phạm vi lịch sử cá nhân như nguồn, ADMIN/MANAGER xem toàn tổ chức. Chưa bổ sung chính sách module_access mới vì không thấy nguồn sử dụng bảng này trong các hàm đã kiểm kê.

## Storage và tích hợp

Bucket nguồn nghi-son-files riêng tư, giới hạn 10 MiB, JPEG/PNG/WebP/PDF. Tại lần kiểm tra, storage.objects=0 và attachments=0; chưa đủ để kết luận ảnh lịch sử đã được kiểm kê đầy đủ.

R2 cục bộ có kiểm tra định dạng thực, dung lượng, quyền đọc, xử lý ảnh thừa và pending_media. Chưa tạo R2 cloud hoặc lịch dọn tự động. DRIVE_UPLOAD_URL trống; Apps Script Drive còn phụ thuộc xác thực Supabase nếu được kích hoạt. Chưa sửa Google Sheets/Drive thật.

## Backup

Snapshot ứng dụng đã diễn tập khôi phục. Chưa xác minh backup platform/secret hoặc lịch backup tự động. Xuất Sheets không phải backup đầy đủ; tệp cần backup riêng. Trước cutover phải lấy bản mới và đối soát ghi phát sinh sau snapshot.
