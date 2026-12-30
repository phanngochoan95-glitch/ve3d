# Kiểm chứng tích hợp V5

Ghi ngày30/12/2026 trên nhánh `feat/wired-energy-experience`, khi ghép main`022433c` với trình bày`2b885b7`. Đây là bằng chứng local của nguồn đã giải quyết xung đột; trạng thái push được xác nhận riêng sau commit.

- [153 kiểm tra qua12 lệnh thành công](checks.json):108 của bộ vẽ/thư viện,37 trình bày và8 tích hợp DOM mô phỏng. Cú pháp inline là lệnh thứ12, không tính vào153.
- [104 file HTTP/MIME/SHA-256](http-source.json) khớp mã nguồn đang phục vụ tại8148.
- [Cú pháp inline/import map](check-inline-js.txt).
- [Tích hợp app trong DOM mô phỏng](test-energy-merged-dom.txt).
- [Nội dung, cách mở và giới hạn V5](../../ENERGY_MERGE_V5.md).

Chạy kiểm thuần và HTTP từ gốc repo:

```powershell
node tools/check-energy-merge.mjs
node tools/check-energy-preview.mjs
```

Để chạy thêm DOM mô phỏng, cài dependency kiểm tra ngoài repo, rồi thêm `--dom`. App runtime không dùng dependency này:

```powershell
npm install --prefix "$env:LOCALAPPDATA\Solar3D-Energy-Checks" happy-dom@21.0.4 --ignore-scripts --no-audit --no-fund
node tools/check-energy-merge.mjs --dom
```

Có thể chỉ định file entry `happy-dom/lib/index.js` bằng biến `SOLAR3D_DOM_PATH`, đổi thư mục log bằng `--output=...`, hoặc đổi nguồn HTTP bằng `SOLAR_ENERGY_URL`.

**Không phải nghiệm thu hình ảnh hoặc trình duyệt.** Happy DOM chạy sự kiện/trạng thái bằng JavaScript, renderer là stub và kích thước DOM được đặt cố định; GLTFLoader đọc header PNG thay cho giải mã pixel. Không kiểm GPU, CSS layout, ảnh PNG xuất ra hoặc PDF trình duyệt. CUA lỗi `failed to write kernel assets ... os error3`, vì vậy các suite Chrome/CDP/Playwright không được chạy trong lượt tích hợp này.
