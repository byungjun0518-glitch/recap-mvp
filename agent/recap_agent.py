#!/usr/bin/env python3
"""ReCap Load Agent: 사진 → 값 검사 → (필요하면 사람에게 질문) → 적재 계산 → 공간 후보 → 사람 확인 → 초안 저장.
발송·예약은 하지 않는다. 결과는 파일로만 남긴다."""
import argparse
import csv
import json
import re
import shutil
import sys
import time
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import load_calc  # noqa: E402
import space_match  # noqa: E402
import vision  # noqa: E402

AGENT_DIR = Path(__file__).resolve().parent
SITE_DIR = AGENT_DIR.parent
LOW_CONF = 0.6
LOG_FIELDS = ["run_id", "run_at", "mode", "provider", "photos", "origin", "destination", "date", "box_count",
              "cbm_estimated", "cbm_final", "kg", "pallets", "vehicle", "status", "ratio", "seconds", "credits"]


# ---------- 입력 정리·검사 ----------
def parse_measure(text):
    m = re.fullmatch(r"\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*", text or "")
    if not m:
        return None
    dims = tuple(float(g) for g in m.groups())
    return dims if all(d > 0 for d in dims) else None


def clean_items(parsed):
    """AI 응답에서 쓸 수 있는 품목만 남기고, 못 쓰는 것은 사유를 모은다."""
    items, problems = [], []
    for i, it in enumerate((parsed or {}).get("items") or [], 1):
        name = str(it.get("name") or "품목 %d" % i)
        try:
            w, d, h, q = float(it["w_cm"]), float(it["d_cm"]), float(it["h_cm"]), float(it["qty"])
        except (KeyError, TypeError, ValueError):
            problems.append("%s: 치수·수량이 비어 있거나 숫자가 아님(제외)" % name)
            continue
        if min(w, d, h, q) <= 0:
            problems.append("%s: 치수·수량이 0 이하(제외)" % name)
            continue
        try:
            conf = float(it["confidence"]) if it.get("confidence") is not None else None
        except (TypeError, ValueError):
            conf = None
        items.append({"name": name, "w_cm": w, "d_cm": d, "h_cm": h, "qty": int(round(q)), "confidence": conf,
                      "source": "ai"})
    return items, problems


def check_reasons(items, problems, parsed):
    reasons = list(problems)
    for it in items:
        if it["confidence"] is None or it["confidence"] < LOW_CONF:
            reasons.append("%s: 신뢰도 %s (< %.1f)" % (it["name"], "없음" if it["confidence"] is None else "%.2f" % it["confidence"], LOW_CONF))
    overall = (parsed or {}).get("overall_confidence")
    if isinstance(overall, (int, float)) and overall < LOW_CONF:
        reasons.append("전체 신뢰도 %.2f (< %.1f)" % (overall, LOW_CONF))
    ref = str((parsed or {}).get("reference_object") or "none").strip().lower()
    if ref in ("none", "없음", ""):
        reasons.append("기준 물체(A4 등)가 사진에 없음")
    return reasons


# ---------- 출력 ----------
def fmt_cbm(x):
    return "%.2f" % x


