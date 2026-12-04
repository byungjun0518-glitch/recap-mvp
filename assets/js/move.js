(() => {
  'use strict';
  const { q, qa, closest, clone, set, fmt, save, load, drop, vehicles } = window.ReCap;
  const LABELS = ['이름', '가로 cm', '세로 cm', '높이 cm', '수량', '개당 무게 kg'];
  const DEFAULTS = [
    ['행사 물품 박스', 60, 40, 40, 40, 12],
    ['굿즈 박스', 45, 35, 30, 8, 7],
    ['집기', 120, 50, 30, 1, 16]
  ];
  // 다른 페이지에 다녀와도 입력값이 유지되도록 세션에서 복원합니다. (빈 칸은 null로 저장됨)
  const stored = load('boxes');
  let boxes = Array.isArray(stored)
    ? stored.map((box) => box.map((value) => value ?? NaN))
    : DEFAULTS.map((box) => [...box]);
  let calculation = null;
  // 칸별 값의 출처: { ai: true, confidence } = AI 추정, { assumed: true } = 가정값(에이전트와 같은 상자당 10kg), { ai: false } = 사용자 확인, null = 표시 없음
  const ASSUMED_KG = 10;
  const storedSources = load('boxSources');
  let sources = boxes.map((box, row) => storedSources?.[row] ?? box.map(() => null));
  const persist = () => { save('boxes', boxes); save('boxSources', sources); };
  const hasAI = () => sources.some((row) => row.some((source) => source?.ai || source?.assumed));
  const showSource = (badge, source) => {
    badge.hidden = !source;
    if (!source) return;
    badge.dataset.source = source.assumed ? 'assumed' : source.ai ? 'ai' : 'user';
    badge.textContent = source.assumed ? `가정 ${ASSUMED_KG}kg · 확인 필요` : !source.ai ? '사용자 확인'
      : `AI 추정 · 신뢰도 ${Number.isFinite(source.confidence) ? `${Math.round(source.confidence * 100)}%` : '미기록'}`;
  };

  const status = (text) => set(document, 'move-status', text);
  const setStep = (current) => qa('move-step').forEach((item) => {
    const step = Number(item.dataset.step);
    item.dataset.state = step < current ? 'done' : step === current ? 'current' : 'todo';
    step === current ? item.setAttribute('aria-current', 'step') : item.removeAttribute('aria-current');
  });

  function renderRows() {
    q('load-rows').replaceChildren(...boxes.map((box, row) => {
      const card = clone('tpl-box-card');
      qa('box-field', card).forEach((input) => {
        const column = Number(input.dataset.field);
        input.value = Number.isNaN(box[column]) ? '' : box[column];
        input.dataset.row = row;
        input.setAttribute('aria-label', `품목 ${row + 1} ${LABELS[column]}`);
      });
      qa('box-source', card).forEach((badge) => showSource(badge, sources[row][Number(badge.dataset.for)]));
      const remove = q('box-remove', card);
      remove.dataset.row = row;
      remove.setAttribute('aria-label', `${box[0]} 품목 삭제`);
      return card;
    }));
  }

  // 계산 전에는 다음 행동 두 버튼을 막고 안내합니다.
  const setNext = (ready) => {
    ['move-to-space', 'to-dispatch'].forEach((name) => { q(name).disabled = !ready; });
    q('next-hint').hidden = ready;
  };

  // 결과 영역 안내 1줄: 팔레트 수는 보관 칸 환산값일 뿐, 운송 차종은 제휴 운송사가 확정합니다.
  function showPalletNote() {
    const note = q('pallet-note');
    if (!note) return;
    window.ReCap.units.then((units) => {
      if (!calculation) return;
      note.textContent = `${Math.ceil(calculation.cbm / units.pallet_cbm)}팔레트는 보관 칸 환산값입니다. 팔레트째 운송하면 바닥 배치·겹침·실중량을 제휴 운송사가 확인한 뒤 차종을 확정합니다.`;
      note.hidden = false;
    }).catch(() => {});
  }

  function clearResult(message) {
    calculation = null;
    if (q('pallet-note')) q('pallet-note').hidden = true;
    ['dispatchRU', 'move'].forEach(drop);
    setNext(false);
    set(document, 'total-cbm', '—');
    set(document, 'total-kg', '—');
    set(document, 'load-summary', message);
    q('vehicle-list').replaceChildren();
    q('vehicle-empty').hidden = false;
    setStep(1);
  }

  function changed() {
    persist();
    clearResult('값이 수정되었습니다. 다시 계산해 주세요.');
  }

  function renderVehicles() {
    if (!calculation) return;
    const efficiency = Number(q('efficiency').value);
    const options = vehicles.map((vehicle) => {
      const deck = vehicle.length * vehicle.width * vehicle.height;
      return { ...vehicle, deck, usable: deck * efficiency };
    });
    // 부피와 무게를 모두 만족하는 가장 작은 차를 추천합니다. 부피만 맞는 작은 차는 경고와 함께 보여 줍니다.
    const volumeFit = options.findIndex((vehicle) => vehicle.usable >= calculation.cbm);
    const bothFit = options.findIndex((vehicle) => vehicle.usable >= calculation.cbm && vehicle.maxKg >= calculation.kg);
    const shown = volumeFit < 0 ? options.slice(-2)
      : options.slice(volumeFit, Math.max(bothFit, volumeFit + 1) + 1);
    const best = bothFit < 0 ? null : options[bothFit];
    calculation.vehicle = best ? best.name : null;   // 추천 차종(배차 요청서로 이어짐)
    save('move', calculation);
    q('vehicle-empty').hidden = true;
    q('vehicle-list').replaceChildren(...shown.map((vehicle) => {
      const card = clone('tpl-vehicle-card');
      const fits = vehicle.usable >= calculation.cbm;
      const overweight = calculation.kg > vehicle.maxKg;
      const ratio = Math.round(calculation.cbm / vehicle.usable * 100);
      card.dataset.recommended = String(vehicle === best);
      q('vehicle-badge', card).hidden = vehicle !== best;
      q('vehicle-image', card).src = `../assets/img/${vehicle.image}`;
      q('vehicle-image', card).alt = `${vehicle.name} 탑차 예시 이미지`;
      set(card, 'vehicle-name', vehicle.name);
      set(card, 'vehicle-fit', !fits ? '입력 부피 초과' : overweight ? '부피는 맞지만 무게 초과' : '부피·무게 기준 후보');
      set(card, 'vehicle-usage', `${calculation.cbm.toFixed(2)} / ${vehicle.usable.toFixed(2)} CBM · ${ratio}%`);
      q('vehicle-bar', card).value = Math.min(ratio, 100);
      set(card, 'vehicle-basis', `${vehicle.name} 탑 적재함 ${vehicle.deck.toFixed(2)} CBM × 적재효율 ${Math.round(efficiency * 100)}% · ${vehicle.source} · 최대적재량 ${fmt(vehicle.maxKg)} kg(가정)`);
      const warning = q('vehicle-warning', card);
      warning.hidden = !overweight;
      warning.textContent = overweight ? `무게 경고: ${fmt(calculation.kg)} kg이 최대적재량 ${fmt(vehicle.maxKg)} kg(가정)을 넘습니다.` : '';
      return card;
    }));
  }

  // 잘못된 칸을 표시하고 오류 문구와 연결합니다.
  function markInvalid() {
    const bad = qa('box-field', q('load-rows')).filter((input) => {
      const column = Number(input.dataset.field);
      if (column === 0) return false;
      const value = boxes[Number(input.dataset.row)][column];
      const invalid = !Number.isFinite(value) || (column === 5 ? value < 0 : value <= 0);
      if (invalid) {
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', q('calc-error').id);
      } else input.removeAttribute('aria-describedby');
      return invalid;
    });
    return bad;
  }

  // 입력 출처: photo = 사진 분석(에이전트) 값이 남아 있음 / example = 기본 예시값 그대로 / manual = 사용자가 직접 입력·수정
  const sameAsDefaults = () => boxes.length === DEFAULTS.length
    && boxes.every((box, row) => box.every((value, column) => value === DEFAULTS[row][column]));
  const detectInputSource = () => (hasAI() ? 'photo' : sameAsDefaults() ? 'example' : 'manual');

  function calculate() {
    const bad = markInvalid();
    const error = q('calc-error');
    if (!boxes.length || bad.length) {
      clearResult('입력값을 확인한 뒤 다시 계산해 주세요.');
      error.hidden = false;
      error.textContent = !boxes.length ? '품목을 하나 이상 입력해 주세요.'
        : `표시한 칸 ${bad.length}곳을 확인해 주세요. 가로·세로·높이·수량은 0보다 큰 숫자, 무게는 0 이상의 숫자여야 합니다.`;
      bad[0]?.focus();
      return;
    }
    const cbm = boxes.reduce((sum, box) => sum + box[1] * box[2] * box[3] * box[4] / 1_000_000, 0);
    const kg = boxes.reduce((sum, box) => sum + box[4] * box[5], 0);
    const count = boxes.reduce((sum, box) => sum + box[4], 0);
    calculation = { cbm, kg, count, boxes: boxes.map((box) => [...box]), inputSource: detectInputSource() };
    error.hidden = true;
    set(document, 'total-cbm', cbm.toFixed(2));
    set(document, 'total-kg', fmt(kg));
    set(document, 'load-summary', `${boxes.length}종 · ${fmt(count)}개 · ${hasAI() ? 'AI 추정값 포함 · 확인 필요' : '사용자 입력 시연값'}`);
    renderVehicles();
    showPalletNote();
    setStep(2);
    setNext(true);
    save('move', calculation);
  }

  q('load-rows').addEventListener('input', (event) => {
    const input = closest(event.target, 'box-field');
    if (!input) return;
    const column = Number(input.dataset.field);
    boxes[Number(input.dataset.row)][column] = column === 0 ? input.value : (input.value === '' ? NaN : Number(input.value));
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    const row = Number(input.dataset.row);
    if (sources[row][column]) {
      sources[row][column] = { ai: false };
      const badge = qa('box-source', input.closest('fieldset')).find((el) => Number(el.dataset.for) === column);
      if (badge) showSource(badge, sources[row][column]);
    }
    changed();
  });
  q('load-rows').addEventListener('click', (event) => {
    const button = closest(event.target, 'box-remove');
    if (!button) return;
    boxes.splice(Number(button.dataset.row), 1);
    sources.splice(Number(button.dataset.row), 1);
    renderRows();
    q('calc-error').hidden = true;
    changed();
  });
  q('add-box').addEventListener('click', () => {
    boxes.push(['새 품목', 40, 30, 30, 1, 5]);
    sources.push(Array(6).fill(null));
    renderRows();
    changed();
    qa('box-field', q('load-rows').lastElementChild)[0].focus();
  });
  q('calculate-load').addEventListener('click', calculate);
  q('efficiency').addEventListener('change', renderVehicles);
  q('move-to-space').addEventListener('click', () => {
    if (!calculation) { status('먼저 짐 규격을 계산해 주세요.'); return; }
    save('move', calculation);
    drop('flowSpace');   // 새 짐으로 공간을 다시 고릅니다
    location.href = `../space/?cbm=${calculation.cbm.toFixed(2)}`;
  });
  q('save-move').addEventListener('click', () => {
    if (!calculation) { status('먼저 짐 규격을 계산해 주세요.'); return; }
    save('move', calculation);
    status('계산 결과를 이 브라우저 세션에 저장했습니다. 외부 전송은 없습니다.');
  });
  q('to-dispatch').addEventListener('click', () => {
    if (!calculation) { status('먼저 짐 규격을 계산해 주세요.'); return; }
    save('move', calculation);
    save('dispatchRU', calculation);
    drop('flowSpace');   // 목적지는 요청서에서 직접 입력합니다
    location.href = '../dispatch/';
  });

  // '사진으로 시작': README 3절 예시 실행(agent-results.json 의 example_run)을 불러옵니다. 없으면 가장 최근 실행을 씁니다.
  // 사이트는 사진을 받지 않습니다. 무게를 모르면(kg_each 없음) 에이전트와 같이 상자당 10kg로 가정하고 '확인 필요'로 표시합니다.
  const BOX_KEYS = ['name', 'length_cm', 'width_cm', 'height_cm', 'qty', 'kg_each'];
  const hasBoxes = (item) => Array.isArray(item?.boxes) && item.boxes.length;
  const shortTime = (text) => {
    const match = /(\d{4})-(\d{1,2})-(\d{1,2}) (\d{1,2}:\d{2})/.exec(String(text ?? ''));
    return match ? `${Number(match[2])}/${Number(match[3])} ${match[4]}` : '';
  };
  q('photo-start').addEventListener('click', async () => {
    q('photo-empty').hidden = true;
    let run;
    let example = false;
    try {
      const response = await fetch('../assets/agent-results.json', { cache: 'no-store' });
      const data = response.ok ? await response.json() : null;
      if (hasBoxes(data?.example_run)) { run = data.example_run; example = true; }
      else run = data?.recent?.find(hasBoxes);
    } catch { run = null; }
    if (!run) { q('photo-empty').hidden = false; set(document, 'photo-status', ''); return; }
    let assumed = false;
    boxes = run.boxes.map((box, index) => BOX_KEYS.map((key, column) => {
      if (column === 0) return String(box[key] || `상자 ${index + 1}`);
      if (typeof box[key] === 'number' && Number.isFinite(box[key])) return box[key];
      if (column === 5) { assumed = true; return ASSUMED_KG; }
      return NaN;
    }));
    sources = run.boxes.map((box) => BOX_KEYS.map((key, column) => {
      const known = !(box[key] === undefined || box[key] === null || box[key] === '');
      if (column === 5 && !known) return { assumed: true };
      return known ? { ai: true, confidence: box.confidence } : null;
    }));
    renderRows();
    q('calc-error').hidden = true;
    changed();
    const time = shortTime(run.run_at);
    const weight = assumed ? ` 무게는 상자당 ${ASSUMED_KG}kg 가정입니다.` : '';
    set(document, 'photo-status', example
      ? `예시 실행(${[time, run.basis, Number.isFinite(run.error_pct) ? `실측 대비 오차 ${run.error_pct}%` : ''].filter(Boolean).join(', ')}) 결과를 채웠습니다.${weight} 확인·수정 후 계산해 주세요.`
      : `${time || '최근'} 에이전트 실행 결과를 채웠습니다.${weight} 확인·수정 후 계산해 주세요.`);
  });

  // '예시값으로 되돌리기': 기본 예시값(4.40 CBM·552 kg)으로 돌리고 세션 저장값·배지를 지웁니다.
  q('photo-reset').addEventListener('click', () => {
    boxes = DEFAULTS.map((box) => [...box]);
    sources = boxes.map((box) => box.map(() => null));
    ['boxes', 'boxSources', 'move', 'dispatchRU', 'flowSpace'].forEach(drop);
    renderRows();
    q('calc-error').hidden = true;
    q('photo-empty').hidden = true;
    set(document, 'photo-status', '예시값으로 되돌렸습니다.');
    calculate();
    ['move', 'dispatchRU'].forEach(drop);   // 되돌린 뒤에는 공간·배차로 넘어가는 값도 비웁니다(버튼을 누를 때 다시 저장)
  });

  renderRows();
  setStep(1);
  setNext(false);
})();
