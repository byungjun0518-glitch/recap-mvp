(() => {
  'use strict';
  const { q, qa, set, save, load, fmt, providerExample } = window.ReCap;
  const FIELDS = ['provider-region', 'provider-industrial', 'provider-area', 'provider-pallet', 'provider-availability'];
  const form = q('provider-form');
  const steps = qa('wizard-step');
  let current = 1;

  const features = () => qa('provider-feature').filter((input) => input.checked).map((input) => input.value);

  function preview() {
    set(document, 'preview-type', qa('provider-type').find((input) => input.checked)?.value ?? '미선택');
    set(document, 'preview-location', `${q('provider-region').value || '미입력'} · ${q('provider-area').value || '미입력'}㎡`);
    set(document, 'preview-pallet', q('provider-pallet').value || '미입력');
    set(document, 'preview-availability', q('provider-availability').value || '미입력');
    set(document, 'preview-industrial', q('provider-industrial').value);
    set(document, 'preview-features', features().join(' · ') || '미입력');
    const pallets = Number(q('provider-pallet').value);
    const { ratePerPalletDay: rate, utilization, daysPerMonth: days } = providerExample;
    const ready = pallets > 0;
    set(document, 'preview-income', ready ? `₩${fmt(Math.round(pallets * utilization * rate * days))}` : '팔레트 칸을 입력하면 계산합니다');
    set(document, 'preview-formula', `공간 1곳 월 총 예약금액(가정): ${ready ? `${fmt(pallets)}팔레트` : '팔레트 수'} × 가동률 ${Math.round(utilization * 100)}% × ${fmt(rate)}원 × ${days}일`);
  }

  function show(step, focus = true) {
    current = Math.min(Math.max(step, 1), steps.length);
    steps.forEach((panel) => { panel.hidden = Number(panel.dataset.step) !== current; });
    qa('wizard-indicator').forEach((item) => {
      const n = Number(item.dataset.step);
      item.dataset.state = n < current ? 'done' : n === current ? 'current' : 'todo';
      n === current ? item.setAttribute('aria-current', 'step') : item.removeAttribute('aria-current');
    });
    q('wizard-prev').hidden = current === 1;
    q('wizard-next').hidden = current === steps.length;
    if (current === steps.length) preview();
    if (focus) steps[current - 1].focus();
  }

  // Enter 키 제출도 '계속'과 같게 처리합니다.
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (form.reportValidity()) show(current + 1);
  });
  q('wizard-prev').addEventListener('click', () => show(current - 1));
  q('provider-save').addEventListener('click', () => {
    save('provider', { fields: FIELDS.map((name) => q(name).value), features: features() });
    set(document, 'provider-save-status', '이 브라우저 세션에만 저장했습니다. 외부 제출 없음.');
  });

  const saved = load('provider');
  if (saved) {
    FIELDS.forEach((name, index) => { q(name).value = saved.fields[index]; });
    qa('provider-feature').forEach((input) => { input.checked = saved.features.includes(input.value); });
  }
  show(1, false);

  // 받은 예약 요청(시연): 같은 세션에 저장된 입고 준비서를 최신순으로 보여 줍니다.
  const inbox = window.ReCap.q('inbox-list');
  if (inbox && window.ReCap.handoff) {
    const items = window.ReCap.handoff.list();
    window.ReCap.q('inbox-empty').hidden = items.length > 0;
    inbox.replaceChildren(...items.map((item) => {
      const holder = document.createElement('div');
      window.ReCap.handoff.render(item, holder);
      return holder.firstElementChild;
    }));
  }
})();
