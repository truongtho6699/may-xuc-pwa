# Kết quả kiểm thử và giới hạn

Các số sau là bằng chứng đã ghi nhận, không phải kết quả chạy lại ngày 11/12/2026.

| Hạng mục | Kết quả |
|---|---|
| Bộ tổng trước | 39/39 đạt |
| UI client ngày 09/12 | 4/4 đạt: 2 bài phiên mới và 2 bài phân trang chạy lại |
| Probe bcrypt cục bộ | 2 bài đạt |
| Dữ liệu thật cục bộ | 23/23 bảng khớp số lượng và SHA-256; FK lỗi 0 |
| Nhật ký lớn | 1.009 mục qua nhiều trang không thiếu/trùng; gồm 1.005 chuyến |
| Chrome ngày 09/12 | 205 thẻ và KPI 205, chi tiết đúng, đổi bộ lọc đúng |

Không cộng các lần chạy riêng thành kết quả của một lần chạy toàn bộ mới.

Đã thử sai PIN/token, hết hạn/khóa/logout, rate limit, đổi/reset PIN và thu hồi phiên, SQL injection, khác tổ chức, bảy vai trò trong các luồng chính, ảnh/quyền ảnh, ghi lại đồng thời, sự cố/sửa chữa, biển số trùng, Sheets token và ranh giới UTC+7.

Sửa staging: vòng lặp tải lại nhật ký của bộ ổn định UI; phiên 401 quay về đăng nhập một lần và giữ hàng đợi offline; tải đủ phân trang cho KPI. Nút Chi tiết còn nhiều lớp bổ sung trong DOM, chưa loại bỏ toàn bộ nút trùng.

## Tải 100 xe cục bộ

100 tài xế/xe đồng thời, toàn vẹn dữ liệu đạt.

| Thao tác | p95 |
|---|---:|
| Đăng nhập | 13,014 giây |
| Danh sách xe | 5,944 giây |
| Bắt đầu chuyến | 5,456 giây |
| Kết thúc chuyến | 5,252 giây |

Chưa đạt mục tiêu dưới 2 giây. Miniflare/Windows và bcrypt dùng tài nguyên máy, không đại diện chắc chắn cho cloud.

## D1 cloud ngày 02/12

Schema 84 câu; nạp 417 dòng giả lập. 100 batch bắt đầu và 100 batch kết thúc thành công qua API quản trị. Đủ 100 chuyến COMPLETED, 100 START, 100 COMPLETE, context mở 0, FK lỗi 0. Dung lượng khoảng 933.888 byte.

p95 bắt đầu 10.007 ms, kết thúc 6.127 ms, bao gồm công cụ/API quản trị. Đây không phải độ trễ Worker hoặc kiểm thử toàn ứng dụng 100 người.

## Bcrypt cloud ngày 09/12

Worker riêng nghi-son-bcrypt-probe, hash giả lập cost 10, khóa thử hết hạn, không binding DB/R2. Sai khóa trả 401. 20 tuần tự + 20 đồng thời đều HTTP 200 và xác minh đúng; không quan sát lỗi 1102. HTTP tuần tự 136–338 ms, đồng thời 141–466 ms.

Đã tắt endpoint workers.dev và preview URL sau thử. Chưa đo CPU thực tế, chưa chứng minh tuân thủ Free bền vững, không suy ra đã đạt đăng nhập 100 người.

## Bằng chứng cục bộ

Trong reports/: test-results.txt, client-fixes-tests.txt, bcrypt-probe-local-tests.txt, load-local.json, approved-export-verification.json, local-d1-data-verification.json, UI-ACCEPTANCE-2026-12-09.md, BCRYPT-CLOUD-2026-12-09.md và bcrypt-probe-cloud.json. Các tệp gốc không được đính kèm nhánh tài liệu; nội dung trên là tổng hợp đã đọc.

Chưa nghiệm thu PIN thật, mọi tổ hợp quyền, mobile/camera/GPS/offline, tải kéo dài, toàn hệ thống cloud hoặc rollback.
