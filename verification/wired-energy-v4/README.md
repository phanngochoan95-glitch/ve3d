# Kiểm chứng bản trình bày V4

Kết quả ghi ngày 30/12/2026 trước commit/push. Code được đối chiếu lại manifest khi chốt Git, 46/46 file vẫn khớp. Trạng thái Git tại thời điểm kiểm trong JSON là lịch sử, không phải trạng thái remote sau khi push.

- [35/35 Node](node-tests.txt): model/kích thước/cutaway/dây/GRID/EPS/tủ tổng/thời tiết và cân bằng nguồn 2.048 tổ hợp.
- [46/46 HTTP và bốn file LD160 so nguồn](verification.json).
- [Manifest SHA-256](manifest.json), [inline/importmap](inline-js.txt), [diff check](diff-check.txt).
- [Nội dung và giới hạn V4](../../ENERGY_REFINEMENTS_V4.md).

Chạy lại từ gốc repo:

```powershell
node --test tools/test-energy-equipment.mjs tools/test-energy-model.mjs
node tools/check-inline-js.mjs
git diff --check
```

UI V4 chưa được nghiệm thu bằng trình duyệt: CUA lỗi khởi tạo kernel assets (`os error 3`). Node kiểm hình học và trạng thái, không render pixel. Không dùng các ảnh góp ý của người dùng làm ảnh nghiệm thu bản cuối.
