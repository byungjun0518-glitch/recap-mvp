"""도구 1: 이미지 분석. RECAP_VISION_PROVIDER 로 공급자를 고른다(manus 기본, openai 대체).

Manus API v2(https://open.manus.ai/docs/v2/introduction):
  POST /v2/task.create  → task_id,  GET /v2/task.detail → status·credit_usage,
  GET /v2/task.listMessages → 결과(structured_output_result 또는 assistant_message).
  인증 헤더 x-manus-api-key. 사진은 file_data(base64 data URI)로 보낸다.
키 값은 어디에도 출력하거나 저장하지 않는다.
"""
import base64
import json
import mimetypes
import os
import re
import time
from pathlib import Path

MANUS_BASE = "https://api.manus.ai"
OPENAI_URL = "https://api.openai.com/v1/chat/completions"
PROMPT_PATH = Path(__file__).resolve().parent / "prompts" / "vision_prompt.txt"
DEMO_PATH = Path(__file__).resolve().parent / "samples" / "demo_response.json"
TIMEOUT_S = 180
POLL_S = 5

# Manus 구조화 출력 스키마(문서 제약: 모든 객체 additionalProperties=false, 모든 속성 required)
SCHEMA = {
    "type": "object",
    "properties": {
        "reference_object": {"type": "string", "description": "A4, none, 기타 중 하나만"},
        "items": {"type": "array", "items": {
            "type": "object",
            "properties": {"name": {"type": "string"}, "w_cm": {"type": "number"}, "d_cm": {"type": "number"},
                           "h_cm": {"type": "number"}, "qty": {"type": "integer"}, "confidence": {"type": "number"}},
            "required": ["name", "w_cm", "d_cm", "h_cm", "qty", "confidence"],
            "additionalProperties": False}},
        "hidden_or_uncertain": {"type": "string"},
        "overall_confidence": {"type": "number"},
    },
    "required": ["reference_object", "items", "hidden_or_uncertain", "overall_confidence"],
    "additionalProperties": False,
}


def load_env(path):
    """agent/.env 를 읽어 아직 없는 환경변수만 채운다. 값은 출력하지 않는다."""
    p = Path(path)
    if not p.is_file():
        return
    for line in p.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k, v = k.strip(), v.strip().strip('"').strip("'")
        if k and v and k not in os.environ:
            os.environ[k] = v


def extract_json(text):
    """응답 글에서 JSON 객체를 꺼낸다(코드 블록·앞뒤 설명이 붙어도). 실패하면 None."""
    if not isinstance(text, str):
        return None
    text = re.sub(r"```(?:json)?", "", text)
    a, b = text.find("{"), text.rfind("}")
    if a < 0 or b <= a:
        return None
    try:
        obj = json.loads(text[a:b + 1])
    except ValueError:
        return None
    return obj if isinstance(obj, dict) else None


def _data_uri(path):
    mime = mimetypes.guess_type(path.name)[0] or "image/jpeg"
    return mime, "data:%s;base64,%s" % (mime, base64.b64encode(path.read_bytes()).decode("ascii"))


def _ok_json(resp):
    try:
        data = resp.json()
    except ValueError:
        return None, "JSON이 아닌 응답(HTTP %s)" % resp.status_code
    if isinstance(data, dict) and data.get("ok") is False:
        err = data.get("error") or {}
        return None, "%s: %s" % (err.get("code", "error"), err.get("message", ""))
    if resp.status_code >= 400:
        return None, "HTTP %s" % resp.status_code
    return data, None


def _manus_attempt(photos, prompt, key, session, deadline, poll, sleep, now):
    att = {"task_id": None, "status": None, "credit_usage": None, "texts": [], "parsed": None, "error": None}
    headers = {"x-manus-api-key": key, "Content-Type": "application/json"}
    parts = [{"type": "text", "text": prompt}]
    for p in photos:
        mime, uri = _data_uri(p)
        parts.append({"type": "file", "filename": p.name, "mime_type": mime, "file_data": uri})
    body = {"message": {"content": parts}, "structured_output_schema": SCHEMA, "title": "ReCap load analysis"}
    project_id = (os.environ.get("MANUS_PROJECT_ID") or "").strip()
    if project_id:      # 있으면 해당 Manus 프로젝트에 작업을 넣는다(없으면 지금처럼)
        body["project_id"] = project_id
    try:
        data, err = _ok_json(session.post(MANUS_BASE + "/v2/task.create", headers=headers, json=body, timeout=120))
    except Exception as e:  # 네트워크 오류
        att["error"] = "요청 실패: %s" % type(e).__name__
        return att
    if err:
        att["error"] = "task.create " + err
        return att
    att["task_id"] = data.get("task_id")
    # 5초 간격 폴링
    seen_running = False
    while True:
        try:
            d, err = _ok_json(session.get(MANUS_BASE + "/v2/task.detail", headers=headers,
                                          params={"task_id": att["task_id"]}, timeout=30))
        except Exception as e:
            att["error"] = "폴링 실패: %s" % type(e).__name__
            return att
        if err:
            att["error"] = "task.detail " + err
            return att
        task = d.get("task") or {}
        att["status"] = task.get("status")
        if task.get("credit_usage") is not None:
            att["credit_usage"] = task["credit_usage"]
        if att["status"] == "running":
            seen_running = True
        # 생성 직후엔 waiting(대기열)일 수 있어 계속 기다린다. running 을 본 뒤의 waiting 은 에이전트가 응답을 마치고 멈춘 상태라 결과를 읽는다.
        elif att["status"] != "waiting" or seen_running:
            break
        if now() >= deadline:
            att["error"] = "timeout"
            return att
        sleep(poll)
    if att["status"] not in ("stopped", "waiting"):
        att["error"] = "작업이 %s 상태로 끝남(사람 확인 필요)" % att["status"]
        return att
    # 결과 읽기: structured_output_result 우선, 없으면 가장 새 assistant_message
    for i in range(3):
        try:
            m, err = _ok_json(session.get(MANUS_BASE + "/v2/task.listMessages", headers=headers,
                                          params={"task_id": att["task_id"], "order": "desc", "limit": 20}, timeout=30))
        except Exception as e:
            att["error"] = "결과 읽기 실패: %s" % type(e).__name__
            return att
        if err:
            att["error"] = "task.listMessages " + err
            return att
        events = m.get("messages") or []
        structured, texted = None, None
        for ev in events:
            if structured is None and ev.get("type") == "structured_output_result":
                r = ev.get("structured_output_result") or {}
                if r.get("success") and isinstance(r.get("value"), dict):
                    structured = r["value"]
            if texted is None and ev.get("type") == "assistant_message":
                text = (ev.get("assistant_message") or {}).get("content")
                att["texts"].append(text if isinstance(text, str) else "")
                texted = extract_json(text)
        # 구조화 결과가 프롬프트의 'A4|none|기타' 문구를 그대로 돌려주는 일이 있어(실측 확인), 글 응답의 JSON이 유효하면 그쪽을 쓴다
        if texted and str(texted.get("reference_object", "")).strip() in ("A4", "none", "기타") and (
                not structured or str(structured.get("reference_object", "")).strip() not in ("A4", "none", "기타")):
            att["parsed"] = texted
        else:
            att["parsed"] = structured or texted
        if att["parsed"]:
            return att
        if i < 2:
            sleep(2)
    att["error"] = "JSON 파싱 실패"
    return att


