// 전부 가상 예시 데이터. 가용성, 가격, 위치를 실제 공급 정보로 해석하지 않습니다. 이름은 유형+지역 가명입니다.
// map: map-korea-simple.svg 위의 위치(%). 경도 125.8~129.8, 위도 38.7~34.0 기준. side: 핀 이름표 방향(겹침 방지).
// reroute: 인제→서울 동선 위 대체 후보.
window.ReCap.spaces = [
  { id: 'a', name: '전북 제조 공장 여유 공간 A', region: '전북', area: 120, pallets: 24, rate: 2200, features: ['지게차', '도크', 'CCTV', '24시간 출입'], from: '2026-11-01', to: '2027-06-30', image: 'space-01.webp', map: { x: 26.5, y: 66.6, side: 'top' } },
  { id: 'b', name: '서울 도심 소형 보관실 B', region: '서울', area: 38, pallets: 8, rate: 6500, features: ['CCTV', '화물보험', '24시간 출입'], from: '2026-11-01', to: '2027-12-31', image: 'space-02.webp', map: { x: 31.3, y: 24.7, side: 'bottom-left' } },
  { id: 'c', name: '경기 가평 평치 창고 C', region: '경기', area: 74, pallets: 25, rate: 2600, features: ['지게차', '도크', '온습도 관리'], from: '2026-11-01', to: '2027-02-28', image: 'space-03.webp', map: { x: 42.8, y: 18.5, side: 'top-left' }, reroute: true },
  { id: 'd', name: '경기 남양주 랙 창고 D', region: '경기', area: 60, pallets: 18, rate: 3100, features: ['지게차', 'CCTV', '화물보험'], from: '2026-11-01', to: '2027-03-31', image: 'space-04.webp', map: { x: 35.5, y: 22.6, side: 'bottom-right' }, reroute: true },
  { id: 'e', name: '강원 춘천 창고 여유 구역 E', region: '강원', area: 90, pallets: 20, rate: 2400, features: ['도크', 'CCTV'], from: '2026-11-01', to: '2027-04-30', image: 'space-05.webp', map: { x: 48.3, y: 17.4, side: 'top-right' }, reroute: true },
  { id: 'f', name: '서울 의류 소형 보관실 F', region: '서울', area: 24, pallets: 6, rate: 5800, features: ['CCTV', '24시간 출입'], from: '2026-11-01', to: '2027-12-31', image: 'space-02.webp', map: { x: 29.8, y: 26.4, side: 'bottom-left' } },
  { id: 'g', name: '서울 이커머스 소형 보관 구역 G', region: '서울', area: 42, pallets: 12, rate: 4800, features: ['지게차', 'CCTV', '화물보험'], from: '2026-11-01', to: '2027-02-28', image: 'space-06.webp', map: { x: 32.8, y: 26.2, side: 'bottom-right' } },
  { id: 'h', name: '서울 행사 자재 소형 창고 H', region: '서울', area: 30, pallets: 7, rate: 6000, features: ['CCTV', '화물보험'], from: '2026-11-01', to: '2027-01-31', image: 'space-01.webp', map: { x: 30.6, y: 23.0, side: 'top-left' } },
  { id: 'i', name: '서울 물류 중형 보관실 I', region: '서울', area: 70, pallets: 15, rate: 3800, features: ['지게차', 'CCTV', '24시간 출입'], from: '2026-11-01', to: '2027-12-31', image: 'space-04.webp', map: { x: 33.4, y: 23.2, side: 'top-right' } },
  { id: 'j', name: '경기 물류 대형 창고 J', region: '경기', area: 180, pallets: 60, rate: 2100, features: ['지게차', '도크', 'CCTV', '화물보험'], from: '2026-11-01', to: '2027-12-31', image: 'space-03.webp', map: { x: 31.2, y: 32.0, side: 'bottom-left' } },
  { id: 'k', name: '경기 제조 공장 여유 공간 K', region: '경기', area: 150, pallets: 52, rate: 2000, features: ['지게차', '도크', '온습도 관리'], from: '2026-11-01', to: '2027-03-31', image: 'space-05.webp', map: { x: 38.6, y: 28.4, side: 'bottom-right' } },
  { id: 'l', name: '전북 이커머스 대형 여유 구역 L', region: '전북', area: 160, pallets: 56, rate: 2000, features: ['지게차', '도크', 'CCTV'], from: '2026-11-01', to: '2027-02-28', image: 'space-06.webp', map: { x: 33.0, y: 62.5, side: 'top' } }
];
// 공급자 월 총 예약금액 산식의 예시 값(시연 가정). 시장 요율이 아닙니다.
window.ReCap.providerExample = { ratePerPalletDay: 2200, utilization: 0.5, daysPerMonth: 30 };   // 15팔레트 × 50% × 2,200원 × 30일 = ₩495,000
window.ReCap.vehicles = [
  { name: '1톤', length: 2.83, width: 1.67, height: 1.81, source: '제원 참고 예시', image: 'truck-1t.png' },
  { name: '2.5톤', length: 4.3, width: 1.9, height: 1.9, source: '시연 가정', image: 'truck-2_5t.png' },
  { name: '3.5톤', length: 4.6, width: 2, height: 2, source: '시연 가정', image: 'truck-5t.png' },
  { name: '5톤', length: 6.2, width: 2.35, height: 2.3, source: '시연 가정', image: 'truck-5t.png' }
];
// 팔레트 환산 기준은 assets/data/units.json 한 곳에서만 읽습니다(agent/도 같은 파일을 씁니다).
// 공간의 예시 용량(CBM)은 팔레트 칸 × 환산값으로 계산합니다.
window.ReCap.units = fetch('../assets/data/units.json', { cache: 'no-store' })
  .then((response) => { if (!response.ok) throw new Error('units'); return response.json(); })
  .then((units) => {
    if (!(units.pallet_cbm > 0)) throw new Error('units');
    window.ReCap.spaces.forEach((space) => { space.cbm = Math.floor(space.pallets * units.pallet_cbm); });
    return units;
  });
// 최대적재량은 차급 이름에서 온 가정값입니다. 실제 차량 제원 확인이 필요합니다.
const MAX_KG = { '1톤': 1000, '2.5톤': 2500, '3.5톤': 3500, '5톤': 5000 };
window.ReCap.vehicles.forEach((vehicle) => { vehicle.maxKg = MAX_KG[vehicle.name]; });
