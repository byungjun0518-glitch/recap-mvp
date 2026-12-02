#!/usr/bin/env python3
"""실측 대비 오차: ground_truth.csv(run_id,true_cbm)와 runs/log.csv 를 합쳐 오차율 표를 낸다.
오차율 = |최종 CBM − 실측 CBM| ÷ 실측 CBM. 데모 실행은 제외한다."""
import argparse
import csv
import json
import statistics
import sys
from pathlib import Path

AGENT_DIR = Path(__file__).resolve().parent
BASIS_CONDITION = "A4있음"      # 사이트의 평균 오차는 A4 기준 촬영만 쓴다


DEFECT_MARK = "(결함)"          # 실험 결함 행은 표에는 남기고 요약에서는 뺀다


def recent_from_log(log_rows, truth_rows, runs_dir, limit=3):
    """사이트 '최근 결과': 실제 Manus 실행 중 최신 limit건. 재계산(reuse)·데모·중단·'(결함)' 조건 실행은 뺀다."""
    defective = {r["run_id"].strip() for r in truth_rows if DEFECT_MARK in (r.get("condition") or "")}
    picked = [r for r in log_rows if r.get("mode") == "real" and r.get("provider") != "reuse"
              and r.get("status") in ("완료", "확인 필요") and r["run_id"] not in defective]
    out = []
    for r in sorted(picked, key=lambda r: r["run_id"], reverse=True)[:limit]:
        try:
            res = json.loads((Path(runs_dir) / r["run_id"] / "result.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        out.append({"run_at": r["run_at"], "box_count": int(r["box_count"]), "cbm": round(res["cbm_final"], 2),
                    "vehicle": res.get("recommended") or "복수 차량·확인 필요",
                    "status": "사람 확인 필요" if res.get("flags") else "초안 저장",
                    "boxes": [{"name": i["name"], "length_cm": i["w_cm"], "width_cm": i["d_cm"], "height_cm": i["h_cm"], "qty": i["qty"],
                               "kg_each": None, "confidence": i.get("confidence")} for i in res.get("items", [])]})
    return out


def by_condition(rows):
    out = {}
    for r in rows:
        if DEFECT_MARK in (r.get("cond") or ""):
            continue
        out.setdefault(r.get("cond", ""), []).append(r["error_pct"])
    return dict(sorted(out.items()))


def read_csv(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def exact_cbm(run_id, fallback, runs_dir):
    """log.csv 는 소수 3자리로 반올림돼 있어, 있으면 result.json 의 원래 값을 쓴다."""
    try:
        return float(json.loads((Path(runs_dir) / run_id / "result.json").read_text(encoding="utf-8"))["cbm_final"])
    except (OSError, ValueError, KeyError, TypeError):
        return float(fallback)


def evaluate(log_rows, truth_rows, runs_dir=None):
    truth = {r["run_id"].strip(): float(r["true_cbm"]) for r in truth_rows if r.get("run_id") and r.get("true_cbm")}
    meta = {r["run_id"].strip(): (r.get("pile_id", ""), r.get("condition", "")) for r in truth_rows if r.get("run_id")}
    out = []
    for r in log_rows:
        rid = r["run_id"]
        if r.get("mode") == "demo" or rid not in truth or not r.get("cbm_final"):
            continue
        est, true = (exact_cbm(rid, r["cbm_final"], runs_dir) if runs_dir else float(r["cbm_final"])), truth[rid]
        out.append({"run_id": rid, "pile": meta[rid][0], "cond": meta[rid][1], "estimated": est, "true": true, "error_pct": abs(est - true) / true * 100,
                    "calibrated": abs(float(r.get("ratio") or 1) - 1) > 1e-9, "seconds": r.get("seconds", ""), "n": r.get("box_count", "")})
    return out


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--log", default=str(AGENT_DIR / "runs" / "log.csv"))
    ap.add_argument("--truth", default=str(AGENT_DIR / "ground_truth.csv"))
    ap.add_argument("--results", default=str(AGENT_DIR.parent / "assets" / "agent-results.json"))
    ap.add_argument("--no-write", action="store_true", help="agent-results.json 을 바꾸지 않음")
    args = ap.parse_args(argv)
    if not Path(args.log).is_file():
        print("runs/log.csv 가 없습니다. 먼저 에이전트를 실행하세요.")
        return 1
    log_rows = read_csv(args.log)
    truth_rows = read_csv(args.truth) if Path(args.truth).is_file() else []
    rows = evaluate(log_rows, truth_rows, Path(args.log).parent)
    if not rows:
        print("합칠 행이 없습니다. ground_truth.csv 에 'run_id,true_cbm' 을 입력했는지 확인하세요(데모 실행은 제외).")
        return 1
    print("%-18s %-4s %-7s %6s %9s %9s %9s %6s %s" % ("run_id", "묶음", "조건", "상자", "추정CBM", "실측CBM", "오차%", "초", "보정"))
    for r in rows:
        print("%-18s %-4s %-7s %6s %9.2f %9.2f %8.1f%% %6s %s" % (r["run_id"], r["pile"], r["cond"], r["n"], r["estimated"], r["true"], r["error_pct"], r["seconds"], "예" if r["calibrated"] else "아니오"))
    mean = sum(r["error_pct"] for r in rows) / len(rows)
    print("전체 평균 오차 %.1f%% (n=%d, 결함 행 포함) — 조건이 섞여 있어 사이트에는 쓰지 않습니다" % (mean, len(rows)))
    print("\n조건별 오차율")
    print("%-14s %4s %9s %9s" % ("조건", "n", "평균%", "중앙값%"))
    for cond, vals in by_condition(rows).items():
        print("%-14s %4d %8.1f%% %8.1f%%" % (cond or "(미지정)", len(vals), statistics.mean(vals), statistics.median(vals)))
    base = by_condition(rows).get(BASIS_CONDITION)
    if not args.no_write:
        p = Path(args.results)
        data = json.loads(p.read_text(encoding="utf-8")) if p.is_file() else {"run_count": 0, "recent": []}
        if base:
            data["mean_cbm_error_pct"] = round(statistics.mean(base), 1)
            data["error_basis"] = "A4 기준 촬영 n=%d" % len(base)
        else:
            data["mean_cbm_error_pct"] = None
            data.pop("error_basis", None)
        data["recent"] = recent_from_log(log_rows, truth_rows, Path(args.log).parent)
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("agent-results.json 갱신: mean_cbm_error_pct=%s (%s)" % (data["mean_cbm_error_pct"], data.get("error_basis", "A4있음 행 없음")))
    return 0


if __name__ == "__main__":
    sys.exit(main())
