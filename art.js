/* 나를 쓰다, 그리다, 만나다 — 직접 그린 그림(SVG): 한라대학교 상징인 소나무와 학을 모티프로 새로 그림.
   대학 공식 로고·심벌 이미지를 옮겨 쓰지 않았습니다. Copyright © 2026 선민서 */
const ART = (() => {
 const D = '#2e2a6b', B = '#00a9e0', L = '#b5e2f7', G = '#cdb06a', S = '#bdbec0';
 // 소나무: 구불한 줄기 + 층층이 퍼진 솔잎 덩어리
 const pine = (x, y, s, c1 = D, c2 = '#3c3a85') => `<g transform="translate(${x} ${y}) scale(${s})">
  <path d="M2 0 C-4 -18 8 -30 0 -48 C-6 -60 4 -70 2 -82" stroke="#6b4e2e" stroke-width="7" fill="none" stroke-linecap="round"/>
  <path d="M0 -40 C10 -44 18 -46 30 -44 M2 -62 C-10 -66 -20 -66 -30 -62" stroke="#6b4e2e" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M-8 -86 q20 -16 40 0 q-20 8 -40 0Z M-44 -64 q20 -14 36 0 q-18 7 -36 0Z M10 -50 q20 -14 36 0 q-18 7 -36 0Z M-24 -98 q16 -12 34 0 q-17 6 -34 0Z" fill="${c1}"/>
  <path d="M-4 -90 q14 -9 30 -2 M-40 -66 q12 -8 26 -2 M14 -53 q12 -8 26 -2" stroke="${c2}" stroke-width="2" fill="none"/></g>`;
 // 학: 흰 몸, 검은 꼬리깃, 붉은 정수리, 날개를 편 모습
 const crane = (x, y, s, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})">
  <path d="M0 0 C-14 -20 -40 -26 -62 -18 C-44 -14 -28 -6 -16 4Z" fill="#fff" stroke="${S}" stroke-width="1"/>
  <path d="M0 0 C10 -24 34 -34 58 -30 C40 -22 24 -12 14 2Z" fill="#fff" stroke="${S}" stroke-width="1"/>
  <path d="M-62 -18 l-8 -2 6 6 -6 4 10 -2Z M58 -30 l9 -3 -5 7 7 3 -10 0Z" fill="#1f1c3a"/>
  <ellipse cx="2" cy="4" rx="16" ry="7" fill="#fff" stroke="${S}" stroke-width="1"/>
  <path d="M-12 6 l-12 6 4 -8Z" fill="#1f1c3a"/>
  <path d="M16 2 C22 -4 24 -12 30 -14" stroke="#1f1c3a" stroke-width="3" fill="none" stroke-linecap="round"/>
  <circle cx="31" cy="-14" r="3.2" fill="#fff" stroke="${S}" stroke-width=".8"/><circle cx="31" cy="-16.5" r="1.6" fill="#d0342c"/>
  <path d="M33 -14 l9 1" stroke="${G}" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M-4 10 l-6 12 M4 10 l-2 13" stroke="#1f1c3a" stroke-width="1.4"/></g>`;
 const wrap = (b, vb) => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${b}</svg>`;
 return {
  pine, crane,
  // 단계 머리말 그림: 단계 번호에 따라 소나무 언덕 위를 나는 학의 위치가 바뀜
  hero(k) {
   const n = Math.max(0, Math.min(12, k | 0)), cx = 18 + n * 7, cy = 54 - (n % 3) * 7;
   return wrap(`<circle cx="92" cy="26" r="12" fill="${G}"/>
    <path d="M0 104 Q30 86 60 96 T120 92 V120 H0Z" fill="rgba(255,255,255,.55)"/>
    <path d="M0 112 Q40 98 80 106 T120 104 V120 H0Z" fill="rgba(255,255,255,.8)"/>
    ${pine(24, 112, .62, '#4e4e50', '#7a7a7c')}${pine(96, 116, .45, '#7a7a7c', '#4e4e50')}
    ${crane(cx, cy, .52, n % 2)}`, '0 0 120 120');
  },
  // 첫 화면·완성 화면용 넓은 그림: 한라 색 하늘, 소나무 숲, 날아오르는 학 두 마리
  banner(done) {
   return wrap(`<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd0ee"/><stop offset=".6" stop-color="${L}"/><stop offset="1" stop-color="#eef8fc"/></linearGradient></defs>
    <rect width="360" height="150" rx="18" fill="url(#sk)"/>
    <circle cx="292" cy="46" r="36" fill="#fff" opacity=".35"/><circle cx="292" cy="46" r="24" fill="${G}"/>
    ${[[34, 20], [86, 12], [206, 18], [250, 10], [140, 28]].map(([x, y], i) => `<circle class="twk" style="animation-delay:${i * .4}s" cx="${x}" cy="${y}" r="1.5" fill="#fff"/>`).join('')}
    <ellipse cx="80" cy="40" rx="34" ry="9" fill="#fff" opacity=".8"/><ellipse cx="200" cy="30" rx="26" ry="7" fill="#fff" opacity=".7"/><path d="M0 118 Q60 94 120 110 T240 100 T360 108 V150 H0Z" fill="#d9dadc"/>
    <path d="M0 132 Q80 114 160 126 T360 122 V150 H0Z" fill="${S}"/>
    ${pine(40, 136, .8, '#4a4640', '#5e5a52')}${pine(96, 140, .55, '#4a4640', '#5e5a52')}${pine(318, 138, .7, '#4a4640', '#5e5a52')}
    <g class="fly">${crane(170, 70, .9)}</g><g class="fly f2">${crane(232, 50, .6, 1)}</g>
    ${done ? `<path d="M150 128 h60" stroke="${D}" stroke-width="3" stroke-dasharray="6 6"/>` : ''}`, '0 0 360 150');
  },
 };
})();
