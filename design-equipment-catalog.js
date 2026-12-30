// Imported from the user-owned Nắng Kể Chuyện library. See assets/nang-ke-chuyen/manifest.json.
export const EQUIPMENT_CATALOG = [
  {
    "id": "solax-x1-hyb-lv",
    "brand": "SolaX",
    "title": "SolaX 1 pha",
    "subtitle": "X1-HYB-LV",
    "dimensions_mm": [
      397,
      490,
      201
    ],
    "dimension_label": "Rộng × cao tổng × sâu",
    "power_label": "Dải 3–6 kW",
    "facts": [
      {
        "label": "Một pha, pin áp thấp",
        "value": "Dải 3.0 / 3.7 / 4.0 / 5.0 / 6.0 kW",
        "source": "DS p1–2"
      },
      {
        "label": "Kích thước",
        "value": "397 × 490 × 201 mm; vỏ cao 457 mm",
        "source": "UM PDF p39 / hình 7-3"
      },
      {
        "label": "Đầu vào PV",
        "value": "Tối đa 550 V; 2 MPPT; 16 A / 16 A",
        "source": "DS p2"
      },
      {
        "label": "Pin lưu trữ",
        "value": "40–60 V; dòng tối đa khác theo công suất",
        "source": "DS p2"
      },
      {
        "label": "EPS / bảo vệ",
        "value": "Chuyển mạch <4 ms; IP65",
        "source": "DS p2"
      },
      {
        "label": "Giao tiếp",
        "value": "RS485, CAN, USB, DI/DO theo bản LV",
        "source": "DS p2"
      }
    ],
    "remember": [
      "Giữ đúng tên X1-HYB-LV; tài liệu bản EU riêng có thể khác khối lượng/giao tiếp.",
      "Thư viện chính chỉ dùng một bản không quạt kế thừa mẫu đã duyệt; quạt của bản 5/6 kW được ghi trong note.",
      "490 mm là chiều cao có đầu nối; riêng thân vỏ 457 mm.",
      "Khả năng cấp tải khi mất lưới phải xét cổng EPS và cấu hình thực tế."
    ],
    "limits": [
      "Mô hình dựng lại từ PDF, không phải CAD hãng.",
      "Bo góc, lá tản nhiệt và chi tiết nhỏ ước lượng theo ảnh; không dùng đo khoan/đấu dây.",
      "Màn hình là hình minh họa từ ảnh hãng, không phải số liệu vận hành thực."
    ],
    "sources": [
      {
        "document_id": "doc-078-ds-x1-hyb-lv",
        "name": "DS_X1-HYB-LV.pdf",
        "pages": [
          1,
          2
        ],
        "purpose": "Ảnh mặt máy, thông số datasheet V2.0",
        "sha256": "d97a9d4b5db2bf860f76da98e27c2e8bff74242df12d0381b354bd8c9a04b5d3",
        "relative": "Solax full\\01.X1-HYB-LV(-EU) Series\\DS_X1-HYB-LV.pdf"
      },
      {
        "document_id": "doc-082-um-x1-hyb-lv",
        "name": "UM_X1-HYB-LV.pdf",
        "pages": [
          12,
          39,
          43,
          44
        ],
        "purpose": "Ngoại hình, kích thước và cụm cổng",
        "sha256": "fdd2a6a54caf90b7401243a5d94fd6efbc8ee8dfa58a6bc3e23bd0511dd06b30",
        "relative": "Solax full\\01.X1-HYB-LV(-EU) Series\\UM_X1-HYB-LV.pdf"
      }
    ],
    "sha256_glb": "abb9589edfefe5f0f0ac691be38d1b5f2f09cd21b6b792806e58e1daa4831ffd",
    "validation": {
      "id": "solax-x1-hyb-lv",
      "bytes": 5176588,
      "dimensions_mm": [
        397.0000147819519,
        490.00000565983356,
        201.00000018847408
      ],
      "meshes": 137,
      "expected_dimensions_mm": [
        397,
        490,
        201
      ],
      "max_envelope_difference_mm": 1.4781951904296875e-05,
      "envelope_check": "PASS"
    },
    "kind": "inverter",
    "model": "X1-HYB-LV"
  },
  {
    "id": "solax-x3-neo-lv",
    "brand": "SolaX",
    "title": "SolaX 3 pha NEO",
    "subtitle": "X3-NEO-LV",
    "dimensions_mm": [
      520,
      743,
      276
    ],
    "dimension_label": "Bao ngoài theo hình 7-3",
    "power_label": "Dải 5–20 kW",
    "facts": [
      {
        "label": "Ba pha, pin áp thấp",
        "value": "5 / 8 / 10 / 12 / 15 / 20 kW",
        "source": "DS p1–2"
      },
      {
        "label": "Kích thước trong datasheet",
        "value": "520 × 705 × 258 mm",
        "source": "DS p2"
      },
      {
        "label": "Bản vẽ lắp đặt",
        "value": "Thân 491 × 705 mm; bao ngoài 520 × 743 × 276 mm",
        "source": "UM PDF p48 / hình 7-3"
      },
      {
        "label": "Đầu vào PV",
        "value": "Tối đa 1.000 V; dải làm việc 160–950 V; 2 MPPT",
        "source": "DS p2"
      },
      {
        "label": "Khác biệt theo công suất",
        "value": "MPPT 18/18, 36/18 hoặc 36/36 A; không dùng một trị số cho mọi bản",
        "source": "DS p2"
      },
      {
        "label": "Pin / EPS",
        "value": "40–60 V; chuyển mạch <3 ms; EPS đỉnh 2 lần trong 10 s",
        "source": "DS p2"
      },
      {
        "label": "Môi trường",
        "value": "IP65; −25…60°C, giảm công suất trên 45°C",
        "source": "DS p2"
      }
    ],
    "remember": [
      "Có chênh cách ghi kích thước giữa datasheet và bản vẽ. Asset bám hình 7-3 cho bao ngoài; giữ cả hai số trong note.",
      "Chỉ một ngoại hình đại diện, cụm cổng/quạt theo hình manual; không sinh 6 model theo công suất.",
      "Dòng đầu vào PV, số string/MPPT và dòng pin thay đổi theo phiên bản.",
      "Các tính năng có dấu * trong datasheet là tính năng cần cập nhật; không mô tả là đã có ở mọi firmware."
    ],
    "limits": [
      "Bao ngoài theo manual khác trị số H/D tổng quát trong datasheet; chưa có CAD để xác nhận dung sai.",
      "Hình dạng đầu nối, tản nhiệt, quạt và bán kính bo là bản dựng minh họa.",
      "Không dùng model để thiết kế bảo vệ hoặc xác nhận khả năng lệch pha."
    ],
    "sources": [
      {
        "document_id": "doc-092-ds-x3-neo-lv",
        "name": "DS_X3_NEO_LV.pdf",
        "pages": [
          1,
          2
        ],
        "purpose": "Datasheet V1.7, ảnh thiết bị và thông số",
        "sha256": "2f236cfa1b76fd312b58e018e78787bdb984d65ecffa4c7d62a6965799ef4d88",
        "relative": "Solax full\\04.X3-NEO-LV Series\\DS_X3_NEO_LV.pdf"
      },
      {
        "document_id": "doc-095-um-x3-neo-lv",
        "name": "UM_X3_NEO_LV.pdf",
        "pages": [
          48,
          52,
          53,
          129
        ],
        "purpose": "Manual V2.0: kích thước, cổng và thông số",
        "sha256": "06684c9e988007e782c0a495a1eb6da2d03bb882057ddde668a0e18ee27f0c1b",
        "relative": "Solax full\\04.X3-NEO-LV Series\\UM_X3_NEO_LV.pdf"
      }
    ],
    "sha256_glb": "1a69017c4721daeeda99defba69ceb98765d67a13fa293ebe4b074e425c3c7fd",
    "validation": {
      "id": "solax-x3-neo-lv",
      "bytes": 4207032,
      "dimensions_mm": [
        519.9999980255961,
        743.0000003374182,
        276.0000001971144
      ],
      "meshes": 180,
      "expected_dimensions_mm": [
        520,
        743,
        276
      ],
      "max_envelope_difference_mm": 1.9744038581848145e-06,
      "envelope_check": "PASS"
    },
    "kind": "inverter",
    "model": "X3-NEO-LV"
  },
  {
    "id": "sigenstor-neo",
    "brand": "Sigenergy",
    "title": "Sigen NEO all-in-one",
    "subtitle": "SigenStor Neo · EC + BAT + đế",
    "dimensions_mm": [
      800,
      705,
      235
    ],
    "dimension_label": "Cấu hình 1 EC + 1 BAT + đế",
    "power_label": "Một cấu hình ngoại hình",
    "facts": [
      {
        "label": "Cấu hình mô hình",
        "value": "1 Energy Controller + 1 Battery + chân đế; các phần tách thành group trong cùng GLB",
        "source": "Phạm vi anh chốt + UM p18, p26–29"
      },
      {
        "label": "Kích thước từng phần",
        "value": "Rộng 800 mm; EC cao 360 mm; BAT cao 295 mm; đế cao 50 mm",
        "source": "UM p18"
      },
      {
        "label": "Chiều sâu dùng dựng",
        "value": "235 mm gồm cánh tản nhiệt theo manual; slide giới thiệu ghi 240 mm",
        "source": "UM p18 / slide p3"
      },
      {
        "label": "Cấu hình pin trong tài liệu",
        "value": "Pin 6.0 / 8.0; ghép 1–6 khối trên sàn; chưa khóa dung lượng cho hình đại diện",
        "source": "Slide p3 / UM p26"
      },
      {
        "label": "Lắp đặt",
        "value": "Đứng sàn tối đa 6 BAT; treo tường tối đa 3 BAT theo manual đã cung cấp",
        "source": "UM p26"
      },
      {
        "label": "Nhận diện",
        "value": "Mặt hiển thị tròn, thân trắng, gân hông dọc; có Smart Port trong tài liệu giới thiệu",
        "source": "Slide p3, p5"
      }
    ],
    "remember": [
      "Bộ NEO trong thư viện là một model; EC, BAT, Base là ba group để tiện hoạt ảnh tách lớp.",
      "Một khối BAT trong hình chỉ đại diện ngoại hình; không gắn nhãn kWh khi chưa chọn đúng dung lượng.",
      "Không nhầm SigenStor NEO với SigenStor đời trước hoặc bộ EC + pin datasheet 6/10 kWh khác.",
      "Chọn chiều sâu 235 mm theo manual; giữ khác biệt 240 mm trong slide.",
      "Giá góc treo tường cao 200 mm trong hình p18 không phải chiều cao chân đế; đế là 50 mm."
    ],
    "limits": [
      "Vị trí phụ kiện, gân hông, chân tăng chỉnh và vòng LED được dựng theo ảnh, không phải CAD.",
      "Không dựng linh kiện bên trong hoặc khẳng định dung lượng/công suất cho bộ minh họa.",
      "Chưa dùng model để tính khoảng hở hay thiết kế đấu nối; xem manual đúng cấu hình."
    ],
    "sources": [
      {
        "document_id": "doc-063-annex-4-installation-manual-neo-sp",
        "name": "ANNEX 4 INSTALLATION MANUAL (NEO SP).pdf",
        "pages": [
          1,
          18,
          19,
          26,
          27,
          28,
          29
        ],
        "purpose": "Manual 1 pha V01 ngày 22/07/2026: kích thước, chân đế, lắp chồng",
        "sha256": "f736fe270bbb935abae7207d40ec94785fa94c7dc65128a6049394f0c3ab06b9",
        "relative": "SIGENERGY 2026\\ANNEX 4 INSTALLATION MANUAL (NEO SP).pdf"
      },
      {
        "document_id": "doc-064-annex-4-installation-manual-neo-tp",
        "name": "ANNEX 4 INSTALLATION MANUAL (NEO TP).pdf",
        "pages": [
          18
        ],
        "purpose": "Đối chiếu hình 3 pha",
        "sha256": "b1e8e4fee41e6ae092a430b44cf9cd1a53779e1009ada186887e19effc71a9d3",
        "relative": "SIGENERGY 2026\\ANNEX 4 INSTALLATION MANUAL (NEO TP).pdf"
      },
      {
        "document_id": "doc-066-sigenergy-sigenstor-neo-main-slide-vn",
        "name": "Sigenergy Sigenstor NEO Main Slide (VN).pdf",
        "pages": [
          3,
          5
        ],
        "purpose": "Hình sản phẩm, cấu trúc mô-đun, Smart Port",
        "sha256": "523273ee77080409c3136502cc3b184d6dcb4dd265e958c7115c501315ae80de",
        "relative": "SIGENERGY 2026\\Sigenergy Sigenstor NEO Main Slide (VN).pdf"
      },
      {
        "document_id": "doc-035-tv-sigenstor-neo-flyer-02072026-w-o-datasheet",
        "name": "TV - SigenStor NEO FLYER  02072026 (w.o datasheet).pdf",
        "pages": [
          1,
          2
        ],
        "purpose": "Ảnh bộ SigenStor Neo",
        "sha256": "2dfa394de8e73dafc7d1953d771b9126e23dbeb1824193daf6e8a03c902bed1d",
        "relative": "SIGENERGY 2026\\001 Brochure (VietNam)\\TV - SigenStor NEO FLYER  02072026 (w.o datasheet).pdf"
      }
    ],
    "sha256_glb": "8deff52769e813acdb5295ae89af2e5f0526f6bb0a5f01d4e76be4a59c3a6208",
    "validation": {
      "id": "sigenstor-neo",
      "bytes": 6430992,
      "dimensions_mm": [
        800.000011920929,
        705.0000069588424,
        235.0000001400709
      ],
      "meshes": 146,
      "expected_dimensions_mm": [
        800,
        705,
        235
      ],
      "max_envelope_difference_mm": 1.1920928955078125e-05,
      "envelope_check": "PASS"
    },
    "kind": "all-in-one",
    "model": "SigenStor Neo · EC + BAT + đế"
  },
  {
    "id": "longi-620",
    "brand": "LONGi",
    "title": "LONGi 620 W",
    "subtitle": "Hi-MO 7 · LR8-66HGD-620M",
    "dimensions_mm": [
      1134,
      2382,
      30
    ],
    "dimension_label": "Rộng × dài × dày khung",
    "power_label": "620 Wp · Hi-MO 7",
    "facts": [
      {
        "label": "Model đại diện",
        "value": "LR8-66HGD-620M, Hi-MO 7, HPDC",
        "source": "DS p1–2"
      },
      {
        "label": "Kích thước / khối lượng",
        "value": "2382 × 1134 × 30 mm; 33,5 kg",
        "source": "DS p2"
      },
      {
        "label": "Cell / kính",
        "value": "132 half-cell (6 × 22); kính kép 2,0 + 2,0 mm",
        "source": "DS p2"
      },
      {
        "label": "Điện STC – 620 W",
        "value": "Voc 48,78 V; Isc 16,05 A; Vmp 40,91 V; Imp 15,16 A",
        "source": "DS p2, cột 620M"
      },
      {
        "label": "Hiệu suất model",
        "value": "23,0% ở STC; không dùng 23,1% của bản 625 W",
        "source": "DS p2"
      },
      {
        "label": "Hệ số nhiệt",
        "value": "Pmax −0,280%/°C; Voc −0,230%/°C; Isc +0,045%/°C",
        "source": "DS p2"
      },
      {
        "label": "Hộp nối / điện áp hệ thống",
        "value": "IP68; ba diode; tối đa DC 1500 V",
        "source": "DS p2"
      }
    ],
    "remember": [
      "Đây là tấm 620 W đúng file trong kho: LR8-66HGD, không đổi tên thành Hi-MO X10.",
      "Ghi rõ 620 Wp là công suất STC; sản lượng thực tế phụ thuộc điều kiện.",
      "Hai mặt kính khác khái niệm tỷ lệ tăng sản lượng mặt sau.",
      "STC và NOCT là hai điều kiện khác nhau; không trộn các cột.",
      "Bảng rear gain trong datasheet lấy bản 610 W làm tham chiếu, không phải số đo của tấm 620 W."
    ],
    "limits": [
      "Khung/cell bố trí theo bản vẽ; đường dẫn dây, đầu MC4 và vi hình cell được giản lược.",
      "Model dùng kích thước khung; dây được minh họa trong mặt sau, không đại diện độ dài cắt cáp.",
      "Không gán kết quả phát điện thực tế hoặc chứng nhận thiết kế cơ khí từ model 3D."
    ],
    "sources": [
      {
        "document_id": "doc-020-longi-620wp-hdg-2-mat-kinh",
        "name": "Longi 620Wp HDG 2 mặt kính.pdf",
        "pages": [
          1,
          2
        ],
        "purpose": "Datasheet LR8-66HGD 595–625M, bản 20240705V03",
        "sha256": "ce058a71e25d68375fe6a8097ecd1b34e18fbb4ed0a7d8ff7ba826235c16f1d5",
        "relative": "Longi 620 và 650\\Longi 620Wp HDG 2 mặt kính.pdf"
      },
      {
        "document_id": "doc-016-2-installation-manual-for-longi-solar-pv-modules-dgbg-only-v3-1-202511",
        "name": "2.Installation Manual for LONGi Solar PV Modules（DGBG Only）V3.1 202511.pdf",
        "pages": [],
        "purpose": "Manual chung: chỉ dùng sau khi đối chiếu bảng áp dụng model",
        "sha256": "42912ee8ebead11075635d77a1d4546794dd9b83ac71d634932630c65e93d48d",
        "relative": "Longi 620 và 650\\2.Installation Manual for LONGi Solar PV Modules（DGBG Only）V3.1 202511.pdf"
      }
    ],
    "sha256_glb": "304f776b3ac60365156f5aee6a14f5226e746776fa7b092bf61906abb1b9b5b0",
    "validation": {
      "id": "longi-620",
      "bytes": 985016,
      "dimensions_mm": [
        1134.0000001043081,
        2382.000000104308,
        29.99999966219766
      ],
      "meshes": 22,
      "expected_dimensions_mm": [
        1134,
        2382,
        30
      ],
      "max_envelope_difference_mm": 3.378023407663022e-07,
      "envelope_check": "PASS"
    },
    "kind": "panel",
    "model": "LR8-66HGD-620M",
    "panelSpec": {
      "brand": "LONGi",
      "model": "LR8-66HGD-620M",
      "watt_wp": 620,
      "voc_v": 48.78,
      "vmp_v": 40.91,
      "length_mm": 2382,
      "width_mm": 1134,
      "bifacial": true
    }
  },
  {
    "id": "longi-650",
    "brand": "LONGi",
    "title": "LONGi 650 W",
    "subtitle": "Hi-MO X10 · LR8-66HVD-650M",
    "dimensions_mm": [
      1134,
      2382,
      30
    ],
    "dimension_label": "Rộng × dài × dày khung",
    "power_label": "650 Wp · Hi-MO X10",
    "facts": [
      {
        "label": "Model đại diện",
        "value": "LR8-66HVD-650M, Hi-MO X10 Scientist, HPBC 2.0",
        "source": "DS p1–2"
      },
      {
        "label": "Kích thước / khối lượng",
        "value": "2382 × 1134 × 30 mm; 32,5 kg",
        "source": "DS p2"
      },
      {
        "label": "Cell / kính",
        "value": "132 half-cell (6 × 22); kính kép 2,0 + 2,0 mm",
        "source": "DS p2"
      },
      {
        "label": "Điện STC – 650 W",
        "value": "Voc 49,72 V; Isc 16,54 A; Vmp 40,98 V; Imp 15,86 A",
        "source": "DS p2, cột 650M"
      },
      {
        "label": "Hiệu suất model",
        "value": "24,06%; 24,80% là mức tối đa của dải, không phải 650M",
        "source": "DS p2"
      },
      {
        "label": "Hệ số nhiệt",
        "value": "Pmax −0,260%/°C; Voc −0,200%/°C; Isc +0,050%/°C",
        "source": "DS p2"
      },
      {
        "label": "Phân biệt công suất",
        "value": "Cao hơn mẫu 620M trong thư viện 30 W ở STC; không suy thành chênh sản lượng cố định",
        "source": "Hai datasheet p2"
      }
    ],
    "remember": [
      "Datasheet là bản ảnh; các giá trị cốt lõi đã đọc lại trực tiếp tại trang 2, không lấy nguyên OCR lỗi.",
      "Mặt trước HPBC không vẽ busbar bạc như cell thông thường; giữ khác biệt nhận diện với Hi-MO 7.",
      "Không lấy hiệu suất tối đa 24,80% cho mẫu 650M; cột 650M là 24,06%.",
      "Bảng rear gain tham chiếu bản 645 W; không gọi là thông số riêng 650M.",
      "Tuyên bố chống bóng che trong brochure có điều kiện thử nghiệm; không diễn đạt thành miễn ảnh hưởng bóng che."
    ],
    "limits": [
      "Khung, bố trí 6 × 22 và diện mạo bám tài liệu; vi cấu trúc cell, dây và đầu nối được giản lược.",
      "Dữ liệu trong note là số liệu hãng, không phải kết quả đo độc lập.",
      "Không dùng model để suy ra công suất lắp mái hoặc sản lượng nếu chưa có thiết kế/điều kiện."
    ],
    "sources": [
      {
        "document_id": "doc-021-longi-himo-x10-lr8-66hvd-650m-30-30-15frame-scientist-bgv03-20260509-en",
        "name": "Longi Himo X10 LR8-66HVD 650M （30-30&15Frame）- Scientist - BGV03 20260509- EN.pdf",
        "pages": [
          1,
          2
        ],
        "purpose": "Datasheet LR8-66HVD 640–670M Scientist, BGV03 20260509; OCR đối chiếu trang ảnh",
        "sha256": "dceed34778555fd8b841b3563b0099a6ef897ea9aac3a0568d4bfa045f1f60b9",
        "relative": "Longi 620 và 650\\Longi Himo X10 LR8-66HVD 650M （30-30&15Frame）- Scientist - BGV03 20260509- EN.pdf"
      },
      {
        "document_id": "doc-015-1-limited-warranty-for-longi-hi-mox10-solar-modules-distributed-generation-",
        "name": "1.Limited Warranty for LONGi Hi-MOX10 Solar Modules (Distributed Generation Market))-20260815.pdf",
        "pages": [],
        "purpose": "Bảo hành Hi-MO X10: phải kiểm tra điều kiện/đối tượng áp dụng",
        "sha256": "3faa1a97e7457da08e32dd23e1d18f16f064f50031417fe8a4b91ccb525d70a3",
        "relative": "Longi 620 và 650\\1.Limited Warranty for LONGi Hi-MOX10 Solar Modules (Distributed Generation Market))-20260815.pdf"
      },
      {
        "document_id": "doc-016-2-installation-manual-for-longi-solar-pv-modules-dgbg-only-v3-1-202511",
        "name": "2.Installation Manual for LONGi Solar PV Modules（DGBG Only）V3.1 202511.pdf",
        "pages": [],
        "purpose": "Manual chung: kiểm tra danh sách model trước khi áp dụng",
        "sha256": "42912ee8ebead11075635d77a1d4546794dd9b83ac71d634932630c65e93d48d",
        "relative": "Longi 620 và 650\\2.Installation Manual for LONGi Solar PV Modules（DGBG Only）V3.1 202511.pdf"
      }
    ],
    "sha256_glb": "5acb767bd8cd51b48e5430e8f9009a394a7ceb0f301e5e5b5d75f2f4499df1f4",
    "validation": {
      "id": "longi-650",
      "bytes": 798960,
      "dimensions_mm": [
        1134.0000001043081,
        2382.000000104308,
        29.99999966219766
      ],
      "meshes": 22,
      "expected_dimensions_mm": [
        1134,
        2382,
        30
      ],
      "max_envelope_difference_mm": 3.378023407663022e-07,
      "envelope_check": "PASS"
    },
    "kind": "panel",
    "model": "LR8-66HVD-650M",
    "panelSpec": {
      "brand": "LONGi",
      "model": "LR8-66HVD-650M",
      "watt_wp": 650,
      "voc_v": 49.72,
      "vmp_v": 40.98,
      "length_mm": 2382,
      "width_mm": 1134,
      "bifacial": true
    }
  }
];
