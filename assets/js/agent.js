(() => {
  'use strict';
  const { q, clone, set } = window.ReCap;
  const number = (value, digits) => (typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—');

  // 파일이 없거나 비어 있거나 형식이 틀리면 '실행 기록 준비 중'을 그대로 둡니다.
  fetch('assets/agent-results.json', { cache: 'no-store' })
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      if (!data || !(data.run_count > 0) || !Array.isArray(data.recent)) return;
      set(document, 'agent-count', `에이전트 실제 실행 ${data.run_count}회`);
      set(document, 'agent-error', typeof data.mean_cbm_error_pct === 'number' ? `${data.mean_cbm_error_pct.toFixed(1)}%` : '실측 비교 전');
      const basis = q('agent-basis');
      if (basis && typeof data.error_basis === 'string' && data.error_basis.trim()) {
        set(document, 'agent-basis', data.error_basis.trim());
        basis.hidden = false;
      }
      q('agent-recent').replaceChildren(...data.recent.slice(0, 3).map((run) => {
        const item = clone('tpl-agent-run');
        set(item, 'run-date', run.run_at ?? '');
        set(item, 'run-boxes', `상자 ${run.box_count ?? '—'}개`);
        set(item, 'run-cbm', `${number(run.cbm, 2)} CBM`);
        set(item, 'run-vehicle', run.vehicle ?? '—');
        set(item, 'run-status', run.status ?? '—');
        return item;
      }));
      q('agent-empty').hidden = true;
      q('agent-body').hidden = false;
    })
    .catch(() => {});
})();
