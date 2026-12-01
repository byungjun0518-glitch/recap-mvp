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
      const remove = q('box-remove', card);
      remove.dataset.row = row;
      remove.setAttribute('aria-label', `${box[0]} 품목 삭제`);
      return card;
    }));
  }

  function clearResult(message) {
    calculation = null;
    drop('dispatchRU');
    set(document, 'total-cbm', '—');
    set(document, 'total-kg', '—');
    set(document, 'load-summary', message);
    q('vehicle-list').replaceChildren();
    q('vehicle-empty').hidden = false;
    setStep(1);
  }

  function changed() {
    save('boxes', boxes);
    clearResult('값이 수정되었습니다. 다시 계산해 주세요.');
  }

  function renderVehicles() {
    if (!calculation) return;
    const efficiency = Number(q('efficiency').value);
    const options = vehicles.map((vehicle) => {
      const deck = vehicle.length * vehicle.width * vehicle.height;
      return { ...vehicle, deck, usable: deck * efficiency };
    });
    const firstFit = options.findIndex((vehicle) => vehicle.usable >= calculation.cbm);
    const shown = firstFit < 0 ? options.slice(-2) : options.slice(firstFit, firstFit + 2);
    q('vehicle-empty').hidden = true;
    q('vehicle-list').replaceChildren(...shown.map((vehicle, index) => {
      const card = clone('tpl-vehicle-card');
      const fits = vehicle.usable >= calculation.cbm;
      const ratio = Math.round(calculation.cbm / vehicle.usable * 100);
      card.dataset.recommended = String(fits && index === 0);
      q('vehicle-badge', card).hidden = !(fits && index === 0);
      q('vehicle-image', card).src = `../assets/img/${vehicle.image}`;
      q('vehicle-image', card).alt = `${vehicle.name} 탑차 예시 이미지`;
      set(card, 'vehicle-name', vehicle.name);
      set(card, 'vehicle-fit', fits ? '부피 기준 후보' : '입력 부피 초과');
      set(card, 'vehicle-usage', `${calculation.cbm.toFixed(2)} / ${vehicle.usable.toFixed(2)} CBM · ${ratio}%`);
      q('vehicle-bar', card).value = Math.min(ratio, 100);
      set(card, 'vehicle-basis', `적재함 ${vehicle.deck.toFixed(2)} CBM × 적재효율 ${Math.round(efficiency * 100)}% · ${vehicle.source} · 무게 한도 미확정`);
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
    calculation = { cbm, kg, count, boxes: boxes.map((box) => [...box]) };
    error.hidden = true;
    set(document, 'total-cbm', cbm.toFixed(2));
    set(document, 'total-kg', fmt(kg));
    set(document, 'load-summary', `${boxes.length}종 · ${fmt(count)}개 · 사용자 입력 시연값`);
    renderVehicles();
    setStep(2);
    save('move', calculation);
  }

  q('load-rows').addEventListener('input', (event) => {
    const input = closest(event.target, 'box-field');
    if (!input) return;
    const column = Number(input.dataset.field);
    boxes[Number(input.dataset.row)][column] = column === 0 ? input.value : (input.value === '' ? NaN : Number(input.value));
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    changed();
  });
  q('load-rows').addEventListener('click', (event) => {
    const button = closest(event.target, 'box-remove');
    if (!button) return;
    boxes.splice(Number(button.dataset.row), 1);
    renderRows();
    q('calc-error').hidden = true;
    changed();
  });
  q('add-box').addEventListener('click', () => {
    boxes.push(['새 품목', 40, 30, 30, 1, 5]);
    renderRows();
    changed();
    qa('box-field', q('load-rows').lastElementChild)[0].focus();
  });
  q('calculate-load').addEventListener('click', calculate);
  q('efficiency').addEventListener('change', renderVehicles);
  q('move-to-space').addEventListener('click', () => {
    if (!calculation) { status('먼저 짐 규격을 계산해 주세요.'); return; }
    location.href = `../space/?cbm=${calculation.cbm.toFixed(2)}`;
  });
  q('save-move').addEventListener('click', () => {
    if (!calculation) { status('먼저 짐 규격을 계산해 주세요.'); return; }
    save('move', calculation);
    status('계산 결과를 이 브라우저 세션에 저장했습니다. 외부 전송은 없습니다.');
  });
  q('to-dispatch').addEventListener('click', () => {
    calculation ? save('dispatchRU', calculation) : drop('dispatchRU');
    location.href = '../dispatch/';
  });

  renderRows();
  setStep(1);
})();
