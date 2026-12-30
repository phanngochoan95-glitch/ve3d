# Mô phỏng 3D hệ điện mặt trời

Ứng dụng thiết kế và mô phỏng hệ điện mặt trời trên mái nhà bằng Three.js, chạy trên server tĩnh, không cần build.

- Demo: https://ve3d.onrender.com
- Mở trực tiếp bằng bất kỳ server tĩnh nào, ví dụ: `python -m http.server 8080`

Thư viện thiết bị gồm SolaX HYB/NEO, pin LD160, Sigen NEO tách biến tần/pin/chân đế và LONGi620/650. Có lưu phương án, chỉnh mái/vật cản/khung, hồ sơ thiết bị, ước tính năng lượng và báo cáo.

Nhánh `feat/wired-energy-experience` đã tích hợp bộ vẽ/hồ sơ từ `main` cùng chế độ trình bày dòng năng lượng, mở nhà và thời tiết. Đọc [ghi chú tích hợp V5](ENERGY_MERGE_V5.md) để xem cách chạy, lựa chọn Sigen EC/BAT/đế và giới hạn kiểm chứng; [bàn giao workspace](UPGRADE_HANDOFF.md) giữ mô tả các môđun thiết kế. Đây là bản thiết kế sơ bộ; các thông số và kết quả cần được đối chiếu theo hồ sơ công trình thực tế.
