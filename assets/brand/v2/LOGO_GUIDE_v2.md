# ReCap (`recap.`) 로고 가이드 v2

- **확정 시안:** C안 · 칸 정렬 회전형 (Pivoting Slot — 2×2 팔레트 빈 칸에 4번째 앰버 칸이 `-22°` 회전 정렬)
- **태그라인:** `Reimagine Capacity.` / `남는 역량, 새로운 가치.`
- **저장 경로:** `recap-mvp-design/assets/brand/v2/` (디자인 계약 `DESIGN_CONTRACT.md` 기준 Manus 작업 브랜치 `design/manus`)
- **시각 가이드(1장 요약 이미지):** `ReCap_로고_가이드_v2.png`

---

## 1. 브랜드 컬러 & 대비 규칙

| 토큰명 | HEX | 용도 | 명도 대비 (WCAG 2.1) |
|---|---|---|---|
| Deep Green | `#1A2B25` | 기본 워드마크, 딥그린 배경, 앰버 바탕 위 글자 | 흰 배경 위 `14.83:1` (AAA) |
| Brand Green | `#335C4B` | 흰 배경 심볼 3칸, Space `cap` 강조 | 흰 배경 위 `7.57:1` (AAA) |
| Sage | `#EEF3F0` | 딥그린 배경 심볼 3칸, 보조 면 | 딥그린 배경 위 `13.21:1` (AAA) |
| Amber | `#F2A33A` | 기울어진 4번째 칸(`-22°`), 워드마크 마침표, 다크 Move `cap` | 딥그린 배경 위 `7.11:1` (AAA) |
| Move Amber (고대비) | `#9A4C0A` | 흰 배경 Move `cap` 텍스트 전용 | 흰 배경 위 `6.15:1` (AA+/AAA 대형) |
| Muted Sage | `#9DB5A8` | 딥그린 배경 Space `cap` 텍스트 전용 | 딥그린 배경 위 `6.78:1` (AA+/AAA 대형) |

- **필수 대비 규정:** 앰버(`#F2A33A`) 바탕 위 글자는 반드시 **`#1A2B25`(대비 7.11:1)**을 사용합니다. 흰 글자(`#FFFFFF`, 대비 2.08:1)는 금지합니다.

---

## 2. 보호 여백 (Clear Space) 및 최소 크기

- **보호 여백:** 로고 사방에 최소 **`1x`** (`x` = 심볼 팔레트 1칸 높이) 여백을 확보합니다. 기울어진 4번째 앰버 칸(`-22°`)이 만드는 우하단 여유 영역까지 포함해 여백을 계산하며, 보호 구역 안에는 텍스트·구분선·버튼·사진 경계를 침범시키지 않습니다.
- **가로형 워드마크 (`viewBox="0 0 210 56"`, 비율 `3.75:1`):**
  - 웹 헤더 권장: **`120 × 32 px`** (기존 사이트 `<img>` 속성과 1:1 일치)
  - 웹 최소 크기: **`90 × 24 px`** (이보다 작으면 정사각 심볼 단독 사용)
  - 인쇄 최소 폭: **`25 mm`**
- **정사각 심볼 / 파비콘 (`viewBox="0 0 64 64"` / `32 × 32`):**
  - 웹·앱 권장: **`32 × 32 px` 이상** (앱 아이콘 `512 × 512 px`)
  - 웹 최소(파비콘): **`16 × 16 px`** (`favicon-16.png` 전용 광학 보정판 사용)
  - 인쇄 최소 크기: **`8 × 8 mm`**

---

## 3. 하지 말 것 3가지 (Don'ts)

1. **앰버 바탕 위 흰 글자 및 임의 색상 변경 금지:** `#F2A33A` 위에 흰 글자(2.08:1)를 얹거나 지정 브랜드 컬러 외의 색을 임의로 적용하지 않습니다.
2. **회전 중복·각도 변경·비율 왜곡 금지:** 회전은 심볼의 4번째 앰버 칸(`-22°`) 한 곳에만 둡니다. 워드마크 마침표까지 함께 기울이거나 가로·세로 비율(`3.75:1`, `1:1`)을 찌그러뜨리지 않습니다.
3. **그라데이션·그림자·3D·장식 아이콘 추가 금지:** 입체 효과·드롭섀도우·외곽선을 덧입히거나 트럭·창고 일러스트 아이콘을 로고 옆에 붙여 쓰지 않습니다.

---

