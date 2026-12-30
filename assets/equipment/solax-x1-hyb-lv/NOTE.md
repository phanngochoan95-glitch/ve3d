# SolaX 1 pha — X1-HYB-LV

**Một dòng sản phẩm, một model 3D đại diện.** Các mức công suất giữ cùng một asset; không tạo bản GLB riêng theo quạt/công suất.

Kích thước model (mm): **397 × 490 × 201**. Rộng × cao tổng × sâu.

## Thông số và căn cứ

| Nội dung | Giá trị | Vị trí nguồn |
|---|---|---|
| Một pha, pin áp thấp | Dải 3.0 / 3.7 / 4.0 / 5.0 / 6.0 kW | DS p1–2 |
| Kích thước | 397 × 490 × 201 mm; vỏ cao 457 mm | UM PDF p39 / hình 7-3 |
| Đầu vào PV | Tối đa 550 V; 2 MPPT; 16 A / 16 A | DS p2 |
| Pin lưu trữ | 40–60 V; dòng tối đa khác theo công suất | DS p2 |
| EPS / bảo vệ | Chuyển mạch <4 ms; IP65 | DS p2 |
| Giao tiếp | RS485, CAN, USB, DI/DO theo bản LV | DS p2 |

## Cần nhớ để dùng lại

- Giữ đúng tên X1-HYB-LV; tài liệu bản EU riêng có thể khác khối lượng/giao tiếp.
- Thư viện chính chỉ dùng một bản không quạt kế thừa mẫu đã duyệt; quạt của bản 5/6 kW được ghi trong note.
- 490 mm là chiều cao có đầu nối; riêng thân vỏ 457 mm.
- Khả năng cấp tải khi mất lưới phải xét cổng EPS và cấu hình thực tế.

## Gợi ý đưa vào nội dung

- Minh họa biến tần hybrid 1 pha trong hệ gia đình.
- Chỉ vị trí nhóm PV, pin, lưới, EPS khi giải thích luồng điện.
- Đặt cạnh SolaX 3 pha NEO để giải thích hai dòng thiết bị.

## Giới hạn của mô hình

- Mô hình dựng lại từ PDF, không phải CAD hãng.
- Bo góc, lá tản nhiệt và chi tiết nhỏ ước lượng theo ảnh; không dùng đo khoan/đấu dây.
- Màn hình là hình minh họa từ ảnh hãng, không phải số liệu vận hành thực.

## Tài liệu gốc

- **DS_X1-HYB-LV.pdf**, trang PDF 1, 2: Ảnh mặt máy, thông số datasheet V2.0.
  - Đường dẫn: `C:\Users\hoanpn5.VIETTELGROUP\My Drive\CÔNG VIỆC\02. THIẾT BỊ, ĐỐI TÁC & CO-CQ\Data Sheet thiết bị\Solax full\01.X1-HYB-LV(-EU) Series\DS_X1-HYB-LV.pdf`
  - SHA-256: `d97a9d4b5db2bf860f76da98e27c2e8bff74242df12d0381b354bd8c9a04b5d3`
- **UM_X1-HYB-LV.pdf**, trang PDF 12, 39, 43, 44: Ngoại hình, kích thước và cụm cổng.
  - Đường dẫn: `C:\Users\hoanpn5.VIETTELGROUP\My Drive\CÔNG VIỆC\02. THIẾT BỊ, ĐỐI TÁC & CO-CQ\Data Sheet thiết bị\Solax full\01.X1-HYB-LV(-EU) Series\UM_X1-HYB-LV.pdf`
  - SHA-256: `fdd2a6a54caf90b7401243a5d94fd6efbc8ee8dfa58a6bc3e23bd0511dd06b30`

## Quy ước tái sử dụng

GLB dùng mét, trục +Y hướng lên, +Z hướng mặt trước; gốc đặt dưới tâm thiết bị. Ảnh 3D là minh họa ngoại hình, chưa phải CAD để chế tạo/thi công. Số liệu kỹ thuật là từ phiên bản tài liệu đã lưu, cần kiểm tra lại khi dùng cho quyết định mua/lắp đặt thực tế.