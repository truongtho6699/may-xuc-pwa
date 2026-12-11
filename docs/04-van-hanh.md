# Chạy cục bộ và xử lý lỗi localhost

## Điều kiện

Các lệnh dưới đây dành cho bản làm việc đầy đủ có package.json, package-lock.json, staging/, migration/ và tests/. **Nhánh tài liệu GitHub không chứa các thành phần chuyển đổi này.** Không thể chỉ clone nhánh này rồi chạy npm staging.

Bản đã kiểm thử dùng bcryptjs 3.0.3, Miniflare 4.20260730.0 và esbuild 0.28.2. Cần Node.js/npm phù hợp với package-lock; kiểm tra node --version và npm --version trước khi chạy. Không tự sửa phiên bản phụ thuộc để xử lý lỗi.

## Khởi động

Mở PowerShell trong thư mục bản làm việc đầy đủ:

```powershell
npm ci --ignore-scripts
npm test
npm run staging
```

Giữ cửa sổ server mở. Chờ thông báo Staging rồi mở http://127.0.0.1:8788/#/journal.

Tài khoản giả lập mới được ghi trong .staging/login.json sau khi khởi động. Đọc tại máy, không đưa tệp này lên GitHub. Dữ liệu thử có thể được tái tạo khi chạy lại; không dùng để ghi công việc thật.

## Không mở được trang

1. Xác nhận server đã chạy, không chỉ mở URL.
2. Kiểm tra đúng máy: 127.0.0.1 không phải địa chỉ công khai và không truy cập từ điện thoại sang máy tính.
3. Kiểm tra cổng và phản hồi:
   ```powershell
   Get-NetTCPConnection -LocalPort 8788 -State Listen -ErrorAction SilentlyContinue
   Invoke-WebRequest -Uri 'http://127.0.0.1:8788/' -UseBasicParsing -TimeoutSec 10
   ```
4. Nếu cổng bị chiếm, xác định tiến trình trước khi dừng; không dừng tiến trình lạ.
5. Nếu phiên cũ hết hạn, đăng nhập lại bằng thông tin giả lập vừa được tạo.
6. Nếu công cụ chạy trong môi trường cô lập, cần chạy server trên máy mà trình duyệt truy cập được.

Ngày 10/12/2026 đã chạy server nền trên máy và xác nhận HTTP 200. Điều này không bảo đảm server vẫn chạy sau khi máy khởi động lại. Không cấu hình tự khởi động cùng Windows.

## Dừng

Nếu chạy trực tiếp, Ctrl+C trong cửa sổ server. Nếu chạy nền, xác định PID sở hữu cổng 8788 và xác minh đó là node chạy staging/serve.mjs trước khi dừng. Không dùng lệnh dừng tất cả Node.

## Phạm vi

Server chỉ nghe localhost, phục vụ UI/API cho phép, không phục vụ dữ liệu riêng tư. Camera/GPS/mobile/offline thực tế chưa nghiệm thu. Tái tạo bộ đọc từ đầu cần mã nguồn riêng đã lưu trong .private/source-functions; không kèm bộ tài liệu này.
