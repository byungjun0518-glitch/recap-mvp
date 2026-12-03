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
  // Move를 거쳐 왔는지: URL ?cbm= 값 > 0 이고 세션 move에 숫자 cbm·kg가 있어야 합니다(공간 찾기의 배차 버튼·안내가 같은 조건을 씁니다).
  const hasMoveFlow = (search, move) => {
    const cbm = Number(new URLSearchParams(search).get('cbm'));
    return Number.isFinite(cbm) && cbm > 0 && !!move && Number.isFinite(move.cbm) && Number.isFinite(move.kg);
  };
  window.ReCap = { q, qa, closest, clone, set, fmt, save, load, drop, hasMoveFlow };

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

// 12/2 수정: 모바일 하단 탭 바 — 아래로 스크롤하거나 입력칸을 쓰는 동안 숨기고, 위로 올리거나 맨 위·맨 아래에 닿으면 다시 보입니다.
(() => {
  'use strict';
  const bar = document.querySelector('[data-js="tab-bar"]');
  if (!bar) return;
  let lastY = window.scrollY;
  let typing = false;
  const show = (visible) => bar.toggleAttribute('data-hidden', !visible);
  const isField = (el) => el && el.matches?.('input:not([type="checkbox"]):not([type="radio"]), select, textarea');
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    const atBottom = window.innerHeight + y >= document.documentElement.scrollHeight - 8;
    if (typing) { lastY = y; return; }
    if (y < 80 || atBottom) show(true);
    else if (y > lastY + 6) show(false);
    else if (y < lastY - 6) show(true);
    lastY = y;
  }, { passive: true });
  document.addEventListener('focusin', (event) => { if (isField(event.target)) { typing = true; show(false); } });
  document.addEventListener('focusout', (event) => { if (isField(event.target)) { typing = false; } });
})();
