// 입고 준비서(공급자 공유) 공통 모듈. 시연 전용: 실제 전송·예약·결제 없음, 저장은 sessionStorage만.
// 이름·전화번호·이메일·상세 주소는 받지도 저장하지도 않습니다(시·도까지만).
(() => {
  'use strict';
  const R = window.ReCap;
  const KEY = 'handoffs';
  const MAX_KEPT = 5;
  const MAX_NOTE = 200;
  const SOURCES = ['공간 찾기', 'Move → 공간', '배차 요청', '목적지 변경'];
  const INBOUND_METHODS = ['직접 운반', '택배·화물 도착', 'ReCap 배차', '미정'];
  const UNLOADING = ['지게차 필요', '수작업 가능', '공급자 확인 요청'];
  const STORAGE_CHIPS = ['적재 단수 제한', '파손 주의', '습기 주의'];
  const OUTBOUND = ['한 번에 전량', '여러 번 나눠', '미정'];
  const ORIGIN_USER = '사용자 입력';
  const ORIGIN_MOVE = 'Move 계산(사진 분석 추정, 실측 확인 필요)';     // inputSource = photo
  const ORIGIN_MOVE_MANUAL = 'Move 계산(직접 입력 치수)';             // inputSource = manual
  const ORIGIN_MOVE_EXAMPLE = 'Move 계산(예시 입력)';                  // inputSource = example
  const ORIGIN_MOVE_UNKNOWN = 'Move 계산(입력 출처 미기록)';            // 출처 기록이 없는 이전 세션 값
  const MOVE_ORIGINS = { photo: ORIGIN_MOVE, manual: ORIGIN_MOVE_MANUAL, example: ORIGIN_MOVE_EXAMPLE };
  const moveOrigin = (move) => MOVE_ORIGINS[move?.inputSource] || ORIGIN_MOVE_UNKNOWN;
  const ORIGIN_DEMO = '시연 예시 값';
  const STATUS = '공급자 확인 대기 (시연)';
  const CARRIER = 'ReCap 제휴 운송사 (시연)';
  const CHECKLIST = ['입고 시간 가능', '하역 장비 준비', '적재 위치 확보', '보관 조건 수용'];
  // 메모에 연락처가 섞여 들어오는 것을 막습니다.
  const PERSONAL = /(\d{2,3}[-.\s]?\d{3,4}[-.\s]?\d{4})|([\w.+-]+@[\w-]+\.[\w.]+)/;

  const text = (value) => (value == null ? '' : String(value).trim());
  const positive = (value) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? n : null; };
  const pick = (value, allowed) => (allowed.includes(value) ? value : '');
  const pad = (n, size = 2) => String(n).padStart(size, '0');

  const loadAll = () => { const items = R.load(KEY); return Array.isArray(items) ? items : []; };

  // 입력 검사: { 필드: 오류 문구 } 를 돌려줍니다(없으면 빈 객체).
  function validate(input = {}) {
    const errors = {};
    const cargo = input.cargo || {};
    if (!SOURCES.includes(input.source)) errors.source = '경로 구분이 올바르지 않습니다.';
    if (!text(input.space?.name)) errors.space = '공간을 선택해 주세요.';
    if (!text(cargo.item)) errors.item = '보관할 품목을 선택해 주세요.';
    if (!positive(cargo.pallets) && !positive(cargo.boxes)) errors.qty = '수량을 팔레트 또는 상자 수로 입력해 주세요.';
    if (!text(input.inbound?.date)) errors.inboundDate = '입고 예정일을 입력해 주세요.';
    if (!INBOUND_METHODS.includes(input.inbound?.method)) errors.inboundMethod = '입고 방법을 선택해 주세요.';
    if (text(input.note).length > MAX_NOTE) errors.note = `메모는 ${MAX_NOTE}자 이내로 적어 주세요.`;
    else if (PERSONAL.test(text(input.note))) errors.note = '메모에 전화번호·이메일 같은 개인정보는 적지 마세요.';
    return errors;
  }

  // 허용한 필드만 복사합니다. 그 밖의 값(이름·연락처 등)은 결과에 들어가지 않습니다.
  function build(input = {}, now = new Date()) {
    const errors = validate(input);
    if (Object.keys(errors).length) {
      const error = new Error('입고 준비서 필수 항목이 비었습니다.');
      error.errors = errors;
      throw error;
    }
    const cargo = input.cargo;
    const move = input.move || null;
    const fromMove = !!(move && Number.isFinite(Number(move.cbm)));
    const useMove = input.origin !== 'demo' && fromMove && input.useMove !== false;
    const origin = input.origin === 'demo' ? ORIGIN_DEMO : useMove ? moveOrigin(move) : ORIGIN_USER;
    const cbm = useMove ? positive(move.cbm) : positive(cargo.cbm);
    const kg = useMove ? positive(move.kg) : positive(cargo.kg);
    const seq = (loadAll().reduce((max, item) => {
      const m = /^RC-\d{6}-(\d{3})$/.exec(item.id || '');
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0)) + 1;
    return {
      id: `RC-${pad(now.getFullYear() % 100)}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(seq, 3)}`,
      source: input.source,
      status: STATUS,
      space: { name: text(input.space.name), region: text(input.space.region) },
      period: { from: text(input.period?.from), to: text(input.period?.to), days: positive(input.period?.days) },
      pallets: positive(input.pallets) || positive(cargo.pallets),
      cargo: {
        item: text(cargo.item),
        qtyPallets: positive(cargo.pallets),
        qtyBoxes: positive(cargo.boxes),
        cbm,
        kg,
        origin
      },
      inbound: {
        date: text(input.inbound.date),
        method: input.inbound.method,
        vehicle: text(input.dispatch?.vehicle || move?.vehicle),
        eta: text(input.eta),
        unloading: pick(input.inbound.unloading, UNLOADING) || '공급자 확인 요청'
      },
      storage: ['상온 기본', ...STORAGE_CHIPS.filter((chip) => (input.storage || []).includes(chip))],
      outbound: pick(input.outbound, OUTBOUND) || '미정',
      note: text(input.note),
      reason: text(input.reason)
    };
  }

  function save(handoff) {
    R.save(KEY, [handoff, ...loadAll().filter((item) => item.id !== handoff.id)].slice(0, MAX_KEPT));
    return handoff;
  }
  const list = () => loadAll();

  // ---- 렌더: 텍스트 노드만 만듭니다(HTML 문자열 삽입 없음) ----
  const el = (tag, className, content) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content != null) node.textContent = content;
    return node;
  };
  const row = (label, ...values) => {
    const dt = el('dt', null, label);
    const dd = el('dd');
    values.forEach((value) => { if (value) dd.append(value); });
    return [dt, dd];
  };
  const qtyText = (cargo) => [cargo.qtyPallets && `팔레트 ${cargo.qtyPallets}`, cargo.qtyBoxes && `상자 ${cargo.qtyBoxes}`].filter(Boolean).join(' / ');
  const sizeText = (cargo) => [cargo.cbm && `${Number(cargo.cbm).toFixed(2)} CBM`, cargo.kg && `${Math.round(cargo.kg).toLocaleString('ko-KR')} kg`].filter(Boolean).join(' · ');

  function render(handoff, target) {
    const card = el('article', 'handoff-card');
    const head = el('header', 'handoff-head');
    head.append(el('b', 'handoff-id numeric', handoff.id), el('span', 'badge', handoff.source), el('span', 'badge handoff-status', handoff.status));
    card.append(head);

    const section = (title, ...nodes) => {
      const box = el('section', 'handoff-section');
      box.append(el('h4', null, title));
      const dl = el('dl', 'summary-table');
      nodes.forEach((pair) => dl.append(...pair));
      box.append(dl);
      card.append(box);
    };
    const c = handoff.cargo;
    const i = handoff.inbound;
    section('예약',
      row('공간', `${handoff.space.name}${handoff.space.region ? ` · ${handoff.space.region}` : ''}`),
      row('이용 기간', handoff.period.from ? `${handoff.period.from} ~ ${handoff.period.to || handoff.period.from}${handoff.period.days ? ` (${handoff.period.days}일)` : ''}` : '미정'),
      row('필요 팔레트', handoff.pallets ? `${handoff.pallets}팔레트` : '공급자와 협의'));
    section('물건',
      row('품목', c.item),
      row('수량', qtyText(c) || '미입력'),
      row('부피·무게', sizeText(c) || '미입력', el('span', 'badge handoff-origin', c.origin)));
    section('입고',
      row('예정 일시', i.date.replace('T', ' ')),
      row('방법', i.method),
      ...(handoff.source === '배차 요청' || handoff.source === '목적지 변경' ? [row('운송', CARRIER)] : []),
      ...(i.vehicle ? [row('차종', i.vehicle)] : []),
      ...(i.eta ? [row('도착 예정', i.eta)] : []),
      row('하역 도움', i.unloading));
    section('보관',
      row('조건', ...handoff.storage.map((chip) => el('span', 'tag', chip))));
    section('출고', row('계획', handoff.outbound));
    const memo = [];
    if (handoff.reason) memo.push(row('변경 사유', handoff.reason));
    memo.push(row('메모', handoff.note || '없음'));
    section('메모', ...memo);

    const checks = el('section', 'handoff-section');
    checks.append(el('h4', null, '공급자 확인 목록 (시연 체크 · 저장 안 함)'));
    const ul = el('ul', 'handoff-checks');
    CHECKLIST.forEach((label) => {
      const li = el('li');
      const labelEl = el('label', 'check');
      const input = el('input');
      input.type = 'checkbox';
      labelEl.append(input, ` ${label}`);
      li.append(labelEl);
      ul.append(li);
    });
    checks.append(ul);
    card.append(checks, el('p', 'handoff-foot', '실제 전송 없음 · 시연'));
    target.replaceChildren(card);
    return card;
  }

  R.handoff = {
    build, validate, save, list, render,
    SOURCES, INBOUND_METHODS, UNLOADING, STORAGE_CHIPS, OUTBOUND, ORIGIN_USER, ORIGIN_MOVE, ORIGIN_MOVE_MANUAL, ORIGIN_MOVE_EXAMPLE, ORIGIN_MOVE_UNKNOWN, ORIGIN_DEMO, MAX_NOTE
  };
})();
