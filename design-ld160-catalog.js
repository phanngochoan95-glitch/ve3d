// Imported LD160 from the user-owned NKC library; see assets/nang-ke-chuyen/ld160-manifest.json.
export const LD160_CATALOG = [
  {
    "id": "solax-ld160",
    "brand": "SolaX",
    "title": "SolaX LD160",
    "subtitle": "TSYS-LD160 · TB-LD160",
    "dimensions_mm": [
      356,
      953,
      289
    ],
    "dimension_label": "Rộng × cao × sâu danh định",
    "power_label": "16 kWh danh định · 15,2 kWh DC sử dụng",
    "facts": [
      {
        "label": "Đúng model",
        "value": "Hệ TSYS-LD160; battery pack TB-LD160; LFP",
        "source": "DS p2 / UM PDF p17"
      },
      {
        "label": "Kích thước / khối lượng",
        "value": "356 × 953 × 289 mm; 118,5 ± 1 kg",
        "source": "DS p2 / UM PDF p17, bảng 2-2"
      },
      {
        "label": "Năng lượng",
        "value": "16 kWh danh định; 15,2 kWh DC sử dụng tại 95% DOD",
        "source": "DS p2, chú thích 1: 0,5C; 25°C"
      },
      {
        "label": "Điện áp",
        "value": "51,2 Vdc danh định; dải làm việc 42,4–57,6 Vdc",
        "source": "DS p2"
      },
      {
        "label": "Dòng và công suất",
        "value": "Sạc/xả tối đa 155 A / 220 A; công suất đỉnh 15,8 kW trong 10 s",
        "source": "DS p2, phụ thuộc SOC / nhiệt độ / số khối"
      },
      {
        "label": "Môi trường",
        "value": "IP40; dùng trong nhà, đặt sàn; sạc 0…55°C, xả −20…55°C",
        "source": "DS p2"
      },
      {
        "label": "Mở rộng / giao tiếp",
        "value": "Tối đa 16 khối song song; CAN2.0 / RS485; màn LCD",
        "source": "DS p1–2"
      },
      {
        "label": "Nhận diện cổng",
        "value": "BAT+, BAT−, LAN, BMS, COM1/COM2, DIP, nút POWER và điểm PE ở cụm trên",
        "source": "UM PDF p18–19, hình 2-3 / bảng 2-3"
      },
      {
        "label": "Chu kỳ theo điều kiện thử",
        "value": ">8.000 chu kỳ tại 95% DOD; 25±2°C; 0,5C/0,5C; 70% EOL",
        "source": "DS p2, chú thích 3"
      }
    ],
    "remember": [
      "LD160 trong bộ này là tủ pin 16 kWh có bánh xe, IP40 dùng trong nhà. Không nhầm LD16/LD16-S IP65 hay LD143 14,3 kWh.",
      "Datasheet trang 2 có watermark Preliminary; số liệu ghi theo V1.0 đang có, cần đối chiếu bản phát hành / nhãn thiết bị khi dùng cho lựa chọn kỹ thuật.",
      "16 kWh là năng lượng danh định; 15,2 kWh là DC sử dụng ở điều kiện thử, không phải năng lượng AC bảo đảm tới tải.",
      "Dòng 155/220 A lần lượt là sạc/xả tối đa, có điều kiện theo SOC, nhiệt độ và số pin ghép. Không đồng nhất với công suất hệ inverter.",
      "Có bánh xe để di chuyển nhưng thiết bị nặng khoảng 118,5 kg; lắp đặt phải theo manual đúng model.",
      "Khả năng ghép song song không tự chứng minh tương thích mọi inverter. Cần kiểm tra danh sách pin/BMS/firmware và giới hạn dòng.",
      "Tuyên bố chu kỳ và thời hạn bảo hành trong datasheet có điều kiện riêng; không quy đổi trực tiếp thành tuổi thọ thực tế."
    ],
    "limits": [
      "Một mô hình ngoại hình dựng lại từ PDF; vỏ, bánh xe, nắp, đầu nối và bán kính bo được ước lượng theo hình.",
      "Bao dựng danh định 356 × 953 × 289 mm; hình dạng chi tiết và phần nhô phụ kiện chưa có CAD hoặc kích thước riêng để kiểm chứng.",
      "LCD dùng ảnh trạng thái tĩnh từ datasheet, không chứa số đo thực; không dựng cell bên trong hay mô phỏng hiệu năng.",
      "Mô hình không thay thế bản vẽ lắp đặt, hướng dẫn nâng hạ hoặc thiết kế đấu nối."
    ],
    "sources": [
      {
        "document_id": "doc-068-ds-ld143-ld160",
        "name": "DS_LD143-LD160.pdf",
        "pages": [
          1,
          2
        ],
        "purpose": "Datasheet TSYS-LD160 V1.0 / 650.00121.00; bảng trang 2 có dấu Preliminary",
        "sha256": "fabe782e6a17da5f77c70d6694b2031232579f7dd14683bcd9a885fad36b855c",
        "relative": "Solax full\\0.Battery LV\\DS_LD143-LD160.pdf"
      },
      {
        "document_id": "doc-073-mn-ld160",
        "name": "MN_LD160.pdf",
        "pages": [
          1,
          16,
          17,
          18,
          19
        ],
        "purpose": "Manual V0.0: ngoại hình, kích thước, cổng kết nối, bánh xe",
        "sha256": "7af654b6bfa15b372025485d10d8837cde175d23016a1414ce8b25851503a3d3",
        "relative": "Solax full\\0.Battery LV\\MN_LD160.pdf"
      }
    ],
    "sha256_glb": "a156282690f26f33a4e2a53125c7270501deab634b5da7701ded9ffda53820b1",
    "validation": {
      "id": "solax-ld160",
      "bytes": 2392556,
      "dimensions_mm": [
        356.00000619888306,
        953.0000006556511,
        289.00000028312206
      ],
      "meshes": 85,
      "expected_dimensions_mm": [
        356,
        953,
        289
      ],
      "max_envelope_difference_mm": 6.198883056640625e-06,
      "envelope_check": "PASS"
    },
    "kind": "battery",
    "model": "TSYS-LD160 / TB-LD160",
    "nominalCapacityKwh": 16,
    "usableDcKwh": 15.2,
    "floorStanding": true,
    "capacityNote": "16 kWh danh định; tỷ lệ pin dùng được trong Năng lượng / kinh tế áp dụng riêng. 15,2 kWh DC theo điều kiện 95% DOD, không phải điện AC đảm bảo."
  }
];