## 4. 서체 및 라이선스 명시

- **워드마크 SVG (`recap.`):** 외부 폰트 파일을 포함하지 않은 **100% 자체 제작 순수 벡터 `<path>` 윤곽선**입니다(브라우저·Keynote·PowerPoint·Figma 환경 무관하게 동일 렌더링).
- **기하 비례 참고 서체:** **Inter** (by Rasmus Andersson) — **SIL Open Font License 1.1** (상업적 사용·수정·배포 무료).
- **웹·문서 국문 권장 서체:** **Pretendard** (by Kil Hyung-jin) — **SIL Open Font License 1.1**.

---

## 5. `assets/brand/v2/` 산출물 목록 및 기존 사이트 파일 1:1 대체 매핑표

### 5-1. 기존 `wordmark-*.svg` 및 `favicon.svg` 대체표

| 기존 사이트 파일 (`assets/brand/`) | v2 교체 파일 (`assets/brand/v2/`) | 적용 화면 / 용도 | 비고 |
|---|---|---|---|
| `wordmark-green.svg` | `wordmark-light.svg` | 일반 흰 배경(소개서·발표·마스터) | 전체 `#1A2B25` + 앰버 마침표 |
| `wordmark-white.svg` | `wordmark-dark.svg` | 일반 딥그린 배경(표지·다크 배너) | 전체 `#FFFFFF` + 앰버 마침표 |
| `wordmark-space.svg` | `wordmark-space.svg` | 홈(`/`), Space(`/space/`), 공급자(`/provider/`) 흰 헤더·푸터 | `cap` `#335C4B` + 앰버 마침표 |
| `wordmark-white-space.svg` | `wordmark-white-space.svg` | 공급자(`/provider/`) 딥그린 상단 바 | `cap` `#9DB5A8` + 앰버 마침표 |
| `wordmark-move-cap.svg` | `wordmark-move-cap.svg` | Move(`/move/`), 배차(`/dispatch/`), 배송현황(`/reroute/`) 흰 헤더·푸터 | **고대비 `cap` `#9A4C0A`(6.15:1)** + 앰버 마침표 |
| `wordmark-move.svg` | `wordmark-move-cap.svg` | 구 Move 파일 통합 대체 | `wordmark-move-cap.svg`로 일원화 |
| `wordmark-white-move.svg` | `wordmark-white-move.svg` | Move(`/move/`), 배송현황(`/reroute/`) 딥그린 상단 바 | `cap` `#F2A33A`(7.11:1) + 앰버 마침표 |
| `favicon.svg` | `favicon.svg` (+ `favicon-32.png`, `favicon-16.png`) | 전 페이지 브라우저 탭 아이콘 | 딥그린 둥근 바탕 + C안 심볼 |

### 5-2. v2 추가 자산 (앱 아이콘 · 단독 심볼 · 가이드)

| 파일명 (`assets/brand/v2/`) | 규격 | 용도 |
|---|---|---|
| `app-icon.svg` | SVG (`512×512`) | 앱 아이콘·프로필·SNS 원형/사각 아바타 원본 |
| `app-icon-512.png` | PNG (`512×512`) | 앱 스토어·PWA·발표자료용 고해상도 아이콘 |
| `symbol-light.svg` | SVG (`64×64`, 투명) | 흰 배경·문서·PPT용 심볼 단독 |
| `symbol-light-512.png` | PNG (`512×512`, 투명) | 투명 배경 심볼 래스터(문서/슬라이드 바로 삽입용) |
| `symbol-dark.svg` | SVG (`64×64`, 투명) | 딥그린 배경 위 심볼 단독 |
| `favicon-32.png` | PNG (`32×32`) | 레거시 브라우저·북마크 파비콘 |
| `favicon-16.png` | PNG (`16×16`) | 16px 초소형 탭 전용 광학 보정 파비콘 |
| `ReCap_로고_가이드_v2.png` | PNG (`3200×4400`, 1장) | 발표·공유·인쇄용 1장짜리 브랜드 로고 가이드 |
| `LOGO_GUIDE_v2.md` | Markdown | 개발자·디자이너 복사용 가이드 및 매핑표 |

### 5-3. HTML 파비콘 적용 스니펫

```html
<link rel="icon" href="assets/brand/v2/favicon.svg" type="image/svg+xml">
<link rel="icon" href="assets/brand/v2/favicon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="assets/brand/v2/favicon-16.png" sizes="16x16" type="image/png">
```