def summary_lines(items, calc, spaces, has_dest):
    L = ["", "─" * 60, "품목별 (추정%s)" % (", 실측 보정 ×%.3f 적용" % calc["ratio"] if abs(calc["ratio"] - 1) > 1e-9 else "")]
    for n, (it, c) in enumerate(zip(items, calc["per_item_cbm"]), 1):
        conf = "" if it.get("confidence") is None else "  신뢰도 %.2f" % it["confidence"]
        tag = " [사용자 수정]" if it.get("source") == "user" else ""
        L.append("  %d. %s  %g×%g×%g cm × %d개 = %s CBM%s%s" % (n, it["name"], it["w_cm"], it["d_cm"], it["h_cm"], it["qty"], fmt_cbm(c), conf, tag))
    L.append("합계: %s CBM · %s kg%s · 팔레트 %d개 (CBM ÷ %s 올림, 가정)" % (
        fmt_cbm(calc["cbm"]), "{:,.0f}".format(calc["kg"]), "(상자당 10kg 가정)" if calc["kg_assumed"] else "", calc["pallets"], calc["pallet_cbm"]))
    rec = calc["recommended"]
    L.append("차종 (적재효율 %d%%):" % round(calc["efficiency"] * 100))
    for v in calc["vehicles"]:
        mark = " ← 추천" if rec and v["name"] == rec["name"] else (" ← 한 단계 큰 차" if calc["next_larger"] and v["name"] == calc["next_larger"]["name"] else "")
        warn = " · 무게 초과" if v["overweight"] else ""
        fit = "" if v["volume_ok"] else " · 부피 초과"
        L.append("  %-5s %s / %s CBM · %3.0f%%%s%s%s  (%s)" % (v["name"], fmt_cbm(calc["cbm"]), fmt_cbm(v["usable_cbm"]), v["usage_pct"], fit, warn, mark, v["source"]))
    if not rec:
        L.append("  → 5톤으로도 부피·무게를 맞출 수 없음: 복수 차량 또는 사람 확인 필요")
    L.append("보관 공간 후보 (시연용 예시%s):" % ("" if has_dest else ", 도착지 좌표 미등록이라 거리순 아님"))
    for s in spaces:
        dist = "직선 약 %d km" % s["distance_km"] if s["distance_km"] is not None else "거리 미계산"
        L.append("  - %s · %d팔레트 · %s · %s" % (s["name"], s["pallets"], dist, ", ".join(s["features"])))
    if not spaces:
        L.append("  (조건에 맞는 시연 공간이 없습니다)")
    L.append("─" * 60)
    return L


def draft_markdown(run, calc, items, spaces, flags):
    rec = calc["recommended"]
    L = []
    if flags:
        L += ["> **⚠ 사람 확인 필요** — " + " / ".join(flags), ""]
    L += ["# 적재 견적 요청서 초안", "",
          "- 출발지: %s" % (run["origin"] or "(미입력)"), "- 도착지: %s" % (run["destination"] or "(미입력)"),
          "- 희망일: %s" % (run["date"] or "(미입력)"), "- 작성: %s · 이 초안은 발송되지 않았습니다. 사람이 확인한 뒤 직접 보내세요." % run["run_at"], "",
          "## 화물", "", "| 품목 | 규격(cm) | 수량 | CBM | 출처 |", "|---|---|---|---|---|"]
    for it, c in zip(items, calc["per_item_cbm"]):
        src = {"ai": "AI 추정", "user": "사용자 수정"}.get(it.get("source"), "AI 추정")
        L.append("| %s | %g×%g×%g | %d | %s | %s |" % (it["name"], it["w_cm"], it["d_cm"], it["h_cm"], it["qty"], fmt_cbm(c), src))
    L += ["", "- 합계 부피: **%s CBM**" % fmt_cbm(calc["cbm"]),
          "- 합계 무게: **%s kg**%s" % ("{:,.0f}".format(calc["kg"]), " (상자당 10kg 가정)" if calc["kg_assumed"] else ""),
          "- 필요 팔레트: **%d개** (CBM ÷ %s 올림, 가정)" % (calc["pallets"], calc["pallet_cbm"])]
    if abs(calc["ratio"] - 1) > 1e-9:
        L.append("- 실측 보정: 대표 상자 실측으로 길이 ×%.3f 적용" % calc["ratio"])
    L += ["", "## 차종 후보 (적재효율 %d%%)" % round(calc["efficiency"] * 100), ""]
    L.append("- 추천: **%s** (%s / %s CBM, %.0f%%)" % (rec["name"], fmt_cbm(calc["cbm"]), fmt_cbm(rec["usable_cbm"]), rec["usage_pct"]) if rec else "- 추천 없음: 5톤으로도 맞지 않아 복수 차량 또는 사람 확인 필요")
    if calc["next_larger"]:
        n = calc["next_larger"]
        L.append("- 한 단계 큰 차: %s (%.0f%%)" % (n["name"], n["usage_pct"]))
    L += ["- 1톤 탑 적재함은 제원, 나머지 차종과 최대적재량은 가정값입니다.", "", "## 보관 공간 후보 (시연용 예시)", ""]
    L += ["- %s · %d팔레트 · %s · %s ~ %s" % (s["name"], s["pallets"], ("직선 약 %d km" % s["distance_km"]) if s["distance_km"] is not None else "거리 미계산", s["from"], s["to"]) for s in spaces] or ["- 조건에 맞는 시연 공간 없음"]
    L += ["", "공간·가격·상태는 시연용 예시이며 실제 견적이 아닙니다.", ""]
    return "\n".join(L)


