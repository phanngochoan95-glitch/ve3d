# SolaX LD160 — TSYS-LD160 · TB-LD160

**Một dòng sản phẩm, một model 3D đại diện.** Chỉ một model đại diện TSYS-LD160; không tạo thêm bản LD143 hoặc các trạng thái màn hình.

Kích thước model (mm): **356 × 953 × 289**. Rộng × cao × sâu danh định.

## Thông số và căn cứ

| Nội dung | Giá trị | Vị trí nguồn |
|---|---|---|
| Đúng model | Hệ TSYS-LD160; battery pack TB-LD160; LFP | DS p2 / UM PDF p17 |
| Kích thước / khối lượng | 356 × 953 × 289 mm; 118,5 ± 1 kg | DS p2 / UM PDF p17, bảng 2-2 |
| Năng lượng | 16 kWh danh định; 15,2 kWh DC sử dụng tại 95% DOD | DS p2, chú thích 1: 0,5C; 25°C |
| Điện áp | 51,2 Vdc danh định; dải làm việc 42,4–57,6 Vdc | DS p2 |
| Dòng và công suất | Sạc/xả tối đa 155 A / 220 A; công suất đỉnh 15,8 kW trong 10 s | DS p2, phụ thuộc SOC / nhiệt độ / số khối |
| Môi trường | IP40; dùng trong nhà, đặt sàn; sạc 0…55°C, xả −20…55°C | DS p2 |
| Mở rộng / giao tiếp | Tối đa 16 khối song song; CAN2.0 / RS485; màn LCD | DS p1–2 |
| Nhận diện cổng | BAT+, BAT−, LAN, BMS, COM1/COM2, DIP, nút POWER và điểm PE ở cụm trên | UM PDF p18–19, hình 2-3 / bảng 2-3 |
| Chu kỳ theo điều kiện thử | >8.000 chu kỳ tại 95% DOD; 25±2°C; 0,5C/0,5C; 70% EOL | DS p2, chú thích 3 |

## Cần nhớ để dùng lại

- LD160 trong bộ này là tủ pin 16 kWh có bánh xe, IP40 dùng trong nhà. Không nhầm LD16/LD16-S IP65 hay LD143 14,3 kWh.
- Datasheet trang 2 có watermark Preliminary; số liệu ghi theo V1.0 đang có, cần đối chiếu bản phát hành / nhãn thiết bị khi dùng cho lựa chọn kỹ thuật.
- 16 kWh là năng lượng danh định; 15,2 kWh là DC sử dụng ở điều kiện thử, không phải năng lượng AC bảo đảm tới tải.
- Dòng 155/220 A lần lượt là sạc/xả tối đa, có điều kiện theo SOC, nhiệt độ và số pin ghép. Không đồng nhất với công suất hệ inverter.
- Có bánh xe để di chuyển nhưng thiết bị nặng khoảng 118,5 kg; lắp đặt phải theo manual đúng model.
- Khả năng ghép song song không tự chứng minh tương thích mọi inverter. Cần kiểm tra danh sách pin/BMS/firmware và giới hạn dòng.
- Tuyên bố chu kỳ và thời hạn bảo hành trong datasheet có điều kiện riêng; không quy đổi trực tiếp thành tuổi thọ thực tế.

## Gợi ý đưa vào nội dung

- Đặt LD160 cạnh SolaX HYB/NEO trong cảnh minh họa hệ hybrid gia đình.
- Cận hình bánh xe, mặt LCD và cụm cổng trên để nhận diện đúng dòng pin.
- Giải thích 16 kWh danh định và 15,2 kWh sử dụng; phân biệt kW với kWh.
- Dùng tình huống lắp tủ IP40 trong nhà để nói về vị trí đặt pin và tránh nước.

## Giới hạn của mô hình

- Một mô hình ngoại hình dựng lại từ PDF; vỏ, bánh xe, nắp, đầu nối và bán kính bo được ước lượng theo hình.
- Bao dựng danh định 356 × 953 × 289 mm; hình dạng chi tiết và phần nhô phụ kiện chưa có CAD hoặc kích thước riêng để kiểm chứng.
- LCD dùng ảnh trạng thái tĩnh từ datasheet, không chứa số đo thực; không dựng cell bên trong hay mô phỏng hiệu năng.
- Mô hình không thay thế bản vẽ lắp đặt, hướng dẫn nâng hạ hoặc thiết kế đấu nối.

## Tài liệu gốc

- **DS_LD143-LD160.pdf**, trang PDF 1, 2: Datasheet TSYS-LD160 V1.0 / 650.00121.00; bảng trang 2 có dấu Preliminary.
  - Đường dẫn: `C:\Users\hoanpn5.VIETTELGROUP\My Drive\CÔNG VIỆC\02. THIẾT BỊ, ĐỐI TÁC & CO-CQ\Data Sheet thiết bị\Solax full\0.Battery LV\DS_LD143-LD160.pdf`
  - SHA-256: `fabe782e6a17da5f77c70d6694b2031232579f7dd14683bcd9a885fad36b855c`
- **MN_LD160.pdf**, trang PDF 1, 16, 17, 18, 19: Manual V0.0: ngoại hình, kích thước, cổng kết nối, bánh xe.
  - Đường dẫn: `C:\Users\hoanpn5.VIETTELGROUP\My Drive\CÔNG VIỆC\02. THIẾT BỊ, ĐỐI TÁC & CO-CQ\Data Sheet thiết bị\Solax full\0.Battery LV\MN_LD160.pdf`
  - SHA-256: `7af654b6bfa15b372025485d10d8837cde175d23016a1414ce8b25851503a3d3`

## Quy ước tái sử dụng

GLB dùng mét, trục +Y hướng lên, +Z hướng mặt trước; gốc đặt dưới tâm thiết bị. Ảnh 3D là minh họa ngoại hình, chưa phải CAD để chế tạo/thi công. Số liệu kỹ thuật là từ phiên bản tài liệu đã lưu, cần kiểm tra lại khi dùng cho quyết định mua/lắp đặt thực tế.