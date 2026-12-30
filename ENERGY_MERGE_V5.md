# Tích hợp bộ vẽ và trình bày hệ điện — V5

Ngày 30/12/2026. Anh đã duyệt phương án lấy `main` mới làm nền và ghép phần trình bày, giữ bộ vẽ, hồ sơ và Sigen tách thành phần. Tích hợp `origin/main` tại `022433c5799fe35801b9c9658dab29a0a5840ca2` vào nhánh `feat/wired-energy-experience`, từ bản trình bày `2b885b7`. Worktree `solar-3d-simulator` của main giữ nguyên. Không đưa phần trình bày lên main/production trong lượt này.

## Mở bản đã ghép

- [Dùng thiết kế đang có](http://127.0.0.1:8148/?present=energy&house=open&v=5). Link này không gieo lại mái/tấm/model trong hồ sơ.
- [Mẫu 9 tấm LONGi 620 W + SolaX X1 + LD160](http://127.0.0.1:8148/?present=energy&roof=ton&panels=9&kwp=5.58&pvModel=longi-620&equipment=solax-x1-hyb-lv&battery=solax-ld160&house=open&v=5). Link mẫu áp mái/tấm tương ứng và có thể ghi nháp trên origin này; dùng link đầu cho thiết kế đang làm.
- [Bộ vẽ/hồ sơ](http://127.0.0.1:8148/?v=5), nút **Trình bày hệ điện** mở từ trạng thái hiện tại.

Chạy `node tools/serve-energy-preview.mjs` nếu cổng8148 chưa bật. Tải lại trang để nạp JavaScript mới. Không cần npm cho app runtime.

## Các điểm đã tích hợp

- Giữ runtime bộ vẽ, hình học mái/vùng mái/vật cản/khung, chỉnh tấm, dự án/phương án, thiết bị, hồ sơ và SVG/A3 từ main. Khi đang trình bày, công cụ vẽ và phím tắt thiết kế được chặn; đóng trình bày trả canvas, camera, renderer và trạng thái hiển thị về bộ vẽ.
- Giữ các sửa V4: thiết bị tỷ lệ thật, ánh sáng dịu, cắt mái đúng cao độ, tủ điện tổng của nhà, tuyến PV/BAT/GRID/EPS tách vai trò và thời tiết nắng/mây/mưa/đêm. [Logic điện và các giả định V4](ENERGY_REFINEMENTS_V4.md) tiếp tục áp dụng.
- Dùng chung `design-model-assets.js` để tải và cache model tại `assets/nang-ke-chuyen/models/`. Hình học và vật liệu gốc được đánh dấu dùng chung; đóng trình bày không dispose nguồn mà bộ vẽ còn dùng. Các bản sao `assets/equipment/` giữ làm tài sản lịch sử V2–V4, không còn là đường tải model thiết bị của V5.
- Chỉ dùng `applyPanelSpec` của main cho đổi LONGi620/650 từ cả hai giao diện. Nạp xong vật liệu trước khi dựng cảnh trình bày để tránh callback tải model dựng lại mái khi canvas đang trong hộp thoại. Validation, kWp/Voc/Vmp, provenance, Undo/Redo và autosave vẫn qua cùng một đường áp dụng.
- Sigen mới dùng EC và chân đế riêng, mặc định không có BAT. Chọn **Sigen NEO · BAT** mới thêm phần pin thứ ba. Khi chọn **Không lắp pin lưu trữ**, không có model BAT, dây BAT hoặc công suất sạc/xả; SOC bị khóa. Mã `sigenstor-neo` cũ vẫn đọc được và được trình bày bằng ba phần riêng khi dữ liệu cũ có pin.
- LD160 giữ đúng model/kích thước/nguồn của thư viện main. Sigen BAT chưa chọn kWh; không suy dung lượng hay khả năng tương thích từ GLB. Bộ chọn trong trình bày chỉ điều khiển minh họa, không tự sửa `designModel.meta.delivery`, giá hoặc hồ sơ thiết bị.
- Giữ cả quy tắc `.gitattributes` của tài sản NKC lẫn byte giấy phép Kenney. Sáu vùng xung đột `index.html` được giải quyết bằng cách giữ runtime main và gắn vòng đời trình bày vào các điểm tương ứng.

## Kiểm chứng trên bản đã ghép

[Log và kết quả máy đọc](verification/wired-energy-v5/README.md): **153 kiểm tra đạt** qua12 lệnh thành công, không cộng số UI lịch sử của hai nhánh.

| Nhóm | Số kiểm |
|---|---:|
| Model/placement bộ vẽ | 21 |
| Thiết bị, năng lượng và hồ sơ | 23 |
| Giao thức transfer | 7 |
| Dự án/phương án | 12 |
| Workspace thuần | 10 |
| Thư viện thiết bị | 8 |
| Sigen tách thành phần | 10 |
| LD160 | 7 |
| SVG/A3 thuần | 10 |
| Trình bày, GLB và cân bằng nguồn | 37 |
| Tích hợp bằng DOM mô phỏng | 8 |

Kiểm thêm import map/cú pháp inline, diff/marker xung đột và **104/104 file HTTP/MIME/SHA-256** khớp nguồn đang phục vụ. Các bài Node trình bày gồm2.048 tổ hợp cân bằng nguồn,128 tổ hợp GRID/EPS và505 tổ hợp phân bổ tải.

Tám bài tích hợp chạy **module app thật trong Happy DOM21.0.4**, dùng Three.js thật cho hình học và renderer không vẽ. Kiểm boot cả hai runtime, vòng mở/đóng giữ dữ liệu và bản vẽ, chặn phím/canvas, Sigen không pin/có BAT, đổi620→650 qua cùng API có Undo/Redo/autosave, giữ mái chữL và hồ sơ qua vòng trình bày. Không dùng trình duyệt, GPU, layout CSS hoặc pixel trong các bài này.

## Giới hạn còn lại

**Chưa nghiệm thu hình ảnh/UI V5 bằng trình duyệt.** CUA vẫn lỗi khởi tạo kernel assets (`os error3`). Không lấy ảnh góp ý hoặc số test Chrome trước khi ghép làm bằng chứng hình ảnh V5. Chưa kiểm lại in PDF/PNG bằng trình duyệt, điện thoại thật, VCC/cloud hoặc Render production.

Nội thất cắt mái vẫn là bố cục minh họa chữ nhật theo `houseW/houseL`; chưa triển khai nội thất đúng đường bao mái đa giác/vùng mái độc lập. Kiểm mái chữL trong lượt này xác nhận dữ liệu và bản vẽ giữ nguyên sau khi đóng trình bày, không xác nhận bố cục nội thất của mái chữL. Các thiết bị, đường điện và thời tiết trong cảnh tiếp tục là minh họa chức năng, chưa phải bản vẽ thi công hay kết quả vận hành thực tế.
