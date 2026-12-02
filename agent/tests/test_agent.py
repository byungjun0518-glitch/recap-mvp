import csv
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

AGENT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AGENT))
import eval as recap_eval  # noqa: E402
import load_calc  # noqa: E402
import recap_agent  # noqa: E402
import space_match  # noqa: E402
import vision  # noqa: E402

EXAMPLE = [  # 기획/04 문서 4절 검산 예
    {"name": "a", "w_cm": 60, "d_cm": 40, "h_cm": 40, "qty": 24},
    {"name": "b", "w_cm": 45, "d_cm": 35, "h_cm": 30, "qty": 18},
    {"name": "c", "w_cm": 120, "d_cm": 50, "h_cm": 30, "qty": 4},
]


class LoadCalc(unittest.TestCase):
    def test_document_example(self):
        c = load_calc.compute(EXAMPLE)
        self.assertAlmostEqual(c["cbm"], 3.8745, places=4)
        self.assertEqual(f'{c["cbm"]:.2f}', "3.87")
        one = c["vehicles"][0]
        self.assertEqual(one["name"], "1톤")
        self.assertEqual(round(one["usage_pct"]), 65)

    def test_calibration_1_1x(self):
        ratio, rep, how = load_calc.calibration_ratio(EXAMPLE, (66, 44, 44))
        self.assertAlmostEqual(ratio, 1.1, places=6)
        self.assertEqual(rep["name"], "a")
        c = load_calc.compute(EXAMPLE, ratio=ratio)
        self.assertEqual(f'{c["cbm"]:.2f}', "5.16")
        self.assertEqual(round(c["vehicles"][0]["usage_pct"]), 86)

    def test_representative_by_name_not_by_qty(self):
        # 20261202-161117 의 결함: 수량이 가장 많은 Pulio 가 대표로 뽑혀 LEADVAULT 실측이 엉뚱한 품목에 적용됐다
        items = [{"name": "소형 갈색 골판지 상자", "w_cm": 30, "d_cm": 25, "h_cm": 28, "qty": 1},
                 {"name": "보라색·흰색 Pulio 상자", "w_cm": 42, "d_cm": 30, "h_cm": 23, "qty": 5},
                 {"name": "LEADVAULT 대형 골판지 상자", "w_cm": 80, "d_cm": 30, "h_cm": 65, "qty": 1}]
        ratio, rep, how = load_calc.calibration_ratio(items, (53, 27, 44), "leadvault")
        self.assertIn("LEADVAULT", rep["name"])
        self.assertAlmostEqual(ratio, (53 * 27 * 44 / (80 * 30 * 65)) ** (1 / 3), places=6)
        self.assertIn("포함", how)

    def test_no_match_raises_instead_of_guessing(self):
        items = [{"name": "a", "w_cm": 10, "d_cm": 10, "h_cm": 10, "qty": 9}, {"name": "b", "w_cm": 50, "d_cm": 27, "h_cm": 44, "qty": 1}]
        with self.assertRaises(load_calc.NoRepresentative):         # 부피가 가까운 b 로 대신 고르지 않는다
            load_calc.calibration_ratio(items, (53, 27, 44), "없는이름")
        with self.assertRaises(load_calc.NoRepresentative):
            load_calc.calibration_ratio(items, (53, 27, 44), "7")      # 번호 범위 밖
        _, rep, how = load_calc.calibration_ratio(items, (53, 27, 44), "2")
        self.assertEqual((rep["name"], how), ("b", "번호 2 지정"))
        _, rep, how = load_calc.calibration_ratio(items, (53, 27, 44))   # 옵션 없음 → 수량 최다, 그 사실을 how 에 남김
        self.assertEqual(rep["name"], "a")
        self.assertIn("수량", how)

    def test_site_default_values(self):  # 사이트 Move 기본값: 4.40 CBM · 552 kg
        boxes = [{"w_cm": 60, "d_cm": 40, "h_cm": 40, "qty": 40}, {"w_cm": 45, "d_cm": 35, "h_cm": 30, "qty": 8},
                 {"w_cm": 120, "d_cm": 50, "h_cm": 30, "qty": 1}]
        self.assertEqual(f'{sum(load_calc.item_cbm(b) for b in boxes):.2f}', "4.40")

    def test_pallet_rounds_up_and_uses_units_json(self):
        self.assertEqual(load_calc.pallet_cbm(), 1.452)
        self.assertEqual(load_calc.compute([{"w_cm": 100, "d_cm": 100, "h_cm": 100, "qty": 1}])["pallets"], 1)
        self.assertEqual(load_calc.compute([{"w_cm": 100, "d_cm": 100, "h_cm": 146, "qty": 1}])["pallets"], 2)   # 1.46 > 1.452

    def test_weight_assumption_and_overweight(self):
        c = load_calc.compute(EXAMPLE)
        self.assertTrue(c["kg_assumed"])
        self.assertEqual(c["kg"], 460)  # 46개 × 10kg
        heavy = load_calc.compute(EXAMPLE, kg_each=40)   # 1,840 kg
        self.assertTrue(heavy["vehicles"][0]["overweight"])
        self.assertNotEqual(heavy["recommended"]["name"], "1톤")

    def test_too_big(self):
        c = load_calc.compute([{"w_cm": 100, "d_cm": 100, "h_cm": 100, "qty": 200}])
        self.assertIsNone(c["recommended"])


