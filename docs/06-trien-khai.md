# Kế hoạch triển khai, backup và rollback

## Giới hạn đã thống nhất

Giữ URL/UI. Không xóa nguồn, không cutover production và không phát sinh phí khi chưa có phê duyệt rõ. Phê duyệt snapshot cục bộ không mặc nhiên cho phép đưa dữ liệu thật lên cloud preview.

## Tài nguyên và chi phí đã quan sát

D1 nghi-son-d1-staging đã tạo riêng, chỉ dữ liệu giả lập. Worker ứng dụng và R2 cloud mới chưa triển khai. Probe bcrypt đã đóng endpoint.

Billing UI xác nhận Workers Free ngày 09/12; API Billing vẫn thiếu quyền. R2 hiện hữu quan sát ngày 02/12 thuộc R2 Paid với tổng hiển thị $0.00; không coi đó là cam kết không phát sinh phí sau này. Chưa nâng gói.

Bcrypt thử cloud thành công nhưng còn thiếu telemetry CPU. Không hạ độ mạnh bcrypt để đạt tốc độ và không tự nâng gói.

## Các cổng nghiệm thu

- [x] Xác định repository và kiểm kê nguồn.
- [x] Xuất nguồn theo phê duyệt, đối chiếu khôi phục cục bộ.
- [x] API và kiểm thử cục bộ, D1 giả lập trên cloud.
- [x] Probe bcrypt thật, đóng endpoint sau thử.
- [ ] Xác minh hạn mức/chi phí hiện tại và telemetry CPU.
- [ ] Triển khai Worker staging riêng, truy cập có kiểm soát.
- [ ] Hoàn tất phương án tệp/R2 và tích hợp Google nếu dùng.
- [ ] Nghiệm thu quyền còn lại, mobile/offline và lỗi upload.
- [ ] Đo toàn ứng dụng 100 xe, tải kéo dài và dữ liệu lịch sử lớn.
- [ ] Diễn tập backup/restore D1 và tệp, rollback.
- [ ] Phê duyệt phạm vi dữ liệu thật trên cloud; lấy snapshot cập nhật.
- [ ] Đối chiếu nghiệp vụ và phê duyệt cutover riêng.

## Quy trình cutover dự kiến, chưa thực hiện

1. Chốt phạm vi nghiệp vụ và tiêu chí nghiệm thu với chủ dự án.
2. Xác nhận staging đạt; chuẩn bị backup và cửa sổ chuyển đổi.
3. Kiểm soát ghi nguồn trong cửa sổ chuyển; lấy bản cuối và đối soát phát sinh.
4. Nạp đích được phê duyệt, kiểm tra count/hash/FK và báo cáo.
5. Chuyển API tại Pages, nâng cache/PWA có kiểm soát, giữ URL hiện tại.
6. Theo dõi lỗi, quyền, số ghi và báo cáo; giữ nguồn để đối soát.

Không chạy quy trình này chỉ vì bộ tài liệu đã được xuất bản.

## Rollback

Giữ Supabase và commit production làm mốc. Nếu D1 chưa nhận ghi mới, rollback cấu hình vẫn cần xác minh phiên/cache. Nếu đã có ghi mới, phải đối soát và chuyển phần phát sinh về nguồn trước khi quay API. Chỉ đổi URL ngược có thể bỏ mất ghi mới. Chưa diễn tập thực tế.

## Tài liệu tham khảo

- [Cloudflare Pages bỏ qua build](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/)
- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [D1 transaction/batch](https://developers.cloudflare.com/d1/worker-api/d1-database/)
- [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)
- [Supabase backups](https://supabase.com/docs/guides/platform/backups)

Các trang tham khảo có thể thay đổi; cần đọc lại trước triển khai.
