(() => {
  'use strict';
  const { q, qa, set, fmt, load } = window.ReCap;
  const num = (name) => { const raw = q(name).value.trim(); return raw === '' ? null : Number(raw); };

  // Move 계산값(세션)과 Space에서 고른 공간(세션)이 있으면 요청서에 이어 채웁니다. 모두 화면 안 초안이며 외부 전송은 없습니다.
  const move = load('move') || load('dispatchRU');
  const hasMove = Number.isFinite(move?.cbm) && Number.isFinite(move?.kg);
  const space = load('flowSpace');
  const hasSpace = !!space?.name;
  if (hasMove || hasSpace) {
    q('flow-panel').hidden = false;
    qa('flow-step').forEach((item) => {
      const step = Number(item.dataset.step);
      const done = (step === 1 && hasMove) || (step === 2 && hasSpace);
      item.dataset.state = step === 3 ? 'current' : done ? 'done' : 'todo';
      if (step === 3) item.setAttribute('aria-current', 'step');
    });
    q('load-info').hidden = false;
    if (hasMove) {
      q('dispatch-cbm').value = Number(move.cbm).toFixed(2);
      q('dispatch-kg').value = Math.round(move.kg);
      q('dispatch-vehicle').value = move.vehicle || '';
      q('load-badge').textContent = '사용자 확인';
    } else {
      q('load-badge').textContent = '팔레트 수 기준 입력 · Move 계산 없음';
    }
    if (hasSpace) {
      q('dispatch-destination').value = `${space.name}(${space.region})`;
      if (space.from) q('dispatch-date').value = `${space.from}T09:00`;
      if (space.pallets) q('dispatch-pallets').value = space.pallets;
    }
    if (!q('dispatch-pallets').value && hasMove) {
      window.ReCap.units?.then((units) => {
        if (!q('dispatch-pallets').value && units.pallet_cbm > 0) q('dispatch-pallets').value = Math.ceil(move.cbm / units.pallet_cbm);
      }).catch(() => {});
    }
  }

  q('dispatch-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const origin = q('dispatch-origin').value.trim();
    const destination = q('dispatch-destination').value.trim();
    if (!origin || !destination) return;
    set(document, 'sum-route', `${origin} → ${destination}`);
    set(document, 'sum-date', q('dispatch-date').value ? q('dispatch-date').value.replace('T', ' ') : '미정');
    set(document, 'sum-cargo', `${q('dispatch-cargo').value} · ${q('dispatch-size').value}`);
    set(document, 'sum-note', q('dispatch-note').value || '없음');
    const [cbm, kg, pallets] = ['dispatch-cbm', 'dispatch-kg', 'dispatch-pallets'].map(num);
    const parts = [cbm !== null && `${cbm.toFixed(2)} CBM`, kg !== null && `${fmt(kg)} kg`, pallets !== null && `${pallets}팔레트`,
      q('dispatch-vehicle').value.trim() && `추천 ${q('dispatch-vehicle').value.trim()}`].filter(Boolean);
    set(document, 'sum-ru', parts.length ? `${parts.join(' · ')} (시연)` : '미입력');
    const summary = q('dispatch-summary');
    summary.hidden = false;
    summary.focus();
  });
})();
