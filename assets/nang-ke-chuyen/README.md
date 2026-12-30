# Thiết bị từ Nắng Kể Chuyện

**Đã bổ sung LD160:** tám lựa chọn công khai gồm hai inverter SolaX, pin SolaX LD160, ba phần Sigen và hai LONGi. `solax-ld160` giữ đúng GLB Nắng Kể Chuyện, ảnh năm góc, metadata/NOTE và `ld160-manifest.json`. Là TSYS-LD160 / TB-LD160, pin LFP16kWh danh định, 356×953×289mm, đặt sàn/IP40 trong nhà. DatasheetV1.0 đang có là Preliminary. Chưa tự xác nhận tương thích inverter hay khoảng hở; 15,2kWh DC sử dụng theo95%DOD được ghi nguồn, preset dùng16kWh danh định và tỷ lệ dùng được trong phần năng lượng áp riêng.

**Cập nhật tách Sigen:** thư viện trong app hiện có bảy lựa chọn: hai SolaX, ba phần Sigen riêng và hai LONGi. Sigen mới dùng `sigen-neo-ec`, `sigen-neo-bat`, `sigen-neo-base`; mỗi phần có GLB, ảnh xem trước, metadata và NOTE riêng. Có nút **Bộ Sigen không pin** (EC + đế) và **Bộ Sigen có pin** (EC + BAT + đế). Pin là tùy chọn; bỏ pin không sinh thiết bị hoặc dung lượng lưu trữ. Bộ Sigen nguyên cụm cũ vẫn đọc được và có nút chuyển rõ ràng trong bảng bố trí.

Ba GLB thành phần được trích trực tiếp từ nhóm của GLB gốc, giữ hình học/vật liệu/ảnh, chỉ đổi gốc về dưới tâm và bỏ dữ liệu không dùng. `sigen-components-manifest.json` ghi nhóm nguồn, kích thước bao mô hình và SHA-256. Không kéo giãn để ép theo kích thước danh định. Chiều cao model EC/BAT/đế lần lượt 360/295/50 mm; bộ không pin cao 410 mm, có một pin cao 705 mm. Kích thước này mô tả model, cần dùng tài liệu đúng cấu hình để thi công.

Sao chép theo yêu cầu của anh từ `NẮNG KỂ CHUYỆN/04_Cong-cu-3D/thu-vien-thiet-bi`. Giữ đúng năm GLB chuẩn, ảnh xem trước và các mặt, metadata và ghi chú. `manifest.json` lưu SHA-256 từng tệp; GLB giữ nguyên byte so với thư viện nguồn. Không sửa thư viện Nắng Kể Chuyện.

| Mẫu | Kích thước R × C × S (mm) | Phạm vi |
|---|---|---|
| SolaX X1-HYB-LV | 397 × 490 × 201 | Một ngoại hình đại diện dòng 1 pha |
| SolaX X3-NEO-LV | 520 × 743 × 276 | Bao ngoài theo manual hình 7-3; datasheet ghi 520 × 705 × 258 |
| SigenStor Neo | 800 × 705 × 235 | Một EC + một BAT + đế, chưa chọn kW/kWh |
| LONGi LR8-66HGD-620M | 1134 × 2382 × 30 | 620 Wp; Voc 48,78 V; Vmp 40,91 V |
| LONGi LR8-66HVD-650M | 1134 × 2382 × 30 | 650 Wp; Voc 49,72 V; Vmp 40,98 V |

GLB dùng mét, +Y lên, +Z mặt trước, gốc dưới tâm. Mỗi dòng chỉ một GLB. Các group EC/BAT/Base của Sigen được giữ nguyên. Mô hình là bản dựng từ tài liệu có chi tiết giản lược; nguồn/trang và giới hạn từng mẫu nằm ở `models/<id>/NOTE.md` và `metadata.json`.

Trong app, mở **Thư viện 3D · SolaX / Sigen / LONGi**. Có xem xoay, bốn góc nhìn, tải GLB và ghi chú. SolaX/Sigen điền sẵn kích thước vào biểu mẫu; anh nhập vị trí, cấu hình điện, khoảng hở và đối chiếu tài liệu trước khi xác nhận. Công suất, dung lượng, khoảng hở và ngày đối chiếu ban đầu để trống.

Hai tấm LONGi có nút **Áp dụng tấm cho mái**, cập nhật model/Wp/Voc/Vmp/kích thước và dùng vật liệu mặt trước/sau từ GLB trên hình học mái hiện có. Chỉ mã và thông số khớp mới nhận vật liệu của mẫu. Tấm mặc định LR7-72HGD-620M trước đây vẫn là một mã riêng; không đổi sang LR8 chỉ vì cùng 620 W.

Mô hình thư viện được tải khi sử dụng, không nạp cả năm GLB lúc khởi động. Trình xem bố trí giữ kích thước gốc; khi GLB tải lỗi sẽ báo và dùng khối kích thước. Lưu `assetId` theo phương án/JSON/Undo; không đưa byte GLB vào scene hoặc gói báo giá. Thiết bị chưa được ánh xạ giá VCC.

Nạp lại từ thư viện cục bộ bằng `python -X utf8 tools/import-nkc-equipment.py --source <thu-vien-thiet-bi>`. Script từ chối thay tệp đã có nếu byte khác. Khi có phiên bản nguồn mới, kiểm tra và xuất phiên bản mới trước khi thay tài sản đang dùng.