def _openai_attempt(photos, prompt, key, model, session):
    att = {"model": model, "usage": None, "texts": [], "parsed": None, "error": None}
    content = [{"type": "text", "text": prompt}]
    for p in photos:
        content.append({"type": "image_url", "image_url": {"url": _data_uri(p)[1]}})
    body = {"model": model, "messages": [{"role": "user", "content": content}],
            "response_format": {"type": "json_object"}}
    try:
        resp = session.post(OPENAI_URL, headers={"Authorization": "Bearer " + key}, json=body, timeout=TIMEOUT_S)
        data = resp.json()
    except Exception as e:
        att["error"] = "요청 실패: %s" % type(e).__name__
        return att
    if resp.status_code >= 400:
        att["error"] = "HTTP %s: %s" % (resp.status_code, (data.get("error") or {}).get("message", "")[:120])
        return att
    att["usage"] = data.get("usage")
    text = ((data.get("choices") or [{}])[0].get("message") or {}).get("content")
    att["texts"].append(text if isinstance(text, str) else "")
    att["parsed"] = extract_json(text)
    if not att["parsed"]:
        att["error"] = "JSON 파싱 실패"
    return att


def analyze(photos, demo=False, provider=None, session=None, sleep=time.sleep, now=time.monotonic,
            timeout=TIMEOUT_S, poll=POLL_S):
    """결과: {provider, parsed(dict|None), attempts[], credits, seconds, error}. 실패하면 parsed=None, 사람 확인으로 넘긴다."""
    started = now()
    if demo:
        parsed = json.loads(DEMO_PATH.read_text(encoding="utf-8"))
        parsed.pop("_note", None)
        return {"provider": "demo", "parsed": parsed, "attempts": [], "credits": None, "seconds": 0.0, "error": None}
    provider = (provider or os.environ.get("RECAP_VISION_PROVIDER") or "manus").lower()
    prompt = PROMPT_PATH.read_text(encoding="utf-8")
    if session is None:
        import requests
        session = requests.Session()
    attempts, error, parsed = [], None, None
    deadline = started + timeout
    for n in range(2):                      # 파싱 실패 시 1회 재시도
        if provider == "manus":
            key = os.environ.get("MANUS_API_KEY", "")
            if not key:
                error = "MANUS_API_KEY 가 없습니다(agent/.env). --demo 로 흐름만 확인할 수 있습니다."
                break
            att = _manus_attempt(photos, prompt, key, session, deadline, poll, sleep, now)
        elif provider == "openai":
            key, model = os.environ.get("OPENAI_API_KEY", ""), os.environ.get("RECAP_MODEL", "")
            if not key or not model:
                error = "OPENAI_API_KEY 또는 RECAP_MODEL 이 없습니다(agent/.env)."
                break
            att = _openai_attempt(photos, prompt, key, model, session)
        else:
            error = "알 수 없는 RECAP_VISION_PROVIDER: %s (manus 또는 openai)" % provider
            break
        attempts.append(att)
        if att["parsed"]:
            parsed = att["parsed"]
            break
        error = att["error"]
        if error == "timeout":
            error = "시간 초과(%d초) — 사람 확인으로 넘깁니다" % timeout
            break
        if error != "JSON 파싱 실패" or now() >= deadline:
            break
    credits = sum(a["credit_usage"] for a in attempts if isinstance(a.get("credit_usage"), (int, float))) if provider == "manus" else None
    if provider == "manus" and not any(a.get("credit_usage") is not None for a in attempts):
        credits = None
    return {"provider": provider, "parsed": parsed, "attempts": attempts, "credits": credits,
            "seconds": round(now() - started, 1), "error": None if parsed else error}
