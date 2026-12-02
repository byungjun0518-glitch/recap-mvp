"""도구 3: 공간 후보. data/spaces.json(사이트 데모 공간과 같은 시연 데이터)에서 고른다."""
import math
from pathlib import Path

from load_calc import AGENT_DIR, load_json

LON_MIN, LON_MAX, LAT_MAX, LAT_MIN = 125.8, 129.8, 38.7, 34.0   # map-korea-simple.svg 좌표계

# 도착지 이름 → (경도, 위도). 시·군 단위 대표 좌표(근사). 목록에 없으면 거리 순위 없이 안내한다.
CITIES = {
    "서울": (126.978, 37.566), "인천": (126.705, 37.456), "수원": (127.010, 37.263),
    "가평": (127.510, 37.831), "남양주": (127.216, 37.636), "춘천": (127.730, 37.881),
    "인제": (128.170, 38.069), "홍천": (127.889, 37.697), "원주": (127.945, 37.342),
    "강릉": (128.876, 37.752), "속초": (128.592, 38.207), "대전": (127.385, 36.350),
    "전주": (127.148, 35.824), "정읍": (126.856, 35.570), "광주": (126.851, 35.160),
    "대구": (128.601, 35.871), "부산": (129.075, 35.180),
}
SUFFIXES = ("특별시", "광역시", "특별자치시", "시", "군")


def city_key(name):
    name = (name or "").strip()
    for s in SUFFIXES:
        if name.endswith(s) and name[: -len(s)] in CITIES:
            return name[: -len(s)]
    return name if name in CITIES else None


def space_lonlat(space):
    lon = LON_MIN + space["map_x"] / 100 * (LON_MAX - LON_MIN)
    lat = LAT_MAX - space["map_y"] / 100 * (LAT_MAX - LAT_MIN)
    return lon, lat


def km(a, b):
    """두 점의 직선거리(km, 근사). 실제 도로 거리가 아니다."""
    r = 6371.0
    p1, p2 = math.radians(a[1]), math.radians(b[1])
    dp, dl = p2 - p1, math.radians(b[0] - a[0])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def match(pallets_needed, destination, date=None, limit=3, spaces=None):
    spaces = spaces if spaces is not None else load_json(AGENT_DIR / "data" / "spaces.json")["spaces"]
    key = city_key(destination)
    dest = CITIES.get(key) if key else None
    out = []
    for s in spaces:
        if s["pallets"] < pallets_needed:
            continue
        if date and not (s["from"] <= date <= s["to"]):
            continue
        d = km(dest, space_lonlat(s)) if dest else None
        out.append({"id": s["id"], "name": s["name"], "region": s["region"], "pallets": s["pallets"],
                    "area": s["area"], "features": s["features"], "from": s["from"], "to": s["to"],
                    "distance_km": round(d) if d is not None else None, "label": s["label"]})
    out.sort(key=lambda x: (x["distance_km"] is None, x["distance_km"] if x["distance_km"] is not None else 0, -x["pallets"]))
    return out[:limit], dest is not None
