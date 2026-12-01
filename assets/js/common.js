(() => {
  'use strict';
  const q = (name, root = document) => root.querySelector(`[data-js="${name}"]`);
  const qa = (name, root = document) => [...root.querySelectorAll(`[data-js="${name}"]`)];
  const closest = (target, name) => target.closest?.(`[data-js="${name}"]`);
  const clone = (name) => q(name).content.firstElementChild.cloneNode(true);
  const set = (root, name, text) => { const el = q(name, root); if (el) el.textContent = text; };
  const fmt = (value) => Number(value).toLocaleString('ko-KR');
  const save = (key, value) => { try { sessionStorage.setItem(`recap-${key}`, JSON.stringify(value)); } catch { /* 세션 저장은 선택 기능 */ } };
  const load = (key) => { try { return JSON.parse(sessionStorage.getItem(`recap-${key}`) || 'null'); } catch { return null; } };
  const drop = (key) => { try { sessionStorage.removeItem(`recap-${key}`); } catch { /* 저장소를 사용할 수 없는 환경 */ } };
  window.ReCap = { q, qa, closest, clone, set, fmt, save, load, drop };

  // 사전신청 링크: 주소가 없으면 비활성 상태로 둡니다.
  qa('form-link').forEach((link) => {
    const url = window.RECAP_CONFIG?.[link.dataset.form] || '';
    if (url.startsWith('https://')) { link.href = url; return; }
    link.setAttribute('aria-disabled', 'true');
    const note = q('form-pending');
    if (note) note.hidden = false;
  });

  const toggle = q('menu-toggle');
  const nav = q('primary-nav');
  if (!toggle || !nav) return;
  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    nav.toggleAttribute('data-open', open);
  };
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (event) => { if (event.target.closest('a')) setOpen(false); });
})();
