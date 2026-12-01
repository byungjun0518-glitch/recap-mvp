(() => {
  'use strict';
  const { q, closest, clone, set, spaces } = window.ReCap;
  const LABELS = { space: '공간 공급자', carrier: '운송사 경로·운임' };
  let selected = 'a';
  let approvals = { space: '대기', carrier: '대기' };

  function render() {
    q('reroute-candidates').replaceChildren(...spaces.map((space) => {
      const card = clone('tpl-candidate-card');
      q('candidate-image', card).src = `../assets/img/${space.image}`;
      q('candidate-image', card).alt = `${space.name} 예시 이미지`;
      set(card, 'candidate-name', space.name);
      set(card, 'candidate-meta', `${space.region} · 예시 용량 ${space.cbm} CBM · 거리/ETA/운임은 시연 가정`);
      const button = q('candidate-select', card);
      button.dataset.candidate = space.id;
      button.setAttribute('aria-pressed', String(selected === space.id));
      return card;
    }));
    q('approval-statuses').replaceChildren(...Object.keys(LABELS).map((key) => {
      const row = clone('tpl-approval');
      set(row, 'approval-name', LABELS[key]);
      set(row, 'approval-note', `응답 상태: ${approvals[key]} (시연)`);
      set(row, 'approval-pill', approvals[key]);
      row.dataset.state = approvals[key];
      for (const [name, value] of [['approve', '승인'], ['decline', '거절']]) {
        const button = q(`approval-${name}`, row);
        button.textContent = `${LABELS[key]} ${value} 응답 시연`;
        button.dataset.response = key;
        button.dataset.value = value;
      }
      return row;
    }));
    const approved = approvals.space === '승인' && approvals.carrier === '승인';
    const declined = approvals.space === '거절' || approvals.carrier === '거절';
    const final = clone(approved ? 'tpl-final-ready' : 'tpl-final-pending');
    if (approved) {
      set(final, 'final-space', spaces.find((space) => space.id === selected).name);
    } else {
      set(final, 'final-state', declined ? '한쪽 이상 거절 · 변경 미완료' : '양측 확인 대기 · 변경 미완료');
      set(final, 'final-parties', `${LABELS.space}: ${approvals.space} · ${LABELS.carrier}: ${approvals.carrier}`);
    }
    q('reroute-final').replaceChildren(final);
  }

  q('reroute-candidates').addEventListener('click', (event) => {
    const button = closest(event.target, 'candidate-select');
    if (!button) return;
    selected = button.dataset.candidate;
    approvals = { space: '대기', carrier: '대기' };
    render();
  });
  q('approval-statuses').addEventListener('click', (event) => {
    const button = event.target.closest('[data-response]');
    if (!button) return;
    approvals[button.dataset.response] = button.dataset.value;
    render();
  });
  q('reroute-final').addEventListener('change', (event) => {
    if (closest(event.target, 'user-confirm')) q('finalize').disabled = !event.target.checked;
  });
  q('reroute-final').addEventListener('click', (event) => {
    if (closest(event.target, 'finalize')) set(document, 'reroute-result', '최종 검토 완료 (시연) · 실제 목적지 변경·예약·운송사 요청·기사 메시지 발송 없음');
  });
  render();
})();
