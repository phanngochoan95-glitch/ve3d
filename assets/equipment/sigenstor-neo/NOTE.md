# Sigen NEO all-in-one — SigenStor Neo · EC + BAT + đế

**Một dòng sản phẩm, một model 3D đại diện.** Giữ một bộ 1 EC + 1 BAT + đế; khác biệt 1/3 pha, công suất và số BAT nằm trong note.

Kích thước model (mm): **800 × 705 × 235**. Cấu hình 1 EC + 1 BAT + đế.

## Thông số và căn cứ

| Nội dung | Giá trị | Vị trí nguồn |
|---|---|---|
| Cấu hình mô hình | 1 Energy Controller + 1 Battery + chân đế; các phần tách thành group trong cùng GLB | Phạm vi anh chốt + UM p18, p26–29 |
| Kích thước từng phần | Rộng 800 mm; EC cao 360 mm; BAT cao 295 mm; đế cao 50 mm | UM p18 |
| Chiều sâu dùng dựng | 235 mm gồm cánh tản nhiệt theo manual; slide giới thiệu ghi 240 mm | UM p18 / slide p3 |
| Cấu hình pin trong tài liệu | Pin 6.0 / 8.0; ghép 1–6 khối trên sàn; chưa khóa dung lượng cho hình đại diện | Slide p3 / UM p26 |
| Lắp đặt | Đứng sàn tối đa 6 BAT; treo tường tối đa 3 BAT theo manual đã cung cấp | UM p26 |
| Nhận diện | Mặt hiển thị tròn, thân trắng, gân hông dọc; có Smart Port trong tài liệu giới thiệu | Slide p3, p5 |

## Cần nhớ để dùng lại

- Bộ NEO trong thư viện là một model; EC, BAT, Base là ba group để tiện hoạt ảnh tách lớp.
- Một khối BAT trong hình chỉ đại diện ngoại hình; không gắn nhãn kWh khi chưa chọn đúng dung lượng.
- Không nhầm SigenStor NEO với SigenStor đời trước hoặc bộ EC + pin datasheet 6/10 kWh khác.
- Chọn chiều sâu 235 mm theo manual; giữ khác biệt 240 mm trong slide.
- Giá góc treo tường cao 200 mm trong hình p18 không phải chiều cao chân đế; đế là 50 mm.

## Gợi ý đưa vào nội dung

- Tách lớp ba phần biến tần – pin – chân đế để giải thích all-in-one.
- Minh họa mở rộng pin theo số mô-đun bằng hoạt ảnh, từ cùng một asset.
- Giải thích hệ gọn và cổng kết nối dựa trên tài liệu đúng dòng NEO.

## Giới hạn của mô hình

- Vị trí phụ kiện, gân hông, chân tăng chỉnh và vòng LED được dựng theo ảnh, không phải CAD.
- Không dựng linh kiện bên trong hoặc khẳng định dung lượng/công suất cho bộ minh họa.
- Chưa dùng model để tính khoảng hở hay thiết kế đấu nối; xem manual đúng cấu hình.

## Tài liệu gốc

- **ANNEX 4 INSTALLATION MANUAL (NEO SP).pdf**, trang PDF 1, 18, 19, 26, 27, 28, 29: Manual 1 pha V01 ngày 22/07/2026: kích thước, chân đế, lắp chồng.
  - Đường dẫn: `C:\Users\hoanpn5.VIETTELGROUP\My Drive\CÔNG VIỆC\02. THIẾT BỊ, ĐỐI TÁC & CO-CQ\Data Sheet thiết bị\SIGENERGY 2026\ANNEX 4 INSTALLATION MANUAL (NEO SP).pdf`
  - SHA-256: `f736fe270bbb935abae7207d40ec94785fa94c7dc65128a6049394f0c3ab06b9`
- **ANNEX 4 INSTALLATION MANUAL (NEO TP).pdf**, trang PDF 18: Đối chiếu hình 3 pha.
  - Đường dẫn: `C:\Users\hoanpn5.VIETTELGROUP\My Drive\CÔNG VIỆC\02. THIẾT BỊ, ĐỐI TÁC & CO-CQ\Data Sheet thiết bị\SIGENERGY 2026\ANNEX 4 INSTALLATION MANUAL (NEO TP).pdf`
  - SHA-256: `b1e8e4fee41e6ae092a430b44cf9cd1a53779e1009ada186887e19effc71a9d3`
- **Sigenergy Sigenstor NEO Main Slide (VN).pdf**, trang PDF 3, 5: Hình sản phẩm, cấu trúc mô-đun, Smart Port.
  - Đường dẫn: `C:\Users\hoanpn5.VIETTELGROUP\My Drive\CÔNG VIỆC\02. THIẾT BỊ, ĐỐI TÁC & CO-CQ\Data Sheet thiết bị\SIGENERGY 2026\Sigenergy Sigenstor NEO Main Slide (VN).pdf`
  - SHA-256: `523273ee77080409c3136502cc3b184d6dcb4dd265e958c7115c501315ae80de`
- **TV - SigenStor NEO FLYER  02072026 (w.o datasheet).pdf**, trang PDF 1, 2: Ảnh bộ SigenStor Neo.
  - Đường dẫn: `C:\Users\hoanpn5.VIETTELGROUP\My Drive\CÔNG VIỆC\02. THIẾT BỊ, ĐỐI TÁC & CO-CQ\Data Sheet thiết bị\SIGENERGY 2026\001 Brochure (VietNam)\TV - SigenStor NEO FLYER  02072026 (w.o datasheet).pdf`
  - SHA-256: `2dfa394de8e73dafc7d1953d771b9126e23dbeb1824193daf6e8a03c902bed1d`

## Quy ước tái sử dụng

GLB dùng mét, trục +Y hướng lên, +Z hướng mặt trước; gốc đặt dưới tâm thiết bị. Ảnh 3D là minh họa ngoại hình, chưa phải CAD để chế tạo/thi công. Số liệu kỹ thuật là từ phiên bản tài liệu đã lưu, cần kiểm tra lại khi dùng cho quyết định mua/lắp đặt thực tế.