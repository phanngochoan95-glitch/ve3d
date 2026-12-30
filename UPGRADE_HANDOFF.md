# Bàn giao nâng cấp workspace ve3d — 30/12/2026

> Cập nhật trên nhánh trình bày: anh đã duyệt tích hợp `main` tại `022433c` vào `feat/wired-energy-experience`. Xem [V5](ENERGY_MERGE_V5.md) và [kiểm chứng mới](verification/wired-energy-v5/README.md). Các đoạn “chưa ghép” và số kiểm UI bên dưới mô tả thời điểm bàn giao workspace trước khi tích hợp; không phải nghiệm thu UI V5. Worktree `main` giữ nguyên.

Anh yêu cầu bổ sung LD160 rồi commit/push để kết thúc phiên, tiếp tục ghép và phát triển ở cuộc trò chuyện trình bày riêng. Phần này làm trên `main`, nền `6f18309`. Không ghép/chuyển nhánh `feat/wired-energy-experience`, không sửa worktree `solar-3d-wired-upgrade` của phiên kia.

## Phạm vi đã hoàn thiện ở workspace

- Bộ vẽ đang dở đã nối vào app: mái đa giác đo thực, vùng mái độc lập, vật cản/vùng cấm, cấu kiện và khối lượng sơ bộ; chỉnh riêng tấm và chuỗi điện, công cụ chọn/dời/thêm/tẩy/đo, bản vẽ SVG/A3.
- Hồ sơ dự án/phương án A/B lưu trên máy, JSON và Undo/Redo; giao thức chuyển VCC đối chiếu origin/source/ID/hash và trạng thái ACK. Không khẳng định đã đồng bộ cloud khi chưa có xác nhận.
- Thiết bị tường 2D/3D theo kích thước và khoảng hở, nguồn/ngày đối chiếu; năng lượng tháng/kinh tế từ đầu vào; báo cáo khách/nội bộ/thiết bị lấy cùng snapshot/hash.
- Thư viện Nắng Kể Chuyện: SolaX X1-HYB-LV, X3-NEO-LV, LD160, Sigen EC/BAT/base riêng, LONGi LR8-66HGD-620M và LR8-66HVD-650M. Có xem/xoay/năm góc nhìn, tải GLB/NOTE, dùng mẫu trong bố trí hoặc áp tấm vào mái.

## Các quyết định cần giữ khi ghép

1. **Sigen phải tách ba thành phần.** Bộ không pin là EC + chân đế, có pin mới thêm BAT. Không tự sinh kWh cho EC/base. Danh mục kê riêng từng phần; JSON/BOM/payload cũng vậy. Bộ `sigenstor-neo` nguyên cụm cũ chỉ giữ để đọc hồ sơ, có nút chuyển rõ ràng và Undo.
2. **LD160 là pin riêng** TSYS-LD160 / TB-LD160, 356×953×289mm, đặt sàn, có bánh xe. Điền16kWh danh định, chưa tự xác nhận tài liệu/khoảng hở hoặc tương thích inverter. 15,2kWh DC sử dụng là điều kiện95%DOD, không dùng như năng lượng danh định rồi trừ tỷ lệ lần nữa. Giữ nguồnV1.0 Preliminary và IP40 trong nhà ở note.
3. Hai tấm LONGi620/650 trong thư viện là LR8, khác LR7 mặc định cũ. Chỉ vật liệu/model khớp mã và spec mới áp ngoại hình. Dùng chung `applyPanelSpec(p)` để giữ validation, Undo, autosave và kWp/Voc/Vmp đúng.
4. Bố trí thiết bị dùng GLB đúng kích thước gốc. Nếu cảnh trình bày phóng lớn, không lấy tỷ lệ đó làm kích thước thi công. Không tự ghép pin Sigen với SolaX hoặc khẳng định tương thích LD160 chỉ từ ngoại hình.
5. Giữ warning thiếu dữ liệu. Có BAT mà chưa kWh thì chưa tính tự dùng/tiết kiệm; không pin thì điện sạc/xả và tổn thất pin bằng0. Engine năng lượng theo tháng, chưa mô phỏng điện từng giờ/clipping/thiết kế bảo vệ.

## Môđun và điểm ghép

