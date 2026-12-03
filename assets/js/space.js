(() => {
  'use strict';
  const { q, qa, closest, clone, set, fmt, save, load, spaces } = window.ReCap;
  const DAY = 86400000;
  const filters = new Set();
  const fromInput = q('space-from');
  const toInput = q('space-to');
  const error = q('space-error');
  const dialog = q('confirm-dialog');
  let pending = false;
  let palletCbm = null; // units.json을 읽은 뒤에만 검색합니다.
  // Move 계산값이 있을 때만 배차 요청 버튼과 안내를 보여 줍니다(두 곳이 같은 조건을 씁니다).
  const fromMove = () => {
    const cbm = Number(new URLSearchParams(location.search).get('cbm'));
    const move = load('move');
    return Number.isFinite(cbm) && cbm > 0 && !!move && Number.isFinite(move.cbm) && Number.isFinite(move.kg);
  };

  const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const today = new Date();
  fromInput.min = toInput.min = fromInput.value = iso(today);
  toInput.value = iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 13));

  // 입고일·출고일 모두 포함해 일수를 셉니다. 비어 있으면 14일 가정.
  const period = () => {
    const from = fromInput.value;
    const to = toInput.value;
    const days = from && to ? Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1 : 14;
    return { from, to, days };
  };
  const capacity = () => Number(q('space-cbm').value) || 0;
  const palletsFor = (cbm) => Math.ceil(cbm / palletCbm);
  // 필요 팔레트: CBM이 있으면 CBM 기준, 없으면 팔레트 수 입력값(경로 3: 규격을 아는 사람)
  const palletInput = () => { const n = Math.floor(Number(q('space-pallets').value)); return n > 0 ? n : 0; };
  const neededPallets = () => (capacity() ? palletsFor(capacity()) : palletInput());
  const quote = (space) => {
    const pallets = neededPallets() || 1;
    const { days } = period();
    return { pallets, days, total: space.rate * pallets * days };
  };

  function find() {
    if (!palletCbm) return null;
    const region = q('space-region').value;
    const raw = q('space-cbm').value.trim();
    const need = raw === '' ? 0 : Number(raw);
    const palletRaw = q('space-pallets').value.trim();
    const { from, to, days } = period();
    let message = '';
    if (palletRaw !== '' && !(Number(palletRaw) >= 0)) message = '필요 팔레트 수는 0 이상의 숫자로 입력해 주세요.';
    else if (!Number.isFinite(need) || need < 0) message = '필요 용량은 0 이상의 숫자로 입력해 주세요. 용량을 모르면 비워 두어도 됩니다.';
    else if (days < 1) message = '출고일은 입고일과 같거나 이후여야 합니다.';
    error.hidden = !message;
    error.textContent = message;
    if (message) return null;
    return spaces.filter((space) => (!region || region === space.region)
      && space.pallets >= (need ? palletsFor(need) : palletInput())
      && (!from || from >= space.from)
      && (!(to || from) || (to || from) <= space.to)
      && [...filters].every((filter) => space.features.includes(filter)));
  }

  // 가까운 지역의 가격 핀이 겹치면 가장 가까운 빈자리로 비켜 놓습니다(위치는 개략).
  function arrangePins() {
    const stage = q('map-pins').parentElement.getBoundingClientRect();
    if (!stage.width) return;
    const GAP = 4;
    const STEP = 4;
    // 원래 자리에서 가까운 순서의 이동 후보
    const offsets = [];
    for (let x = -40; x <= 40; x += 1) for (let y = -40; y <= 40; y += 1) offsets.push([x * STEP, y * STEP]);
    offsets.sort((m, n) => Math.hypot(...m) - Math.hypot(...n));
    const placed = [];
    qa('map-pin').forEach((pin) => {
      pin.style.marginLeft = pin.style.marginTop = '0px';
      const base = pin.getBoundingClientRect();
      const free = offsets.find(([dx, dy]) => {
        const left = base.left + dx;
        const top = base.top + dy;
        return left >= stage.left && left + base.width <= stage.right && top >= stage.top && top + base.height <= stage.bottom
          && placed.every((other) => left >= other.right + GAP || left + base.width + GAP <= other.left
            || top >= other.bottom + GAP || top + base.height + GAP <= other.top);
      }) || [0, 0];
      pin.style.marginLeft = `${free[0]}px`;
      pin.style.marginTop = `${free[1]}px`;
      const [dx, dy] = free;
      placed.push({ left: base.left + dx, right: base.right + dx, top: base.top + dy, bottom: base.bottom + dy });
    });
  }

  function render() {
    const found = find();
    if (!found) return;
    set(document, 'space-count', `${found.length}곳 · 시연용 예시 공간`);
    q('space-empty').hidden = found.length > 0;
    q('space-results').replaceChildren(...found.map((space) => {
      const { pallets, days, total } = quote(space);
      const card = clone('tpl-space-card');
      const image = q('card-image', card);
      image.src = `../assets/img/${space.image}`;
      image.alt = `${space.name} 예시 이미지`;
      set(card, 'card-name', space.name);
      set(card, 'card-spec', `${space.region} · ${space.area}㎡ · 최대 ${space.pallets} 팔레트 · 예시 용량 ${space.cbm} CBM`);
      set(card, 'card-period', `예시 가용 기간 ${space.from}–${space.to} · 공급자 확인 필요`);
      q('card-features', card).replaceChildren(...space.features.map((feature) => {
        const tag = clone('tpl-feature-tag');
        tag.textContent = feature;
        return tag;
      }));
      set(card, 'card-total', `₩${fmt(total)}`);
      set(card, 'card-basis', `${pallets}팔레트×${days}일 가정 · 실제 견적 아님`);
      q('card-open', card).dataset.space = space.id;
      const withMove = fromMove();
      q('card-dispatch', card).dataset.space = space.id;
      q('card-dispatch', card).hidden = !withMove;
      // Move 없이 온 경우 예약 요청이 하나뿐인 채운 버튼, Move를 거쳤으면 배차 요청이 채운 버튼
      q('card-open', card).classList.toggle('button--outline', withMove);
      return card;
    }));
    q('map-pins').replaceChildren(...found.map((space) => {
      const pin = clone('tpl-map-pin');
      pin.style.left = `${space.map.x}%`;
      pin.style.top = `${space.map.y}%`;
      pin.dataset.side = space.map.side;
      pin.dataset.space = space.id;
      pin.setAttribute('aria-label', `${space.name} 상세 보기`);
      set(pin, 'pin-price', `₩${fmt(quote(space).total)}`);
      return pin;
    }));
    arrangePins();
  }

  function openDetail(id) {
    const space = spaces.find((item) => item.id === id);
    const { pallets, days, total } = quote(space);
    const detail = q('space-detail');
    const body = clone('tpl-space-detail');
    set(body, 'detail-name', space.name);
    set(body, 'detail-spec', `${space.region} · ${space.area}㎡ · 최대 ${space.pallets} 팔레트 · ${space.cbm} CBM`);
    set(body, 'detail-period', `${space.from}–${space.to}`);
    set(body, 'detail-days', `${days}일`);
    set(body, 'detail-features', space.features.join(' · '));
    set(body, 'detail-total', `₩${fmt(total)} · ${pallets}팔레트×${days}일 · 실제 견적 아님`);
    set(body, 'detail-insurance', space.features.includes('화물보험') ? '공급자 가입 표시 · 보장 범위는 계약 전 확인' : '미포함 · 필요하면 이용자가 별도 확인');
    q('detail-review', body).addEventListener('click', () => {
      pending = true;
      set(document, 'dialog-space', `${space.name} · ${space.region}`);
      set(document, 'dialog-terms', `${days}일 · 필요 용량 ${capacity() ? `${capacity().toFixed(2)} CBM` : '미입력'} · 예시 금액 ₩${fmt(total)}`);
      dialog.returnValue = '';
      dialog.showModal();
    });
    detail.replaceChildren(body);
    detail.hidden = false;
    detail.scrollIntoView({ block: 'nearest' });
  }

  q('space-results').addEventListener('click', (event) => {
    const request = closest(event.target, 'card-dispatch');
    if (request) { requestDispatch(request.dataset.space); return; }
    const button = closest(event.target, 'card-open');
    if (button) openDetail(button.dataset.space);
  });

  // 선택한 공간(가명·시·도·이용 기간)을 세션에 저장하고 배차 요청 페이지로 이동합니다. 외부 전송은 없습니다.
  function requestDispatch(id) {
    const space = spaces.find((item) => item.id === id);
    const { from, to, days } = period();
    save('flowSpace', { id: space.id, name: space.name, region: space.region, from, to, days,
      pallets: neededPallets() || null, cbm: capacity() || null });
    location.href = '../dispatch/';
  }
  q('map-pins').addEventListener('click', (event) => {
    const pin = closest(event.target, 'map-pin');
    if (pin) openDetail(pin.dataset.space);
  });
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'confirm' && pending) set(document, 'book-status', '공급자 검토 대기 (시연) · 실제 전송·예약·결제 없음');
    pending = false;
  });
  qa('filter-chip').forEach((button) => button.addEventListener('click', () => {
    const { filter } = button.dataset;
    filters.has(filter) ? filters.delete(filter) : filters.add(filter);
    button.setAttribute('aria-pressed', String(filters.has(filter)));
    render();
  }));
  q('space-search').addEventListener('submit', (event) => { event.preventDefault(); render(); });
  [q('space-region'), fromInput, toInput].forEach((input) => input.addEventListener('change', render));
  q('space-cbm').addEventListener('input', () => { if (q('space-cbm').value.trim() === '') render(); });

  const passed = Number(new URLSearchParams(location.search).get('cbm'));
  if (Number.isFinite(passed) && passed > 0) {
    q('space-cbm').value = passed.toFixed(2);
    q('space-passed').hidden = false;
  }
  // 팔레트 칸을 비우면 전체 목록으로 되돌립니다.
  q('space-pallets').addEventListener('input', () => { if (q('space-pallets').value.trim() === '') render(); });
  new ResizeObserver(arrangePins).observe(q('map-pins').parentElement);
  document.fonts?.ready.then(arrangePins); // 웹폰트가 늦게 오면 핀 너비가 달라집니다.
  window.ReCap.units.then((units) => {
    palletCbm = units.pallet_cbm;
    set(document, 'pallet-basis', `팔레트 수 = CBM ÷ ${palletCbm} (가정) 올림`);
    const move = load('move');
    if (fromMove()) {
      const flow = q('space-flow');
      flow.hidden = false;
      flow.textContent = `Move 계산값: ${Number(move.cbm).toFixed(2)} CBM · ${fmt(move.kg)} kg → 필요 ${palletsFor(passed)}팔레트. 공간을 고르면 배차 요청서로 이어집니다.`;
    }
    render();
  }).catch(() => {
    error.hidden = false;
    error.textContent = '팔레트 환산 기준을 불러오지 못했습니다. 새로고침해 주세요.';
  });
})();
