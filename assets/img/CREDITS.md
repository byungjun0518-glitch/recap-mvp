# 이미지 자산 크레딧

사진·차량 이미지는 AI 생성(Manus Tools, Seedream 5.5), 실제 장소·업체·차량 아님. 사진은 WebP 품질 80으로 최적화했고, 차량은 투명 배경 PNG로 내보냈습니다.

| 파일 | 용도 |
|---|---|
| `hero-warehouse.webp` | 홈페이지 히어로 |
| `task-space.webp` | 홈 공간 찾기 기능 카드 |
| `task-move.webp` | 홈 짐 크기 계산 기능 카드 |
| `task-dispatch.webp` | 홈 차량 요청 기능 카드 |
| `provider-banner.webp` | 공급자 상단 배너 |
| `space-01.webp` | 평치 창고 |
| `space-02.webp` | 랙 창고 |
| `space-03.webp` | 소형 도심 보관실 |
| `space-04.webp` | 공장 내 빈 공간 |
| `space-05.webp` | 컨테이너형 공간 |
| `space-06.webp` | 지하 보관 공간 |
| `truck-1t.png` | Move 1톤 차량 카드 |
| `truck-2_5t.png` | Move 2.5톤 차량 카드 |
| `truck-5t.png` | Move 5톤 차량 카드 |
| `map-reroute.svg` | 목적지 변경 경로 개략도(직접 제작, 실제 도로 경로 아님) |

SVG 워드마크·아이콘·지도 및 상자 일러스트는 직접 제작한 벡터 자산입니다.

## Map data and projection

`map-korea-simple.svg` is derived from Natural Earth 1:10m Admin 0 Countries, version 5.1.1 (South Korea / KOR), a public-domain dataset. The main-map clip uses longitude 125.8-129.8 degrees east and latitude 38.7-34.0 degrees north-to-south. Geometry is simplified and rendered in the contract's 500 x 600 equirectangular frame.

- Natural Earth data page: https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/
- Natural Earth source repository: https://github.com/nvkelso/natural-earth-vector
- Raw GeoJSON source: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson

Jeju lies south of the 34.0-degree-north main-map limit, so its source geometry is shown in a clearly labeled locator inset. The inset is not part of the pin-coordinate projection; the main-map frame and all pin positions remain tied to the specified bounds. The box illustration, wordmarks, favicon and interface icons are hand-authored SVGs.

로고 v2: Manus 제작(2026-12-03), 순수 벡터, 참고 서체 Inter·Pretendard(SIL OFL 1.1)
