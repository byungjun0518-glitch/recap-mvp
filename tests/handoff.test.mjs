// node --test tests/  (브라우저 없이 handoff.js·common.js 로직만 확인합니다)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
function load() {
  const store = new Map();
  const sessionStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const noop = () => null;
  const document = { querySelector: noop, querySelectorAll: () => [], createElement: () => ({}) };
  const window = { RECAP_CONFIG: {} };
  const ctx = vm.createContext({ window, document, sessionStorage, URLSearchParams, Number, console });
  vm.runInContext(read('assets/js/common.js'), ctx);
  vm.runInContext(read('assets/js/handoff.js'), ctx);
  return { R: window.ReCap, store };
}
const base = () => ({
  source: '공간 찾기',
  space: { name: '서울 도심 소형 보관실 B', region: '서울' },
  period: { from: '2026-12-10', to: '2026-12-23', days: 14 },
  cargo: { item: '박스·행사 물품', pallets: 2 },
  inbound: { date: '2026-12-10', method: '직접 운반' },
  storage: ['파손 주의'],
  outbound: '한 번에 전량',
  note: '문 앞 적재 불가'
});
const NOW = new Date(2026, 11, 4);

test('필수값이 비면 오류를 던지고 필드별 문구를 담는다', () => {
  const { R } = load();
  const input = base(); input.cargo = {}; input.inbound = {};
  assert.throws(() => R.handoff.build(input, NOW), (e) => !!(e.errors.item && e.errors.qty && e.errors.inboundDate && e.errors.inboundMethod));
  assert.deepEqual(Object.keys(R.handoff.validate(base())), []);
});

test('경로 라벨 4종만 허용한다', () => {
  const { R } = load();
  assert.deepEqual([...R.handoff.SOURCES], ['공간 찾기', 'Move → 공간', '배차 요청', '목적지 변경']);
  for (const source of R.handoff.SOURCES) assert.equal(R.handoff.build({ ...base(), source }, NOW).source, source);
  assert.throws(() => R.handoff.build({ ...base(), source: '기타' }, NOW));
});

test('id 형식·상태·Move 출처 표시·사용자 입력 구분', () => {
  const { R } = load();
  const plain = R.handoff.build({ ...base(), cargo: { item: '의류·원단', boxes: 10, cbm: 1.2, kg: 80 } }, NOW);
  assert.match(plain.id, /^RC-261204-001$/);
  assert.equal(plain.status, '공급자 확인 대기 (시연)');
  assert.equal(plain.cargo.origin, '사용자 입력');
  assert.equal(plain.cargo.cbm, 1.2);
  const moved = R.handoff.build({ ...base(), source: 'Move → 공간', move: { cbm: 4.4, kg: 552, vehicle: '1톤', inputSource: 'photo' } }, NOW);
  assert.equal(moved.cargo.origin, 'Move 계산(사진 분석 추정, 실측 확인 필요)');
  assert.equal(moved.cargo.cbm, 4.4);
  assert.equal(moved.cargo.kg, 552);
  assert.equal(moved.inbound.vehicle, '1톤');
});

test('이름·전화번호·이메일·상세 주소 필드는 결과에 없다', () => {
  const { R } = load();
  const h = R.handoff.build({ ...base(), name: '홍길동', phone: '010-1234-5678', email: 'a@b.com', address: '서울 성동구 ○○로 12', space: { name: '서울 B', region: '서울', address: '상세 주소' } }, NOW);
  const json = JSON.stringify(h);
  for (const bad of ['홍길동', '010-1234', 'a@b.com', '○○로 12', '상세 주소']) assert.ok(!json.includes(bad), bad);
  assert.throws(() => R.handoff.build({ ...base(), note: '연락처 010-1234-5678' }, NOW), (e) => !!e.errors.note);
  assert.throws(() => R.handoff.build({ ...base(), note: 'me@mail.com' }, NOW), (e) => !!e.errors.note);
  assert.throws(() => R.handoff.build({ ...base(), note: 'x'.repeat(201) }, NOW), (e) => !!e.errors.note);
});