class SiteConsistency(unittest.TestCase):
    """agent 데이터가 사이트(assets/js/data.js)와 같은 값인지 대조."""

    def setUp(self):
        self.js = (AGENT.parent / "assets" / "js" / "data.js").read_text(encoding="utf-8")

    def test_vehicles_match_site(self):
        site = re.findall(r"name: '([^']+)', length: ([\d.]+), width: ([\d.]+), height: ([\d.]+)", self.js)
        max_kg = dict(re.findall(r"'([^']+)': (\d+)", re.search(r"MAX_KG = \{(.*?)\}", self.js).group(1)))
        _, mine = load_calc.load_vehicles()
        self.assertEqual([(v["name"], v["length_m"], v["width_m"], v["height_m"], v["max_kg"]) for v in mine],
                         [(n, float(l), float(w), float(h), int(max_kg[n])) for n, l, w, h in site])

    def test_spaces_match_site(self):
        site = re.findall(r"id: '(\w)', name: '([^']+)', region: '([^']+)', area: (\d+), pallets: (\d+)", self.js)
        mine = load_calc.load_json(AGENT / "data" / "spaces.json")["spaces"]
        self.assertEqual([(s["id"], s["name"], s["region"], str(s["area"]), str(s["pallets"])) for s in mine], list(site))
        maps = re.findall(r"map: \{ x: ([\d.]+), y: ([\d.]+)", self.js)
        self.assertEqual([(s["map_x"], s["map_y"]) for s in mine], [(float(x), float(y)) for x, y in maps])


class SpaceMatch(unittest.TestCase):
    def test_nearest_first_and_capacity(self):
        res, has = space_match.match(4, "인제")
        self.assertTrue(has)
        self.assertEqual(len(res), 3)
        self.assertEqual(res[0]["id"], "e")   # 춘천이 인제에서 가장 가깝다
        self.assertEqual([r["distance_km"] for r in res], sorted(r["distance_km"] for r in res))
        res, _ = space_match.match(10, "서울")
        self.assertNotIn("b", [r["id"] for r in res])   # 8팔레트 < 10

    def test_unknown_destination_and_date(self):
        res, has = space_match.match(2, "아무도모름")
        self.assertFalse(has)
        self.assertTrue(all(r["distance_km"] is None for r in res))
        res, _ = space_match.match(2, "서울", date="2027-03-15")
        self.assertNotIn("c", [r["id"] for r in res])   # 가평은 2027-02-28까지


