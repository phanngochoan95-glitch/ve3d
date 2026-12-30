# Model thiết bị từ Nắng Kể Chuyện — V2

Ngày tích hợp: 30/12/2026. Nhánh `feat/wired-energy-experience`, worktree `solar-3d-wired-upgrade`.

Anh xác nhận cấu trúc trình bày đã ổn và yêu cầu lấy file SolaX, Sigen và tấm pin từ app Nắng Kể Chuyện để dùng đúng model. Thay đổi tiếp tục trên nhánh riêng đã chọn; không ghép vào workspace thiết kế của phiên khác.

## Xem bản mới

- [SolaX X1 + LONGi 620 W, 9 tấm](http://127.0.0.1:8148/?present=energy&roof=ton&panels=9&kwp=5.58&pvModel=longi-620&equipment=solax-x1-hyb-lv)
- [SolaX X3 NEO + LONGi 650 W, 9 tấm](http://127.0.0.1:8148/?present=energy&roof=ton&panels=9&kwp=5.85&pvModel=longi-650&equipment=solax-x3-neo-lv)
- [SigenStor NEO + LONGi 620 W, 9 tấm](http://127.0.0.1:8148/?present=energy&roof=ton&panels=9&kwp=5.58&pvModel=longi-620&equipment=sigenstor-neo)

Các link này là cấu hình mẫu: có `panels` và `pvModel`, nên áp dụng đúng model tấm pin vào mẫu khi mở. Không dùng link mẫu để giữ một hồ sơ khác đang mở. Muốn dùng thiết kế hiện có, mở đường dẫn gốc `http://127.0.0.1:8148/`, rồi chọn **Trình bày hệ điện**.

Ở thẻ **Vận hành**, mở **Model 3D**:
1. Chọn inverter hoặc bộ tích hợp. Chỉ thay ngoại hình; công suất tình huống vẫn đặt riêng trong **Giả định**.
2. Chọn LONGi 620 hoặc 650 W, bấm **Áp dụng tấm pin vào thiết kế** để cập nhật tên, Wp, kích thước, Voc và Vmp. Có thể Hoàn tác khi về thiết kế.
3. Chọn nhãn thiết bị để xem ảnh model, kích thước và ghi chú nguồn.
4. Sau khi tải model xong, dùng nút lưu ảnh như trước.

Nếu tab còn mã cũ, tải lại trang. Chạy `Mo-TrinhBay3D.cmd` nếu server cổng 8148 đã dừng.

## File và model được dùng

Nguồn đọc: `My Drive/NẮNG KỂ CHUYỆN/04_Cong-cu-3D/thu-vien-thiet-bi`.
Dùng đúng năm GLB chính thức của thư viện, sao chép nguyên byte, kèm ảnh xem trước, NOTE.md và NOTE.html. Không sửa thư viện nguồn.

| Asset | Nhận diện | Kích thước asset (mm) |
| --- | --- | --- |
| solax-x1-hyb-lv | SolaX X1-HYB-LV, một dòng 1 pha | 397 × 490 × 201 |
| solax-x3-neo-lv | SolaX X3-NEO-LV, một dòng 3 pha | 520 × 743 × 276 theo bao ngoài manual |
| sigenstor-neo | Một EC + một BAT + chân đế | 800 × 705 × 235 |
| longi-620 | Hi-MO 7, LR8-66HGD-620M | 2382 × 1134 × 30 |
| longi-650 | Hi-MO X10, LR8-66HVD-650M | 2382 × 1134 × 30 |

Hai tấm pin:
- 620M: Voc 48,78 V; Vmp 40,91 V.
- 650M: Voc 49,72 V; Vmp 40,98 V.

Thông số lấy từ phiếu model trong thư viện đã được anh chỉ định. Không thay nhãn tấm LR7 cũ bằng hình LR8 một cách im lặng: chỉ dùng GLB trên mái khi mã, hãng, Wp và kích thước khớp. Với mã chưa có asset, giữ hình hiện tại và báo rõ.

Khi chọn Sigen, EC, BAT và đế ở chung một cụm; ẩn khối inverter/lưu trữ minh họa cũ. Khi chọn SolaX, lưu trữ cạnh máy vẫn là hình minh họa chung, chưa có model lưu trữ riêng và chưa xác nhận tương thích. Không ghép pin Sigen vào SolaX.

## Giữ các giới hạn của thư viện nguồn

- GLB là bản dựng ngoại hình từ tài liệu hãng, không phải CAD hãng. Chi tiết nhỏ có ước lượng.
- Mỗi dòng inverter là một ngoại hình đại diện, không khẳng định công suất/phiên bản cụ thể chỉ từ hình.
- Sigen chưa gán dung lượng kWh; giữ cả ba group trong một GLB.
- SolaX X3: datasheet 520 × 705 × 258 mm khác cách ghi bao ngoài manual. Không xóa khác biệt đó.
- Inverter được phóng lớn trong cảnh trình bày để đọc chi tiết; tấm pin trên mái giữ bố trí của thiết kế. Không dùng cảnh này đo khoảng hở lắp đặt.
- Dòng năng lượng vẫn là mô phỏng kW tức thời theo giả định V1, chưa phải mô hình điện theo model inverter cụ thể.

## Kỹ thuật tích hợp

`energy-equipment.js` giữ danh mục, thông số tấm, tải GLB và cache. GLTFLoader cùng BufferGeometryUtils vendored đúng Three.js 0.160.1 và giữ LICENSE MIT.

Thiết bị chỉ tải khi mở trình bày. Tấm trên mái dùng instancing theo vật liệu, giữ ma trận vị trí và hướng từ thiết kế; hỗ trợ dọc/ngang. Chuyển nhanh model chỉ nhận lựa chọn cuối; đóng khi đang tải không gắn lại vật thể muộn. Tài nguyên GLB dùng chung được giữ trong cache; hình học riêng và instance được giải phóng khi thoát.

`index.html` dùng lại hàm áp dụng panel cho cả form cũ và thư viện. Form cũ giữ validation, xác nhận khi đổi kích thước, lịch sử và autosave. Việc chọn tấm và bấm áp dụng là thay đổi thiết kế có chủ ý; các thanh tải/SOC/tình huống vẫn chỉ là giả định trình bày.

## Kiểm chứng và phần chưa chốt

- **18/18 kiểm tra Node đạt**: 8 kiểm tra thư viện/hình học/vòng đời + 10 kiểm tra công suất và bố trí nhãn.
- 5/5 GLB khớp SHA-256 thư viện nguồn; nạp bằng GLTFLoader r160 và kiểm bao ngoài sai số dưới 0,1 mm.
- Kiểm tra giữ đúng ma trận tâm và pháp tuyến tấm dọc/ngang, không gắn asset sai mã, Sigen một cụm, chuyển nhanh và thoát khi đang tải.
- HTTP kiểm tra module, GLB, ảnh và note; import map/JavaScript inline/module syntax và diff whitespace đạt.
- Các test Node kiểm geometry và header ảnh PNG; **không render pixel texture**.
- **Chưa nghiệm thu UI sau khi đổi model, xuất PNG mới hoặc điện thoại**: công cụ CUA lỗi khởi tạo phiên dù đã reset/kết nối lại. Không tái sử dụng kết quả 22/22 UI của V1 để tuyên bố UI V2 đã đạt.
- Cài thư viện kiểm DOM phụ ngoài repo bị lỗi mạng, không dùng làm kết quả kiểm chứng; app không có dependency npm mới từ thử nghiệm đó.
- Chưa commit, push, merge hoặc deploy.

[Bằng chứng V2](../_memory/wired-energy-models-2026-12-30-V2/README.md).
