# ReCap

마케팅조사 기말과제용 시연 웹사이트입니다. 모든 공간·가격·상태는 시연용 예시입니다.

<a id="agent-run"></a>
## 에이전트 실행 방법

ReCap Load Agent는 짐 사진을 분석해 부피(CBM)·무게·팔레트·차종 후보와 보관 공간 후보를 계산하고, 견적 요청서 **초안**을 파일로 저장합니다. 발송·예약은 하지 않습니다. 사진 분석(AI)만 외부 서비스를 쓰고, 계산·공간 매칭은 규칙입니다.

```bash
# 최초 1회 (맥 터미널, 저장소 폴더에서)
python3 -m venv .venv && source .venv/bin/activate
pip install -r agent/requirements.txt
cp agent/.env.example agent/.env      # 파일을 열어 MANUS_API_KEY 입력 (RECAP_VISION_PROVIDER=manus)

# API 없이 흐름 확인 (예시 응답 사용)
python agent/recap_agent.py --demo --from 서울 --to 인제 --yes

# 실제 사진으로 실행 (1~5장). 끝에서 "초안을 만들까요? (y / 수정 / n)"를 묻습니다
python agent/recap_agent.py photos/run1/*.jpg --from 서울 --to 인제 --date 2026-12-03

# 값 검사에 걸리면 대표 상자 실측을 물어봅니다. 미리 줄 수도 있습니다
python agent/recap_agent.py photos/run1/*.jpg --to 인제 --measure 60x40x40 --kg-each 8

# 실측 대비 오차 (agent/ground_truth.csv 에 run_id,true_cbm 입력 후)
python agent/eval.py
```

| 옵션 | 뜻 |
|---|---|
| `--from` `--to` `--date` | 출발지·도착지·희망일(`YYYY-MM-DD`) |
| `--measure 가로x세로x높이` | 대표 상자(수량이 가장 많은 품목) 실측(cm). 추정과 비교해 전체 길이를 보정(비율 0.7~1.3 밖이면 "사람 확인 필요") |
| `--kg-each` | 상자 1개 무게(kg). 없으면 상자당 10kg 가정으로 표시 |
| `--demo` | `agent/samples/demo_response.json` 사용(API 없음). 사이트 실행 기록은 바꾸지 않음(`--publish`로만 반영, "시연(데모) 실행"으로 표시) |
| `--yes` | 질문 없이 진행 |

실행하면 `agent/runs/<날짜-시각>/`에 `input.json`, `ai_raw.json`(크레딧 사용량 포함), `result.json`, `draft.md`가 생기고 `agent/runs/log.csv`에 1행이 추가됩니다. 실제 실행은 `assets/agent-results.json`(최근 3건·실행 수)도 갱신하며, 사이트 홈의 "에이전트 실행 기록"과 Move의 "사진으로 시작"이 이 파일을 읽습니다. 출력 예: [`agent/samples/demo_run/draft.md`](agent/samples/demo_run/draft.md)

- 사진 분석 공급자: `RECAP_VISION_PROVIDER=manus`(기본, Manus API v2, 완료까지 5초 간격 확인·180초 넘으면 사람 확인) 또는 `openai`(`OPENAI_API_KEY`, `RECAP_MODEL`). 응답이 JSON이 아니면 1회 재시도 후 사람 확인으로 넘깁니다.
- 키는 `agent/.env`에만 둡니다(커밋 제외). 송장·주소·얼굴이 찍힌 사진은 올리지 마세요(`photos/`와 `agent/runs/*/photos/`는 기본적으로 커밋 제외).
- 팔레트 환산(1.452 CBM, 가정)·차종·공간 데이터는 사이트와 같은 값입니다(`assets/data/units.json`, `agent/data/`, 테스트가 `assets/js/data.js`와 대조).
- 테스트: `python3 -m unittest discover -s agent/tests`
