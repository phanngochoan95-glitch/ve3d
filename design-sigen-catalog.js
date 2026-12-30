// Derived from the local NKC Sigen asset by tools/split-sigen-components.py.
export const SIGEN_COMPONENTS = [
  {
    "id": "sigen-neo-ec",
    "brand": "Sigenergy",
    "title": "Biến tần Sigen NEO",
    "subtitle": "SigenStor Neo EC",
    "model": "SigenStor Neo EC",
    "kind": "inverter",
    "dimensions_mm": [
      800.0,
      360.0,
      235.0
    ],
    "dimension_label": "Bao ngoài mô hình tách từ nhóm gốc",
    "power_label": "Chưa chọn công suất / dung lượng",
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
    "source_asset_id": "sigenstor-neo",
    "source_group": "SigenStor_Neo_EC_360mm",
    "source_sha256": "8deff52769e813acdb5295ae89af2e5f0526f6bb0a5f01d4e76be4a59c3a6208",
    "sha256_glb": "13aa35a763d6b73f54ff14f020550607dd3712631e45375c1dc9cc12b210b5cc",
    "facts": [
      {
        "label": "Thành phần",
        "value": "Biến tần Sigen NEO riêng, không gộp các phần khác",
        "source": "Nhóm GLB gốc SigenStor_Neo_EC_360mm"
      },
      {
        "label": "Lắp theo cấu hình",
        "value": "Có thể chọn bộ biến tần + chân đế; pin là phần tùy chọn",
        "source": "Yêu cầu anh"
      }
    ],
    "remember": [
      "Công suất và dung lượng phải chọn theo đúng model lắp đặt.",
      "Kích thước trên là bao ngoài mô hình; xem tài liệu đúng cấu hình trước khi thi công."
    ],
    "limits": [
      "Tách nguyên hình học của mẫu Nắng Kể Chuyện, không phải CAD hãng.",
      "Chi tiết nhỏ của mô hình gốc có ước lượng; không suy ra công suất/dung lượng từ hình."
    ]
  },
  {
    "id": "sigen-neo-bat",
    "brand": "Sigenergy",
    "title": "Pin lưu trữ Sigen NEO",
    "subtitle": "SigenStor Neo BAT",
    "model": "SigenStor Neo BAT",
    "kind": "battery",
    "dimensions_mm": [
      800.0,
      295.0,
      232.5
    ],
    "dimension_label": "Bao ngoài mô hình tách từ nhóm gốc",
    "power_label": "Chưa chọn công suất / dung lượng",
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
    "source_asset_id": "sigenstor-neo",
    "source_group": "SigenStor_Neo_BAT_295mm",
    "source_sha256": "8deff52769e813acdb5295ae89af2e5f0526f6bb0a5f01d4e76be4a59c3a6208",
    "sha256_glb": "f2c76f6e4278db940fb09909a28414c0b9f7270df2f92405e014c46a6523315e",
    "facts": [
      {
        "label": "Thành phần",
        "value": "Pin lưu trữ Sigen NEO riêng, không gộp các phần khác",
        "source": "Nhóm GLB gốc SigenStor_Neo_BAT_295mm"
      },
      {
        "label": "Lắp theo cấu hình",
        "value": "Có thể chọn bộ biến tần + chân đế; pin là phần tùy chọn",
        "source": "Yêu cầu anh"
      }
    ],
    "remember": [
      "Công suất và dung lượng phải chọn theo đúng model lắp đặt.",
      "Kích thước trên là bao ngoài mô hình; xem tài liệu đúng cấu hình trước khi thi công."
    ],
    "limits": [
      "Tách nguyên hình học của mẫu Nắng Kể Chuyện, không phải CAD hãng.",
      "Chi tiết nhỏ của mô hình gốc có ước lượng; không suy ra công suất/dung lượng từ hình."
    ]
  },
  {
    "id": "sigen-neo-base",
    "brand": "Sigenergy",
    "title": "Chân đế Sigen NEO",
    "subtitle": "SigenStor Neo Base",
    "model": "SigenStor Neo Base",
    "kind": "base",
    "dimensions_mm": [
      796.0,
      50.0,
      227.0
    ],
    "dimension_label": "Bao ngoài mô hình tách từ nhóm gốc",
    "power_label": "Chưa chọn công suất / dung lượng",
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
    "source_asset_id": "sigenstor-neo",
    "source_group": "Base_50mm",
    "source_sha256": "8deff52769e813acdb5295ae89af2e5f0526f6bb0a5f01d4e76be4a59c3a6208",
    "sha256_glb": "23b16564bcbab750a9b1c4e954250fdebc35f32b047e850b7ad266723d5f3d15",
    "facts": [
      {
        "label": "Thành phần",
        "value": "Chân đế Sigen NEO riêng, không gộp các phần khác",
        "source": "Nhóm GLB gốc Base_50mm"
      },
      {
        "label": "Lắp theo cấu hình",
        "value": "Có thể chọn bộ biến tần + chân đế; pin là phần tùy chọn",
        "source": "Yêu cầu anh"
      }
    ],
    "remember": [
      "Công suất và dung lượng phải chọn theo đúng model lắp đặt.",
      "Kích thước trên là bao ngoài mô hình; xem tài liệu đúng cấu hình trước khi thi công."
    ],
    "limits": [
      "Tách nguyên hình học của mẫu Nắng Kể Chuyện, không phải CAD hãng.",
      "Chi tiết nhỏ của mô hình gốc có ước lượng; không suy ra công suất/dung lượng từ hình."
    ]
  }
];