| Phần | File |
|---|---|
| Core/cảnh, áp spec, lưu scene | `index.html`, `window.__solar` |
| Model và placement | `design-model.js`, `design-placement.js` |
| Runtime/UI bộ vẽ | `design-runtime.js`, `design-workspace.js`, `design-workspace.css` |
| Dự án, truyền, cloud adapter | `design-projects.js`, `design-transfer.js`, `design-cloud.js` |
| Bản vẽ | `design-drawings.js` |
| Thiết bị/năng lượng/báo cáo | `design-delivery.js`, `design-delivery-ui.js`, `design-equipment-view.js` |
| Thư viện và loader | `design-equipment-library.js`, `design-equipment-library-ui.js`, `design-model-assets.js` |
| Danh mục nguồn | `design-equipment-catalog.js`, `design-sigen-catalog.js`, `design-ld160-catalog.js` |
| Tài sản | `assets/nang-ke-chuyen`, GLB/PNG/NOTE/metadata + manifests |

`designModel.meta.delivery` giữ thiết bị, năng lượng, kinh tế và khách hàng; `equipment[].assetId` chỉ trỏ mẫu trong danh mục, không lưu byteGLB vào scene. Kind mới: `base` và `all-in-one` cũ. Các báo cáo dùng snapshot bất biến. Payload VCC có `equipmentLayout`, `equipmentBOM`, `deliveryEstimate`, `equipmentPricingStatus: unmapped`.

Nhánh trình bày riêng có `energy-equipment.js`, tài sản ở `assets/equipment/`, và một hàm áp spec riêng. Khi ghép, đối chiếu hash và hợp nhất đường dẫn/danh mục/loader/`applyPanelSpec`; không chép đè toàn bộ `index.html`. Giữ vòng đời renderer/camera và dispose để không rò context hoặc gắn model muộn sau khi đóng.

## Kiểm tra và cách chạy

Lượt kết thúc phiên đạt **183/183**: 108 kiểm tra Node + 20 runtime app + 16 workspace DOM + 18 thư viện + 12 Sigen + 9 LD160 trên Chrome. Không lỗi JS/console ở các lượt UI. Không tính lượt lịch sử hoặc số kiểm của nhánh trình bày vào tổng này. Cloud/VCC production còn ở mục bàn giao bên dưới.

Chạy bằng Node với các script `tools/test-design-model.mjs`, `test-design-delivery.mjs`, `test-design-transfer.mjs`, `test-design-projects.mjs`, `test-design-workspace-pure.mjs`, `test-design-drawings.mjs --pure`, `test-equipment-library.mjs`, `test-sigen-components.mjs`, `test-ld160.mjs`. `node tools/check-inline-js.mjs` kiểm module inline.

Kiểm Chrome tách biệt: `test-design-runtime.mjs`, `test-design-workspace-ui.mjs`, `test-equipment-library-browser.mjs`, `test-sigen-components-browser.mjs`, `test-ld160-browser.mjs`, dùng `--output=<thư mục mới>`. Ba script thư viện dùng Playwright qua `SOLAR3D_PLAYWRIGHT_PATH` hoặc dependency `playwright` đã cài ở môi trường kiểm; app runtime không cần npm. CUA bị lỗi kernel trong phiên nên UI đã kiểm qua Chrome riêng, không dùng profile/dữ liệu đang mở của anh.

Các script import chỉ đọc thư viện Nắng Kể Chuyện cục bộ, giữ nguồn/hash và từ chối ghi đè tài sản khác byte. App đã có đầy đủ asset, chạy không cần thư mục nguồn. Three.js/GLTFLoader/BufferGeometryUtils vendored đúng0.160.1 và có MIT LICENSE.

Bằng chứng cuối của phiên nằm ở thư mục dự án cha `ld160-ket-thuc-phien-2026-12-30-V1`: ảnh, scene DEMO, payload, báo cáo và log kiểm tra. Các lượt nâng cấp trước giữ ở thư mục cùng tên trong dự án cha và `_memory/`. Bằng chứng workspace này không nghiệm thu UI nhánh trình bày8148.

## Còn để cuộc trò chuyện kia tiếp tục

- Ghép nhánh trình bày vào nền bộ vẽ/delivery này theo lựa chọn của anh; chưa thực hiện ở đây.
- Backend cloud/VCC và ánh xạ giá thiết bị chưa được nghiệm thu production. `test-design-cloud.mjs` cần repo VCC có `backend/services/design_project_api.py`; nguồn backend này chưa có trong phạm vi đang kiểm.
- Chưa khẳng định tải/nhận báo giá thật giữa hai app production, đồng bộ hai máy, tải trọng kết cấu, tính sản lượng thực tế hoặc tương thích điện các model.
- Local preview workspace đang dùng `http://127.0.0.1:56515/`; nhánh trình bày riêng dùng8148. Kiểm mã remote/live riêng sau push, không suy từ kiểm local ra đã deploy thành công.