test('save/list: 최신 5건만 최신순, 일련번호 증가', () => {
  const { R, store } = load();
  for (let i = 0; i < 7; i += 1) R.handoff.save(R.handoff.build({ ...base(), note: `n${i}` }, NOW));
  const items = R.handoff.list();
  assert.equal(items.length, 5);
  assert.deepEqual([...items.map((x) => x.note)], ['n6', 'n5', 'n4', 'n3', 'n2']);
  assert.equal(items[0].id, 'RC-261204-007');
  assert.ok(store.has('recap-handoffs'));
});

test('render는 innerHTML을 쓰지 않는다', () => {
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(read('assets/js/handoff.js')));
});

test('공간 카드 배차 버튼 조건: URL cbm과 세션 move 숫자가 모두 있어야 보인다', () => {
  const { R } = load();
  const move = { cbm: 4.4, kg: 552 };
  assert.equal(R.hasMoveFlow('', null), false);
  assert.equal(R.hasMoveFlow('?cbm=4.40', null), false);
  assert.equal(R.hasMoveFlow('', move), false);
  assert.equal(R.hasMoveFlow('?cbm=0', move), false);
  assert.equal(R.hasMoveFlow('?cbm=abc', move), false);
  assert.equal(R.hasMoveFlow('?cbm=4.40', { cbm: 4.4 }), false);
  assert.equal(R.hasMoveFlow('?cbm=4.40', move), true);
});

test('입고 준비서 입고 행: 배차·목적지 변경 경로에만 제휴 운송사 문구', () => {
  const { R, store } = load();
  const make = () => { const n = { children: [], className: '', textContent: '', append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; } }; return n; };
  const ctxDoc = { createElement: make };
  const text = (n) => (typeof n === 'string' ? n : [n.textContent, ...(n.children || []).map(text)].join(' '));
  const src = read('assets/js/handoff.js');
  const win = { ReCap: { save: R.save, load: R.load } };
  vm.runInContext(src, vm.createContext({ window: win, document: ctxDoc, console }));
  const render = (source) => { const target = make(); win.ReCap.handoff.render(win.ReCap.handoff.build({ ...base(), source }, NOW), target); return text(target); };
  assert.ok(render('배차 요청').includes('ReCap 제휴 운송사 (시연)'));
  assert.ok(render('목적지 변경').includes('ReCap 제휴 운송사 (시연)'));
  assert.ok(!render('공간 찾기').includes('제휴 운송사'));
  assert.ok(!render('Move → 공간').includes('제휴 운송사'));
  assert.ok(store.size >= 0);
});

test('Move 값 출처 배지: inputSource별 문구 3종(photo·manual·example)과 출처 미기록', () => {
  const { R } = load();
  const origin = (inputSource) => R.handoff.build({ ...base(), source: 'Move → 공간', move: { cbm: 4.4, kg: 552, ...(inputSource ? { inputSource } : {}) } }, NOW).cargo.origin;
  assert.equal(origin('photo'), 'Move 계산(사진 분석 추정, 실측 확인 필요)');
  assert.equal(origin('manual'), 'Move 계산(직접 입력 치수)');
  assert.equal(origin('example'), 'Move 계산(예시 입력)');
  assert.equal(origin(undefined), 'Move 계산(입력 출처 미기록)');
  assert.equal(origin('unknown-value'), 'Move 계산(입력 출처 미기록)');
});

test('Move 값을 쓰지 않으면(수정함) 사용자 입력, 데모 값은 시연 예시 값', () => {
  const { R } = load();
  const edited = R.handoff.build({ ...base(), source: 'Move → 공간', move: { cbm: 4.4, kg: 552, inputSource: 'photo' }, useMove: false, cargo: { item: '박스·행사 물품', pallets: 2, cbm: 1.1, kg: 30 } }, NOW);
  assert.equal(edited.cargo.origin, '사용자 입력');
  assert.equal(edited.cargo.cbm, 1.1);
  const demo = R.handoff.build({ ...base(), source: '목적지 변경', origin: 'demo', move: { cbm: 4.4, kg: 552, inputSource: 'example' } }, NOW);
  assert.equal(demo.cargo.origin, '시연 예시 값');
});
