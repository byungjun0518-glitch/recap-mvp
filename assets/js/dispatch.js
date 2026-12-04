(() => {
  'use strict';
  const { q, qa, set, fmt, load } = window.ReCap;
  const num = (name) => { const raw = q(name).value.trim(); return raw === '' ? null : Number(raw); };

  // Move 계산값(세션)과 Space에서 고른 공간(세션)이 있으면 요청서에 이어 채웁니다. 모두 화면 안 초안이며 외부 전송은 없습니다.
  const move = load('move') || load('dispatchRU');
  const hasMove = Number.isFinite(move?.cbm) && Number.isFinite(move?.kg);
  const space = load('flowSpace');
  const hasSpace = !!space?.name;
  if (hasMove) set(document, 'dispatch-title', 'Move 계산값으로 요청 초안을 채웠습니다.');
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

  // 공간 찾기에서 고른 ReCap 등록 공간이 도착지일 때만 공급자용 입고 준비서를 만듭니다.
  function shareToProvider({ destination, cbm, kg, pallets }) {
    const wrap = q('handoff-wrap');
    const note = q('handoff-note');
    wrap.hidden = true;
    note.hidden = false;
    const sameSpace = hasSpace && destination === `${space.name}(${space.region})`;
    if (!sameSpace) {
      note.textContent = 'ReCap 등록 공간이 아니어서 공급자 공유 없음 (직접 입력한 도착지는 운송 요청서 초안으로만 쓰입니다).';
      return;
    }
    const date = q('dispatch-date').value;
    const unchanged = hasMove && cbm !== null && cbm.toFixed(2) === Number(move.cbm).toFixed(2) && kg === Math.round(move.kg);
    const input = {
      source: '배차 요청',
      space: { name: space.name, region: space.region },
      period: { from: space.from || '', to: space.to || '', days: space.days },
      pallets,
      cargo: { item: q('dispatch-cargo').value, pallets, cbm, kg },
      move: unchanged ? move : null,
      inbound: { date, method: 'ReCap 배차', unloading: '공급자 확인 요청' },
      dispatch: { vehicle: q('dispatch-vehicle').value.trim() },
      eta: date ? `희망 일시 ${date.replace('T', ' ')} 기준 · 제휴 운송사 경로 확인 후 확정` : '',
      note: q('dispatch-note').value
    };
    try {
      const handoff = window.ReCap.handoff.build(input);
      window.ReCap.handoff.save(handoff);
      window.ReCap.handoff.render(handoff, q('handoff-view'));
      wrap.hidden = false;
      note.textContent = `입고 준비서 ${handoff.id}를 만들었습니다(시연). 공급자 화면의 '받은 예약 요청'에서 볼 수 있습니다. 실제 전송 없음.`;
    } catch (error) {
      if (!error.errors) throw error;
      note.textContent = `입고 준비서를 만들려면 ${Object.values(error.errors).join(' ')}`;
    }
  }

  q('dispatch-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const origin = q('dispatch-origin').value.trim();
    const destination = q('dispatch-destination').value.trim();
    if (!origin || !destination) return;
    set(document, 'sum-route', `${origin} → ${destination}`);
    set(document, 'sum-date', q('dispatch-date').value ? q('dispatch-date').value.replace('T', ' ') : '미정');
    set(document, 'sum-cargo', `${q('dispatch-cargo').value} · ${hasMove && q('dispatch-size').value === '모름' ? 'Move 계산값 있음' : q('dispatch-size').value}`);
    set(document, 'sum-note', q('dispatch-note').value || '없음');
    const [cbm, kg, pallets] = ['dispatch-cbm', 'dispatch-kg', 'dispatch-pallets'].map(num);
    const parts = [cbm !== null && `${cbm.toFixed(2)} CBM`, kg !== null && `${fmt(kg)} kg`, pallets !== null && `${pallets}팔레트`,
      q('dispatch-vehicle').value.trim() && `추천 ${q('dispatch-vehicle').value.trim()}`].filter(Boolean);
    set(document, 'sum-ru', parts.length ? `${parts.join(' · ')} (시연)` : '미입력');
    const summary = q('dispatch-summary');
    set(document, 'pallet-note', `${pallets !== null ? `${pallets}팔레트` : '팔레트 수'}는 보관 칸 환산값입니다. 팔레트째 운송하면 바닥 배치·겹침·실중량을 제휴 운송사가 확인한 뒤 차종을 확정합니다.`);
    shareToProvider({ origin, destination, cbm, kg, pallets });
    summary.hidden = false;
    summary.focus();
  });
})();
