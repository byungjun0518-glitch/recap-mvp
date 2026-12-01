// 전부 가상 예시 데이터. 가용성, 가격, 위치를 실제 공급 정보로 해석하지 않습니다.
// map: map-korea-simple.svg 위의 위치(%). 경도 125.8~129.8, 위도 38.7~34.0 기준.
window.ReCap.spaces = [
  { id: 'a', name: '정읍 원단 공장 여유 창고', region: '정읍', area: 120, pallets: 24, cbm: 95, rate: 2200, features: ['지게차', '도크', 'CCTV', '24시간 출입'], from: '2026-11-01', to: '2027-06-30', image: 'space-01.webp', map: { x: 26.5, y: 66.6 } },
  { id: 'b', name: '성수 도심 보관 공간', region: '서울', area: 38, pallets: 8, cbm: 28, rate: 6500, features: ['CCTV', '화물보험', '24시간 출입'], from: '2026-11-01', to: '2027-12-31', image: 'space-02.webp', map: { x: 31.3, y: 24.7 } },
  { id: 'c', name: '인제 물류 거점 예시 공간', region: '인제', area: 74, pallets: 25, cbm: 62, rate: 2600, features: ['지게차', '도크', '온습도 관리'], from: '2026-11-01', to: '2027-02-28', image: 'space-03.webp', map: { x: 59.3, y: 13.4 } }
];
window.ReCap.vehicles = [
  { name: '1톤', length: 2.83, width: 1.67, height: 1.81, source: '제원 참고 예시', image: 'truck-1t.png' },
  { name: '2.5톤', length: 4.3, width: 1.9, height: 1.9, source: '시연 가정', image: 'truck-2_5t.png' },
  { name: '3.5톤', length: 4.6, width: 2, height: 2, source: '시연 가정', image: 'truck-5t.png' },
  { name: '5톤', length: 6.2, width: 2.35, height: 2.3, source: '시연 가정', image: 'truck-5t.png' }
];
