# Khép các phần thiếu của spec khảo sát — 07/12/2026

Phạm vi: kiểm tra lại xóa thiết bị/toast tự xếp; bỏ công suất tấm cố định;
thêm độ nhô mái, ước tính bóng năm và đối chiếu đủ 16 mã của Mục 5.1.
Spec gốc được đọc lại từ chat ngày 04/12, tên bắt đầu bằng
“Spec: Mở rộng đầu vào ve3d — khảo sát hiện trường làm đầu v…”.

## Tấm pin theo datasheet

Mở **Tấm pin → Thông số tấm theo datasheet**. Nhập hãng, model/mã catalogue,
Wp, dài/rộng mm, Voc/Vmp V, hai mặt và xác nhận datasheet, sau đó bấm **Áp dụng**.
Miền Wp là 100–1000; kích thước 100–4000 mm; điện áp 1–120 V và Vmp ≤ Voc.
Ví dụ 9 tấm 640 W tạo 5,76 kWp. Mục tiêu 10 kWp đổi thành 16 tấm trong ô nhập
chuỗi, thay vì lấy 620 W để đổi. BoQ, CSV, PDF, summary và payload dùng tấm đang chọn.
Tấm một mặt không nhận gain bifacial.

Thông số đang sửa được giữ trong `panelSpecDraft`, chưa thay hình học/công suất
đang áp dụng; chặn xuất/gửi cho đến khi hoàn tất. Không tự kế thừa datasheet
620 W khi import một `panelSpec` mới thiếu trường/xác nhận. `panelSpec`, kích thước
và nháp được lưu trong collectState/autosave/link/scene3d và phục hồi bằng applyState.
Đổi kích thước khi có chuỗi yêu cầu xác nhận tác động đến sức chứa trước khi áp dụng.
Bản lưu cũ không có trường mới vẫn dùng LONGi 620 W.

## Độ nhô mái

`roofOverhang_m`: 0–0,8 m, `null` dùng mặc định theo loại mái (dốc 0,4 m;
bằng 0,15 m). Số 0 được giữ đúng. Áp dụng vào cả mái tôn/ngói/Nhật/2 dốc+bằng.
Mái bằng thay kích thước bản sàn nhô; vùng chịu tải dùng đặt pin vẫn ở trong
tường nhà, như hành vi trước đây. Không mặc nhiên coi phần sàn đua là chỗ lắp pin.
Số đang nhập sai giữ trong nháp, không thay geometry hợp lệ và chặn xuất/gửi.

## Bóng năm: ước tính để khảo sát

`calcAnnualShading()` raycast riêng với 12 ngày đại diện (15 hằng tháng), 24 mốc
giờ mặt trời/ngày; trọng số số ngày/tháng, góc tới, suy giảm quang học gần đúng.
Dùng xích vĩ theo [công thức NOAA](https://gml.noaa.gov/grad/solcalc/solareqns.PDF),
vĩ độ khảo sát nếu hợp lệ, mặc định 16,3° nếu thiếu GPS. Lấy tối đa 5 tấm đại diện
mỗi chuỗi, trọng số theo số tấm thực sự đang hoạt động. Giả định năng lượng trực xạ
80%, tán xạ 20% không bị chắn. Chỉ xét tum, bồn nước và tường bao đang có mesh.

Đây là **ước tính sơ bộ với giả định trời quang**, chưa dùng dữ liệu thời tiết,
chân trời/cây/nhà bên, bóng từ chuỗi khác hay mô hình điện bypass/mismatch.
Không có pin trả `null`, không có vật cản trả 0. Theo miền spec, công bố 0–60%,
kèm `rawLossPct` và `capped` để không giấu trường hợp chạm trần.

Report facts và payload bổ sung `shadingAnnualLoss_pct`, `annualShading` (phương
pháp, phạm vi, vĩ độ, nguồn vĩ độ, giả định) và sản lượng quy đổi sau bóng năm.
Giữ riêng `shadingLossPct` đông chí và `preShadeMonthlyKwh` trước bóng để bên
nhận cũ giữ nguyên nghĩa. CSV/PDF/UI ghi rõ ước tính và giả định; VCC vẫn là nguồn
sản lượng chính thức. Không khẳng định phía VCC production đã dùng các trường mới.
Schema vẫn phiên bản 1 vì các trường bổ sung đều tùy chọn.

## 16 mã spec

`VALIDATION_RULES` công bố đủ tên/mức xử lý; test kích hoạt từng đường chạy thật.
Các mã schema/BoQ bổ sung đang có vẫn giữ để tương thích.

| Mã | Điều kiện / điểm kiểm |
| --- | --- |
| NUM_FINITE | Số không hữu hạn/không hợp lệ trước khi đổi state |
| NUM_RANGE | Ngoài miền số; clamp có thông báo hoặc giữ nháp để sửa |
| ROOF_MIN | Số đo W/L nhà < 4 m |
| ROOF_FIT | Không có tấm đặt hợp lệ để chốt khảo sát |
| STR_GEOMETRY | Chuỗi tràn/chồng/vượt sức chứa |
| VOC_HIGH | Voc lạnh vượt MPPT max |
| VMP_LOW | Vmp nóng dưới MPPT min |
| NORTH_TARGET | Mái hướng Bắc, công suất chưa đạt mục tiêu; cảnh báo |
| SHADE_HIGH | Chỉ báo bóng đông chí > 50%; cảnh báo |
| MISS_ROOF | Thiếu số đo mặt mái đã chọn |
| MISS_PHOTO | Mặt có vật cản thiếu ảnh hiện trường |
| MISS_LOCATION | Thiếu vị trí inverter/tủ điện |
| MISS_ROOF_CONDITION | Mái cần gia cố/thấm dột thiếu xác nhận kỹ thuật |
| PANEL_SPEC | Datasheet mới thiếu/sai/chưa xác nhận hoặc chưa áp dụng |
| LINK_BAD | Hash không giải mã/parse được; giữ state và bỏ hash lỗi |
| LINK_LONG | Hash > 65.536 ký tự, từ chối trước giải mã |

## Kiểm tra

`node tools/test-survey-spec-gaps.mjs` kiểm tấm 640 W, geometry theo kích thước
mới, đơn vị, payload/PDF/BoQ, nháp/roundtrip, các loại mái/độ nhô, hình học mặt
trời theo mùa, raycast có/không vật cản, vĩ độ 0°, đủ 16 đường validation và mobile.
Chạy cùng các suite khảo sát, hình học/điện, báo cáo, điều hướng và bridge VCC.

Kết quả local ngày 07/12: suite mới **46/46**; khảo sát nền **35/35**, contract
**11/11**, hai lỗi live **46/46**, rollback **4/4**; các suite V1.27/hình học/
điều hướng/quote/taste/combo/bridge đều đạt. Kiểm cú pháp và diff whitespace đạt.
Đã xem ảnh desktop và mobile 375×812, sửa style input để không tràn panel.

Một assertion cũ ở `test-v127-edge-cases.mjs` yêu cầu luôn ≥5 snapshots. Đã tái
hiện 29/30 trên HEAD trước sửa `66f744c`: áp mái có 4 ảnh, khung sắt mới có ảnh
chi tiết thứ 5. Sửa assertion kiểm đúng ID ảnh theo mount; giữ nguyên runtime chụp ảnh.

Tài liệu này cập nhật các giới hạn “panelSpec động/bóng năm chưa làm” trong
`SURVEY_PHASE1.md`; những giới hạn khác như mái Nhật đầu hông, số đo độc lập từng
mặt, vật cản ngoài nhà, cold reload offline và tiếp nhận VCC vẫn theo tài liệu đó.
