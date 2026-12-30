# SolaX 3 pha NEO — X3-NEO-LV

**Một dòng sản phẩm, một model 3D đại diện.** 5–20 kW dùng một model. Asset không khẳng định mọi công suất có cấu hình cổng/quạt giống nhau.

Kích thước model (mm): **520 × 743 × 276**. Bao ngoài theo hình 7-3.

## Thông số và căn cứ

| Nội dung | Giá trị | Vị trí nguồn |
|---|---|---|
| Ba pha, pin áp thấp | 5 / 8 / 10 / 12 / 15 / 20 kW | DS p1–2 |
| Kích thước trong datasheet | 520 × 705 × 258 mm | DS p2 |
| Bản vẽ lắp đặt | Thân 491 × 705 mm; bao ngoài 520 × 743 × 276 mm | UM PDF p48 / hình 7-3 |
| Đầu vào PV | Tối đa 1.000 V; dải làm việc 160–950 V; 2 MPPT | DS p2 |
| Khác biệt theo công suất | MPPT 18/18, 36/18 hoặc 36/36 A; không dùng một trị số cho mọi bản | DS p2 |
| Pin / EPS | 40–60 V; chuyển mạch <3 ms; EPS đỉnh 2 lần trong 10 s | DS p2 |
| Môi trường | IP65; −25…60°C, giảm công suất trên 45°C | DS p2 |

## Cần nhớ để dùng lại

- Có chênh cách ghi kích thước giữa datasheet và bản vẽ. Asset bám hình 7-3 cho bao ngoài; giữ cả hai số trong note.
- Chỉ một ngoại hình đại diện, cụm cổng/quạt theo hình manual; không sinh 6 model theo công suất.
- Dòng đầu vào PV, số string/MPPT và dòng pin thay đổi theo phiên bản.
- Các tính năng có dấu * trong datasheet là tính năng cần cập nhật; không mô tả là đã có ở mọi firmware.

## Gợi ý đưa vào nội dung

- Giải thích hybrid 3 pha và tải ưu tiên qua một thiết bị đại diện.
- So sánh ngoại hình và vai trò với SolaX 1 pha.
- Cảnh cận mặt LCD, nhóm PV, pin và cổng AC cho video hướng dẫn.

## Giới hạn của mô hình

- Bao ngoài theo manual khác trị số H/D tổng quát trong datasheet; chưa có CAD để xác nhận dung sai.
- Hình dạng đầu nối, tản nhiệt, quạt và bán kính bo là bản dựng minh họa.
- Không dùng model để thiết kế bảo vệ hoặc xác nhận khả năng lệch pha.

## Tài liệu gốc

- **DS_X3_NEO_LV.pdf**, trang PDF 1, 2: Datasheet V1.7, ảnh thiết bị và thông số.
  - Đường dẫn: `C:\Users\hoanpn5.VIETTELGROUP\My Drive\CÔNG VIỆC\02. THIẾT BỊ, ĐỐI TÁC & CO-CQ\Data Sheet thiết bị\Solax full\04.X3-NEO-LV Series\DS_X3_NEO_LV.pdf`
  - SHA-256: `2f236cfa1b76fd312b58e018e78787bdb984d65ecffa4c7d62a6965799ef4d88`
- **UM_X3_NEO_LV.pdf**, trang PDF 48, 52, 53, 129: Manual V2.0: kích thước, cổng và thông số.
  - Đường dẫn: `C:\Users\hoanpn5.VIETTELGROUP\My Drive\CÔNG VIỆC\02. THIẾT BỊ, ĐỐI TÁC & CO-CQ\Data Sheet thiết bị\Solax full\04.X3-NEO-LV Series\UM_X3_NEO_LV.pdf`
  - SHA-256: `06684c9e988007e782c0a495a1eb6da2d03bb882057ddde668a0e18ee27f0c1b`

## Quy ước tái sử dụng

GLB dùng mét, trục +Y hướng lên, +Z hướng mặt trước; gốc đặt dưới tâm thiết bị. Ảnh 3D là minh họa ngoại hình, chưa phải CAD để chế tạo/thi công. Số liệu kỹ thuật là từ phiên bản tài liệu đã lưu, cần kiểm tra lại khi dùng cho quyết định mua/lắp đặt thực tế.