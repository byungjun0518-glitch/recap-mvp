(() => {
  'use strict';
  const { q, qa, closest, clone, set, spaces } = window.ReCap;
  // 배송 현황(시연). 현재 위치 기준 시각과 남은 시간은 모두 시연 가정값입니다.
  // 실서비스: 기사님 동의 후 기사 앱·내비의 위치와 예상 도착 시간을 연동하는 구조를 검토(현재 연동 없음).
  const BASE_MIN = 10 * 60 + 40; // 위치 기준 시각 10:40 (시연)
  const ORIGINAL = { name: '서울 (기존 목적지)', min: 110, km: 75 };
  // 현재 위치(춘천 진입 전)에서 각 후보까지 개략 소요(시연 가정).
  const ROUTE = { e: { min: 15, km: 10 }, c: { min: 40, km: 30 }, d: { min: 65, km: 55 } };
  const candidates = spaces.filter((space) => space.reroute && ROUTE[space.id])
    .sort((a, b) => ROUTE[a.id].min - ROUTE[b.id].min);

  let selected = candidates[0].id; // 후보 id 또는 'custom'
  let customName = '';
  let approvals = { space: '대기', carrier: '대기' };
  let finalized = null; // 변경 완료된 목적지 정보
  let units = null;

  const clock = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  const remain = (min) => (min >= 60 ? `약 ${Math.floor(min / 60)}시간${min % 60 ? ` ${min % 60}분` : ''} 남음` : `약 ${min}분 남음`);
  const target = () => {
    if (selected === 'custom') return { name: customName, min: null, km: null };
    const space = spaces.find((item) => item.id === selected);
    return { name: space.name, ...ROUTE[space.id] };
  };

  function renderEta() {
    const current = finalized || ORIGINAL;
    set(document, 'eta-dest', current.name);
    if (current.min == null) {
      set(document, 'eta-time', '확인 중');
      set(document, 'eta-remain', '제휴 운송사 경로 확인 후 표시');
      set(document, 'eta-distance', '제휴 운송사 확인 후 표시');
    } else {
      set(document, 'eta-time', clock(BASE_MIN + current.min));
      set(document, 'eta-remain', remain(current.min));
      set(document, 'eta-distance', `약 ${current.km} km (개략)`);
    }
    set(document, 'track-dest', current.name);
    set(document, 'track-arrive', current.min == null ? '확인 중' : clock(BASE_MIN + current.min));
    set(document, 'track-dest-note', finalized ? '변경된 목적지 · 도착 예정 (시연)' : '도착 예정');

    const preview = q('eta-preview');
    const next = target();
    if (finalized || (selected === 'custom' && !customName)) { preview.hidden = true; return; }
    preview.hidden = false;
    if (next.min == null) {
      preview.textContent = `변경 검토 중: ${next.name} · 도착 예정은 제휴 운송사 경로 확인 후 표시`;
    } else {
      const diff = ORIGINAL.min - next.min;
      preview.textContent = `변경 시 ${next.name} 도착 예정 ${clock(BASE_MIN + next.min)} (기존보다 ${diff}분 빠름) · 양측 승인 전까지 기존 목적지 유지`;
    }
  }

  // 공간 공급자 행 아래에 공유될 입고 준비서를 보여 줍니다(ReCap 등록 공간 후보일 때만).
  const isoDay = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  function buildHandoff() {
    if (selected === 'custom') return null;
    const space = spaces.find((item) => item.id === selected);
    const route = ROUTE[space.id];
    const move = window.ReCap.load('move');
    const hasMove = Number.isFinite(move?.cbm) && Number.isFinite(move?.kg);
    const day = isoDay(new Date());
    return window.ReCap.handoff.build({
      source: '목적지 변경',
      space: { name: space.name, region: space.region },
      period: { from: day, to: '', days: null },
      pallets: hasMove && Number.isFinite(units?.pallet_cbm) ? Math.ceil(move.cbm / units.pallet_cbm) : 4,
      cargo: { item: '박스·행사 물품', pallets: hasMove && Number.isFinite(units?.pallet_cbm) ? Math.ceil(move.cbm / units.pallet_cbm) : 4 },
      move: hasMove ? move : null,
      origin: hasMove ? undefined : 'demo',
      inbound: { date: `${day} ${clock(BASE_MIN + route.min)}`, method: 'ReCap 배차', unloading: '공급자 확인 요청' },
      dispatch: { vehicle: hasMove ? move.vehicle || '' : '' },
      eta: `${clock(BASE_MIN + route.min)} (현재 위치 기준 시연 가정)`,
      reason: '기존 서울 수령 공간 이용 불가(10:32 알림)로 목적지 변경 검토'
    });
  }
  function attachHandoff(row, key) {
    const details = q('approval-handoff', row);
    if (key !== 'space') return;
    if (selected === 'custom') {
      const note = document.createElement('p');
      note.className = 'handoff-none';
      note.textContent = 'ReCap 등록 공간이 아니어서 공급자 공유 없음';
      details.replaceWith(note);
      return;
    }
    details.hidden = false;
    window.ReCap.handoff.render(buildHandoff(), q('approval-handoff-body', details));
  }

  function render() {
    q('reroute-candidates').replaceChildren(...candidates.map((space) => {
      const card = clone('tpl-candidate-card');
      const route = ROUTE[space.id];
      q('candidate-image', card).src = `../assets/img/${space.image}`;
      q('candidate-image', card).alt = `${space.name} 예시 이미지`;
      set(card, 'candidate-name', space.name);
      set(card, 'candidate-meta', `${space.region} · 최대 ${space.pallets} 팔레트 · 예시 용량 ${space.cbm ?? '—'} CBM · 시연용 예시`);
      set(card, 'candidate-eta', `현재 위치에서 약 ${route.km} km · 도착 예정 ${clock(BASE_MIN + route.min)} (시연 가정)`);
      const button = q('candidate-select', card);
      button.dataset.candidate = space.id;
      button.setAttribute('aria-pressed', String(selected === space.id));
      return card;
    }));
    const spaceLabel = selected === 'custom' ? '수령지(직접 입력) 담당' : '공간 공급자';
    const labels = { space: spaceLabel, carrier: '제휴 운송사 경로·운임' };
    const notes = { space: selected === 'custom' ? '수령 가능 여부 확인' : '입고 가능 시간·하역 준비 확인', carrier: '경로·추가 운임 확인' };
    q('approval-statuses').replaceChildren(...Object.keys(labels).map((key) => {
      const row = clone('tpl-approval');
      set(row, 'approval-name', labels[key]);
      set(row, 'approval-note', notes[key]);
      set(row, 'approval-pill', approvals[key]);
      q('approval-pill', row).dataset.state = approvals[key];
      attachHandoff(row, key);
      return row;
    }));
    const approved = approvals.space === '승인' && approvals.carrier === '승인';
    const declined = approvals.space === '거절' || approvals.carrier === '거절';
    const noTarget = selected === 'custom' && !customName;
    const final = clone(approved && !noTarget ? 'tpl-final-ready' : 'tpl-final-pending');
    if (approved && !noTarget) {
      set(final, 'final-space', target().name);
    } else {
      const partial = approvals.space === '승인' || approvals.carrier === '승인';
      set(final, 'final-state', noTarget ? '새 수령지 입력 전 · 변경 미완료' : declined ? '한쪽 이상 거절 · 변경 미완료' : partial ? '부분 승인·변경 미완료' : '양측 확인 대기 · 변경 미완료');
      set(final, 'final-parties', `${labels.space}: ${approvals.space} · ${labels.carrier}: ${approvals.carrier}`);
    }
    q('reroute-final').replaceChildren(final);
    renderEta();
  }

  const resetApprovals = () => { approvals = { space: '대기', carrier: '대기' }; finalized = null; };

  qa('dest-mode').forEach((button) => button.addEventListener('click', () => {
    const custom = button.dataset.mode === 'custom';
    qa('dest-mode').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    q('dest-list-panel').hidden = custom;
    q('dest-custom-panel').hidden = !custom;
    selected = custom ? 'custom' : candidates[0].id;
    resetApprovals();
    render();
    if (custom) q('custom-dest').focus();
  }));
  q('dest-custom-panel').addEventListener('submit', (event) => {
    event.preventDefault();
    const value = q('custom-dest').value.trim();
    const error = q('custom-error');
    if (value.length < 2) {
      error.textContent = '새 수령지를 시·군·구와 장소명으로 입력해 주세요.';
      error.hidden = false;
      q('custom-dest').setAttribute('aria-invalid', 'true');
      return;
    }
    error.hidden = true;
    q('custom-dest').removeAttribute('aria-invalid');
    customName = `${value} (직접 입력)`;
    resetApprovals();
    render();
  });
  q('reroute-candidates').addEventListener('click', (event) => {
    const button = closest(event.target, 'candidate-select');
    if (!button) return;
    selected = button.dataset.candidate;
    resetApprovals();
    render();
  });
  q('demo-control').addEventListener('click', (event) => {
    const button = closest(event.target, 'demo-response');
    if (!button) return;
    approvals[button.dataset.response] = button.dataset.value;
    render();
  });
  q('reroute-final').addEventListener('change', (event) => {
    if (closest(event.target, 'user-confirm')) q('finalize').disabled = !event.target.checked;
  });
  q('reroute-final').addEventListener('click', (event) => {
    if (!closest(event.target, 'finalize')) return;
    finalized = target();
    if (selected !== 'custom') window.ReCap.handoff.save(buildHandoff());
    renderEta();
    set(document, 'reroute-result', `최종 검토 완료 (시연) · 배송 현황의 목적지를 ${finalized.name}(으)로 표시합니다. 실제 목적지 변경·예약·제휴 운송사 요청·기사 메시지 발송 없음`);
  });
  window.ReCap.units.then((value) => { units = value; render(); }, render);
})();
