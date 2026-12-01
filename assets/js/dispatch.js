(() => {
  'use strict';
  const { q, set, fmt, load } = window.ReCap;
  q('dispatch-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const origin = q('dispatch-origin').value.trim();
    const destination = q('dispatch-destination').value.trim();
    if (!origin || !destination) return;
    const ru = load('dispatchRU');
    set(document, 'sum-route', `${origin} → ${destination}`);
    set(document, 'sum-date', q('dispatch-date').value || '미정');
    set(document, 'sum-cargo', `${q('dispatch-cargo').value} · ${q('dispatch-size').value}`);
    set(document, 'sum-note', q('dispatch-note').value || '없음');
    set(document, 'sum-ru', ru ? `${Number(ru.cbm).toFixed(2)} CBM · ${fmt(ru.kg)} kg (시연)` : '미입력');
    const summary = q('dispatch-summary');
    summary.hidden = false;
    summary.focus();
  });
})();