class Vision(unittest.TestCase):
    def test_extract_json(self):
        self.assertEqual(vision.extract_json('```json\n{"a": 1}\n```'), {"a": 1})
        self.assertEqual(vision.extract_json('결과입니다 {"a": {"b": 2}} 끝'), {"a": {"b": 2}})
        self.assertIsNone(vision.extract_json("JSON 없음"))
        self.assertIsNone(vision.extract_json("{깨진"))

    def test_demo_response(self):
        r = vision.analyze([], demo=True)
        self.assertEqual(r["provider"], "demo")
        self.assertEqual(len(r["parsed"]["items"]), 3)

    def test_missing_key_is_reported_without_network(self):
        import os
        old = os.environ.pop("MANUS_API_KEY", None)
        try:
            r = vision.analyze([Path(__file__)], provider="manus", session=object())
            self.assertIsNone(r["parsed"])
            self.assertIn("MANUS_API_KEY", r["error"])
        finally:
            if old:
                os.environ["MANUS_API_KEY"] = old


class FakeResp:
    def __init__(self, data, status=200):
        self._d, self.status_code = data, status

    def json(self):
        return self._d


class FakeManus:
    """task.create → running 2번 → stopped → listMessages. scripts 로 응답 순서를 고른다."""

    def __init__(self, messages_by_task, running_polls=2, credit=7, first="running"):
        self.messages_by_task, self.running_polls, self.credit, self.first = messages_by_task, running_polls, credit, first
        self.created, self.polls, self.bodies, self.headers_seen = 0, 0, [], set()

    def post(self, url, headers=None, json=None, timeout=None):
        assert url.endswith("/v2/task.create")
        self.headers_seen.add(headers.get("x-manus-api-key"))
        self.bodies.append(json)
        self.created += 1
        self.polls = 0
        return FakeResp({"ok": True, "task_id": "t%d" % self.created})

    def get(self, url, headers=None, params=None, timeout=None):
        tid = params["task_id"]
        if url.endswith("/v2/task.detail"):
            self.polls += 1
            st = ("running" if self.polls > 1 else self.first) if self.polls <= self.running_polls else "stopped"
            return FakeResp({"ok": True, "task": {"id": tid, "status": st, "credit_usage": self.credit if st == "stopped" else None}})
        if url.endswith("/v2/task.listMessages"):
            return FakeResp({"ok": True, "messages": self.messages_by_task[int(tid[1:]) - 1]})
        raise AssertionError(url)


GOOD = {"reference_object": "A4", "items": [{"name": "x", "w_cm": 10, "d_cm": 10, "h_cm": 10, "qty": 1, "confidence": 0.9}],
        "hidden_or_uncertain": "", "overall_confidence": 0.9}


