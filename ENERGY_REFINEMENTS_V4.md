# Sửa bản trình bày theo góp ý — V4

> Đã có [bản tích hợp V5](ENERGY_MERGE_V5.md) sau khi anh duyệt lấy main mới làm nền. Các ghi nhận Git/chưa ghép trong V4 dưới đây là lịch sử.

Ngày 30/12/2026. Nhánh riêng `feat/wired-energy-experience` trong `solar-3d-wired-upgrade`; anh đã yêu cầu commit/push và kiểm tra xung đột với nhánh chính. Chưa ghép hai nhánh hoặc xác minh triển khai production.

## Mở bản hiện tại

- [SolaX X1 + LD160 + LONGi 620 W, nhà mở](http://127.0.0.1:8148/?present=energy&roof=ton&panels=9&kwp=5.58&pvModel=longi-620&equipment=solax-x1-hyb-lv&battery=solax-ld160&house=open&v=4)
- [Dùng hồ sơ đang có](http://127.0.0.1:8148/?present=energy&battery=solax-ld160&v=4), không kèm tham số gieo mẫu mái/tấm pin.

Link đầu là mẫu 9 tấm và áp model tấm pin; link thứ hai giữ thiết kế đang lưu. Tải lại trang để nạp JavaScript mới. Bấm Nắng/Mây/Mưa/Đêm trong Vận hành hoặc một trong năm tình huống. Có thể bấm nhãn **Tủ điện tổng của nhà** để xem vai trò.

## Đã sửa

- Hạ ánh sáng phòng, đèn và vật liệu phát sáng. Dùng ACES filmic để giữ chi tiết vùng trắng; khi thoát khôi phục tone mapping, exposure và ánh sáng gốc.
- Đổi nâng mái thành cắt nửa mái trước tại đúng cao độ. Giữ nguyên hình học mái, tấm pin và chiều cao tường gốc; hai tường phía camera tiếp tục mở để thấy nội thất. Phần mái được cắt là minh họa cách nhìn, không thay đổi hồ sơ hay số tấm.
- Inverter, Sigen và LD160 giữ đúng đơn vị mét của GLB, không còn nhân ba hoặc phóng theo kích thước nhà. LD160 cao 953 mm; chọn model trong Vận hành → Model 3D. Sigen giữ BAT riêng, không gắn LD160 vào cụm Sigen.
- Thêm tủ tổng gắn trên tường, nhãn chọn riêng và tuyến đi từ tủ tổng đến các tải trong nhà.
- Dây mặt bằng gấp vuông góc; đường trên mái đi theo mép mái thật. Giảm đường kính nét, tách cao độ tại điểm giao không đấu nối, đưa dây PV xuống góc xa vùng đặt pin. Dây nội thất đổi từ đường cong sang các đoạn thẳng.
- Mặt trời có tia, mây, mưa có hạt rơi và nền cảnh riêng; đêm có trăng/sao. Tạm dừng và reduced motion dừng hạt mưa cùng các chuyển động khác. Các hình trời là mesh/line trong canvas nên có trong PNG.

## Logic điện sau rà soát skill NLMT Việt Nam

Đã đọc `nlmt-vietnam/SKILL.md` và `references/engineering.md`, đối chiếu tài liệu người dùng cung cấp: `UM_X1-HYB-LV.pdf`, Version 05 ngày 2025-04-15, SHA-256 `fdd2a6a54caf90b7401243a5d94fd6efbc8ee8dfa58a6bc3e23bd0511dd06b30`.

| Nhánh | Thể hiện |
|---|---|
| PV DC | Mép mái → ngăn bảo vệ DC PV → ngõ PV inverter |
| BAT DC | Pin → bảo vệ DC riêng → ngõ BAT inverter; không nối trực tiếp tủ DC PV/AC |
| BMS | Nét đứt riêng giữa pin và inverter, không truyền công suất |
| GRID AC | Inverter GRID ↔ ngăn AC nối lưới ↔ lưới |
| EPS AC | Inverter EPS → tủ EPS riêng → tủ tổng nhà → tải đang xét |
| Chỉ hòa lưới | Inverter → thanh cái AC → tủ tổng nhà → tải; ẩn nhánh EPS/BAT |

Căn cứ đọc trong manual: PDF p15 sơ đồ PV/BAT/GRID/EPS; p16 sơ đồ partial/whole-home backup; p49 ngõ GRID/EPS và breaker AC; p63–64 bảo vệ DC pin và CAN/RS485; p66–68 BAT+/BAT−. Truy cập web bổ sung không thành công, vì vậy không kết luận danh sách tương thích hay firmware hiện hành.

Nhóm tải trong ví dụ Hybrid được giả định đặt sau EPS. Khi có lưới, công suất từ lưới tới nhóm này đi ngược qua dây GRID vào inverter rồi ra EPS; khi mất lưới, dây GRID bằng 0 và chỉ EPS cấp tải. 3D và sơ đồ dùng chung `energy-wiring.js` để giữ hướng mũi tên/công suất nhất quán. Cân bằng công suất vẫn là kW quy đổi AC, không phải mô hình chi tiết chuyển mạch inverter.

Chưa xác định cực N, PE, CT, chọn tiết diện/cấp bảo vệ, vị trí lắp đặt, dòng khởi động, định mức pha và tương thích BMS/firmware. Đây là sơ đồ chức năng; không gọi là bản vẽ thi công. Riêng LD160 có IP40 dùng trong nhà theo NOTE của thư viện; vị trí cạnh nhà trong cảnh là cách dàn sơ đồ thiết bị.

Thời tiết: mưa giữ cùng hệ số PV giả định 0,28 như mây để so sánh. Nắng 0,90; đêm 0. Không tự gán hệ số khí tượng mới từ hình minh họa.

## Kiểm chứng và giới hạn

35/35 Node đạt, gồm 2.048 tổ hợp cân bằng nguồn, 128 tổ hợp luồng GRID/EPS, sáu GLB/hash/bao kích thước, năm góc xoay × ba inverter cho dây vuông góc/tránh vùng pin, model tỷ lệ thật với ba cỡ nhà, cao độ mái/tường và khôi phục renderer, mưa chạy/dừng, bảy nhãn trên điện thoại và kiểm hình học vùng nhìn ở ba tỷ lệ khung. Phân bổ tải ưu tiên kiểm 505 tổ hợp.

46/46 file module/model/ảnh/ghi chú trả HTTP200 và khớp SHA-256 file đang phục vụ. Cú pháp module, inline script và `git diff --check` đạt. [Bằng chứng trong repo](verification/wired-energy-v4/README.md), ghi nhận trước commit/push.

**Chưa nghiệm thu UI V4 bằng trình duyệt.** CUA lỗi `failed to write kernel assets ... os error 3`. Node kiểm hình học/trạng thái, không render pixel; kiểm bitmap trong GLTFLoader dùng header PNG. Ảnh anh gửi là bằng chứng bản trước các sửa cuối, không được gán làm ảnh nghiệm thu V4.
