"""도구 2: 적재 계산. AI 없이 규칙만 쓴다(기획/04_Agent_구현방안.md 4절)."""
import json
import math
from pathlib import Path

AGENT_DIR = Path(__file__).resolve().parent
SITE_DIR = AGENT_DIR.parent
DEFAULT_KG_PER_BOX = 10.0          # 가정(출력에 표시)
RATIO_MIN, RATIO_MAX = 0.7, 1.3     # 실측 보정 비율 허용 범위


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def pallet_cbm():
    """팔레트 환산값은 사이트와 같은 assets/data/units.json 한 곳에서 읽는다."""
    return float(load_json(SITE_DIR / "assets" / "data" / "units.json")["pallet_cbm"])


def load_vehicles(path=None):
    data = load_json(path or AGENT_DIR / "data" / "vehicles.json")
    vehicles = []
    for v in data["vehicles"]:
        deck = v["length_m"] * v["width_m"] * v["height_m"]
        vehicles.append({**v, "deck_cbm": deck})
    return data["efficiency"], vehicles


def item_cbm(item, ratio=1.0):
    """가로×세로×높이(cm)×수량 ÷ 1,000,000. 보정 비율은 길이마다 곱한다."""
    return item["w_cm"] * ratio * item["d_cm"] * ratio * item["h_cm"] * ratio * item["qty"] / 1_000_000


class NoRepresentative(LookupError):
    """--measure-item 이 어떤 품목에도 걸리지 않음. 사람이 번호로 골라야 한다."""


def pick_representative(items, measured, match=None):
    """실측한 상자가 어느 품목인지 고른다. (품목, 선택 방법 설명)을 돌려준다.
    - match 가 없으면: 수량이 가장 많은 품목(사람이 '가장 많은 상자'를 재도록 안내하므로). 선택은 화면과 result.json 에 남는다.
    - match 가 숫자면: 그 번호(1부터)의 품목
    - match 가 글자면: 이름에 들어간 품목(여러 개면 실측 부피에 가까운 쪽). 걸리는 품목이 없으면 NoRepresentative —
      부피가 가까운 품목으로 대신 고르는 일은 하지 않는다(잘못된 품목에 실측이 적용되는 것을 막기 위해)."""
    meas = measured[0] * measured[1] * measured[2]

    def gap(it):
        est = it["w_cm"] * it["d_cm"] * it["h_cm"]
        return abs(math.log(meas / est)) if est > 0 and meas > 0 else float("inf")

    if not match:
        return max(items, key=lambda it: it["qty"]), "옵션 없음 → 수량이 가장 많은 품목"
    match = str(match).strip()
    if match.isdigit():
        n = int(match)
        if 1 <= n <= len(items):
            return items[n - 1], "번호 %d 지정" % n
        raise NoRepresentative("번호 %s 는 목록에 없습니다(1~%d)" % (match, len(items)))
    hits = [it for it in items if match.lower() in it["name"].lower()]
    if not hits:
        raise NoRepresentative("이름에 '%s' 가 들어간 품목이 없습니다" % match)
    return min(hits, key=gap), "이름에 '%s' 포함" % match


def calibration_ratio(items, measured, match=None):
    """대표 상자의 실측 부피 ÷ 추정 부피의 세제곱근. (비율, 대표 품목, 선택 방법)."""
    rep, how = pick_representative(items, measured, match)
    est = rep["w_cm"] * rep["d_cm"] * rep["h_cm"]
    meas = measured[0] * measured[1] * measured[2]
    if est <= 0 or meas <= 0:
        raise ValueError("치수는 0보다 커야 합니다")
    return (meas / est) ** (1 / 3), rep, how


def compute(items, ratio=1.0, kg_each=None, pallet=None, vehicles=None, efficiency=None):
    if vehicles is None or efficiency is None:
        efficiency, vehicles = load_vehicles()
    pallet = pallet or pallet_cbm()
    per_item = [item_cbm(it, ratio) for it in items]
    cbm = sum(per_item)
    boxes = sum(it["qty"] for it in items)
    kg_assumed = kg_each is None
    kg = boxes * (DEFAULT_KG_PER_BOX if kg_assumed else kg_each)
    pallets = math.ceil(round(cbm / pallet, 9)) if cbm > 0 else 0

    options = []
    for v in vehicles:
        usable = v["deck_cbm"] * efficiency
        options.append({
            "name": v["name"], "deck_cbm": v["deck_cbm"], "usable_cbm": usable,
            "usage_pct": cbm / usable * 100, "max_kg": v["max_kg"], "source": v["source"],
            "volume_ok": usable >= cbm, "overweight": kg > v["max_kg"],
        })
    recommended = next((o for o in options if o["volume_ok"] and not o["overweight"]), None)
    next_larger = None
    if recommended:
        i = options.index(recommended)
        next_larger = options[i + 1] if i + 1 < len(options) else None
    return {
        "per_item_cbm": per_item, "cbm": cbm, "boxes": boxes, "kg": kg, "kg_assumed": kg_assumed,
        "pallets": pallets, "pallet_cbm": pallet, "efficiency": efficiency, "ratio": ratio,
        "vehicles": options, "recommended": recommended, "next_larger": next_larger,
    }