class ManusFlow(unittest.TestCase):
    def setUp(self):
        import os
        os.environ["MANUS_API_KEY"] = "test-key-not-real"
        self.addCleanup(os.environ.pop, "MANUS_API_KEY", None)
        self.photo = Path(tempfile.mkdtemp()) / "p.jpg"
        self.photo.write_bytes(b"\xff\xd8\xff fake")
        self.sleeps = []

    def run_analyze(self, fake, **kw):
        t = [0.0]
        def sleep(s):
            self.sleeps.append(s)
            t[0] += s
        return vision.analyze([self.photo], provider="manus", session=fake, sleep=sleep, now=lambda: t[0], **kw)

    def test_structured_output_and_polling_and_credits(self):
        fake = FakeManus([[{"type": "structured_output_result", "structured_output_result": {"success": True, "value": GOOD}}]])
        r = self.run_analyze(fake)
        self.assertEqual(r["parsed"], GOOD)
        self.assertEqual(r["credits"], 7)
        self.assertEqual(self.sleeps, [5, 5])                       # 5초 간격 폴링
        body = fake.bodies[0]
        part = body["message"]["content"][1]
        self.assertEqual(part["type"], "file")
        self.assertTrue(part["file_data"].startswith("data:image/jpeg;base64,"))   # base64 data URI
        self.assertIn("structured_output_schema", body)
        self.assertEqual(fake.headers_seen, {"test-key-not-real"})

    def test_project_id_sent_only_when_set(self):
        import os
        msgs = [[{"type": "structured_output_result", "structured_output_result": {"success": True, "value": GOOD}}]]
        os.environ.pop("MANUS_PROJECT_ID", None)
        fake = FakeManus(msgs)
        self.run_analyze(fake)
        self.assertNotIn("project_id", fake.bodies[0])
        os.environ["MANUS_PROJECT_ID"] = "proj-test"
        self.addCleanup(os.environ.pop, "MANUS_PROJECT_ID", None)
        fake = FakeManus(msgs)
        self.run_analyze(fake)
        self.assertEqual(fake.bodies[0]["project_id"], "proj-test")

    def test_initial_waiting_keeps_polling(self):
        # 실제 API는 task.create 직후 status 가 waiting 으로 올 수 있다(실측)
        fake = FakeManus([[{"type": "structured_output_result", "structured_output_result": {"success": True, "value": GOOD}}]], first="waiting")
        r = self.run_analyze(fake)
        self.assertEqual(r["parsed"], GOOD)

    def test_placeholder_reference_uses_text_json(self):
        # 구조화 결과가 'A4|none|기타' 문구를 그대로 돌려준 경우(실측) 글 응답의 유효한 JSON을 쓴다
        bad = dict(GOOD, reference_object="A4|none|기타")
        msgs = [{"type": "structured_output_result", "structured_output_result": {"success": True, "value": bad}},
                {"type": "assistant_message", "assistant_message": {"content": json.dumps(GOOD)}}]
        self.assertEqual(self.run_analyze(FakeManus([msgs]))["parsed"]["reference_object"], "A4")

    def test_falls_back_to_assistant_text(self):
        fake = FakeManus([[{"type": "assistant_message", "assistant_message": {"content": "```json\n" + json.dumps(GOOD) + "\n```"}}]])
        self.assertEqual(self.run_analyze(fake)["parsed"], GOOD)

    def test_parse_failure_retries_once_then_hands_to_human(self):
        bad = [{"type": "assistant_message", "assistant_message": {"content": "죄송합니다 JSON이 아님"}}]
        fake = FakeManus([bad, bad])
        r = self.run_analyze(fake)
        self.assertIsNone(r["parsed"])
        self.assertEqual(fake.created, 2)                           # 정확히 1회 재시도
        self.assertEqual(r["credits"], 14)
        self.assertIn("파싱", r["error"])

    def test_retry_succeeds(self):
        bad = [{"type": "assistant_message", "assistant_message": {"content": "깨짐"}}]
        good = [{"type": "structured_output_result", "structured_output_result": {"success": True, "value": GOOD}}]
        r = self.run_analyze(FakeManus([bad, good]))
        self.assertEqual(r["parsed"], GOOD)

    def test_timeout_over_180s(self):
        fake = FakeManus([[]], running_polls=10**6)
        r = self.run_analyze(fake)
        self.assertIsNone(r["parsed"])
        self.assertIn("시간 초과", r["error"])
        self.assertEqual(fake.created, 1)                           # 시간 초과는 재시도하지 않음
        self.assertLessEqual(sum(self.sleeps), 185)


