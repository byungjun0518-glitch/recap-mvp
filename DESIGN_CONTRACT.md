# ReCap 디자인 계약 (Claude Code ↔ Manus)

## 작업 폴더와 규칙
| 누가 | 폴더 | 브랜치 |
|---|---|---|
| **Manus (디자인)** | `~/Desktop/ReCap/recap-mvp-design/` (git worktree) | `design/manus` |
| Claude Code (기능·병합) | `~/Desktop/ReCap/recap-mvp/` | `main` |

- Manus는 `recap-mvp-design/` 밖을 수정하지 않습니다. `main` 병합·push·게시는 Claude Code가 합니다.
- 커밋할 수 없으면 파일만 수정하고 그렇게 알립니다.

## 수정 범위
**고쳐도 되는 것:** HTML 구조·class, CSS(`assets/css/`), `assets/img/`, `assets/icons/`, `assets/brand/`

**고치면 안 되는 것:** `data-js` 속성, `assets/js/`, `assets/data/`, `agent/`, `assets/agent-results.json`, 폼 링크 상수(`assets/js/config.js`)

## 깨지면 안 되는 약속
- JS는 요소를 `data-js`로 찾습니다. HTML을 옮기거나 감싸도 되지만 속성은 그대로 두고, 아래 표의 "안에 있어야 함" 관계를 유지합니다.
- 웹폰트 `<link>` 4줄(Pretendard·Inter)을 유지합니다. 그 밖의 외부 자원은 추가하지 않습니다.
- 함께 보존: `data-form`, `data-response`, `data-value`, `target`, `rel`, `id="calc-error"`, `data-field`, `data-step`, `data-filter`, `<input>/<select>/<option>`의 `value`, `type`, `name="provider-type"`, `max`, `required`, `min`, 대화상자의 `<form method="dialog">`와 버튼 `value="cancel|confirm"`, 처음의 `hidden`·`disabled`.
- JS가 값(글자)을 채우는 요소 안에는 다른 요소를 넣지 않습니다. 글자가 덮어써집니다.
- `<template>`은 JS가 복제합니다. 안의 디자인은 바꿔도 되며, **바깥 요소는 하나**여야 합니다.
- CSS에서 `[hidden] { display: none !important; }`를 지우지 않습니다.
- `assets/css/features.css`의 `<link>`와 `.map-label` 위치 규칙을 유지합니다. Reroute는 `map-reroute.svg` + `.map-label` 구조입니다. 가격 핀의 `margin`은 겹침 방지를 위해 JS가 씁니다.
- 상대경로를 유지합니다(`/assets/…`처럼 `/`로 시작하면 GitHub Pages에서 깨집니다). JS가 넣는 이미지는 `assets/img/`의 파일명을 바꾸지 않습니다.
- 6개 페이지의 헤더·푸터는 같은 마크업입니다. 다른 것은 상대경로 접두사(`''`/`../`)와 `aria-current`뿐입니다. 한 곳을 바꾸면 모두 바꿉니다.
- 지도: `map-korea-simple.svg`는 500×600(5:6), 경도 125.8~129.8 · 위도 38.7~34.0 좌표계입니다. 가격 핀은 %로 얹히므로, 교체할 지도도 이 범위와 비율을 맞춥니다. 핀은 `.map-stage` 안 절대 위치입니다.

## JS가 바꾸는 상태 (CSS에서 이것으로 스타일)
| 상태 | 대상 |
|---|---|
| `data-open` | `primary-nav` (모바일 메뉴 열림) |
| `aria-expanded` | `menu-toggle` |
| `aria-pressed` | `filter-chip`, `candidate-select` |
| `aria-current`, `data-state="done/current/todo"` | `move-step`, `wizard-indicator` |
| `data-recommended="true/false"` | 차종 카드 |
| `data-state="대기/승인/거절"` | 승인 상태 줄 |
| `aria-invalid="true"` | Move의 잘못 입력한 칸 |
| `aria-disabled="true"` | 주소가 없는 `form-link` |
| `data-side` | `map-pin` 이름표 방향 (`top`, `top-left`, `top-right`, `bottom-left`, `bottom-right`) |
| `hidden`, `disabled` | 오류·결과 영역, `finalize` 등 |
| `style.left/top` | `map-pin` |

