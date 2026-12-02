#!/usr/bin/env python3
"""실측 대비 오차: ground_truth.csv(run_id,true_cbm)와 runs/log.csv 를 합쳐 오차율 표를 낸다.
오차율 = |최종 CBM − 실측 CBM| ÷ 실측 CBM. 데모 실행은 제외한다."""
import argparse
import csv
import json
import sys
from pathlib import Path

AGENT_DIR = Path(__file__).resolve().parent


def read_csv(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def evaluate(log_rows, truth_rows):
    truth = {r["run_id"].strip(): float(r["true_cbm"]) for r in truth_rows if r.get("run_id") and r.get("true_cbm")}
    out = []
    for r in log_rows:
        rid = r["run_id"]
        if r.get("mode") == "demo" or rid not in truth or not r.get("cbm_final"):
            continue
        est, true = float(r["cbm_final"]), truth[rid]
        out.append({"run_id": rid, "estimated": est, "true": true, "error_pct": abs(est - true) / true * 100,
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
    rows = evaluate(read_csv(args.log), read_csv(args.truth) if Path(args.truth).is_file() else [])
    if not rows:
        print("합칠 행이 없습니다. ground_truth.csv 에 'run_id,true_cbm' 을 입력했는지 확인하세요(데모 실행은 제외).")
        return 1
    print("%-18s %6s %9s %9s %9s %6s %s" % ("run_id", "상자", "추정CBM", "실측CBM", "오차%", "초", "보정"))
    for r in rows:
        print("%-18s %6s %9.2f %9.2f %8.1f%% %6s %s" % (r["run_id"], r["n"], r["estimated"], r["true"], r["error_pct"], r["seconds"], "예" if r["calibrated"] else "아니오"))
    mean = sum(r["error_pct"] for r in rows) / len(rows)
    print("평균 오차 %.1f%% (n=%d)" % (mean, len(rows)))
    if not args.no_write:
        p = Path(args.results)
        data = json.loads(p.read_text(encoding="utf-8")) if p.is_file() else {"run_count": 0, "recent": []}
        data["mean_cbm_error_pct"] = round(mean, 1)
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("agent-results.json 의 mean_cbm_error_pct 를 갱신했습니다.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