class Flow(unittest.TestCase):
    def run_agent(self, argv, answers=None, tmp=None):
        tmp = tmp or Path(tempfile.mkdtemp())
        runs, results = tmp / "runs", tmp / "agent-results.json"
        results.write_text(json.dumps({"run_count": 0, "mean_cbm_error_pct": None, "recent": []}))
        it = iter(answers or [])
        code = recap_agent.main(argv, runs_dir=runs, results_path=results, ask=lambda _p="": next(it))
        return code, runs, results

    def test_demo_yes_end_to_end(self):
        code, runs, results = self.run_agent(["--demo", "--from", "서울", "--to", "인제", "--yes"])
        self.assertEqual(code, 0)
        run = next(p for p in runs.iterdir() if p.is_dir())
        for name in ("input.json", "ai_raw.json", "result.json", "draft.md"):
            self.assertTrue((run / name).is_file(), name)
        res = json.loads((run / "result.json").read_text())
        self.assertEqual(f'{res["cbm_final"]:.2f}', "3.87")
        self.assertEqual(res["pallets"], 3)
        self.assertEqual(res["recommended"], "1톤")
        self.assertIn("1톤", (run / "draft.md").read_text())
        rows = list(csv.DictReader(open(runs / "log.csv", encoding="utf-8")))
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["mode"], "demo")
        self.assertEqual(json.loads(results.read_text())["run_count"], 0)    # 데모는 사이트 기록을 바꾸지 않음

    def test_demo_measure_calibration(self):
        _, runs, _ = self.run_agent(["--demo", "--to", "서울", "--measure", "66x44x44", "--yes"])
        run = next(p for p in runs.iterdir() if p.is_dir())
        res = json.loads((run / "result.json").read_text())
        self.assertEqual(f'{res["cbm_final"]:.2f}', "5.16")
        self.assertEqual(res["status"], "완료")

    def _seed_run(self, runs, run_id, items):
        d = runs / run_id
        d.mkdir(parents=True)
        parsed = {"reference_object": "none", "items": items, "hidden_or_uncertain": "", "overall_confidence": 0.4}
        (d / "ai_raw.json").write_text(json.dumps({"provider": "manus", "parsed": parsed, "attempts": [], "credits": 8}), encoding="utf-8")

    P3 = [{"name": "소형 갈색 골판지 상자", "w_cm": 30, "d_cm": 25, "h_cm": 28, "qty": 1, "confidence": 0.42},
          {"name": "보라색·흰색 Pulio 상자", "w_cm": 42, "d_cm": 30, "h_cm": 23, "qty": 5, "confidence": 0.48},
          {"name": "LEADVAULT 대형 골판지 상자", "w_cm": 80, "d_cm": 30, "h_cm": 65, "qty": 1, "confidence": 0.38}]

    def test_reuse_with_measure_item(self):
        tmp = Path(tempfile.mkdtemp())
        self._seed_run(tmp / "runs", "20260101-000000", self.P3)
        real_analyze = vision.analyze
        vision.analyze = lambda *a, **k: (_ for _ in ()).throw(AssertionError("Manus 를 부르면 안 됨"))
        self.addCleanup(setattr, vision, "analyze", real_analyze)
        code, runs, results = self.run_agent(["--reuse", "20260101-000000", "--to", "서울", "--measure", "53x27x44",
                                              "--measure-item", "LEADVAULT", "--yes"], tmp=tmp)
        self.assertEqual(code, 0)
        new = next(p for p in runs.iterdir() if p.is_dir() and p.name != "20260101-000000")
        res = json.loads((new / "result.json").read_text())
        self.assertIn("LEADVAULT", res["calibration"]["representative"])
        self.assertIn("LEADVAULT", res["calibration"]["selected_by"])
        self.assertAlmostEqual(res["calibration"]["ratio"], 0.7388, places=3)
        self.assertEqual(json.loads((new / "ai_raw.json").read_text())["reused_from"], "20260101-000000")
        row = list(csv.DictReader(open(runs / "log.csv", encoding="utf-8")))[0]
        self.assertEqual((row["provider"], row["credits"], row["mode"]), ("reuse", "0", "real"))
        self.assertEqual(json.loads(results.read_text())["run_count"], 0)    # 재계산은 새 실행 수로 세지 않음
        self.assertIn("LEADVAULT", (new / "draft.md").read_text() + json.dumps(res, ensure_ascii=False))

    P3B = [{"name": "대형 갈색 직사각형 상자", "w_cm": 40, "d_cm": 70, "h_cm": 50, "qty": 3, "confidence": 0.4},
           {"name": "보라색 Pulio 상자", "w_cm": 50, "d_cm": 35, "h_cm": 18, "qty": 3, "confidence": 0.45},
           {"name": "소형 갈색 상자", "w_cm": 28, "d_cm": 23, "h_cm": 22, "qty": 1, "confidence": 0.35}]

    def test_reuse_measure_item_by_word_matches_big_box(self):
        tmp = Path(tempfile.mkdtemp())
        self._seed_run(tmp / "runs", "20260101-000001", self.P3B)
        code, runs, results = self.run_agent(["--reuse", "20260101-000001", "--measure", "53x27x44", "--measure-item", "대형", "--yes"], tmp=tmp)
        self.assertEqual(code, 0)
        new = next(p for p in runs.iterdir() if p.is_dir() and p.name != "20260101-000001")
        res = json.loads((new / "result.json").read_text())
        self.assertEqual(res["calibration"]["representative"], "대형 갈색 직사각형 상자")
        self.assertEqual(f'{res["cbm_final"]:.3f}', "0.238")

    def test_measure_item_not_found_stops_in_yes_mode(self):
        tmp = Path(tempfile.mkdtemp())
        self._seed_run(tmp / "runs", "20260101-000002", self.P3B)
        import io, contextlib
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code, runs, results = self.run_agent(["--reuse", "20260101-000002", "--measure", "53x27x44", "--measure-item", "LEADVAULT", "--yes"], tmp=tmp)
        self.assertEqual(code, 2)
        out = buf.getvalue()
        self.assertIn("1. 대형 갈색 직사각형 상자", out)           # 번호·이름·추정 치수 목록
        self.assertIn("40×70×50", out)
        new = next(p for p in runs.iterdir() if p.is_dir() and p.name != "20260101-000002")
        self.assertFalse((new / "draft.md").exists())
        rows = list(csv.DictReader(open(runs / "log.csv", encoding="utf-8")))
        self.assertTrue(rows[-1]["status"].startswith("중단"))

    def test_measure_item_by_number_and_interactive_pick(self):
        tmp = Path(tempfile.mkdtemp())
        self._seed_run(tmp / "runs", "20260101-000003", self.P3B)
        code, runs, _ = self.run_agent(["--reuse", "20260101-000003", "--measure", "53x27x44", "--measure-item", "1", "--yes"], tmp=tmp)
        self.assertEqual(code, 0)
        # 대화형: 안 걸리면 번호를 물어본다 (ask 가 있으면 interactive)
        tmp2 = Path(tempfile.mkdtemp())
        self._seed_run(tmp2 / "runs", "20260101-000004", self.P3B)
        code, runs2, _ = self.run_agent(["--reuse", "20260101-000004", "--measure", "53x27x44", "--measure-item", "없음"], answers=["1", "y"], tmp=tmp2)
        self.assertEqual(code, 0)
        new = next(p for p in runs2.iterdir() if p.is_dir() and p.name != "20260101-000004")
        self.assertEqual(json.loads((new / "result.json").read_text())["calibration"]["representative"], "대형 갈색 직사각형 상자")

    def test_reuse_not_in_site_recent(self):
        tmp = Path(tempfile.mkdtemp())
        self._seed_run(tmp / "runs", "20260101-000005", self.P3B)
        code, runs, results = self.run_agent(["--reuse", "20260101-000005", "--yes"], tmp=tmp)
        self.assertEqual(code, 0)
        data = json.loads(results.read_text())
        self.assertEqual((data["run_count"], data["recent"]), (0, []))

    def test_reuse_missing_run(self):
        code, _, _ = self.run_agent(["--reuse", "없는기록", "--yes"])
        self.assertEqual(code, 2)

    def test_demo_publish_marks_demo(self):
        _, _, results = self.run_agent(["--demo", "--to", "서울", "--yes", "--publish"])
        data = json.loads(results.read_text())
        self.assertEqual(data["recent"][0]["status"].split(" · ")[0], "시연(데모) 실행")
        self.assertEqual(data["recent"][0]["boxes"][0]["length_cm"], 60)
        self.assertEqual(data["run_count"], 0)      # 데모는 --publish 여도 실행 수에 세지 않음

    def test_confirm_n_saves_no_draft(self):
        code, runs, _ = self.run_agent(["--demo", "--to", "서울"], answers=["n"])
        self.assertEqual(code, 1)
        run = next(p for p in runs.iterdir() if p.is_dir())
        self.assertFalse((run / "draft.md").exists())

    def test_edit_quantity_then_yes(self):
        code, runs, _ = self.run_agent(["--demo", "--to", "서울"], answers=["수정", "3 10", "", "y"])
        self.assertEqual(code, 0)
        run = next(p for p in runs.iterdir() if p.is_dir())
        res = json.loads((run / "result.json").read_text())
        self.assertEqual(res["items"][2]["qty"], 10)
        self.assertEqual(res["items"][2]["source"], "user")

    def test_validation_flags(self):
        parsed = {"reference_object": "none", "overall_confidence": 0.5,
                  "items": [{"name": "음수", "w_cm": -1, "d_cm": 3, "h_cm": 3, "qty": 1, "confidence": 0.9},
                            {"name": "빈값", "w_cm": None, "d_cm": 3, "h_cm": 3, "qty": 1, "confidence": 0.9},
                            {"name": "낮음", "w_cm": 3, "d_cm": 3, "h_cm": 3, "qty": 2, "confidence": 0.4}]}
        items, problems = recap_agent.clean_items(parsed)
        self.assertEqual([i["name"] for i in items], ["낮음"])
        self.assertEqual(len(problems), 2)
        reasons = recap_agent.check_reasons(items, problems, parsed)
        text = " ".join(reasons)
        self.assertIn("신뢰도 0.40", text)
        self.assertIn("전체 신뢰도", text)
        self.assertIn("기준 물체", text)

    def test_unresolved_checks_mark_needs_human(self):
        import unittest.mock as mock
        low = {"reference_object": "none", "overall_confidence": 0.9,
               "items": [{"name": "상자", "w_cm": 50, "d_cm": 40, "h_cm": 30, "qty": 5, "confidence": 0.9}]}
        with mock.patch.object(vision, "analyze", return_value={"provider": "demo", "parsed": low, "attempts": [], "credits": None, "seconds": 0, "error": None}):
            code, runs, _ = self.run_agent(["--demo", "--to", "서울", "--yes"])
        run = next(p for p in runs.iterdir() if p.is_dir())
        self.assertTrue((run / "draft.md").read_text().startswith("> **⚠ 사람 확인 필요**"))
        self.assertEqual(json.loads((run / "result.json").read_text())["status"], "확인 필요")

    def test_ai_failure_stops_without_inventing_numbers(self):
        import unittest.mock as mock
        with mock.patch.object(vision, "analyze", return_value={"provider": "manus", "parsed": None, "attempts": [], "credits": None, "seconds": 1, "error": "timeout"}):
            tmp = Path(tempfile.mkdtemp())
            p = tmp / "a.jpg"; p.write_bytes(b"x")
            code, runs, results = self.run_agent([str(p), "--to", "서울", "--yes"], tmp=tmp)
        self.assertEqual(code, 3)
        rows = list(csv.DictReader(open(runs / "log.csv", encoding="utf-8")))
        self.assertTrue(rows[0]["status"].startswith("중단"))
        self.assertEqual(json.loads(results.read_text())["recent"], [])

    def test_real_run_updates_site_results_and_copies_photos(self):
        import unittest.mock as mock
        tmp = Path(tempfile.mkdtemp())
        p = tmp / "a.jpg"; p.write_bytes(b"x")
        ai = {"provider": "manus", "parsed": GOOD, "attempts": [], "credits": 12, "seconds": 30, "error": None}
        with mock.patch.object(vision, "analyze", return_value=ai):
            code, runs, results = self.run_agent([str(p), "--from", "서울", "--to", "인제", "--yes", "--kg-each", "5"], tmp=tmp)
        self.assertEqual(code, 0)
        data = json.loads(results.read_text())
        self.assertEqual(data["run_count"], 1)
        self.assertEqual(data["recent"][0]["box_count"], 1)
        self.assertEqual(data["recent"][0]["boxes"][0]["kg_each"], 5.0)
        self.assertNotIn("demo", data["recent"][0])
        run = next(d for d in runs.iterdir() if d.is_dir())
        self.assertTrue((run / "photos" / "a.jpg").is_file())
        self.assertEqual(list(csv.DictReader(open(runs / "log.csv", encoding="utf-8")))[0]["credits"], "12")


