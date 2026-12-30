# Trình bày hệ điện 3D — bản xem trước V1

> Bản mới nhất: [V5 — tích hợp bộ vẽ/hồ sơ từ main, Sigen EC/BAT/đế và thư viện model dùng chung](ENERGY_MERGE_V5.md). Kết quả UI V1 không bao gồm V2–V5; V5 có kiểm tra Node, DOM mô phỏng và HTTP, chưa nghiệm thu hình ảnh bằng trình duyệt vì CUA lỗi. Nội dung V1 bên dưới là lịch sử.

> Đã bổ sung model SolaX/Sigen/LONGi theo yêu cầu tiếp theo của anh. Xem [cách dùng và trạng thái kiểm chứng V2](ENERGY_EQUIPMENT_V2.md). Kết quả UI V1 bên dưới chưa bao gồm thay đổi model V2.

Ngày kiểm tra: 30/12/2026. Nhánh: `feat/wired-energy-experience`.
Nền: `6f18309e33b142d24f3455175cab670396c3e2e7`.

Anh đã chọn làm trên nhánh riêng từ bản ổn định, xem trước rồi ghép sau. Worktree này nằm riêng với `solar-3d-simulator`, nơi phiên khác phát triển các môđun thiết kế. Ngày 30/12/2026 anh yêu cầu chốt V4 bằng commit/push và kiểm tra xung đột; hai nhánh vẫn giữ riêng, chưa triển khai phần trình bày lên production.

## Mở bản xem trước

Trong thư mục này, chạy `Mo-TrinhBay3D.cmd`, hoặc:

```powershell
node tools/serve-energy-preview.mjs
```

Mở [bản trình bày 9 tấm / 5,58 kWp](http://127.0.0.1:8148/?present=energy&roof=ton&panels=9&kwp=5.58).
Mở [bản thiết kế](http://127.0.0.1:8148/) và chọn **Trình bày hệ điện** để dùng bố trí hiện tại.

Máy chủ chỉ nghe tại `127.0.0.1:8148`. Nếu đang chạy thì dùng luôn đường dẫn trên. Ctrl+C trong cửa sổ máy chủ để dừng. Có thể đổi cổng bằng biến môi trường `SOLAR_ENERGY_PORT`. Đã kiểm tra với Node.js 26.15.1; không cần cài gói npm mới.

## Những gì đã nâng cấp

- Dùng trực tiếp nhà, mái và các tấm pin đã đặt của app. kWp lấy từ số tấm hợp lệ đang đặt × công suất tấm đang chọn.
- Bổ sung thiết bị 3D minh họa: inverter, lưu trữ, tủ AC, tải và lưới; dây và mũi tên đổi chiều theo cân bằng công suất.
- Bốn tình huống: nắng tải nhẹ, mây tải cao, đêm và mất điện lưới.
- Điều chỉnh tải, SOC, có/mất lưới, cho phép điện dư và dùng lưu trữ. So sánh Hybrid giả định có EPS với inverter chỉ hòa lưới.
- Chọn nhãn hoặc thiết bị để mở giải thích và sơ đồ; bố trí nhãn tránh chồng nhau.
- Có xoay, phóng/thu, vừa mô hình, tạm dừng chuyển động; mặc định dừng nếu hệ điều hành yêu cầu giảm chuyển động.
- Giao diện thích ứng điện thoại và màn hình ngang; hỗ trợ Escape, giữ focus trong hộp thoại, phím mũi tên cho hai thẻ nội dung.
- Xuất PNG 1600 px, gồm mô hình, nhãn thiết bị, bối cảnh tình huống và các chỉ số công suất.
- Mang cảnh báo Voc/Vmp từ thiết kế sang phần trình bày. Các cài đặt vận hành chỉ tồn tại trong phiên trình bày.

Học cách giải thích trực quan và thao tác tình huống từ [How It's Wired](https://how-its-wired.vercel.app/). Phần nâng cấp này viết mới cho ve3d, không nhúng bản build tham khảo hoặc sao chép mô hình/texture/mã triển khai của trang đó. Các thiết bị là hình minh họa chung, không đại diện model thương mại cụ thể.

## Giả định và giới hạn

Đây là cân bằng công suất tức thời quy đổi AC, không phải mô phỏng sản lượng theo giờ hoặc kết quả khảo sát. Mặc định inverter 5 kW, sạc/xả 3 kW; có thể chỉnh trong **Giả định của mô phỏng**. PV khả dụng bằng kWp đã xếp nhân hệ số nắng 0,90 / mây 0,28 / đêm 0. SOC giữ nguyên theo tình huống, dự phòng 20%.

Hệ Hybrid trong ví dụ giả định có EPS và hỗ trợ chạy dự phòng bằng nguồn DC. Inverter chỉ hòa lưới dừng khi mất điện. Chưa tính hiệu suất sạc/xả, khởi động lạnh, chuyển mạch dự phòng, ba pha, dòng khởi động, thiết kế bảo vệ và các khác biệt của model inverter thật.

Khi thử **Xếp tự động** từ URL 9 tấm ở chế độ chưa khảo sát, bản nền tạo 36 tấm/3 chuỗi và cảnh báo chuỗi 3 Voc lạnh khoảng 995 V > MPPT 850 V. Source nền chỉ giới hạn số tấm/chuỗi tự động khi `state.survey` bật. Không sửa thuật toán xếp pin trong nhánh trình bày này; đã đưa cảnh báo hiện có sang giao diện trình bày. Undo đã trả lại 9 tấm.

## Kiểm tra đã thực hiện

- `node --test tools/test-energy-model.mjs`: **10/10 đạt**, gồm 1.536 tổ hợp cân bằng công suất và các biên lưu trữ/inverter/lưới.
- `node tools/check-inline-js.mjs`: import map và JavaScript inline hợp lệ.
- Module mới tải HTTP 200 và MIME đúng; `git diff --check` đạt.
- **22/22 kiểm tra giao diện** qua trình duyệt: tình huống, giới hạn dự phòng, ngừng hòa lưới khi mất điện, không phát dư, tạm dừng thật, chọn thiết bị, bàn phím, giảm chuyển động, điện thoại 375×812, màn hình ngang 812×390 và tải PNG.
- So sánh CSV trước/sau khi vào/thoát trình bày: dữ liệu và tổng thiết kế giữ nguyên; chỉ dòng thời gian xuất khác nhau.
- Không có cảnh báo/lỗi console hoặc ngoại lệ JavaScript chưa xử lý trong lượt kiểm tra cuối.

Bằng chứng: [thư mục kết quả](../_memory/wired-energy-upgrade-2026-12-30-V1/README.md).

Chưa nghiệm thu trên điện thoại vật lý, nhiều GPU/trình duyệt hoặc trên bản thiết kế mới của phiên khác. Chưa ghép vào nhánh chính.

## Phạm vi mã

- `index.html`: import tùy chọn, nút vào trình bày, chặn thao tác sửa thiết kế khi đang trình bày và gọi tick trong vòng render hiện có.
- `energy-model.js`: cân bằng công suất thuần; không sửa input.
- `energy-scene.js`: thiết bị/dây/mũi tên, lưu và khôi phục camera/scene; giải phóng tài nguyên riêng khi thoát.
- `energy-experience.js`, `energy-experience.css`: giao diện, điều khiển, giải thích, xuất ảnh.
- `energy-layout.js`: bố trí nhãn.
- `tools/test-energy-model.mjs`: kiểm tra cân bằng, giới hạn và bố trí nhãn.
- `tools/serve-energy-preview.mjs`, `Mo-TrinhBay3D.cmd`: mở bản local.
