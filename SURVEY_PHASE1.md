# ve3d — khảo sát hiện trường, phần nền Đợt 1

**Cập nhật 07/12/2026:** phần tấm động, độ nhô mái, ước tính bóng năm và 16 mã
validation đã được bổ sung; xem [SURVEY_SPEC_GAPS.md](SURVEY_SPEC_GAPS.md).
Các mục bên dưới ghi lại phạm vi Đợt 1 tại ngày 04/12.

Ngày: 04/12/2026. Nền: `75c5457a62861c461fb3d24fd1f5306650e3a5cc`.
Worktree: `solar-3d-survey`, nhánh `feat/survey-input-phase1`.
User chọn phương án B để phát triển riêng. Ngày 04/12/2026 user xác nhận bên main đã xong và yêu cầu đối chiếu, gộp rồi push. Bản khảo sát đã tích hợp với `c5efc1f` (V1.27) theo mục Kiểm chứng tích hợp bên dưới.

## Phần đã triển khai

Toàn bộ runtime mới nằm trong `index.html`; không thêm framework hoặc phụ thuộc mạng.

- Khảo sát bật theo lựa chọn, có 5 bước: nhà/mái, từng mặt mái, vị trí thiết bị, BoQ ngoài mô hình, kiểm tra.
- Bản lưu cũ không có khảo sát vẫn mở và mô phỏng như cũ. Dự án khảo sát yêu cầu số đo nhà/mặt mái thực tế; không lấy mặc định làm số đo.
- Thêm tên/ngày khảo sát, tỉnh theo bộ tên 63 tỉnh cũ dùng đối chiếu bảng VCC, GPS nhập tay/lấy tại chỗ, vật liệu/tình trạng mái, người/ngày xác nhận kỹ thuật, vị trí inverter/tủ/đồng hồ/battery, ghi chú.
- Kích thước từng mặt, góc và cờ vật cản được lưu nguyên giá trị khảo sát. Nếu số đo chưa khớp hình học engine hiện tại, chặn chốt/xuất thay vì giả vờ mô hình đã dùng số đo. Dung sai đối chiếu hiện là 0,05 m và 1°; không làm tròn hay sửa số đo.
- Ảnh chứng cứ cơ bản: chụp/chọn ảnh, gắn mặt mái hoặc thiết bị, nén JPEG, tối đa 8 ảnh, mỗi ảnh data URL tối đa 230.000 ký tự, file đầu vào tối đa 20 MB. Ảnh này khác snapshots render. Xóa ảnh cần xác nhận và gỡ tham chiếu khỏi thiết bị.
- BoQ dùng một hàm tổng hợp `getSurveyBoq()`: tấm trên mái lấy từ mô hình hợp lệ; thiết bị ngoài mô hình lấy từ `externalDevices`. Hai bảng là hai nhóm của cùng nguồn. ID thiết bị ổn định, số lượng/giá/lý do/vị trí/ảnh được lưu cùng thiết kế; gộp khối lượng theo mã catalogue và đơn vị. Không dựng thiết bị trong nhà lên mái.
- Giá hiện là **tham chiếu trước thuế/chiết khấu** do sale nhập; không thay engine giá VCC. Công suất chỉ tính từ tấm hợp lệ trên mái; kWh battery không cộng vào kWp. Tấm chưa đủ chỗ giữ trong nháp, khóa chốt/xuất.
- Validation trước clamp cho dữ liệu nhập thiết kế; chặn số không hữu hạn, mái <4m, MPPT đảo, ID trùng, polygon lỗi và dữ liệu chuỗi không hợp lệ. Clamp có thông báo cũ → mới. Trong quy trình khảo sát, chuỗi vượt sức chứa/Voc hoặc thiếu Vmp được giữ và gắn `constraintInvalid`, không cộng scene/BOM/kWp.
- Form có lỗi tại trường, tổng hợp lỗi có liên kết/focus và chặn hoàn tất bước còn thiếu dữ liệu. Mái cần gia cố/thấm dột phải có xác nhận kỹ thuật. Cảnh báo hướng Bắc/che bóng được lưu thành risk flags.
- Lưu nháp bằng autosave hiện có; vẫn cho lưu nháp chưa đủ dữ liệu để tránh mất khảo sát, nhưng chặn xuất/chốt/gửi VCC. Đây là cách giải quyết mâu thuẫn giữa “CHẶN không lưu” ở Mục 5 và yêu cầu nháp/offline ở Mục 7.
- Số nhập hình học chưa hợp lệ được giữ riêng trong `survey.geometryInputs`, không đẩy vào geometry đang hợp lệ; lỗi này vẫn chặn khi reload. Khi bộ nhớ bị chặn/đầy, không báo lưu thành công; có tải/mở file JSON dự án tối đa 4 MB.
- Link công khai không chứa `customerInfo`; kiểm tra giới hạn #d= 65.536 ký tự trước decode. Link quá dài từ chối và hướng dẫn gửi file, không bỏ ảnh khảo sát. Link/sửa/reload giữ bản sửa mới nhất.
- CSV và phần in PDF có hai nhóm thiết bị, tổng tham chiếu, lý do/vị trí/ảnh; CSV có `in_model_3d=yes/no`, ID ảnh và chống diễn giải text mới thành công thức bảng tính.
- Payload giữ `schemaVersion:1`; thêm các trường tùy chọn `survey`, `surveyValid`, `surveyErrors`, `surveyWarnings`, `surveyLocation`, `surveyPhotos`, `externalDevices`, `deviceLocations`, `boq` cùng thông tin người/ngày/vật liệu. `scene3d` giữ đầy đủ dữ liệu dự án. Kênh nhận yêu cầu VCC vẫn kiểm nguồn/origin như cũ; khảo sát lỗi trả `VCC_SOLAR_3D_ERROR`.
- URL fallback báo khi thiếu bộ snapshots render và yêu cầu xác nhận; nếu vẫn quá dài sau bỏ ảnh render thì từ chối, không bỏ ảnh/dữ liệu khảo sát. Bản gửi postMessage giữ đầy đủ.
- Mobile: sheet khảo sát tối đa 64dvh, canvas có vùng riêng phía trên, tự thu gọn thanh hướng nhà, không che toàn bộ mô hình. Đã xem ảnh 375×812 và desktop.

