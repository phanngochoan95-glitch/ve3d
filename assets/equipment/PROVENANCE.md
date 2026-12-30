# Nguồn model thiết bị

Sáu GLB, preview.png, NOTE.md và NOTE.html được sao chép từ thư viện người dùng:
`My Drive/NẮNG KỂ CHUYỆN/04_Cong-cu-3D/thu-vien-thiet-bi/models/`, ngày 30/12/2026, theo yêu cầu trực tiếp lấy SolaX, Sigen và tấm pin để bổ sung vào bản trình bày.

V4 bổ sung `solax-ld160` theo yêu cầu tiếp theo: GLB 2.392.556 byte, SHA-256 `a156282690f26f33a4e2a53125c7270501deab634b5da7701ded9ffda53820b1`, bao 356 × 953 × 289 mm. Bốn file được giữ nguyên byte từ thư viện. Pin đặt cạnh SolaX trong sơ đồ chức năng; IP40 trong NOTE vẫn là yêu cầu dùng trong nhà, chưa phải phương án vị trí lắp đặt thực tế.

Mỗi dòng sản phẩm đúng một asset. GLB giữ nguyên byte và SHA-256; xem `catalog.json`. Danh mục giữ nguồn PDF, trang, ghi chú và hash; đã bỏ đường dẫn tài khoản Windows khỏi JSON phục vụ giao diện. Hai NOTE giữ nguyên nội dung thư viện.

Nguồn là mô hình ngoại hình dựng lại từ PDF/datasheet/manual, không phải CAD chính hãng. Chỉ mẫu SolaX X1 trong thư viện được ghi nhận đã duyệt ngoại hình; các mẫu còn lại có kiểm hình học và bản xem trước để duyệt. Không suy rộng thành chứng nhận lắp đặt, tương thích hoặc công suất.

GLTFLoader và BufferGeometryUtils là Three.js 0.160.1 từ gói chính thức:
- https://unpkg.com/three@0.160.1/examples/jsm/loaders/GLTFLoader.js
- https://unpkg.com/three@0.160.1/examples/jsm/utils/BufferGeometryUtils.js

Giấy phép của thư viện Three.js nằm tại `../../vendor/three/LICENSE` tính từ gốc app. Các asset không kèm nhạc hoặc audio.