class Eval(unittest.TestCase):
    def test_error_table_excludes_demo(self):
        log = [{"run_id": "r1", "mode": "real", "cbm_final": "4.4", "ratio": "1.0", "seconds": "30", "box_count": "49"},
               {"run_id": "r2", "mode": "demo", "cbm_final": "3.87", "ratio": "1.0"},
               {"run_id": "r3", "mode": "real", "cbm_final": "5.0", "ratio": "1.1", "seconds": "40", "box_count": "10"}]
        truth = [{"run_id": "r1", "true_cbm": "4.0"}, {"run_id": "r2", "true_cbm": "3.0"}, {"run_id": "r3", "true_cbm": "5.0"}]
        rows = recap_eval.evaluate(log, truth)
        self.assertEqual([r["run_id"] for r in rows], ["r1", "r3"])
        self.assertAlmostEqual(rows[0]["error_pct"], 10.0)
        self.assertAlmostEqual(rows[1]["error_pct"], 0.0)
        self.assertTrue(rows[1]["calibrated"])

    def test_uses_unrounded_cbm_from_result_json(self):
        d = Path(tempfile.mkdtemp())
        (d / "r1").mkdir()
        (d / "r1" / "result.json").write_text(json.dumps({"cbm_final": 0.23776465}), encoding="utf-8")
        rows = recap_eval.evaluate([{"run_id": "r1", "mode": "real", "cbm_final": "0.238"}], [{"run_id": "r1", "true_cbm": "0.2279"}], d)
        self.assertEqual(f'{rows[0]["error_pct"]:.1f}', "4.3")           # log.csv 반올림값(0.238)이면 4.4 가 됨

    def test_recent_excludes_defective_reuse_demo(self):
        d = Path(tempfile.mkdtemp())
        log = []
        for rid, prov, mode in (("r1", "manus", "real"), ("r2", "manus", "real"), ("r3", "reuse", "real"), ("r4", "manus", "demo"), ("r5", "manus", "real")):
            (d / rid).mkdir()
            (d / rid / "result.json").write_text(json.dumps({"cbm_final": 0.5, "recommended": "1톤", "flags": [], "items": [
                {"name": "x", "w_cm": 1, "d_cm": 1, "h_cm": 1, "qty": 1, "confidence": 0.5}]}), encoding="utf-8")
            log.append({"run_id": rid, "run_at": "t", "mode": mode, "provider": prov, "status": "완료", "box_count": "1"})
        truth = [{"run_id": "r5", "condition": "A4없음+실측1개(결함)"}]
        got = recap_eval.recent_from_log(log, truth, d)
        self.assertEqual(len(got), 2)                                     # r1, r2 만: r3 reuse, r4 demo, r5 결함 제외

    def test_condition_groups_and_site_basis(self):
        log = [{"run_id": "a", "mode": "real", "cbm_final": "1.1"}, {"run_id": "b", "mode": "real", "cbm_final": "1.3"},
               {"run_id": "c", "mode": "real", "cbm_final": "3.0"}]
        truth = [{"run_id": "a", "pile_id": "P1", "condition": "A4있음", "true_cbm": "1"},
                 {"run_id": "b", "pile_id": "P1", "condition": "A4있음", "true_cbm": "1"},
                 {"run_id": "c", "pile_id": "P2", "condition": "A4없음", "true_cbm": "1"}]
        groups = recap_eval.by_condition(recap_eval.evaluate(log, truth))
        self.assertEqual(sorted(groups), ["A4없음", "A4있음"])
        flawed = recap_eval.by_condition([{"cond": "A4없음+실측1개(결함)", "error_pct": 500.0}, {"cond": "A4있음", "error_pct": 10.0}])
        self.assertEqual(list(flawed), ["A4있음"])                       # (결함) 조건은 요약에서 빠짐
        self.assertAlmostEqual(sum(groups["A4있음"]) / 2, 20.0)       # 사이트에는 A4있음 평균만
        import tempfile
        d = Path(tempfile.mkdtemp())
        (d / "log.csv").write_text("run_id,mode,cbm_final\na,real,1.1\nb,real,1.3\nc,real,3.0\n", encoding="utf-8")
        (d / "gt.csv").write_text("run_id,pile_id,condition,true_cbm\na,P1,A4있음,1\nb,P1,A4있음,1\nc,P2,A4없음,1\n", encoding="utf-8")
        (d / "res.json").write_text('{"run_count": 3, "recent": []}', encoding="utf-8")
        recap_eval.main(["--log", str(d / "log.csv"), "--truth", str(d / "gt.csv"), "--results", str(d / "res.json")])
        res = json.loads((d / "res.json").read_text(encoding="utf-8"))
        self.assertEqual(res["mean_cbm_error_pct"], 20.0)
        self.assertEqual(res["error_basis"], "A4 기준 촬영 n=2")


if __name__ == "__main__":
    unittest.main(verbosity=2)