## 12/2 추가 (병준 실기기 확인 반영)
- **워드마크 cap 색상:** 공간 찾기·공간 등록·홈 = `wordmark-space.svg`(cap 그린 #335C4B) / 운송·배차 요청·배송 현황 = `wordmark-move-cap.svg`(cap 앰버 #F2A33A). 어두운 배경은 `wordmark-white-space.svg`(cap #9DB5A8)·`wordmark-white-move.svg`. `body[data-feature="space|move"]`로 기능 구분.
- **하단 탭 바:** 1023px 이하에서 `[data-js="tab-bar"]`가 햄버거 메뉴를 대신합니다. 아래로 스크롤·입력 중이면 `data-hidden`이 붙어 숨고, 위로 스크롤·맨 위·맨 아래에서 보입니다. 아이콘은 `.tab-bar__icon[data-icon]` + CSS mask(색은 currentColor). 6개 페이지에 같은 마크업.
- **Reroute = "배송 현황":** URL `/reroute/`는 유지. 메뉴 이름만 "배송 현황".

## data-js 목록
| 페이지 | data-js | 역할 | 안에 있어야 함 / 비고 |
|---|---|---|---|
| 공통 | `menu-toggle`, `primary-nav` | 모바일 메뉴 | |
| 홈 | `agent-empty`, `agent-body`, `agent-count`, `agent-error`, `agent-recent` | 에이전트 실행 기록 | |
| 홈 | `tpl-agent-run` | 실행 1건 템플릿 | `run-date`, `run-boxes`, `run-cbm`, `run-vehicle`, `run-status` |
| 홈 | `form-link`, `form-pending` | 사전신청 링크 | `data-form` |
| Space | `space-search` | 검색 폼 | |
| Space | `space-region`, `space-from`, `space-to`, `space-cbm` | 검색 조건 | |
| Space | `space-passed`, `space-error`, `space-count`, `space-empty` | 전달 안내·오류·결과 수·0건 | |
| Space | `filter-chip` | 설비 필터 | `data-filter` |
| Space | `space-results`, `map-pins`, `space-detail` | 카드 목록·핀·상세 자리 | |
| Space | `tpl-space-card` | 카드 템플릿 | `card-image`, `card-name`, `card-spec`, `card-period`, `card-features`, `card-total`, `card-basis`, `card-open` |
| Space | `tpl-feature-tag`, `tpl-map-pin` | 태그·핀 템플릿 | 핀: 바깥 요소 `map-pin`, 안에 `pin-price` |
| Space | `tpl-space-detail` | 상세 템플릿 | `detail-name`, `detail-spec`, `detail-period`, `detail-days`, `detail-features`, `detail-total`, `detail-review`, `book-status` |
| Space | `pallet-basis` | 팔레트 환산 산식 문구 | |
| Space | `detail-insurance` | 상세의 화물보험 줄 | `tpl-space-detail` 안 |
| Move | `photo-start`, `photo-status`, `photo-empty` | 에이전트 결과 불러오기 | |
| Move | `box-source` (`data-for` 0~5) | AI 추정/사용자 확인 배지 | `tpl-box-card` 안. `data-source="ai/user"`로 스타일 |
| Move | `vehicle-warning` | 무게 초과 경고 | `tpl-vehicle-card` 안 |
| Space | `confirm-dialog` | 요청 확인 `<dialog>` | `dialog-space`, `dialog-terms` |
| Move | `move-step` | 3단계 표시 | `data-step` |
| Move | `add-box`, `load-rows`, `calc-error`, `calculate-load` | 입력·계산 | |
| Move | `total-cbm`, `total-kg`, `load-summary` | 결과 숫자 (단위는 바깥) | |
| Move | `efficiency`, `vehicle-empty`, `vehicle-list` | 차종 비교 | |
| Move | `to-dispatch`, `move-to-space`, `save-move`, `move-status` | 다음 행동 | |
| Move | `tpl-box-card` | 품목 카드 템플릿 | `box-field`(`data-field` 0~5), `box-remove` |
| Move | `tpl-vehicle-card` | 차종 카드 템플릿 | `vehicle-badge`, `vehicle-image`, `vehicle-name`, `vehicle-fit`, `vehicle-usage`, `vehicle-bar`(`<progress>`), `vehicle-basis` |
| 배차 | `dispatch-form` | 요청 폼 | |
| 배차 | `dispatch-origin`, `dispatch-destination`, `dispatch-date`, `dispatch-cargo`, `dispatch-size`, `dispatch-note` | 입력 | |
| 배차 | `dispatch-summary` | 초안 영역 (`tabindex="-1"`) | `sum-route`, `sum-date`, `sum-cargo`, `sum-note`, `sum-ru` |
| Reroute | `reroute-candidates`, `approval-statuses`, `reroute-final` | 자리 | |
| Reroute | `eta-dest`, `eta-time`, `eta-remain`, `eta-distance`, `eta-preview` | 도착 예정 카드(시연 값) | |
| Reroute | `track-arrive`, `track-dest`, `track-dest-note` | 배송 단계 마지막 줄 | |
| Reroute | `dest-mode` (`data-mode="list/custom"`, `aria-pressed`) | 등록 공간/직접 입력 전환 | |
| Reroute | `dest-list-panel`, `dest-custom-panel`(`<form>`), `custom-dest`, `custom-error`, `custom-apply` | 목적지 변경 방식 | |
| Reroute | `candidate-eta` | 후보별 거리·도착 예정 | `tpl-candidate-card` 안 |
| 공통 | `tab-bar` | 모바일 하단 탭 | |
| Reroute | `tpl-candidate-card` | 후보 템플릿 | `candidate-image`, `candidate-name`, `candidate-meta`, `candidate-select` |
| Reroute | `tpl-approval` | 상태 줄 템플릿 | `approval-name`, `approval-pill`, `approval-note` |
| Reroute | `demo-control`, `demo-response` | 시연 컨트롤 패널과 버튼 | `data-response`, `data-value`. 사용자 버튼과 구분되게 디자인 |
| Reroute | `tpl-final-pending` | 미완료 템플릿 | `final-state`, `final-parties` |
| Reroute | `tpl-final-ready` | 양측 승인 템플릿 | `final-space`, `user-confirm`, `finalize`, `reroute-result` |
| 공급자 | `provider-form`, `wizard-step`, `wizard-indicator` | 5단계 | `data-step`, 단계에 `tabindex="-1"` |
| 공급자 | `wizard-prev`, `wizard-next` | 이동 | `wizard-next`는 `type="submit"` |
| 공급자 | `provider-save`, `provider-save-status` | 임시 저장(세션) | |
| 공급자 | `provider-type`, `provider-region`, `provider-industrial`, `provider-area`, `provider-pallet`, `provider-availability`, `provider-feature` | 입력 | |
| 공급자 | `preview-type`, `preview-location`, `preview-pallet`, `preview-availability`, `preview-industrial`, `preview-features`, `preview-income`, `preview-formula` | 미리보기·예상 수익 | |

## 이미지·아이콘 파일 (현재는 회색 자리표시)
- `assets/img/`: 비주얼가이드 v2 3절의 파일명·크기. `space-06`은 아직 화면에서 쓰지 않습니다. `map-reroute.svg`(500×316)는 경도 126.8~128.4 · 위도 38.2~37.4 좌표계이며 도시 이름은 HTML(`.map-label`)로 얹습니다. 3.5톤 카드는 `truck-5t.png`를 함께 씁니다. 교체하면 `CREDITS.md`를 갱신합니다.
- `assets/icons/`: `forklift`, `dock`, `clock`, `thermometer`, `cctv`, `shield`, `box`, `truck`, `warehouse`, `equipment`, `production-line`, `camera`, `pin`, `calendar` (`.svg`)
- `assets/brand/`: `wordmark-green.svg`, `wordmark-move.svg`, `wordmark-white.svg`, `favicon.svg` (임시)

## `assets/agent-results.json` 형식 (에이전트가 씀)
```json
{ "run_count": 0, "mean_cbm_error_pct": null,
  "recent": [ { "run_at": "2026-12-02 14:00", "box_count": 0, "cbm": 0.0, "vehicle": "", "status": "" } ] }
```
`recent`는 최신 실행이 앞입니다. Move의 '사진으로 시작'은 선택 필드 `example_run`(README 3절 예시 실행: `run_id`·`run_at`·`basis`·`error_pct`·`boxes`)이 있으면 그것을, 없으면 `recent` 항목의 선택 필드 `boxes`를 읽습니다. `kg_each`가 `null`이면 상자당 10kg로 가정하고 '가정 10kg · 확인 필요'로 표시합니다. 선택 필드 `error_basis`(예: "A4 기준 촬영 n=7")는 홈의 평균 오차 아래에 작게 표시됩니다.

```json
"boxes": [ { "name": "", "length_cm": 0, "width_cm": 0, "height_cm": 0, "qty": 0, "kg_each": null, "confidence": 0.0 } ]
```
`confidence`는 0~1, 모르는 값은 `null`(화면에서 빈 칸)입니다.

## `assets/data/units.json`
`pallet_cbm`(1.452, 가정)은 사이트와 `agent/`가 함께 씁니다. 팔레트 수 = CBM ÷ `pallet_cbm` 올림.

위 `recent` 항목은 형식 설명용입니다. `run_count`가 0이면 화면은 "실행 기록 준비 중"입니다.

## 12/3 흐름 연결(Move → 공간 → 배차 요청)
- 세션 키: `move`(계산값+추천 차종), `flowSpace`(선택 공간 가명·시·도·이용기간·팔레트). `예시값으로 되돌리기`는 둘 다 지운다. 외부 전송 없음.
- 새 `data-js`: `next-hint`, `card-dispatch`, `space-pallets`, `space-flow`, `move-link`(Space) / `flow-panel`, `flow-step`, `flow-note`, `load-info`, `load-badge`, `dispatch-cbm`, `dispatch-kg`, `dispatch-pallets`, `dispatch-vehicle`(배차 요청). Manus는 이 이름을 바꾸거나 지우지 않는다.

## 12/4 입고 준비서(공급자 공유) · 배송 현황 확인 주체 카드
- 새 공통 모듈 `assets/js/handoff.js`(`window.ReCap.handoff`: build·validate·save·list·render). 카드 마크업은 JS가 만들며 클래스는 `.handoff-card`, `.handoff-head`, `.handoff-section`, `.handoff-checks`, `.handoff-foot`, `.handoff-origin`.
- 새 `data-js`: 공간(`hf-item`, `hf-date`, `hf-pallets`, `hf-boxes`, `hf-method`, `hf-unloading`, `hf-cbm`, `hf-kg`, `hf-storage`, `hf-outbound`, `hf-note`, `hf-*-error`, `hf-origin`, `handoff-form`, `dialog-preview`, `book-provider-link`) / 배차(`handoff-wrap`, `handoff-view`, `handoff-note`) / 배송 현황(`approval-handoff`, `approval-handoff-body`) / 공급자(`inbox-list`, `inbox-empty`).
- 배송 현황: 상태 색은 `.badge[data-js="approval-pill"][data-state]`에만 붙습니다(행 전체에 칠하지 않음). 목록은 `.approval-list`.
- 공간 카드의 `card-dispatch`는 Move 경로(URL `?cbm=` + 세션 `move`)일 때만 보입니다(`hidden`).

## 12/5 워드마크 한 컴포넌트·파비콘
- 워드마크는 각 페이지 `<body>` 첫머리의 `<symbol id="rc-wordmark">`(스프라이트)를 `<svg class="rc-wordmark [rc-wordmark--on-dark]"><use href="#rc-wordmark"/></svg>`로 불러 씁니다. 헤더·히어로·푸터가 모두 같은 도형입니다(기존 `wordmark-*.svg` 파일은 롤백용으로 남기고 참조하지 않음).
- 색은 `tokens.css`의 `--rc-wordmark-*` 변수만 씁니다: cap·마침표 = `--rc-wordmark-cap`(= `--rc-move-fill` 앰버), re = 흰 바탕 잉크 / 어두운 바탕 흰색, 사각형 4개 로고마크 색은 기존 값 그대로. 로고 가이드(`brand/v2/LOGO_GUIDE_v2.md`)의 Space cap 그린·Move cap 고대비 갈색 규정과 달라진 점은 병준 결정(12/5)입니다.
- 파비콘: `assets/brand/favicon.svg`(32×32, 투명, 다크 모드 색 포함), `favicon-32.png`, `apple-touch-icon.png`(180×180 흰 배경). 7개 페이지 `<head>`에서 `?v=2`로 불러 캐시를 피합니다.