# ---------- 저장 ----------
def log_append(runs_dir, row):
    path = runs_dir / "log.csv"
    new = not path.exists()
    with open(path, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=LOG_FIELDS)
        if new:
            w.writeheader()
        w.writerow({k: row.get(k, "") for k in LOG_FIELDS})


def real_run_count(runs_dir):
    path = runs_dir / "log.csv"
    if not path.exists():
        return 0
    with open(path, newline="", encoding="utf-8") as f:
        return sum(1 for r in csv.DictReader(f) if r.get("mode") != "demo" and r.get("provider") != "reuse" and r.get("status", "").startswith(("완료", "확인 필요")))


def update_site_results(results_path, runs_dir, entry):
    """최근 3건과 실행 수를 갱신한다. mean_cbm_error_pct 는 eval.py 가 쓰므로 건드리지 않는다."""
    results_path = Path(results_path)
    try:
        data = json.loads(results_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        data = {"run_count": 0, "mean_cbm_error_pct": None, "recent": []}
    data["recent"] = ([entry] + list(data.get("recent") or []))[:3]
    # 실행 수는 항상 log.csv의 실제 실행만 센다(데모는 --publish 로 recent 에 보여도 세지 않음)
    data["run_count"] = real_run_count(runs_dir)
    data.setdefault("mean_cbm_error_pct", None)
    results_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def new_run_dir(runs_dir, demo):
    base = datetime.now().strftime("%Y%m%d-%H%M%S") + ("-demo" if demo else "")
    d, n = runs_dir / base, 1
    while d.exists():
        n += 1
        d = runs_dir / ("%s-%d" % (base, n))
    d.mkdir(parents=True)
    return d


# ---------- 흐름 ----------
def main(argv=None, runs_dir=None, results_path=None, ask=input):
    ap = argparse.ArgumentParser(description="ReCap Load Agent: 짐 사진 → 적재 견적 초안")
    ap.add_argument("photos", nargs="*", help="짐 사진 1~5장")
    ap.add_argument("--from", dest="origin", default="")
    ap.add_argument("--to", dest="destination", default="")
    ap.add_argument("--date", default="", help="희망일 YYYY-MM-DD")
    ap.add_argument("--measure", default="", help="대표 상자 실측 '가로x세로x높이'(cm)")
    ap.add_argument("--measure-item", default="", help="실측한 상자가 속한 품목: 이름에 이 문자열이 들어간 항목을 대표로 씀(없으면 부피가 가장 가까운 품목)")
    ap.add_argument("--reuse", default="", metavar="RUN_ID", help="Manus를 다시 부르지 않고 runs/<RUN_ID>/ai_raw.json 으로 계산만 다시 함(크레딧 0)")
    ap.add_argument("--kg-each", type=float, default=None, help="상자 1개 무게(kg). 없으면 10kg 가정")
    ap.add_argument("--demo", action="store_true", help="API 없이 예시 응답으로 실행")
    ap.add_argument("--yes", action="store_true", help="질문 없이 진행(확인 단계는 y로 처리)")
    ap.add_argument("--publish", action="store_true", help="--demo 결과도 사이트 '에이전트 실행 기록'에 반영(기본은 반영 안 함)")
    args = ap.parse_args(argv)

    vision.load_env(AGENT_DIR / ".env")
    runs_dir = Path(runs_dir or AGENT_DIR / "runs")
    results_path = Path(results_path or SITE_DIR / "assets" / "agent-results.json")
    runs_dir.mkdir(parents=True, exist_ok=True)
    interactive = not args.yes and sys.stdin.isatty() if ask is input else not args.yes

    photos = [Path(p) for p in args.photos]
    reuse_ai = None
    if args.reuse:
        src = runs_dir / args.reuse / "ai_raw.json"
        try:
            old = json.loads(src.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            print("재사용할 기록을 읽을 수 없습니다: %s" % src)
            return 2
        if not old.get("parsed"):
            print("그 기록에는 쓸 수 있는 AI 분석 결과가 없습니다: %s" % args.reuse)
            return 2
        reuse_ai = {"provider": "reuse", "parsed": old["parsed"], "attempts": [], "credits": 0, "seconds": 0, "error": None,
                    "reused_from": args.reuse, "original_provider": old.get("provider")}
    if not args.demo and not reuse_ai:
        if not 1 <= len(photos) <= 5:
            print("사진을 1~5장 넣어 주세요. (예: python agent/recap_agent.py photos/run1/*.jpg --from 서울 --to 인제)")
            return 2
        missing = [p.name for p in photos if not p.is_file()]
        if missing:
            print("사진 파일을 찾을 수 없습니다:", ", ".join(missing))
            return 2
    measure = None
    if args.measure:
        measure = parse_measure(args.measure)
        if not measure:
            print("--measure 형식은 '가로x세로x높이'(cm, 예: 60x40x40) 입니다.")
            return 2

    t0 = time.monotonic()
    run_dir = new_run_dir(runs_dir, args.demo)
    run_id = run_dir.name
    run_at = datetime.now().strftime("%Y-%m-%d %H:%M")
    run = {"run_id": run_id, "run_at": run_at, "origin": args.origin, "destination": args.destination, "date": args.date}
    mode = "demo" if args.demo else "real"
    (run_dir / "input.json").write_text(json.dumps({**run, "mode": mode, "photos": [p.name for p in photos],
                                                    "measure_cm": args.measure or None, "measure_item": args.measure_item or None,
                                                    "reuse_of": args.reuse or None, "kg_each": args.kg_each}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if photos and not args.demo and not reuse_ai:
        (run_dir / "photos").mkdir()
        for p in photos:
            shutil.copy2(p, run_dir / "photos" / p.name)    # photos/ 는 .gitignore 대상

    # [도구 1] 이미지 분석
    if reuse_ai:
        print("[1/3] 이전 분석 재사용: %s (Manus 호출 없음, 크레딧 0)" % args.reuse)
        ai = reuse_ai
    else:
        print("[1/3] 사진 분석 중… (%s)" % ("데모 예시 응답" if args.demo else "공급자 " + (vision.os.environ.get("RECAP_VISION_PROVIDER") or "manus")))
        ai = vision.analyze(photos, demo=args.demo)
    (run_dir / "ai_raw.json").write_text(json.dumps(ai, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    flags = []
    items, problems = clean_items(ai["parsed"]) if ai["parsed"] else ([], [])
    if not items:
        why = ai["error"] or "품목이 비어 있음"
        print("AI 분석 결과를 쓸 수 없습니다: %s" % why)
        if interactive:
            print("직접 입력하세요. 형식: 이름,가로,세로,높이(cm),수량  (끝내려면 빈 줄)")
            while True:
                line = ask("> ").strip()
                if not line:
                    break
                parts = [x.strip() for x in line.split(",")]
                try:
                    it = {"name": parts[0], "w_cm": float(parts[1]), "d_cm": float(parts[2]), "h_cm": float(parts[3]),
                          "qty": int(parts[4]), "confidence": None, "source": "user"}
                    assert min(it["w_cm"], it["d_cm"], it["h_cm"], it["qty"]) > 0
                    items.append(it)
                except (IndexError, ValueError, AssertionError):
                    print("  형식이 맞지 않아 건너뜁니다.")
            if items:
                flags.append("AI 응답을 못 받아 사용자가 직접 입력함")
        if not items:
            log_append(runs_dir, {"run_id": run_id, "run_at": run_at, "mode": mode, "provider": ai["provider"], "photos": len(photos),
                                  "origin": args.origin, "destination": args.destination, "date": args.date, "status": "중단(AI 응답 실패)",
                                  "seconds": round(time.monotonic() - t0, 1), "credits": ai["credits"] if ai["credits"] is not None else ""})
            print("사람이 확인해야 합니다. 저장된 기록: %s" % run_dir)
            return 3

    # [판단] 값 검사
    reasons = check_reasons(items, problems, ai["parsed"]) if not flags else []
    if reasons:
        print("[2/3] 값 검사: 확인이 필요한 항목")
        for r in reasons:
            print("  - " + r)
    ratio = 1.0
    calib = None
    if not measure and reasons and interactive:
        ans = ask("가장 많은 상자 1개를 줄자로 재서 '가로x세로x높이'(cm)로 입력해 주세요 (건너뛰려면 Enter): ")
        measure = parse_measure(ans)
        if ans.strip() and not measure:
            print("  형식이 맞지 않아 건너뜁니다.")
    if measure:
        match = args.measure_item or None
        while True:
            try:
                ratio, rep, how = load_calc.calibration_ratio(items, measure, match)
                break
            except load_calc.NoRepresentative as e:
                print("실측 보정을 할 대표 품목을 찾지 못했습니다: %s" % e)
                print("품목 목록:")
                for i, it in enumerate(items, 1):
                    print("  %d. %s  추정 %g×%g×%g cm × %d개" % (i, it["name"], it["w_cm"], it["d_cm"], it["h_cm"], it["qty"]))
                if not interactive:
                    print("--measure-item 에 목록의 번호나 이름 일부를 넣어 다시 실행하세요. (--reuse %s 로 크레딧 없이 다시 계산할 수 있습니다)" % run_id)
                    log_append(runs_dir, {"run_id": run_id, "run_at": run_at, "mode": mode, "provider": ai["provider"], "photos": len(photos),
                                          "origin": args.origin, "destination": args.destination, "date": args.date,
                                          "status": "중단(대표 품목 미선택)", "seconds": round(time.monotonic() - t0, 1),
                                          "credits": ai["credits"] if ai["credits"] is not None else ""})
                    return 2
                match = ask("실측한 상자의 번호를 입력하세요: ").strip()
        calib = {"measure_cm": list(measure), "representative": rep["name"], "representative_estimate_cm": [rep["w_cm"], rep["d_cm"], rep["h_cm"]],
                 "representative_qty": rep["qty"], "selected_by": how, "ratio": round(ratio, 4)}
        print("실측 보정: 대표 상자 '%s'(추정 %g×%g×%g cm, %s) → 보정 비율 %.3f" % (rep["name"], rep["w_cm"], rep["d_cm"], rep["h_cm"], how, ratio))
        if not load_calc.RATIO_MIN <= ratio <= load_calc.RATIO_MAX:
            flags.append("보정 비율 %.2f 가 %.1f~%.1f 밖" % (ratio, load_calc.RATIO_MIN, load_calc.RATIO_MAX))
        reasons = [r for r in reasons if "신뢰도" not in r and "기준 물체" not in r]   # 실측으로 해소
    if reasons:
        flags += reasons
    if not reasons and not flags:
        print("[2/3] 값 검사: 이상 없음")
    kg_each = args.kg_each

    def compute_and_show():
        calc = load_calc.compute(items, ratio=ratio, kg_each=kg_each)
        spaces, has_dest = space_match.match(calc["pallets"], args.destination, args.date or None)
        print("\n".join(summary_lines(items, calc, spaces, has_dest)))
        if flags:
            print("⚠ 사람 확인 필요: " + " / ".join(flags))
        return calc, spaces

    print("[3/3] 적재 계산·공간 후보")
    calc, spaces = compute_and_show()

    # [사람 확인]
    if not args.yes:
        while True:
            ans = ask("이 값으로 초안을 만들까요? (y / 수정 / n): ").strip().lower()
            if ans in ("y", "yes", "ㅇ"):
                break
            if ans in ("n", "no"):
                print("초안을 만들지 않았습니다. 기록은 %s 에 남아 있습니다." % run_dir)
                log_append(runs_dir, {"run_id": run_id, "run_at": run_at, "mode": mode, "provider": ai["provider"], "photos": len(photos),
                                      "origin": args.origin, "destination": args.destination, "date": args.date,
                                      "status": "취소(사람이 n 선택)", "seconds": round(time.monotonic() - t0, 1),
                                      "credits": ai["credits"] if ai["credits"] is not None else ""})
                return 1
            if ans in ("수정", "edit", "e"):
                while True:
                    line = ask("수정할 품목 번호와 새 수량 (예: 2 20), 끝내려면 Enter: ").strip()
                    if not line:
                        break
                    m = re.fullmatch(r"(\d+)\s+(\d+)", line)
                    if m and 1 <= int(m.group(1)) <= len(items) and int(m.group(2)) > 0:
                        it = items[int(m.group(1)) - 1]
                        it["qty"], it["source"] = int(m.group(2)), "user"
                    else:
                        print("  형식이 맞지 않습니다.")
                calc, spaces = compute_and_show()
                continue
            print("y, 수정, n 중에서 입력해 주세요.")

    # [출력]
    status = ("확인 필요" if flags else "완료")
    result = {"run_id": run_id, "mode": mode, "items": items, "cbm_estimated": load_calc.compute(items, 1.0, kg_each)["cbm"],
              "cbm_final": calc["cbm"], "kg": calc["kg"], "kg_assumed": calc["kg_assumed"], "pallets": calc["pallets"],
              "pallet_cbm": calc["pallet_cbm"], "efficiency": calc["efficiency"], "calibration_ratio": ratio, "calibration": calib,
              "vehicles": calc["vehicles"], "recommended": calc["recommended"]["name"] if calc["recommended"] else None,
              "next_larger": calc["next_larger"]["name"] if calc["next_larger"] else None,
              "spaces": spaces, "flags": flags, "status": status, "labels": "시연용 예시 공간·가정 차종 포함"}
    (run_dir / "result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (run_dir / "draft.md").write_text(draft_markdown(run, calc, items, spaces, flags), encoding="utf-8")
    seconds = round(time.monotonic() - t0, 1)
    log_append(runs_dir, {"run_id": run_id, "run_at": run_at, "mode": mode, "provider": ai["provider"], "photos": len(photos),
                          "origin": args.origin, "destination": args.destination, "date": args.date,
                          "box_count": calc["boxes"], "cbm_estimated": round(result["cbm_estimated"], 3), "cbm_final": round(calc["cbm"], 3),
                          "kg": round(calc["kg"], 1), "pallets": calc["pallets"], "vehicle": result["recommended"] or "",
                          "status": ("데모(저장된 예시 응답)" if args.demo else ("완료" if not flags else "확인 필요")), "ratio": round(ratio, 4), "seconds": seconds,
                          "credits": ai["credits"] if ai["credits"] is not None else ""})
    if reuse_ai:
        site_note = "재계산(reuse) 실행이라 사이트 실행 기록·실행 수는 바꾸지 않았습니다"
    elif not args.demo or args.publish:
        entry = {"run_at": run_at, "box_count": calc["boxes"], "cbm": round(calc["cbm"], 2),
                 "vehicle": result["recommended"] or "복수 차량·확인 필요",
                 "status": ("시연(데모) 실행 · " if args.demo else "") + ("사람 확인 필요" if flags else "초안 저장"),
                 "boxes": [{"name": it["name"], "length_cm": it["w_cm"], "width_cm": it["d_cm"], "height_cm": it["h_cm"], "qty": it["qty"],
                            "kg_each": kg_each, "confidence": it["confidence"]} for it in items]}
        if args.demo:
            entry["demo"] = True
        update_site_results(results_path, runs_dir, entry)
        site_note = "사이트 실행 기록 갱신: %s" % results_path
    else:
        site_note = "데모 실행이라 사이트 실행 기록은 바꾸지 않았습니다(--publish 로 반영 가능)"
    print("\n저장 완료: %s\n  input.json ai_raw.json result.json draft.md · log.csv 1행 추가\n  %s" % (run_dir, site_note))
    return 0


if __name__ == "__main__":
    sys.exit(main())
