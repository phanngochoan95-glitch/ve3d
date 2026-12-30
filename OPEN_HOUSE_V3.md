# Cảnh sáng, mở nhà và tuyến dây gọn — V3

Ngày: 30/12/2026. Nhánh `feat/wired-energy-experience`, worktree riêng `solar-3d-wired-upgrade`.

Anh yêu cầu màu sáng hơn, mở ngôi nhà và thắp sáng thiết bị bên trong; sau đó chỉnh dây PV đi vào tủ DC/AC, ngăn DC sang biến tần, đi theo mép nhà và tránh tấm pin.

## Mở bản mới

[Mẫu 9 tấm LONGi620 + SolaX, nhà mở](http://127.0.0.1:8148/?present=energy&roof=ton&panels=9&kwp=5.58&pvModel=longi-620&equipment=solax-x1-hyb-lv&house=open)

Đây là link mẫu, có tham số áp model tấm vào mẫu. Nếu muốn giữ hồ sơ khác đang mở, dùng đường dẫn gốc và bấm Trình bày hệ điện.

- Nhà mặc định mở; bấm **Đóng nhà** để hạ mái và trở về ngoại thất.
- Bấm **Mở nhà** để nâng mái, mở hai mặt tường phía camera và thấy bên trong. Tường tự đổi theo góc xoay để không che thiết bị.
- Có đèn, TV, tủ lạnh, quạt và máy giặt; sofa, bàn và tủ bếp giúp đọc không gian.
- Màu nền, sàn và ánh sáng được làm sáng hơn. Cảnh đêm dùng xanh nhạt để vẫn thấy thiết bị.
- Khi có nguồn cấp, thiết bị có đèn báo/halo, TV và đèn có phát sáng; quạt quay. **Tạm dừng** dừng cả quạt và mũi tên.
- Thử mất lưới với inverter chỉ hòa lưới: các thiết bị tắt. Thử Hybrid còn pin: các thiết bị được cấp theo nguồn khả dụng.
- Danh sách thiết bị báo trạng thái; nếu chỉ cấp được một phần tải, ví dụ ưu tiên đèn → tủ lạnh → quạt → TV → máy giặt.

## Tuyến dây

```mermaid
flowchart LR
  PV[Pin mặt trời] --> EDGE[Mép mái và góc nhà]
  EDGE --> DC[Ngăn DC của tủ]
  DC --> INV[Biến tần]
  INV --> AC[Ngăn AC của tủ]
  AC --> LOAD[Thiết bị trong nhà]
  GRID[Điện lưới] <--> AC
  BAT[Lưu trữ] <--> INV
```

Tủ minh họa có hai ngăn, ký hiệu DC/AC và màu riêng. Hai đường DC/AC không nối chung. Dây PV chính đi ngoài bao hình tấm pin, men theo diềm trước mái rồi xuống góc nhà; không đi ngang bề mặt pin. Dây vẫn đi theo mép mái khi nâng mái ở chế độ mở nhà. Đây là hình minh họa luồng công suất, không phải bản vẽ đấu nối.

## Phạm vi và giả định

Bên trong là cách bố trí minh họa theo kích thước và góc xoay nhà hiện có, chưa phải mặt bằng nội thất khảo sát. Tải từng nhóm chia theo tỷ lệ minh họa của tổng tải (6/22/8/14/50%); không phải nhãn công suất thực của thiết bị. Chỉ bật một nhóm khi phần nguồn phân bổ đủ cho nhóm đó. Khi thiếu nguồn có thể có phần công suất còn lại chưa đủ bật nhóm kế tiếp; chưa phải bộ điều khiển cắt tải thực tế.

Mô hình thiết bị điện mặt trời tiếp tục dùng thư viện Nắng Kể Chuyện V2. Nội thất dùng 8 GLB Kenney Furniture Kit CC0 từ bộ toolkit sẵn có của anh, giữ license/credits ở `assets/interior/`.

Mở/đóng nhà, ánh sáng và bố trí nội thất không thay dữ liệu thiết kế. Nút Áp dụng tấm pin của V2 vẫn là thao tác có chủ ý thay model và thông số tấm.

## Kiểm chứng

- **26/26 kiểm tra Node đạt**, gồm 10 kiểm tra mô hình công suất/nhãn và 16 kiểm tra asset/hình học/vòng đời/nhà/dây.
- Nạp được cả 8 GLB nội thất bằng GLTFLoader cùng phiên bản Three.js của app.
- Kiểm không vượt công suất cấp trong 505 tổ hợp phân bổ tải; mất nguồn, pin chạm dự phòng, có EPS và cấp thiếu tải.
- Kiểm mở/đóng nhà giữ nguyên state, phục hồi hiển thị gốc; thoát khi đang tải không gắn thêm vật thể muộn.
- Kiểm tuyến PV nằm ngoài bao tấm pin khi nhà xoay 0/45/90/180/270°, cả nhà mở/đóng; PV → ngăn DC → biến tần → ngăn AC liên tục và tách đường.
- Kiểm nền cảnh đêm đủ sáng theo giá trị màu và phục hồi ánh sáng khi thoát.
- JavaScript/import map/diff whitespace và HTTP của các module/asset mới được kiểm.
- **Chưa xác nhận giao diện render mới, cảm nhận màu, điện thoại hoặc PNG mới qua trình duyệt**: CUA vẫn lỗi khởi tạo phiên. Không có screenshot app V3 và không dùng ảnh V1/V2 thay thế.
- Chưa commit, push, merge hoặc deploy. Nhánh thiết kế khác tiếp tục độc lập.

[Bằng chứng V3](../_memory/wired-open-house-2026-12-30-V3/README.md).