## Phần chưa làm / giới hạn cần giữ rõ khi gộp

- Đây chưa phải toàn bộ spec. Chưa có panelSpec động 640W, dựng lại hình học từng mặt theo số đo độc lập, hai tam giác mái Nhật đặt được pin, cấu trúc vật cản ngoài nhà chi tiết `obstacles[]`, mô hình bóng trung bình năm, giọng nói, hay chuyển thiết bị thành model 3D chưa tồn tại. Không giả lập các khả năng đó bằng số liệu.
- Vật liệu được lưu/chuyển tiếp; chưa sửa bóc tách chân đế theo catalogue vật liệu.
- **Không sửa SolarAuditorPro/VCC.** Đã kiểm payload phía ve3d, chưa xác minh VCC đang chạy tiếp nhận/định giá các trường BoQ mới. Không coi postMessage gửi được là báo giá VCC đã nhận đủ hoặc đã đồng bộ. Cần làm điểm nhận/đối soát ở VCC trước phát hành tích hợp.
- Dữ liệu tọa độ/tỉnh chưa thay quỹ đạo mặt trời hoặc hệ số sản lượng hiện tại; không trừ bóng đông chí thẳng vào kWh.
- Offline đã kiểm lưu nháp và thông báo trạng thái khi app đang mở. Chưa có service worker; chưa cam kết cold reload offline khi HTML/vendor chưa cache.
- Chưa có CI và chưa nâng schemaVersion 2. Không thêm CRM/tồn kho/app khảo sát riêng/hoàn vốn.
- Đã tích hợp lô V1.27 từ `c5efc1f`, giữ các sửa tum, tour, nhãn năng lượng trước che bóng và `buildReportFacts`. CSV/PDF/PNG/VCC kiểm tra cả hình học vật cản và dữ liệu khảo sát. Bản lưu cũ vẫn sắp cặp MPPT; UI cũ giữ đầu vừa chỉnh. Chế độ khảo sát tiếp tục giữ số nhập lỗi trong nháp và kiểm tra nghiêm trước chốt.

## Kiểm chứng

Chạy từ worktree này, tuần tự, Chrome headless profile/cổng riêng qua harness sẵn có:

| Kiểm tra | Kết quả |
| --- | --- |
| `node tools/check-inline-js.mjs` | PASS |
| `node tools/test-survey-phase1.mjs` | 35/35 |
| `node tools/test-survey-contract.mjs` | 11/11 |
| `node tools/test-orientation-navigation.mjs` | 39/39 |
| `node tools/test-geometry-v126.mjs` | 16/16 |
| `node tools/test-v125.mjs` | 7/7 |
| `node tools/test-quote-v2.mjs` | 9/9 |
| `node tools/test-survey-phase1.mjs --self-test-failure` | Assertion cố ý FAIL, exit 1 đúng kỳ vọng |

Tổng 117 assertion đạt, test âm tách riêng. Ảnh và JSON kết quả nằm trong TEMP, không đưa vào repo. Test PDF kiểm HTML in và lệnh gọi print; chưa kiểm tài liệu PDF phát hành qua VCC thật. Kết quả offline không đại diện cold reload mất mạng.

## Kiểm chứng tích hợp với main V1.27 — 04/12/2026

Đã giải quyết 7 điểm xung đột trong `index.html`, giữ hai bộ kiểm tra đầu ra, trường geometryWarnings và các hàm report/debug của V1.27. Chênh lệch so với main `c5efc1f` chỉ gồm `index.html`, hai test khảo sát mới và tài liệu này; không thay các test V1.27 bằng bản cũ.

| Suite trên bản tích hợp | Kết quả |
| --- | --- |
| Survey phase 1 / contract | 35/35 + 11/11 |
| V1.27 edges / reports / consistency | 30/30 + 20/20 + 9/9 |
| Orientation/navigation / geometry / v125 / quote | 39/39 + 16/16 + 7/7 + 9/9 |
| Điện / taste2 / combo / v116 / v120 | 5/5 + 22/22 + 9/9 + 7/7 + 12/12 |
| Runner tự kiểm lỗi assertion | Exit 1 đúng kỳ vọng |
| Syntax/importmap và diff whitespace | PASS |

Tổng 231 kiểm tra đạt, test âm tách riêng. Đã xem ảnh desktop và mobile 375×812 trên bản tích hợp. Hash SHA256 nguồn runtime đã kiểm trước Git chuẩn hóa EOL: `02d2b608d10b261816b2a5f032e48f83e195192c7abb098c3b56865fde95d20b`.

Commit/push thực hiện trên main theo yêu cầu user; xem lịch sử Git và ghi chú bộ nhớ dự án để biết SHA cuối. Không suy kết quả push thành xác nhận Render đã deploy. Các giới hạn VCC/Đợt 2 ở trên vẫn giữ nguyên.
