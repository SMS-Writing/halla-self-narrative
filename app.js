/* 나를 쓰다, 그리다, 만나다 · AI와 함께하는 자기서사 글쓰기 프로그램
   Copyright © 2026 선민서 · 한라대학교 비교과 프로그램 운영용 개인 제작 자료 (대학 공식 자료 아님) · 무단 전재·배포 금지 */
'use strict';
const CFG = window.AIDT_CONFIG || {};
const LIVE = !!(CFG.supabaseUrl && CFG.supabaseAnonKey && /^https:\/\//.test(CFG.supabaseUrl)) && !/[?&]demo\b/.test(location.search);
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const len = s => String(s || '').trim().length;
const br = s => esc(s).replace(/\n/g, '<br>');
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const fmt = t => { if (!t) return ''; const d = new Date(t); return isNaN(d) ? '' : d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) };
const sid4 = v => String(v || '').replace(/\D/g, '').slice(-4);
const idTxt = r => [r && r.dept, r && r.sid4 ? '…' + r.sid4 : ''].filter(Boolean).join(' · ');
const idTag = r => { const t = idTxt(r); return t ? `<small class="idt">(${esc(t)})</small>` : '' };
function parseMember(raw) {
 const mm = String(raw).match(/^(.*?)\s*[(（]([^)）]*)[)）]\s*$/), name = (mm ? mm[1] : String(raw)).trim(), inn = mm ? mm[2] : '';
 const num = (inn.match(/[…\d][\d*·…]*\d/g) || []).pop() || '', dept = inn.replace(num, '').replace(/[,，、·\s]+$/, '').replace(/^[,，、·\s]+/, '').trim();
 return { name, dept, sid4: sid4(num) };
}
function ask(msg, ok = '네, 진행', no = '아니요') {
 return new Promise(res => {
  const o = document.createElement('div'); o.id = 'askbox';
  o.innerHTML = `<div class="askc" role="dialog" aria-modal="true"><div class="askm">${br(msg)}</div><div class="row askb">${no ? `<button class="btn" data-a="0">${no}</button>` : ''}<button class="btn p" data-a="1">${ok}</button></div></div>`;
  const fin = v => { o.remove(); document.removeEventListener('keydown', key); res(v) };
  const key = e => { if (e.key === 'Escape') fin(false) };
  o.addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (b) fin(b.dataset.a === '1'); else if (e.target === o) fin(false) });
  document.addEventListener('keydown', key); document.body.appendChild(o); o.querySelector('.btn.p').focus();
 });
}
const tell = msg => ask(msg, '확인', '');
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3200) }
const debouncers = {};
function later(k, f, ms) { clearTimeout(debouncers[k]); debouncers[k] = setTimeout(f, ms) }
function loadJS(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('불러오기 실패: ' + src)); document.head.appendChild(s) }) }
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
function fill(def, val) { if (val === undefined || val === null) return def; if (isObj(def) && isObj(val)) { const o = Object.assign({}, val); Object.keys(def).forEach(k => o[k] = fill(def[k], val[k])); return o } return val }

/* ================= 단계 · 일정 (10회 · 회당 1시간 · 과제 없음) ================= */
const STEPS = [
 { k: 'start', t: '시작하기', st: '시작', s: '안내 · 공개 범위', g: 0 },
 { k: 'mind', t: '마인드맵', st: '마인드맵', s: '1회차', g: 1 },
 { k: 'manda', t: '만다라트', st: '만다라트', s: '1회차', g: 1 },
 { k: 'imagine', t: '상상 이미지', st: '이미지 AI', s: '2회차', g: 1 },
 { k: 'design', t: '서사 설계표', st: '설계표', s: '2회차', g: 1 },
 { k: 'essay', t: 'A4 1매 글', st: '글', s: '3회차', g: 2 },
 { k: 'toon', t: 'AI 웹툰과 내 의도', st: '웹툰', s: '4회차', g: 2 },
 { k: 'plot', t: '플롯 짜고 고쳐 쓰기', st: '플롯·수정', s: '5회차', g: 2 },
 { k: 'other', t: '다른 사람의 눈으로 나를 보기', st: '다른 눈', s: '6회차', g: 3 },
 { k: 'video', t: '그 사람이 본 나 · 영상과 소감', st: '영상·소감', s: '6회차', g: 3 },
 { k: 'peer', t: '동료 피드백', st: '동료 피드백', s: '7회차', g: 4 },
 { k: 'ai', t: 'AI 피드백', st: 'AI 피드백', s: '8회차', g: 4 },
 { k: 'final', t: '최종 수정 · 포트폴리오', st: '포트폴리오', s: '9회차', g: 4 },
 { k: 'show', t: '나눔 발표', st: '나눔 발표', s: '10회차', g: 5 },
];
const GNAME = ['', '떠올리기', '쓰고 바꿔 보기', '다른 눈으로', '피드백 · 완성', '나눔'];
// [회차, 묶음, 제목, 수업 흐름, 짝·조원과 나누기]
const SCHED = [
 [1, 1, '안내 · 마인드맵 · 만다라트', '공개 범위 정하기 → 기억과 관련된 물건 하나 떠올리기 → 기억 마인드맵 → 만다라트에서 쓸 장면 하나 고르기', '고른 장면을 짝에게 1분 동안 들려주기 → 짝은 "더 듣고 싶은 것" 하나 묻기'],
 [2, 1, '상상 이미지 · 서사 설계표', '고른 장면을 이미지 AI로 그려 기억과 비교 → 인물 · 사건 · 배경 · 에피소드 정리', '그림만 보여 주고 짝이 무슨 장면인지 맞혀 보기'],
 [3, 2, 'A4 1매 글', '설계표를 보며 A4 1매 자기서사를 쓰고 올리기', ''],
 [4, 2, 'AI 웹툰과 내 의도', '내 의도 먼저 적기 → 글을 ChatGPT에 올려 웹툰 받기 → 의도 · AI 해석 · 동료가 읽은 것 비교', '글을 안 읽은 조원에게 웹툰만 보여 주고 "어떤 이야기 같아?" 듣기'],
 [5, 2, '플롯 짜고 고쳐 쓰기', '일어난 순서(스토리)를 보여 줄 순서(플롯) 다섯 칸으로 다시 짜기 → 보여 주기 · 설명하기 문장 표시 → 글 고쳐 올리기', '플롯 다섯 칸만 짝에게 들려주고 "어디서 가장 궁금했어?" 듣기'],
 [6, 3, '다른 사람의 눈으로 나를 보기', '같은 서사(내 플롯)를 그 자리에 있던 사람의 눈으로, 그 사람이 나를 바라보며 다시 쓰기 → 사이트에서 그 사람의 목소리 영상 재생 → 소감', '짝에게 “그 사람”이 누구인지, 그 사람 눈에 나는 어떻게 보였을지 말해 보기 (패스 가능)'],
 [7, 4, '동료 피드백', '조별로 한 사람씩 글 한 단락을 소리 내어 읽고 세 버전을 보여 주며 피드백 주고받기 (1시간 전부)', '조 모임 그 자체'],
 [8, 4, 'AI 피드백', '동료가 짚은 점을 들고 세 버전을 AI에게 검토받기 → 수용 여부 정하기', ''],
 [9, 4, '최종 수정 · 포트폴리오', '앞에서 한 것이 자동으로 채워진 포트폴리오에서, 고칠 것만 새 버전으로 올려 완성 · 제출 (1시간 전부)', ''],
 [10, 5, '나눔 발표', '조별 발표(1인 3분) 25분 → 조 대표 전체 발표 25분 → 한 줄 소감 10분', '발표 그 자체'],
];
const KINDS = ['text', 'toon', 'video'], KNAME = { text: '글', toon: '웹툰', video: '다른 사람이 본 나' }, KICON = { text: '📝', toon: '🎨', video: '👁' };
const VERD = ['수용', '부분 수용', '보류'];
const MMB = [['person', '인물', '#00a9e0'], ['place', '장소', '#2e2a6b'], ['thing', '사물', '#a8883a'], ['feel', '감정', '#c2410c'], ['time', '시기', '#0a7d5a'], ['etc', '그 밖에', '#7a7a7c']];
const SENSE = ['보인 것', '들린 소리', '냄새·맛', '몸의 느낌', '그때 한 말', '들은 말', '그때 감정', '지금 드는 생각'];
const blankWork = () => ({
 share: 'group',
 mind: { center: '', br: {} },
 manda: { theme: '', scenes: Array(8).fill(''), det: Array.from({ length: 8 }, () => Array(8).fill('')), pick: -1 },
 imagine: { scene: '', style: '수채화', memo: '', tool: '' },
 design: { who: '', event: '', where: '', eps: ['', '', ''] },
 essay: { draft: null, text: '', name: '', at: null, hist: [] },
 toon: { intent: '', cmp: '' },
 plot: { mode: '', start: '', dev: '', turn: '', peak: '', end: '', marks: {} },
 essay2: { draft: null, text: '', at: null },
 interview: { who: '', text: '' },
 video: { look: '', played: false, refl: '' },
 ai: { items: [], raw: '' },
 peer: {},
 final: { oral: [], vers: {}, refl: '', aiuse: '', done: false, at: null, one: '', pick: 'video' },
 tnotes: {},
 note: '', note_at: null, status: '진행 중',
});
/* ================= 상태 ================= */
let db = null, ME = null, W = null, GROUP = [], TARGET = null, CROSTER = [], CLASSES = [], TD = null;
let GW = [], GSH = [], FB = { given: [], recv: [] }, IMETA = [];
const IMGS = {}; // 내 그림 (종류별)
const PIMG = {}; // 동료 그림 (학생id:종류)
const UI = { step: 0, tpage: 'dash', tclass: null, view: null, aik: 'text', atab: 'in' };

/* ================= 체험 모드 ================= */
const DKEY = 'halla-story-demo-v4';
const DEMO_NAMES = ['이서연', '김하늘', '박지호', '최유나', '정민재', '김민준', '이서준', '박도윤', '최예준', '정시우', '강하준', '조주원', '윤지호', '장지후', '임준서'];
const DEMO_MAJORS = ['간호학과', '경영학과', '컴퓨터공학과', '사회복지학과', '건축학과', '항공서비스학과', '미래모빌리티공학과', '물리치료학과', '소방안전학과', '관광경영학과'];
const STORY = [
 { title: '놓친 바통', event: '고등학교 2학년 지역 육상 대회 계주에서 바통을 떨어뜨린 일', turn: '다음 대회에서 내가 첫 주자를 하겠다고 손을 든 순간', meaning: '실수를 숨기지 않고 다시 그 자리에 서는 법을 배웠다',
  scenes: [['5월, 대회 날 아침', '운동장 트랙', '출발선에서 손바닥 땀을 반바지에 닦았다', '설렘과 긴장'], ['3번째 주자 구간', '곡선 주로', '바통이 손에서 미끄러져 트랙 위를 굴렀다', '머리가 하얘짐'], ['경기 뒤', '스탠드 아래', '아무도 나를 탓하지 않아서 더 괴로웠다', '부끄러움'], ['한 달 뒤 연습', '학교 운동장', '코치에게 첫 주자를 하겠다고 말했다', '두려움 속의 결심']],
  essay: `출발 신호가 울리기 전, 나는 손바닥의 땀을 반바지에 몇 번이나 닦았다. 고등학교 2학년 봄, 지역 육상 대회 계주의 세 번째 주자가 나였다.\n\n두 번째 주자가 곡선 주로를 돌아 나에게 달려왔다. 손을 뒤로 뻗었고, 바통이 손바닥에 닿았다. 그리고 미끄러졌다. 바통이 트랙 위를 굴러가는 소리가 이상하게 크게 들렸다. 주워서 다시 달렸지만 우리 팀은 꼴찌로 들어왔다.\n\n경기가 끝나고 아무도 나를 탓하지 않았다. "괜찮아, 그럴 수도 있지." 그 말이 오히려 더 무거웠다. 나는 스탠드 아래 그늘에 앉아 운동화 끈만 몇 번이고 다시 묶었다.\n\n한 달 뒤 연습 날, 코치 선생님이 다음 대회 순서를 정하자고 했을 때 나는 손을 들었다. "제가 첫 주자 할게요." 바통을 처음 쥐고 출발하는 자리였다. 다시 떨어뜨리면 어쩌나 하는 생각에 그날 밤 잠을 설쳤다.\n\n다음 대회에서 나는 바통을 꽉 쥐고 달렸고, 두 번째 주자의 손에 정확히 건넸다. 우리 팀은 3등을 했다. 메달보다 기억에 남은 것은 출발선에 다시 섰다는 사실이다. 실수는 지워지지 않지만, 그 자리에 다시 서는 일은 내가 고를 수 있었다.` },
 { title: '마지막 국밥', event: '할머니의 시장 국밥집이 문을 닫는 마지막 날 가게 일을 도운 일', turn: '손님마다 이름을 부르며 인사하는 할머니를 본 순간', meaning: '사람의 이름을 기억하는 일이 곧 그 사람을 대하는 마음이라는 것을 알았다',
  scenes: [['겨울 방학, 새벽 5시', '시장 국밥집 주방', '큰 솥에서 김이 올라왔다', '졸림'], ['점심', '가게 안', '손님들이 할머니 손을 잡고 울었다', '어리둥절'], ['오후', '계산대', '할머니가 손님 이름을 하나하나 불렀다', '놀라움'], ['밤', '불 꺼진 가게', '할머니가 간판을 오래 올려다봤다', '먹먹함']],
  essay: `새벽 다섯 시, 시장 골목은 아직 어두웠다. 할머니의 국밥집 주방에서는 큰 솥에서 김이 피어올랐다. 마흔 해 동안 열었던 가게가 문을 닫는 마지막 날이었다.\n\n나는 그날 하루 일을 돕기로 했다. 그릇을 나르고 깍두기를 담는 단순한 일이었지만 손님이 끊이지 않았다. 점심 무렵, 한 할아버지가 국밥을 다 드시고 할머니 손을 한참 잡고 계셨다. 나는 그 모습이 어색해서 괜히 행주만 접었다.\n\n오후에 계산대를 맡았을 때 이상한 것을 알았다. 할머니는 들어오는 손님마다 이름을 불렀다. "정 기사, 오늘도 순대 빼고?" "미숙이 왔네, 애기는 많이 컸어?" 메뉴판에 없는 주문이 할머니 머릿속에는 다 들어 있었다.\n\n밤 아홉 시, 마지막 손님이 나가고 불을 껐다. 할머니는 가게 앞에 서서 간판을 오래 올려다봤다. 나는 아무 말도 하지 못했다.\n\n그날 이후 나는 사람을 대하는 일에 대해 자주 생각한다. 국밥 맛을 기억하는 손님보다, 할머니를 기억하는 손님이 더 많았다. 이름을 불러 주는 일이 그 사람을 대하는 마음이라는 것을, 나는 문 닫는 가게에서 배웠다.` },
 { title: '길을 잃은 역', event: '처음 혼자 떠난 기차 여행에서 길을 잃고 낯선 역에서 내린 일', turn: '역무원에게 처음으로 먼저 말을 건 순간', meaning: '모르는 것을 묻는 일이 약함이 아니라 길을 찾는 방법이라는 것을 알았다',
  scenes: [['여름 방학 아침', '서울역', '표를 세 번 확인했다', '들뜸'], ['오후', '이름 모를 간이역', '갈아탈 기차를 놓쳤다', '당황'], ['역 대합실', '매표 창구 앞', '한참을 망설이다 역무원에게 물었다', '부끄러움'], ['저녁', '바닷가 마을', '예정보다 늦게 도착해 노을을 봤다', '안도']],
  essay: `스무 살 여름, 나는 처음으로 혼자 기차표를 끊었다. 서울역에서 표를 세 번이나 확인하고 기차에 올랐다. 목적지는 친구가 추천한 바닷가 마을이었다.\n\n문제는 환승역에서 생겼다. 안내 방송을 놓쳤고, 갈아탈 기차는 이미 떠난 뒤였다. 내가 내린 곳은 이름도 처음 들어 보는 작은 역이었다. 대합실에는 시계 소리와 선풍기 소리뿐이었다.\n\n나는 휴대폰 지도를 한참 들여다봤다. 묻기만 하면 될 일이었지만 입이 떨어지지 않았다. 혼자 여행 온 사람이 길도 모른다고 말하는 게 부끄러웠다. 삼십 분쯤 지나서야 매표 창구로 걸어갔다. "저… 여기서 바다 쪽으로 가려면 어떻게 해야 하나요?"\n\n역무원은 웃으며 다음 기차 시간과 버스 번호를 적어 주었다. 종이 한 장을 받는 데 1분도 걸리지 않았다. 나는 그 30분 동안 무엇을 지키려고 했던 걸까.\n\n예정보다 세 시간 늦게 바닷가에 도착했을 때 마침 노을이 지고 있었다. 그날 이후 나는 모르는 것이 생기면 조금 더 빨리 묻는다. 묻는 일은 약함이 아니라 길을 찾는 가장 빠른 방법이었다.` },
];
function svgURI(s) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s) }
function demoPanel(n, cap, hue) {
 const bg = `hsl(${hue},55%,${88 - n * 4}%)`, fg = `hsl(${hue},45%,30%)`;
 return svgURI(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${bg}"/><rect x="6" y="6" width="388" height="288" fill="none" stroke="#222" stroke-width="4"/>
 <circle cx="${150 + n * 25}" cy="120" r="26" fill="#fff" stroke="#222" stroke-width="3"/><path d="M${150 + n * 25} 146 v60 m0 -40 l-30 ${20 - n * 6} m30 -20 l30 ${n * 5} m-30 40 l-22 40 m22 -40 l22 40" stroke="#222" stroke-width="4" fill="none" stroke-linecap="round"/>
 <rect x="20" y="232" width="360" height="50" rx="8" fill="#fff" stroke="#222" stroke-width="2"/><text x="200" y="263" text-anchor="middle" font-size="17" font-family="sans-serif" fill="${fg}">${esc(cap)}</text>
 <text x="22" y="34" font-size="16" font-weight="bold" font-family="sans-serif" fill="#222">#${n + 1}</text></svg>`);
}
function demoAvatar(hue) { return svgURI(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="hsl(${hue},40%,88%)"/><circle cx="150" cy="120" r="56" fill="#f3d9c4" stroke="#333" stroke-width="3"/><path d="M96 110 q54 -70 108 0" fill="#9a9a9a"/><path d="M60 300 q10 -100 90 -100 q80 0 90 100Z" fill="hsl(${hue},40%,40%)"/><circle cx="130" cy="125" r="5"/><circle cx="170" cy="125" r="5"/><path d="M132 150 q18 12 36 0" stroke="#333" stroke-width="3" fill="none"/><text x="150" y="40" text-anchor="middle" font-size="16" font-family="sans-serif" fill="#333">AI 생성 캐릭터 (예시)</text></svg>`) }
function demoSeed() {
 const C = 'STORY-01', now = Date.now(), t = m => new Date(now - m * 60000).toISOString();
 const P = [{ id: 't1', name: '선민서(교수자)', role: 'teacher', class_code: null }].concat(DEMO_NAMES.map((n, i) => ({ id: 'u' + (i + 1), name: n, role: 'student', class_code: C, dept: DEMO_MAJORS[i % DEMO_MAJORS.length], sid4: String(1000 + (i * 7919 + 357) % 9000) })));
 const roster = DEMO_NAMES.map((n, i) => ({ class_code: C, grp: Math.floor(i / 5) + 1, ord: i % 5 + 1, name: n, dept: P[i + 1].dept, sid4: P[i + 1].sid4, student: 'u' + (i + 1), absent: false }));
 const LV = [0, 10, 9, 6, 10, 7, 9, 5, 8, 9, 3, 10, 9, 7, 10]; // 진행 정도: 1~2 떠올리기, 3 글, 4 웹툰, 5 플롯, 6 인터뷰, 7 영상, 8 동료, 9 AI, 10 완성
 const work = [], images = [], fb = [];
 DEMO_NAMES.forEach((n, i) => {
  const id = 'u' + (i + 1), S = STORY[i % 3], hue = (i * 47) % 360, lv = LV[i];
  const w = blankWork(); Object.assign(w, { owner: id, class_code: C, updated_at: t(20 + i), share: i % 7 === 3 ? 'peer' : 'group' });
  if (lv >= 1) { w.tnotes = i % 4 === 1 ? { essay: { t: '첫 문장을 어떻게 시작할지 모르겠어요.', at: t(700) } } : {}; w.mind = { center: S.title, br: { person: ['코치 선생님', '친구'], place: ['운동장', '스탠드'], feel: ['부끄러움', '설렘'], time: ['고2 봄'], thing: ['바통'] } };
   w.manda = { theme: '나를 바꾼 순간', scenes: [S.event.slice(0, 14), '중학교 졸업식', '첫 아르바이트', '이사 가던 날', '반려견을 만난 날', '수능 날 아침', '동생이 태어난 날', '처음 받은 상'], det: Array.from({ length: 8 }, (_, k) => k === 0 ? S.scenes.map(x => x[2].slice(0, 12)).concat(['', '', '', '']) : Array(8).fill('')), pick: 0 } }
  if (lv >= 2) { w.imagine = { scene: S.scenes[1][2], style: '수채화', memo: '실제로는 사람이 많았는데 그림은 텅 비어 있다. 그 순간 내 머릿속도 저렇게 비어 있었다.', tool: 'Gemini' }; images.push({ id: 'im' + i, owner: id, kind: 'imagine', ord: 0, data: demoPanel(1, '상상 이미지 (예시)', hue), created_at: t(900) });
   w.design = { who: '나, ' + ['코치 선생님과 계주 팀원들', '할머니와 시장 손님들', '역무원'][i % 3], event: S.event, where: S.scenes[0][0] + ', ' + S.scenes[0][1], eps: S.scenes.map(x => x[2]) } }
  if (lv >= 3) w.essay = { draft: S.essay, text: S.essay, name: '', at: t(800 - i), hist: [] };
  if (lv >= 4) { w.toon = { intent: `가장 중요한 장면은 ${S.scenes[1][2]}. 숨이 멎는 긴장, 그리고 다시 서는 용기를 느꼈으면 한다. "${S.turn}"은 꼭 들어갔으면.`, cmp: '조원은 "친구들한테 미안해하는 이야기"로 읽었다. 나는 나 자신과의 이야기라고 생각했는데. AI는 결과(꼴찌)를 크게 그리고 그 뒤 한 달을 뺐다. 내 글도 사건만 길고 다시 일어서는 과정이 짧았다는 것을 알았다. 전환점을 더 자세히 쓰고 싶다.' }; [0, 1, 2, 3].forEach(k => images.push({ id: 'it' + i + k, owner: id, kind: 'toon', ord: k, data: demoPanel(k, S.scenes[k][2].slice(0, 18), hue), created_at: t(600) })) }
  if (lv >= 5) { w.plot = { mode: '가장 강한 장면부터', start: S.scenes[1][2], dev: S.scenes[2][2], turn: S.turn, peak: S.scenes[3][2], end: S.meaning }; w.essay2 = { draft: S.essay, text: S.essay, at: t(500) } }
  if (lv >= 6) w.interview = { who: ['출발선 뒤에 서 있던 코치 선생님', '계산대 옆에서 국밥을 말던 할머니', '매표 창구의 역무원'][i % 3], text: ['나는 그날 출발선 뒤에서 그 아이를 보고 있었다. 출발 전 그 아이는 손바닥을 반바지에 몇 번이나 닦았다. 바통이 굴러가는 순간, 그 아이보다 내가 먼저 숨을 삼켰다. 경기가 끝나고 아무도 그 아이를 탓하지 않았지만, 나는 알았다. 그 아이가 스스로를 가장 오래 탓하리라는 것을. 한 달 뒤 그 아이가 첫 주자를 하겠다고 손을 들었을 때, 나는 일부러 아무렇지 않은 척 고개만 끄덕였다. 그 손이 얼마나 떨리는지 보았기 때문이다.', '나는 그날 손주가 깍두기 그릇을 나르는 걸 보았다. 그 아이는 손님들이 내 손을 잡고 울 때마다 행주만 접었다. 어색해서 그러는 줄 알았는데, 마지막에 불을 끌 때 그 아이가 내 뒤에서 한참 서 있었다. 말은 없었지만 그 아이도 이 가게를 기억하려는 거였다.', '나는 그날 매표 창구 앞에서 삼십 분 동안 서성이던 청년을 보았다. 지도를 몇 번이나 들여다보면서도 나에게는 오지 않았다. 마침내 다가와 말을 걸었을 때 그 목소리는 작았지만 끝까지 또박또박했다. 종이를 받아 들고 고개를 숙이던 그 청년은 아마 자기가 얼마나 용기를 냈는지 몰랐을 것이다.'][i % 3] };
  if (lv >= 7) { w.video = { look: '', played: true, refl: '코치 선생님 눈으로 보니 그날의 나는 실수한 아이가 아니라 혼자 견디던 아이였다. 내가 생각한 것보다 나는 더 떨고 있었고, 그런데도 손을 들었다. 마지막 장면에 "그 손이 얼마나 떨렸는지"라는 문장을 넣고 싶다.' }; images.push({ id: 'ia' + i, owner: id, kind: 'avatar', ord: 0, data: demoAvatar(hue), created_at: t(400) }) }
  if (lv >= 9) w.ai = { items: [{ t: '글의 마지막 문단이 교훈처럼 정리된다고 함', v: '부분 수용', why: '' }, { t: '다른 사람의 눈에서 찾은 장면이 글에는 아직 없다고 함', v: '수용', why: '' }, { t: '웹툰 비교에서 찾은 전환점이 짧다고 함', v: '수용', why: '' }], raw: '' };
  if (lv >= 10) w.final = { oral: [], vers: { essay: [{ t: S.essay + '\n\n(고친 부분: 마지막 장면에 "그 손이 얼마나 떨렸는지 나는 몰랐다"를 넣음)', at: t(60) }] }, refl: '같은 일을 세 번 다르게 말하면서, 실수보다 다시 일어선 시간이 내 이야기의 중심이라는 것을 알았다. AI 웹툰이 내 의도와 다를 때 처음에는 답답했다. 코치 선생님의 눈으로 나를 보니, 나는 생각보다 더 용감했다.', aiuse: '이미지: Gemini / 웹툰: ChatGPT / 피드백: ChatGPT. 글은 모두 내가 직접 썼다.', done: true, at: t(50), one: '같은 이야기를 세 번 하니, 처음엔 몰랐던 내가 보였다.', pick: 'video' };
  work.push(w);
 });
 DEMO_NAMES.forEach((n, i) => { const g = Math.floor(i / 5), nx = g * 5 + (i % 5 + 1) % 5; if (LV[i] >= 8) { fb.push({ writer: 'u' + (i + 1), author: 'u' + (nx + 1), kind: 'text', body: '좋은 점: 바통이 굴러가는 소리 장면이 생생했어.\n고칠 점: 마지막 문단은 조금 설명 같아.', designated: true, class_code: C, updated_at: t(200) }); fb.push({ writer: 'u' + (i + 1), author: 'u' + (nx + 1), kind: 'video', body: '좋은 점: 미래의 내가 담담하게 말해서 오히려 마음에 남았어.\n고칠 점: 마지막 한마디를 더 짧게 하면 좋겠어.', designated: true, class_code: C, updated_at: t(200) }) } });
 return { me: 'u1', classes: [{ code: C, name: '자기서사 글쓰기 (예시)' }], profiles: P, roster, work, images, fb };
}
const DEMO = {
 d: null,
 load() { try { this.d = JSON.parse(localStorage.getItem(DKEY)) } catch (e) { } if (!this.d || !this.d.profiles) this.d = demoSeed(); return this.d },
 save() { try { localStorage.setItem(DKEY, JSON.stringify(this.d)) } catch (e) { if (!this._warned) { this._warned = 1; toast('체험 모드: 브라우저 저장 공간이 가득 차 그림은 이 창을 닫으면 사라집니다.') } } },
 reset() { this.d = demoSeed(); this.save() },
};
const clone = x => JSON.parse(JSON.stringify(x));

/* ================= 데이터 함수 (서버 / 체험) ================= */
const API = {
 async me() {
  if (!LIVE) { const d = DEMO.load(); return d.profiles.find(p => p.id === d.me) }
  const { data: { session } } = await db.auth.getSession(); if (!session) return null;
  const r = await db.from('sn_profiles').select('*').eq('id', session.user.id).maybeSingle(); return r.data;
 },
 async work(owner) {
  if (!LIVE) { const w = DEMO.d.work.find(x => x.owner === owner); return w ? clone(w) : null }
  const r = await db.from('sn_work').select('*').eq('owner', owner).maybeSingle(); if (r.error) throw r.error; return r.data;
 },
 async patch(cols) {
  const row = Object.assign({ owner: ME.id, class_code: ME.class_code, updated_at: new Date().toISOString() }, cols);
  if (!LIVE) { const L = DEMO.d.work, i = L.findIndex(x => x.owner === ME.id); if (i < 0) L.push(Object.assign(blankWork(), row)); else Object.assign(L[i], row); DEMO.save(); return }
  const r = await db.from('sn_work').upsert(row, { onConflict: 'owner' }); if (r.error) throw r.error;
 },
 async group() {
  if (!LIVE) { const me = DEMO.d.roster.find(r => r.student === ME.id); return me ? DEMO.d.roster.filter(r => r.class_code === me.class_code && r.grp === me.grp).sort((a, b) => a.ord - b.ord) : [] }
  try { await db.rpc('sn_link_roster') } catch (e) { }
  const r = await db.rpc('sn_my_group'); return r.error ? [] : (r.data || []);
 },
 async classRoster() {
  if (!LIVE) { const me = DEMO.d.roster.find(r => r.student === ME.id); return me ? DEMO.d.roster.filter(r => r.class_code === me.class_code).sort((a, b) => a.grp - b.grp || a.ord - b.ord) : [] }
  const r = await db.rpc('sn_class_roster'); return r.error ? [] : (r.data || []);
 },
 async groupWorks() { // 우리 조 작품 (공개 범위에 맞는 것만)
  if (!LIVE) {
   const ids = GROUP.map(g => g.student).filter(x => x && x !== ME.id), tgtOf = sid => { const L = GROUP.filter(g => g.student && !g.absent), i = L.findIndex(g => g.student === sid); return i >= 0 && L.length > 1 ? L[(i + 1) % L.length].student : null };
   const all = DEMO.d.work.filter(w => ids.includes(w.owner));
   return { works: all.filter(w => w.share === 'group' || (w.share === 'peer' && tgtOf(ME.id) === w.owner)).map(clone), shares: all.map(w => ({ owner: w.owner, share: w.share })) };
  }
  const [a, b] = await Promise.all([db.rpc('sn_group_works'), db.rpc('sn_group_shares')]);
  return { works: a.error ? [] : (a.data || []), shares: b.error ? [] : (b.data || []), missing: !!a.error };
 },
 async fb() {
  if (!LIVE) return { given: DEMO.d.fb.filter(r => r.writer === ME.id), recv: DEMO.d.fb.filter(r => r.author === ME.id) };
  const [g, v] = await Promise.all([db.from('sn_fb').select('*').eq('writer', ME.id), db.from('sn_fb').select('*').eq('author', ME.id)]);
  if (g.error) throw g.error; return { given: g.data || [], recv: v.data || [] };
 },
 async saveFb(author, kind, body, designated) {
  const row = { writer: ME.id, author, kind, body, designated: !!designated, class_code: ME.class_code, updated_at: new Date().toISOString() };
  if (!LIVE) { const L = DEMO.d.fb, i = L.findIndex(x => x.writer === ME.id && x.author === author && x.kind === kind); if (i < 0) L.push(row); else Object.assign(L[i], row); DEMO.save(); return }
  const r = await db.from('sn_fb').upsert(row, { onConflict: 'writer,author,kind' }); if (r.error) throw r.error;
 },
 async delFb(author, kind) {
  if (!LIVE) { DEMO.d.fb = DEMO.d.fb.filter(x => !(x.writer === ME.id && x.author === author && x.kind === kind)); DEMO.save(); return }
  const r = await db.from('sn_fb').delete().eq('writer', ME.id).eq('author', author).eq('kind', kind); if (r.error) throw r.error;
 },
 async imageMeta(owner) {
  if (!LIVE) return DEMO.d.images.filter(x => x.owner === owner).map(({ id, kind, ord }) => ({ id, kind, ord, owner }));
  const r = await db.from('sn_image').select('id,owner,kind,ord').eq('owner', owner); return r.error ? [] : r.data;
 },
 async images(owner, kind) {
  if (!LIVE) return DEMO.d.images.filter(x => x.owner === owner && x.kind === kind).sort((a, b) => a.ord - b.ord || a.created_at.localeCompare(b.created_at)).map(clone);
  const r = await db.from('sn_image').select('id,owner,kind,ord,data,w,h,created_at').eq('owner', owner).eq('kind', kind).order('ord').order('created_at'); return r.error ? [] : r.data;
 },
 async addImage(kind, ord, data, w, h) {
  const row = { owner: ME.id, class_code: ME.class_code, kind, ord, data, w, h };
  if (!LIVE) { const x = Object.assign({ id: 'i' + uid(), created_at: new Date().toISOString() }, row); DEMO.d.images.push(x); DEMO.save(); return x }
  const r = await db.from('sn_image').insert(row).select('id,owner,kind,ord,data,w,h,created_at').single(); if (r.error) throw r.error; return r.data;
 },
 async delImage(id) {
  if (!LIVE) { DEMO.d.images = DEMO.d.images.filter(x => x.id !== id); DEMO.save(); return }
  const r = await db.from('sn_image').delete().eq('id', id); if (r.error) throw r.error;
 },
 async teacherAll(code) {
  if (!LIVE) { const d = DEMO.d; return { profiles: d.profiles.filter(p => p.class_code === code && p.role === 'student'), roster: d.roster.filter(r => r.class_code === code), work: d.work.filter(w => w.class_code === code).map(clone), fb: d.fb.filter(r => r.class_code === code), imeta: d.images.filter(x => d.profiles.some(p => p.id === x.owner && p.class_code === code)).map(({ id, owner, kind, ord }) => ({ id, owner, kind, ord })) } }
  const [p, ro, w, f, im] = await Promise.all([
   db.from('sn_profiles').select('id,name,role,class_code,dept,sid4').eq('class_code', code).eq('role', 'student'),
   db.from('sn_roster').select('*').eq('class_code', code).order('grp').order('ord'),
   db.from('sn_work').select('*').eq('class_code', code),
   db.from('sn_fb').select('*').eq('class_code', code),
   db.from('sn_image').select('id,owner,kind,ord').eq('class_code', code)]);
  const miss = [w, f].find(x => x.error); if (miss) throw miss.error;
  return { profiles: p.data || [], roster: ro.data || [], work: w.data || [], fb: f.data || [], imeta: im.data || [] };
 },
 async addClass(code, name) {
  if (!LIVE) { if (DEMO.d.classes.some(c => c.code === code)) throw new Error('이미 있는 코드입니다'); DEMO.d.classes.push({ code, name }); DEMO.save(); return }
  const r = await db.from('sn_classes').insert({ code, name }); if (r.error) throw r.error;
 },
 async saveRoster(code, groups, profiles) {
  const nm = x => String(x || '').replace(/\s/g, ''), old = (TD && TD.roster || []).filter(r => r.class_code === code);
  const rows = []; groups.forEach((g, gi) => g.forEach((raw, oi) => { const { name, dept, sid4: s4 } = parseMember(raw), same = o => nm(o.name) === nm(name) && (!s4 || !o.sid4 || o.sid4 === s4), used = id => rows.some(x => x.student === id); const prev = old.find(o => same(o) && o.student && !used(o.student)), pr = profiles.find(p => same(p) && !used(p.id)); rows.push({ class_code: code, grp: gi + 1, ord: oi + 1, name, dept, sid4: s4, student: prev && prev.student || (pr ? pr.id : null), absent: false }) }));
  if (!LIVE) { DEMO.d.roster = DEMO.d.roster.filter(r => r.class_code !== code).concat(rows); DEMO.save(); return }
  let r = await db.from('sn_roster').delete().eq('class_code', code); if (r.error) throw r.error;
  if (rows.length) { r = await db.from('sn_roster').insert(rows); if (r.error) throw r.error }
 },
 async setRoster(code, grp, ord, cols) {
  if (!LIVE) { const x = DEMO.d.roster.find(r => r.class_code === code && r.grp === grp && r.ord === ord); Object.assign(x, cols); DEMO.save(); return }
  const r = await db.from('sn_roster').update(cols).eq('class_code', code).eq('grp', grp).eq('ord', ord); if (r.error) throw r.error;
 },
 async resetPw(id, pw) { if (!LIVE) return; const r = await db.rpc('sn_reset_password', { p_uid: id, p_pw: pw }); if (r.error) throw r.error },
 async classes() { if (!LIVE) return DEMO.d.classes; const r = await db.from('sn_classes').select('code,name').order('code'); return r.data || [] },
};

/* ================= 저장 (칸별 · 실패 시 다시 시도 · 기기에 임시 보관) ================= */
const DIRTY = new Set(); let FAIL = 0;
const BK = () => 'halla-story-bk-' + (ME && ME.id);
function save(...cols) {
 cols.forEach(c => DIRTY.add(c));
 try { localStorage.setItem(BK(), JSON.stringify({ t: Date.now(), w: W, cols: [...DIRTY] })) } catch (e) { }
 later('save', flush, 700);
}
async function flush() {
 if (!DIRTY.size || !W) return;
 const cols = [...DIRTY]; DIRTY.clear(); const row = {}; cols.forEach(c => row[c] = W[c]);
 try { await API.patch(row); FAIL = 0; warn(); flashSaved(); if (!DIRTY.size) try { localStorage.removeItem(BK()) } catch (e) { } }
 catch (e) { cols.forEach(c => DIRTY.add(c)); FAIL++; warn(e); later('save', flush, Math.min(30000, 3000 * FAIL)) }
}
function warn(e) {
 let el = $('#savewarn'); if (!FAIL) { if (el) el.remove(); return }
 if (!el) { el = document.createElement('div'); el.id = 'savewarn'; document.body.appendChild(el) }
 const sql = e && /sn_|relation|schema/i.test(e.message || '');
 el.innerHTML = sql ? '⚠ <b>아직 저장할 수 없습니다.</b> 교수자가 설정(SQL)을 마쳐야 합니다. 쓴 내용은 이 기기에 임시로 보관됩니다.' : '⚠ <b>아직 저장되지 않았습니다.</b> 인터넷 연결을 확인하세요. 자동으로 다시 시도합니다. <button class="btn s" onclick="flush()">지금 다시 저장</button>';
}
function flashSaved() { const s = $('#saved'); if (!s) return; s.textContent = '저장됨 ✓'; clearTimeout(s._h); s._h = setTimeout(() => s.textContent = '', 1500) }
window.addEventListener('beforeunload', e => { if (DIRTY.size) { flush(); e.preventDefault(); e.returnValue = '' } });
document.addEventListener('visibilitychange', () => { if (document.hidden && DIRTY.size) flush() });
window.addEventListener('online', () => { if (DIRTY.size) flush() });
async function offerBackup() {
 try {
  const b = JSON.parse(localStorage.getItem(BK()) || 'null'); if (!b || !b.w || !b.cols || !b.cols.length) return;
  const changed = b.cols.filter(c => JSON.stringify(b.w[c]) !== JSON.stringify(W[c])); if (!changed.length) { localStorage.removeItem(BK()); return }
  if (await ask(`저장되지 않은 채 닫힌 작성 내용이 이 기기에 남아 있습니다 (${new Date(b.t).toLocaleString('ko-KR')}).\n되살릴까요?`)) { changed.forEach(c => W[c] = b.w[c]); save(...changed); render(); toast('되살렸습니다.') } else localStorage.removeItem(BK());
 } catch (e) { }
}
// 입력칸 → 기록: sv('design.scenes.0.when', 값)
function sv(path, v) {
 const ks = path.split('.'); let o = W; for (let i = 0; i < ks.length - 1; i++) { const k = ks[i]; if (o[k] == null) o[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[k] }
 o[ks[ks.length - 1]] = v; save(ks[0]);
 const h = LIVEPAINT[ks[0]]; if (h) later('paint' + ks[0], h, 120);
}
const LIVEPAINT = {};
const inp = (path, val, ph, extra = '') => `<input class="t" value="${esc(val)}" placeholder="${esc(ph || '')}" oninput="sv('${path}',this.value)" ${extra}>`;
const tarea = (path, val, ph, rows = 3, extra = '') => `<textarea class="t" rows="${rows}" placeholder="${esc(ph || '')}" oninput="sv('${path}',this.value)" ${extra}>${esc(val)}</textarea>`;

/* ================= 그림 줄이기 · 올리기 ================= */
function fileToImg(f) { return new Promise((ok, no) => { const u = URL.createObjectURL(f), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); ok(im) }; im.onerror = () => { URL.revokeObjectURL(u); no(new Error('그림 파일을 열 수 없습니다. JPG·PNG로 올려 주세요.')) }; im.src = u }) }
async function shrink(f, tall) {
 if (!/^image\//.test(f.type)) throw new Error('그림 파일(JPG·PNG 등)만 올릴 수 있습니다.');
 const im = await fileToImg(f), mw = tall ? 1000 : 1400, mh = tall ? 3600 : 1400, s = Math.min(1, mw / im.naturalWidth, mh / im.naturalHeight);
 const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
 const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
 let q = .85, d = c.toDataURL('image/jpeg', q); while (d.length > 1100000 && q > .4) { q -= .12; d = c.toDataURL('image/jpeg', q) }
 if (d.length > 1400000) throw new Error('그림이 너무 큽니다. 더 작은 그림으로 올려 주세요.');
 return { data: d, w: c.width, h: c.height };
}
const IMAX = { imagine: 3, toon: 10, avatar: 1, final: 10 };
async function loadImgs(kind, force) { if (IMGS[kind] && !force) return IMGS[kind]; IMGS[kind] = await API.images(ME.id, kind); return IMGS[kind] }
async function imgUp(kind, files) {
 const L = await loadImgs(kind); let n = 0;
 for (const f of files) {
  if (L.length >= IMAX[kind]) { toast(`최대 ${IMAX[kind]}장까지 올릴 수 있습니다.`); break }
  try { toast('그림을 줄여서 올리는 중…'); const { data, w, h } = await shrink(f, kind === 'toon' || kind === 'final'); const x = await API.addImage(kind, (L.length ? Math.max(...L.map(i => i.ord)) + 1 : 0), data, w, h); L.push(x); IMETA.push({ id: x.id, kind, ord: x.ord, owner: ME.id }); n++ }
  catch (e) { toast('올리지 못했습니다: ' + e.message); break }
 }
 if (n) toast(`그림 ${n}장을 올렸습니다.`); render();
}
async function imgDel(kind, id) { if (!await ask('이 그림을 지울까요?', '지우기', '취소')) return; try { await API.delImage(id); IMGS[kind] = (IMGS[kind] || []).filter(x => x.id !== id); IMETA = IMETA.filter(x => x.id !== id); render() } catch (e) { toast('지우지 못했습니다: ' + e.message) } }
const icount = (kind, meta, owner) => (meta || IMETA).filter(x => x.kind === kind && (!owner || x.owner === owner)).length;
function zoom(src) { const z = document.createElement('div'); z.id = 'zoom'; z.innerHTML = `<img src="${src}" alt="크게 보기">`; z.onclick = () => z.remove(); document.body.appendChild(z) }
function thumbs(L, kind, mine, tall) {
 if (!L) return '<p class="hint">그림을 불러오는 중…</p>';
 if (!L.length) return '<p class="hint">아직 올린 그림이 없습니다.</p>';
 return `<div class="thumbs">${L.map((x, i) => `<div class="thumb ${tall ? 'tall' : ''}"><img src="${x.data}" alt="${i + 1}번째 그림" onclick="zoom(this.src)" loading="lazy"><div class="cap"><span>${i + 1}</span>${mine ? `<button class="btn s" onclick="imgDel('${kind}','${x.id}')">지우기</button>` : ''}</div></div>`).join('')}</div>`;
}
const uplBtn = (kind, label, multi = true) => `<label class="btn b upl">📷 ${label}<input type="file" accept="image/*" ${multi ? 'multiple' : ''} hidden onchange="imgUp('${kind}',[...this.files]);this.value=''"></label>`;

/* ================= 복사 · AI 열기 ================= */
function fallbackCopy(t) { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); a.setSelectionRange(0, t.length); let ok = false; try { ok = document.execCommand('copy') } catch (e) { } a.remove(); return ok }
async function copyFull(t) { try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(t); return true } } catch (e) { } return fallbackCopy(t) }
const AIURL = { chatgpt: 'https://chatgpt.com/', gemini: 'https://gemini.google.com/app', claude: 'https://claude.ai/new', copilot: 'https://copilot.microsoft.com/', midjourney: 'https://www.midjourney.com/' };
const AINAME = { chatgpt: 'ChatGPT', gemini: 'Gemini', claude: 'Claude', copilot: 'Copilot', midjourney: 'Midjourney', copy: '' };
let AIT = '';
async function openAI(which, text, tip) {
 if (!len(text)) return tell('보낼 내용이 비어 있습니다. 먼저 칸을 채워 주세요.');
 AIT = text;
 const w = which !== 'copy' ? window.open('about:blank', '_blank') : null;
 const ok = await copyFull(text); let pre = false;
 if (w) { let u = AIURL[which]; if (which === 'chatgpt' && encodeURIComponent(text).length <= 3500) { u += '?q=' + encodeURIComponent(text); pre = true } try { w.opener = null; w.location.href = u } catch (e) { window.open(u, '_blank', 'noopener') } }
 const name = AINAME[which] || 'AI';
 let m = $('#aimodal'); if (!m) { m = document.createElement('div'); m.id = 'aimodal'; m.onclick = e => { if (e.target === m) closeModal() }; document.body.appendChild(m) }
 m.innerHTML = `<div class="aim"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${which === 'copy' ? '📋 복사' : '🤖 ' + name + '에 보내기'}</h3><button class="btn s" onclick="closeModal()">닫기 ✕</button></div>
 <div class="notice ${ok ? 'g' : 'w'}">${ok ? '✅ <b>전체를 복사했습니다.</b>' : '⚠ <b>자동 복사가 안 됐습니다.</b> 아래 상자를 길게 눌러 전체 선택 → 복사하세요.'}<br>${which === 'copy' ? 'AI 입력칸에 붙여 넣으세요.' : pre ? `${name} 입력칸에 이미 채워져 있습니다.` : `새 창으로 열린 <b>${name}</b> 입력칸에 <b>붙여 넣기</b>(PC: Ctrl+V, 휴대폰: 길게 눌러 붙여넣기) 하세요.`}</div>
 ${tip ? `<p class="hint">${tip}</p>` : ''}
 <textarea class="t" readonly rows="7">${esc(text)}</textarea>
 <div class="row" style="margin-top:8px"><button class="btn p" onclick="aiRecopy(this)">📋 다시 복사</button>${which !== 'copy' ? `<a class="btn" href="${AIURL[which]}" target="_blank" rel="noopener">${name} 다시 열기</a>` : ''}</div></div>`;
}
async function aiRecopy(b) { const ok = await copyFull(AIT); b.textContent = ok ? '✅ 복사했습니다' : '상자를 길게 눌러 복사하세요'; setTimeout(() => b.textContent = '📋 다시 복사', 2500) }
function closeModal() { const m = $('#aimodal'); if (m) m.remove() }
async function pasteInto(id, path) {
 let t = ''; try { t = await navigator.clipboard.readText() } catch (e) { }
 const el = document.getElementById(id); if (!t) { if (el) el.focus(); return toast('자동 붙여넣기가 막혀 있습니다. 칸을 길게 눌러 붙여 넣으세요.') }
 if (el) el.value = t; sv(path, t); toast('붙여 넣었습니다.');
}

/* ================= 시작 · 로그인 ================= */
async function boot() {
 try { const lg = $('#logo'); if (lg) lg.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill="#b5e2f7"/>${ART.pine(13, 38, .3, '#4e4e50', '#7a7a7c')}${ART.crane(25, 16, .3)}</svg>` } catch (e) { }
 try {
  if (LIVE) { await loadJS('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'); db = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey) }
  ME = await API.me();
  if (!ME) return showLogin();
  await afterLogin();
 } catch (e) { $('#main').innerHTML = `<div class="notice w">불러오지 못했습니다: ${esc(e.message)}</div>` }
}
function showLogin(err, tab) {
 tab = tab || UI.atab || 'in'; UI.atab = tab;
 $('#who').innerHTML = ''; $('#flow').innerHTML = '';
 $('#main').innerHTML = `<div class="authwrap"><div class="banner">${ART.banner()}</div><p class="progtag">AI와 함께하는 자기서사 글쓰기 프로그램</p><h2 style="text-align:center;margin:4px 0">나를 쓰다, 그리다, 만나다</h2>
 <p class="hint" style="text-align:center">글 · 웹툰 · 미래의 나 인터뷰 영상으로 완성하는 나의 이야기</p>
 <div class="atabs"><button class="${tab === 'in' ? 'on' : ''}" onclick="showLogin('', 'in')">로그인</button><button class="${tab === 'up' ? 'on' : ''}" onclick="showLogin('', 'up')">처음 가입</button></div>
 <div class="card">${tab === 'up' ? `<label class="f">이름 (실명)</label><input class="t" id="nm" autocomplete="name">
 <div class="row2"><div><label class="f">학과</label><input class="t" id="dp" placeholder="예: 간호학과"></div><div><label class="f">학번</label><input class="t" id="sd" inputmode="numeric" placeholder="예: 20261234"></div></div>
 <p class="hint">학번은 <b>끝 4자리만</b> 저장되어 같은 이름의 학생을 구분하는 데 쓰입니다.</p>` : ''}
 <label class="f">이메일</label><input class="t" id="em" type="email" autocomplete="username">
 <label class="f">비밀번호${tab === 'up' ? ' (8자 이상)' : ''}</label><input class="t" id="pw" type="password" autocomplete="${tab === 'up' ? 'new-password' : 'current-password'}" onkeydown="if(event.key==='Enter')${tab === 'up' ? 'doSignup()' : 'doLogin()'}">
 ${tab === 'up' ? `<label class="f">프로그램 참여 코드 (교수자가 알려 준 코드)</label><input class="t" id="cc" autocapitalize="characters">
  <details style="margin-top:8px"><summary class="hint">교수자로 가입</summary><label class="f">교수자 코드</label><input class="t" id="tc" type="password"></details>` : ''}
 ${err ? `<div class="notice w">${esc(err)}</div>` : ''}
 <div class="row" style="margin-top:12px"><button class="btn p" onclick="${tab === 'up' ? 'doSignup()' : 'doLogin()'}">${tab === 'up' ? '가입하기' : '로그인'}</button></div>
 ${tab === 'in' ? '<p class="hint" style="margin-top:10px">비밀번호를 잊었으면 교수자에게 초기화를 요청하세요. 〈사고와 표현〉에서 쓰던 이메일이 있다면, ‘처음 가입’에서 같은 이메일 · 비밀번호로 이름과 참여 코드를 넣으면 됩니다.</p>' : ''}</div></div>`;
}
async function doLogin() {
 const { error } = await db.auth.signInWithPassword({ email: $('#em').value.trim(), password: $('#pw').value });
 if (error) return showLogin('로그인하지 못했습니다. 이메일과 비밀번호를 확인하세요.', 'in');
 ME = await API.me(); if (!ME) return showLogin('이 프로그램에는 아직 가입하지 않은 계정입니다. ‘처음 가입’에서 같은 이메일 · 비밀번호와 이름 · 참여 코드를 넣어 주세요.', 'up'); await afterLogin();
}
async function doSignup() {
 const name = ($('#nm').value || '').trim(), email = $('#em').value.trim(), pw = $('#pw').value, code = ($('#cc').value || '').trim(), tcode = (($('#tc') || {}).value || '').trim();
 if (!name) return showLogin('이름을 입력하세요.', 'up'); if (pw.length < 8) return showLogin('비밀번호는 8자 이상으로 정하세요.', 'up'); if (!code && !tcode) return showLogin('프로그램 참여 코드를 입력하세요.', 'up');
 let { data, error } = await db.auth.signUp({ email, password: pw, options: { emailRedirectTo: location.origin + location.pathname } });
 if (error && /registered|exists/i.test(error.message)) { const r = await db.auth.signInWithPassword({ email, password: pw }); error = r.error; data = r.data }
 if (error) return showLogin('가입하지 못했습니다: ' + error.message, 'up');
 if (!data.session) return showLogin('가입 확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 이 화면으로 돌아와 ‘처음 가입’을 한 번 더 같은 내용으로 눌러 주세요.', 'up');
 const r = await db.rpc('sn_join', { p_name: name, p_code: code, p_teacher_code: tcode || null, p_dept: (($('#dp') || {}).value || '').trim(), p_sid: (($('#sd') || {}).value || '').trim() });
 if (r.error) return showLogin(r.error.message, 'up');
 ME = await API.me(); await afterLogin();
}
async function logout() { await flush(); if (LIVE) await db.auth.signOut(); location.reload() }
async function afterLogin() {
 drawWho();
 if (ME.role === 'teacher') { CLASSES = await API.classes(); UI.tclass = UI.tclass || (CLASSES[0] && CLASSES[0].code); await loadTeacher(); histInit(); return render() }
 let row = null, err = null; try { row = await API.work(ME.id) } catch (e) { err = e }
 W = fill(blankWork(), row || {});
 if (err) { FAIL = 1; warn(err) }
 try { const v = localStorage.getItem('halla-story-step-' + ME.id); UI.step = v === null ? 0 : +v; if (!STEPS[UI.step]) UI.step = 0 } catch (e) { UI.step = 0 }
 IMETA = await API.imageMeta(ME.id);
 await loadPeers(); CROSTER = await API.classRoster(); histInit(); render(); offerBackup();
}
function drawWho() {
 $('#who').innerHTML = `${!LIVE ? `<span class="demo">체험</span><select onchange="demoSwitch(this.value)" aria-label="체험할 사람">${DEMO.d.profiles.map(p => `<option value="${p.id}" ${p.id === ME.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><button class="btn s" onclick="DEMO.reset();location.reload()">처음부터</button>` : `<span class="chip">${esc(ME.name)}${ME.role === 'teacher' ? ' · 교수자' : ''}</span><button class="btn s" onclick="logout()">로그아웃</button>`}<span id="saved"></span>`;
}
async function demoSwitch(id) { await flush(); DEMO.d.me = id; DEMO.save(); location.reload() }
async function loadPeers() {
 GROUP = await API.group();
 const L = GROUP.filter(g => g.student && !g.absent), i = L.findIndex(g => g.student === ME.id);
 TARGET = i >= 0 && L.length > 1 ? L[(i + 1) % L.length] : null;
 try { FB = await API.fb() } catch (e) { FB = { given: [], recv: [], missing: true } }
}
async function loadGW() { const r = await API.groupWorks(); GW = r.works; GSH = r.shares; UI.gwMissing = r.missing; UI.gwLoaded = 1 }
const nameOf = id => { const g = GROUP.find(x => x.student === id); if (g) return g.name; if (TD) { const p = TD.profiles.find(x => x.id === id); if (p) return p.name } return '동료' };

/* ================= 화면 그리기 ================= */
function go(i, fromHist) {
 if (!fromHist && i !== UI.step) try { history.pushState({ st: i }, '', '#' + STEPS[i].k) } catch (e) { }
 UI.step = i; try { localStorage.setItem('halla-story-step-' + ME.id, i) } catch (e) { } closeModal(); try { vpStop(); mClose() } catch (e) { } render(); scrollTo({ top: 0, behavior: 'smooth' });
}
function render() {
 if (ME.role === 'teacher') { renderTeacher(); return }
 const sn = i => +((STEPS[i].s.match(/\d+/) || [0])[0]), cur = sn(UI.step), SN = ['시작', '마인드맵', '설계', '글', '웹툰', '플롯', '다른 눈', '동료', 'AI', '포트폴리오', '발표'];
 const steps = n => STEPS.map((s, i) => i).filter(i => sn(i) === n), sdone = n => n && steps(n).every(i => done(i));
 const sub = steps(cur);
 $('#flow').innerHTML = `<nav class="snav2" aria-label="회차"><div class="sgrid">${SN.map((t, n) => `<button class="sg g${n ? STEPS[steps(n)[0]].g : 0} ${cur === n ? 'on' : ''} ${sdone(n) ? 'done' : ''}" onclick="go(${steps(n)[0]})" aria-label="${n ? n + '회차 ' : ''}${t}"><i>${sdone(n) ? '✓' : n || '★'}</i><b>${t}</b></button>`).join('')}</div>
 ${sub.length > 1 ? `<div class="subtabs">${sub.map(i => `<button class="${UI.step === i ? 'on' : ''} ${done(i) ? 'done' : ''}" onclick="go(${i})">${done(i) ? '✓ ' : ''}${STEPS[i].st}</button>`).join('')}</div>` : ''}</nav>`;
 $('#main').innerHTML = VIEWS[STEPS[UI.step].k]() + noteBox(STEPS[UI.step].k) + navBtns();
 (AFTER[STEPS[UI.step].k] || (() => { }))();
}
function hero(i, lead, cheer) { const s = STEPS[i]; return `<section class="hero">${i && done(i) ? '<span class="ribbon">✓ 완료</span>' : ''}<div class="htext"><span class="hstep">${i ? `${GNAME[s.g]} · ${s.s}` : '프로그램 안내'}</span><h2>${s.t}</h2><p class="lead">${lead}</p>${cheer ? `<p class="cheer">✦ ${cheer}</p>` : ''}</div><div class="hart">${ART.hero(i)}</div></section>` }
function navBtns() { const i = UI.step; return `<div class="snav">${i > 0 ? `<button class="btn" onclick="go(${i - 1})">← ${STEPS[i - 1].t}</button>` : '<span></span>'}${i < STEPS.length - 1 ? `<button class="btn p" onclick="go(${i + 1})">다음: ${STEPS[i + 1].t} →</button>` : ''}</div>` }
window.addEventListener('popstate', e => {
 const st = e.state || {};
 if ($('#aimodal')) { closeModal(); return } if ($('#zoom')) { $('#zoom').remove(); return } if ($('#medit')) { mClose(); return }
 if (!ME) return;
 if (ME.role === 'teacher') { if (st.v) { UI.view = st.v; render() } else tgo(st.tp || 'dash', true); return }
 go(typeof st.st === 'number' ? st.st : 0, true);
});
function histInit() { try { history.replaceState(ME && ME.role === 'teacher' ? { tp: UI.tpage } : { st: UI.step }, '', location.search ? location.pathname + location.search : location.pathname) } catch (e) { } }
document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('button,.btn'); const a = document.activeElement; if (b && a && /TEXTAREA|INPUT/.test(a.tagName) && a.type !== 'file') a.blur() }, true);

/* ================= 학생 화면 ================= */
const VIEWS = {}, AFTER = {};
const fbGiven = (a, k) => (FB.given || []).find(r => r.author === a && r.kind === k);
const stepNo = k => STEPS.findIndex(s => s.k === k);
const essayNow = w => (w.essay2 && w.essay2.text) || (w.essay && w.essay.text) || '';
function done(i) {
 const w = W || blankWork(), k = STEPS[i].k, f = x => len(x) > 0;
 switch (k) {
  case 'mind': return f(w.mind.center) && Object.values(w.mind.br || {}).reduce((a, L) => a + (L || []).length, 0) >= 5;
  case 'manda': return f(w.manda.theme) && w.manda.scenes.filter(f).length >= 6 && w.manda.pick >= 0 && (w.manda.det[w.manda.pick] || []).filter(f).length >= 3;
  case 'imagine': return icount('imagine') > 0 && len(w.imagine.memo) >= 10;
  case 'design': return f(w.design.who) && f(w.design.event) && f(w.design.where) && (w.design.eps || []).filter(f).length >= 2;
  case 'essay': return !!w.essay.at;
  case 'toon': return len(w.toon.intent) >= 10 && icount('toon') > 0 && len(w.toon.cmp) >= 30;
  case 'plot': return ['start', 'turn', 'peak', 'end'].every(x => f(w.plot[x])) && !!w.essay2.at;
  case 'other': return f(w.interview.who) && len(w.interview.text) >= 150;
  case 'video': return !!w.video.played && len(w.video.refl) >= 30;
  case 'peer': return TARGET ? KINDS.every(x => fbGiven(TARGET.student, x)) : (FB.given || []).length > 0;
  case 'ai': return (w.ai.items || []).length >= 2 && w.ai.items.every(x => x.v);
  case 'final': return !!w.final.done;
  case 'show': return f(w.final.one);
 }
 return false;
}
// 질문 목록 + 답 칸 하나
function qbox(path, qs, val, rows, ph) { return `<ol class="qlist">${qs.map(q => `<li>${q}</li>`).join('')}</ol>${tarea(path, val, ph || '위 질문들을 떠올리며 자유롭게 한 칸에 씁니다.', rows || 5)}` }
const talkBox = n => SCHED[n - 1] && SCHED[n - 1][4] && !/그 자체/.test(SCHED[n - 1][4]) ? `<div class="talk"><b>🗣 짝과 나누기 · 5분</b><div>${SCHED[n - 1][4]}</div><small>말하고 싶지 않으면 패스해도 됩니다. 칸에 쓸 필요는 없습니다.</small></div>` : '';

/* ---------- ★ 시작하기 ---------- */
VIEWS.start = () => {
 const nd = STEPS.filter((s, i) => i && done(i)).length;
 return `<div class="banner" style="margin-bottom:14px">${ART.banner(W.final.done)}</div>
 <section class="hero"><div class="htext"><span class="hstep">프로그램 안내</span><h2>나를 쓰다, 그리다, 만나다</h2><p class="lead">기억 속 한 장면을 골라 <b>글</b>로 쓰고, AI가 그린 <b>웹툰</b>과 내 의도를 비교하며 고쳐 쓰고, 그 경험을 지나온 <b>미래의 나</b>를 인터뷰합니다. 마지막에는 포트폴리오를 완성해 함께 나눕니다.</p><p class="cheer">✦ 진행 ${nd}/${STEPS.length - 1} · 10회 · 회당 1시간 · 과제 없음</p></div><div class="hart">${ART.hero(0)}</div></section>
 <div class="card"><h3>📌 이 프로그램의 약속</h3><ol style="margin:0;padding-left:20px">
  <li><b>이 과제는 ‘나’를 주어로 씁니다.</b> 자기서사는 내 경험을 내 목소리로 쓰는 글입니다. (학술적 글쓰기에서 ‘나’를 쓰지 않는 것과 다릅니다.)</li>
  <li><b>말하고 싶지 않은 경험은 쓰지 않아도 됩니다.</b> 조원과 나눠도 괜찮은 이야기를 고르세요. 짝과 나누는 시간도 언제든 패스할 수 있습니다.</li>
  <li><b>AI에 넣기 전에 개인 정보를 지웁니다.</b> 가족·친구의 실명, 학교·주소·연락처는 빼거나 바꿉니다. <b>내 얼굴 사진은 AI에 넣지 않습니다.</b></li>
  <li><b>글은 내가 씁니다.</b> AI는 상상을 돕고 비춰 보는 거울입니다. AI 답을 그대로 붙이지 않습니다.</li>
  <li><b>AI로 만든 그림에는 ‘AI 생성’을 밝힙니다.</b></li></ol></div>
 <div class="card"><h3>🗓 10회 일정</h3><div class="sched">${SCHED.map(([n, g, t, c, talk]) => `<div class="srow k${g}"><b class="no">${n}회</b><div><b>${t}</b><div class="hint">${c}</div>${talk && !/그 자체/.test(talk) ? `<div class="hw">🗣 ${talk}</div>` : ''}</div></div>`).join('')}</div></div>
 <div class="card"><h3>🔒 내 작품 공개 범위</h3><p class="hint" style="margin-top:0">7회차 동료 피드백에서 누가 내 글·웹툰·영상을 볼 수 있는지 정합니다. 언제든 바꿀 수 있습니다. 마인드맵·만다라트·AI 피드백 기록은 나와 교수자만 봅니다.</p>
  <div class="share">${[['group', '우리 조원 모두', '조원 모두가 보고 피드백할 수 있습니다. (권장)'], ['peer', '지정 동료만', '나를 맡은 지정 동료 한 명만 봅니다.'], ['teacher', '교수자만', '조원에게 보이지 않습니다. 조 모임에서는 말로만 나눕니다.']].map(([v, t, d]) => `<label><input type="radio" name="share" value="${v}" ${W.share === v ? 'checked' : ''} onchange="W.share='${v}';save('share');toast('공개 범위를 바꿨습니다.')"><span><b>${t}</b><small>${d}</small></span></label>`).join('')}</div></div>
${rosterCard()}`;
};
async function noteSend(cancel) {
 const v = cancel ? '' : (($('#noteT') || {}).value || '').trim();
 if (!cancel && !v) return toast('보낼 내용을 쓰세요.');
 if (cancel && !await ask('교수자에게 보낸 말을 삭제할까요?', '삭제', '취소')) return;
 W.note = v; W.note_at = v ? new Date().toISOString() : null; save('note', 'note_at'); await flush(); render();
 toast(FAIL ? '⚠ 아직 전달되지 않았습니다. 인터넷 연결을 확인하세요.' : v ? '✅ 교수자에게 보냈습니다.' : '삭제했습니다.');
}
function rosterCard() {
 if (!GROUP.length) return `<div class="card"><h3>👥 우리 조</h3><p class="hint">아직 조 편성이 없거나 내 이름이 명단에 연결되지 않았습니다. 교수자에게 알려 주세요.</p></div>`;
 return `<div class="card"><h3>👥 우리 조 <span class="hint">${GROUP[0].grp}조</span></h3>${orderChips()}
 ${TARGET ? `<p class="hint">7회차에 내가 맡을 지정 동료: <b>${esc(TARGET.name)}</b> · 화살표 방향 다음 사람이며, 결석한 사람은 건너뜁니다.</p>` : ''}</div>`;
}
function orderChips() { return `<div class="order">${GROUP.map((g, i) => `<span class="ochip ${g.student === ME.id ? 'me' : ''} ${TARGET && g.student === TARGET.student ? 'tg' : ''} ${g.absent ? 'abs' : ''}">${esc(g.name)}${g.student === ME.id ? ' (나)' : ''}</span>${i < GROUP.length - 1 ? '<span class="oarr">→</span>' : ''}`).join('')}<span class="oarr">→ 처음</span></div>` }

/* ---------- 1회차 · 마인드맵 ---------- */
VIEWS.mind = () => hero(stepNo('mind'), '가운데에 주제를 쓰고 <b>인물 · 장소 · 사물 · 감정 · 시기</b> 갈래로 떠오르는 단어를 붙입니다. 고르지 말고 많이 적는 것이 목표입니다.', '좋은 이야기는 작은 단어 하나에서 시작합니다.')
 + `<div class="notice a">🧸 <b>물건 하나 떠올리기</b>: 그 기억과 함께 떠오르는 물건이나 장소 사진이 있나요? (예: 낡은 운동화, 기차표, 가게 간판 사진) 휴대폰 사진첩을 잠깐 넘겨 봐도 좋습니다. <b>사람 얼굴이 나온 사진은 쓰지 않습니다.</b> 떠오른 물건은 ‘사물’ 갈래에 적으세요.</div>
 <div class="card"><label class="f" style="margin-top:0">가운데 주제 <small>예: 나를 바꾼 순간 · 잊히지 않는 하루 · 처음 해 본 일</small></label>${inp('mind.center', W.mind.center, '예: 나를 바꾼 순간')}
 <div class="mmwrap" id="mmsvg" style="margin-top:12px"></div></div>
 <div class="card"><h3>단어 붙이기 <span class="hint">쓰고 Enter · 모두 5개 이상</span></h3>${MMB.map(([k, t, c]) => `<div class="mmbr"><h4><i style="background:${c}"></i>${t}</h4><div class="tags">${(W.mind.br[k] || []).map((x, j) => `<span class="tag">${esc(x)}<button onclick="mmDel('${k}',${j})" aria-label="지우기">×</button></span>`).join('')}</div>
  <div class="addrow"><input class="t" id="mm_${k}" placeholder="${t} 단어" onkeydown="if(event.key==='Enter'){event.preventDefault();mmAdd('${k}')}"><button class="btn" onclick="mmAdd('${k}')">＋</button></div></div>`).join('')}</div>`;
function mmAdd(k) { const e = $('#mm_' + k), v = (e.value || '').trim(); if (!v) return; W.mind.br[k] = (W.mind.br[k] || []).concat(v.split(/[,，]/).map(x => x.trim()).filter(Boolean)); save('mind'); render(); setTimeout(() => { const n = $('#mm_' + k); if (n) n.focus() }, 30) }
function mmDel(k, j) { W.mind.br[k].splice(j, 1); save('mind'); render() }
function mmSVG(m, wide) {
 if (wide === undefined) wide = window.innerWidth > 640;
 const VW = wide ? 800 : 520, VH = wide ? 500 : 660, cx = VW / 2, cy = VH / 2, R1x = wide ? 150 : 120, R1y = wide ? 118 : 170, R2x = wide ? 270 : 195, R2y = wide ? 205 : 262, fs = wide ? 13 : 16, bw = wide ? 92 : 116;
 const cut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s };
 let out = '';
 MMB.forEach(([k, t, c], bi) => {
  const a = -Math.PI / 2 + bi * Math.PI * 2 / MMB.length, bx = cx + Math.cos(a) * R1x, by = cy + Math.sin(a) * R1y, L = (m.br || {})[k] || [], n = Math.min(L.length, 6);
  out += `<path d="M${cx} ${cy} Q${(cx + bx) / 2 + Math.sin(a) * 20} ${(cy + by) / 2 - Math.cos(a) * 20} ${bx} ${by}" stroke="${c}" stroke-width="5" fill="none" stroke-linecap="round" opacity=".85"/>`;
  L.slice(0, 6).forEach((x, j) => { const sp = Math.min(1.0, .3 * Math.max(1, n - 1)), aa = a + (n > 1 ? -sp / 2 + sp * j / (n - 1) : 0), rr = 1 + (j % 2) * .12, lx = cx + Math.cos(aa) * R2x * rr, ly = cy + Math.sin(aa) * R2y * rr;
   out += `<path d="M${bx} ${by} L${lx} ${ly}" stroke="${c}" stroke-width="2" opacity=".55"/><rect x="${lx - bw / 2}" y="${ly - fs}" width="${bw}" height="${fs * 2}" rx="${fs}" fill="#fff" stroke="${c}" stroke-width="1.5"/><text x="${lx}" y="${ly + fs * .38}" text-anchor="middle" font-size="${fs}" fill="#2a2d33">${esc(cut(x, 6))}</text>` });
  if (L.length > 6) out += `<text x="${bx}" y="${by + fs * 2.6}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${c}">+${L.length - 6}</text>`;
  out += `<rect x="${bx - 40}" y="${by - fs - 3}" width="80" height="${fs * 2 + 6}" rx="${fs + 3}" fill="${c}"/><text x="${bx}" y="${by + fs * .4}" text-anchor="middle" font-size="${fs + 2}" font-weight="700" fill="#fff">${t}</text>`;
 });
 out += `<circle cx="${cx}" cy="${cy}" r="${wide ? 62 : 66}" fill="#00739a" stroke="#cdb06a" stroke-width="4"/><text x="${cx}" y="${cy + 6}" text-anchor="middle" font-size="${fs + 4}" font-weight="700" fill="#fff">${esc(cut(m.center || '주제', 7))}</text>`;
 return `<svg viewBox="0 0 ${VW} ${VH}" xmlns="http://www.w3.org/2000/svg" font-family="Gowun Dodum,sans-serif" role="img" aria-label="마인드맵">${out}</svg>`;
}
AFTER.mind = LIVEPAINT.mind = () => { const e = $('#mmsvg'); if (e) e.innerHTML = mmSVG(W.mind) };

/* ---------- 1회차 · 만다라트 (3×3 두 개: 장면 8개 → 고른 장면의 세부 감각 8개, 칸을 눌러 바로 쓰기) ---------- */
VIEWS.manda = () => {
 const M = W.manda, pick = M.pick >= 0 ? M.scenes[M.pick] : '';
 return hero(stepNo('manda'), '칸을 <b>눌러서 바로</b> 씁니다. ① 가운데에 주제, 둘레 8칸에 <b>기억나는 장면</b>을 쓰고 <b>하나를 고릅니다</b>. ② 고른 장면을 <b>세부 감각 8칸</b>으로 펼칩니다.', '세부 칸이 잘 채워지는 장면이 글로 쓰기 좋은 장면입니다.')
 + `<div class="card"><div id="mgrid"></div>
 ${len(W.mind.center) && !len(M.theme) ? `<div class="row" style="justify-content:center;margin-top:8px"><button class="btn s" onclick="W.manda.theme=W.mind.center;save('manda');mandaPaint()">마인드맵 주제를 가운데에 넣기</button></div>` : ''}</div>
 ${pick ? `<div class="notice a">⭐ 글로 쓸 장면: <b>${esc(pick)}</b> <button class="btn s" onclick="mEdit('s',${M.pick})">바꾸기</button></div>` : ''}
 ${talkBox(1)}`;
};
const MPOS = [0, 1, 2, 3, 5, 6, 7, 8];
function mandaHTML(M, edit) {
 const cut = t => t.length > 16 ? t.slice(0, 16) + '…' : t, on = a => edit ? ` onclick="${a}" role="button" tabindex="0"` : '';
 const cell = (t, cls, a, ph) => `<div class="mc ${cls || ''} ${len(t) ? '' : 'e'} ${edit ? 'ed' : ''}"${on(a)}>${len(t) ? esc(cut(t)) : `<span>${ph || '+'}</span>`}</div>`;
 const k = M.pick, A = `<div class="mbig"><p class="mh">① 주제와 장면 8개 <small>장면 칸을 눌러 ⭐ 고르기</small></p><div class="mblk c">${Array.from({ length: 9 }, (_, c) => c === 4 ? cell(M.theme, 'th', "mEdit('t')", '주제') : (() => { const s = MPOS.indexOf(c); return cell(M.scenes[s], 'k' + (k === s ? ' pk' : ''), `mEdit('s',${s})`, '장면 ' + (s + 1)) })()).join('')}</div></div>`;
 const B = k >= 0 ? `<div class="mbig"><p class="mh">② 고른 장면의 세부 감각 <small>3칸 이상</small></p><div class="mblk pick">${Array.from({ length: 9 }, (_, c) => c === 4 ? cell(M.scenes[k], 'k', `mEdit('s',${k})`, '장면') : cell((M.det[k] || [])[MPOS.indexOf(c)], '', `mEdit('d',${k},${MPOS.indexOf(c)})`, SENSE[MPOS.indexOf(c)])).join('')}</div></div>` : `<div class="mbig"><p class="mh">② 세부 감각</p><div class="mwait">장면을 하나 고르면<br>세부 감각 칸이 열립니다</div></div>`;
 return `<div class="mpair">${A}${B}</div>`;
}
function mandaPaint() { const e = $('#mgrid'); if (e) e.innerHTML = mandaHTML(W.manda, 1) }
AFTER.manda = mandaPaint;
function mEdit(type, k, j) {
 const M = W.manda, sc = k != null ? M.scenes[k] : '';
 const title = type === 't' ? '가운데 주제' : type === 's' ? `장면 ${k + 1}` : `「${esc(sc)}」 · ${SENSE[j]}`;
 const val = type === 't' ? M.theme : type === 's' ? sc : (M.det[k] || [])[j] || '';
 const ph = type === 't' ? '예: 나를 바꾼 순간' : type === 's' ? '예: 처음 혼자 기차를 탄 날' : ['예: 출발선의 하얀 선', '예: 바통이 트랙에 구르는 소리', '예: 운동장 흙냄새', '예: 손바닥에 밴 땀', '예: “괜찮아요”', '예: “그럴 수도 있지”', '예: 머리가 하얘짐', '예: 그때 나는 혼자였구나'][j];
 const K = k == null ? 'null' : k, J = j == null ? 'null' : j;
 let m = $('#medit'); if (!m) { m = document.createElement('div'); m.id = 'medit'; document.body.appendChild(m) }
 m.innerHTML = `<div class="askc" role="dialog" aria-modal="true"><div class="row" style="justify-content:space-between"><b>${title}</b><button class="btn s" onclick="mClose()">닫기 ✕</button></div>
 <input class="t" id="mIn" value="${esc(val)}" placeholder="${esc(ph)}" style="margin-top:10px" onkeydown="if(event.key==='Enter'){event.preventDefault();mSave('${type}',${K},${J},1)}">
 <div class="row" style="margin-top:10px;justify-content:flex-end">${type === 's' ? `<button class="btn ${M.pick === k ? 'on' : ''}" onclick="mSave('s',${K},null,0,1)">${M.pick === k ? '✓ 쓸 장면 (취소)' : '⭐ 이 장면으로 쓰기'}</button>` : ''}<button class="btn p" onclick="mSave('${type}',${K},${J})">저장</button>${type !== 't' ? `<button class="btn" onclick="mSave('${type}',${K},${J},1)">저장하고 다음 칸 →</button>` : ''}</div></div>`;
 m.onclick = e => { if (e.target === m) mClose() };
 setTimeout(() => { const i = $('#mIn'); if (i) { i.focus(); i.select() } }, 30);
}
function mClose() { const m = $('#medit'); if (m) m.remove() }
function mSave(type, k, j, next, pick) {
 const v = ($('#mIn').value || '').trim(), M = W.manda;
 if (type === 't') M.theme = v; else if (type === 's') M.scenes[k] = v; else { M.det[k] = M.det[k] || Array(8).fill(''); M.det[k][j] = v }
 if (pick) M.pick = M.pick === k ? -1 : k;
 save('manda'); mandaPaint();
 if (pick) { mClose(); render(); return }
 if (!next) { mClose(); return }
 if (type === 's') return k < 7 ? mEdit('s', k + 1) : mClose();
 if (type === 'd') return j < 7 ? mEdit('d', k, j + 1) : mClose();
 mClose();
}
/* ---------- 2회차 · 상상 이미지 ---------- */
const STYLES = ['수채화', '연필 스케치', '그림책 삽화', '웹툰', '유화', '판화'];
function imgPrompt(m) {
 return `내 기억 속 한 장면을 그림으로 그려 줘.
장면: ${m.scene || '(장면)'}
그림 스타일: ${m.style || '수채화'}
인물은 얼굴이 자세히 드러나지 않게 뒷모습이나 실루엣으로 그려 줘. 사진처럼 보이지 않게 그림으로, 그림 안에 글자는 넣지 마.`;
}
VIEWS.imagine = () => {
 const m = W.imagine, pk = W.manda.pick, pick = pk >= 0 ? W.manda.scenes[pk] : '';
 return hero(stepNo('imagine'), '고른 장면을 <b>이미지 AI</b>로 그려 보고, 실제 기억과 <b>어디가 다른지</b> 비교합니다. 그 차이에서 잊고 있던 감각과 감정을 되찾는 것이 목적입니다.', 'AI 그림은 정답이 아니라 기억을 두드리는 노크입니다.')
 + `<div class="notice w">🔒 <b>내 얼굴 사진, 가족·친구 사진은 넣지 않습니다.</b> 실존 인물 이름도 쓰지 않습니다.</div>
 <div class="card"><h3>① 장면 한 줄</h3>${len(pick) && !len(m.scene) ? `<button class="btn s" style="margin-bottom:8px" onclick="W.imagine.scene=W.manda.scenes[${pk}]+' '+(W.manda.det[${pk}]||[]).filter(x=>x).slice(0,3).join(', ');save('imagine');render()">만다라트에서 가져오기</button>` : ''}
 ${tarea('imagine.scene', m.scene, '예: 5월 오후 운동장 곡선 주로, 바통이 손에서 미끄러져 트랙 위를 구르는 순간', 2)}
 <label class="f">그림 스타일</label><div class="vbtns">${STYLES.map(s => `<button class="btn s ${m.style === s ? 'on' : ''}" onclick="sv('imagine.style','${s}');render()">${s}</button>`).join('')}</div></div>
 <div class="card"><h3>② 그리기 <span class="hint">무료로 쓸 수 있는 도구</span></h3><div class="prompt" id="imgPrompt"></div>
 <div class="row" style="margin-top:10px"><button class="btn p" onclick="openAI('gemini',imgPrompt(W.imagine))">✦ Gemini</button><button class="btn p" onclick="openAI('chatgpt',imgPrompt(W.imagine))">ChatGPT</button><button class="btn" onclick="openAI('copilot',imgPrompt(W.imagine))">Copilot</button><button class="btn" onclick="openAI('copy',imgPrompt(W.imagine))">📋 복사만</button></div>
 <p class="hint">무료 사용 횟수는 도구마다 다릅니다. 막히면 다른 도구를 쓰세요. 마음에 드는 그림은 <b>길게 눌러 저장</b>한 뒤 아래에 올립니다.</p>
 <details class="concept"><summary>미드저니(Midjourney)를 쓰고 싶다면 · 선택</summary><p><b>유료</b>(월 구독)라 필수가 아닙니다. 이미 구독 중인 사람만 쓰면 됩니다.</p><ol><li><a href="https://www.midjourney.com/" target="_blank" rel="noopener">midjourney.com</a>에 로그인합니다. (디스코드 없이 웹에서 됩니다)</li><li><b>Create</b>를 누르고 입력칸에 프롬프트를 넣습니다.</li><li>영어가 잘 통합니다. 위 프롬프트를 ChatGPT에 주고 ‘미드저니용 영어 프롬프트로 바꿔 줘’라고 하세요.</li></ol><button class="btn s" onclick="openAI('midjourney',imgPrompt(W.imagine))">프롬프트 복사하고 Midjourney 열기</button></details></div>
 <div class="card"><h3>③ 올리고 비교하기</h3>${thumbs(IMGS.imagine, 'imagine', 1)}${(IMGS.imagine || []).length < 3 ? uplBtn('imagine', '그림 올리기') : ''}
 <h4>그림과 내 기억</h4>${qbox('imagine.memo', ['실제 기억과 <b>다른 점</b>은 무엇인가요?', '그 차이에서 <b>새로 떠오른 것</b>이 있나요?'], m.memo, 4, '예: 실제로는 관중이 가득했는데 그림은 텅 비어 있다. 그 순간 내 머릿속도 저렇게 비어 있었다.')}</div>
 ${talkBox(2)}`;
};
AFTER.imagine = LIVEPAINT.imagine = () => { const e = $('#imgPrompt'); if (e) e.textContent = imgPrompt(W.imagine); if (!IMGS.imagine && STEPS[UI.step].k === 'imagine') loadImgs('imagine').then(() => { if (STEPS[UI.step].k === 'imagine') render() }) };

/* ---------- 2회차 · 서사 설계표 ---------- */
VIEWS.design = () => {
 const d = W.design, E = d.eps || [];
 return hero(stepNo('design'), '이야기의 뼈대를 네 가지로 정리합니다: <b>인물 · 사건 · 배경 · 에피소드</b>. 글 · 웹툰 · 인터뷰가 모두 이 설계표에서 나옵니다.', '뼈대가 단단하면 세 버전이 한 이야기로 묶입니다.')
 + `<div class="card"><label class="f" style="margin-top:0">👤 인물 <small>누가 나오나요? 나와 중요한 사람</small></label>${inp('design.who', d.who, '예: 나, 코치 선생님, 계주 팀원들')}
 <label class="f">⚡ 사건 <small>한 문장으로</small></label>${inp('design.event', d.event, '예: 고2 육상 대회 계주에서 바통을 떨어뜨린 일')}
 <label class="f">🏞 배경 <small>언제 · 어디서</small></label>${inp('design.where', d.where, '예: 고등학교 2학년 봄, 지역 육상 대회 운동장')}</div>
 <div class="card"><h3>🎞 에피소드 <span class="hint">사건을 이루는 작은 장면들, 한 줄씩 · 2~6개</span></h3>
 ${E.map((x, k) => `<div class="addrow" style="margin:6px 0"><span class="badge" style="align-self:center">${k + 1}</span>${inp(`design.eps.${k}`, x, k === 0 ? '예: 출발선에서 손바닥 땀을 닦았다' : k === 1 ? '예: 바통이 손에서 미끄러졌다' : '예: 한 달 뒤 첫 주자를 하겠다고 손을 들었다')}${E.length > 2 ? `<button class="btn s" onclick="epDel(${k})" aria-label="빼기">×</button>` : ''}</div>`).join('')}
 ${E.length < 6 ? `<button class="btn" onclick="W.design.eps.push('');save('design');render()">＋ 에피소드 추가</button>` : ''}
 ${W.manda.pick >= 0 && (W.manda.det[W.manda.pick] || []).some(x => len(x)) ? `<details class="concept" style="margin-top:10px"><summary>만다라트에 적은 세부 감각 보기</summary><p>${(W.manda.det[W.manda.pick] || []).map((x, j) => len(x) ? `<b>${SENSE[j]}</b> ${esc(x)}` : '').filter(Boolean).join(' · ')}</p></details>` : ''}</div>`;
};
function epDel(k) { W.design.eps.splice(k, 1); save('design'); render() }

/* ---------- 3회차 · A4 1매 글 ---------- */
const A4 = [1400, 1900];
function cntTxt(n) { return `${n.toLocaleString()}자 · ${n < A4[0] ? `A4 1매 권장 ${A4[0].toLocaleString()}~${A4[1].toLocaleString()}자` : n > A4[1] ? '조금 깁니다' : 'A4 1매 분량 ✓'}` }
function cntPaint(tid, cid) { const c = $('#' + cid), t = $('#' + tid); if (c && t) { const n = t.value.trim().length; c.textContent = cntTxt(n); c.className = 'cnt ' + (n >= A4[0] && n <= A4[1] ? 'ok' : n ? 'w' : '') } }
function writeBox(col, label, prefill) {
 const e = W[col], dr = e.draft != null ? e.draft : (len(e.text) ? e.text : prefill || '');
 return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">✍️ ${label} <span class="hint">올리기 전까지 나만 봄</span></h3><label class="btn s">📂 파일에서 불러오기<input type="file" hidden accept=".docx,.hwpx,.pdf,.txt" onchange="wFile('${col}',this.files[0]);this.value=''"></label></div>
 <textarea class="t essayin" id="wT_${col}" rows="16" style="margin-top:8px" placeholder="여기에 씁니다." oninput="sv('${col}.draft',this.value)">${esc(dr)}</textarea><div class="cnt" id="wC_${col}"></div>
 <div class="row" style="margin-top:8px"><button class="btn p" onclick="wPost('${col}')">⬆ ${e.at ? '고친 글로 다시 올리기' : '올리기'}</button>${e.at ? `<span class="badge ok">올림 · ${esc(fmt(e.at))}</span>` : ''}</div></div>`;
}
async function wFile(col, f) { if (!f) return; try { const t = (await readAnyFile(f)).trim(); if (!t) return toast('내용이 비어 있습니다.'); if (len(W[col].draft) && !await ask('쓰는 칸의 내용을 파일 내용으로 바꿀까요?', '바꾸기', '취소')) return; W[col].draft = t; save(col); render(); toast('파일을 불러왔습니다. 확인한 뒤 올리기를 누르세요.') } catch (e) { tell('파일을 읽지 못했습니다.\n\n' + e.message) } }
async function wPost(col) {
 const t = ($('#wT_' + col).value || '').trim(); if (t.length < 300) return tell('글이 너무 짧습니다. A4 1매(약 1,400자) 분량을 목표로 써 주세요.');
 if (t.length < A4[0] && !await ask(`지금 ${t.length.toLocaleString()}자입니다. 권장 분량보다 짧지만 올릴까요?`, '올리기', '더 쓰기')) return;
 const E = W[col]; if (col === 'essay' && len(E.text)) E.hist = [{ t: E.text, at: E.at }].concat(E.hist || []).slice(0, 5);
 E.text = t; E.draft = t; E.at = new Date().toISOString(); save(col); await flush(); render(); toast(FAIL ? '⚠ 아직 저장되지 않았습니다.' : '✅ 글을 올렸습니다.');
}
VIEWS.essay = () => {
 const d = W.design;
 return hero(stepNo('essay'), '설계표를 바탕으로 <b>A4 1매</b>(약 1,400~1,900자) 자기서사를 씁니다. 장면으로 시작하고, 의미는 장면 속에서 드러나게 합니다.', '처음 한 문장은 ‘그날’의 한 장면이면 충분합니다.')
 + (len(d.event) ? `<div class="card slim"><b>내 설계표</b><div class="hint">👤 ${esc(d.who)} · ⚡ ${esc(d.event)} · 🏞 ${esc(d.where)}</div><div class="hint">🎞 ${(d.eps || []).filter(x => len(x)).map(esc).join(' → ')}</div></div>` : '')
 + `<details class="concept"><summary>쓰기 길잡이</summary><ul><li><b>첫 문장</b>은 설명 대신 장면으로: “출발 신호가 울리기 전, 나는 손바닥의 땀을 닦았다.”</li><li><b>감각</b>(본 것·들은 것·몸의 느낌)과 <b>대사</b>를 넣으면 장면이 살아납니다.</li><li>마지막에 “그래서 ~를 깨달았다”로 정리하기보다, 마지막 장면이 의미를 보여 주게 합니다.</li></ul></details>
 <div class="notice i">💾 긴 글은 <b>메모장·한글·워드에 먼저 쓰고 저장</b>한 뒤 붙여 넣거나 파일로 올리면 안전합니다.</div>`
 + writeBox('essay', 'A4 1매 글');
};
AFTER.essay = LIVEPAINT.essay = () => cntPaint('wT_essay', 'wC_essay');

/* ---------- 4회차 · AI 웹툰과 내 의도 ---------- */
const toonPrompt = () => `아래는 내가 쓴 자기서사 글이야. 이 글을 4~6컷 세로 웹툰으로 만들어 줘.
- 컷마다 그림을 그리고, 말풍선 대사는 한국어로 짧게 넣어 줘.
- 인물은 실제 사람처럼 보이지 않는 웹툰 그림체로 그려 줘.
- 어떤 장면이 중요한지는 말하지 않을게. 네가 이 글에서 가장 중요하다고 본 장면들을 골라서 만들어 줘.
- 다 그린 뒤, 왜 그 장면들을 골랐는지 한두 문장으로 알려 줘.

[글]
${essayNow(W) || '(3회차 글이 비어 있습니다. 글을 붙여 넣으세요)'}`;
const TOON_Q1 = ['웹툰으로 만든다면 <b>가장 중요한 장면</b>은?', '읽는 사람이 <b>느꼈으면 하는 감정</b>은?', '<b>꼭 들어갔으면 하는</b> 장면이나 대사는?'];
const TOON_Q2 = ['🗣 글을 안 읽은 <b>동료는 어떤 이야기로 읽었나요?</b>', '내 의도와 <b>같은 점 · 다른 점</b>은?', 'AI가 <b>강조하거나 뺀 것</b>은?', '웹툰을 보고 내 글에서 <b>새로 발견한 것</b>은?', '글을 고친다면 <b>바꾸고 싶은 것</b>은? (다음 시간 플롯 짜기에 씁니다)'];
VIEWS.toon = () => {
 const T = W.toon;
 return hero(stepNo('toon'), '내 글을 AI에게 주고 <b>웹툰</b>으로 만들어 달라고 합니다. AI가 고른 장면과 <b>내 의도</b>, 그리고 <b>동료가 읽은 이야기</b>를 비교하면 내 글이 실제로 무엇을 말하고 있는지 보입니다.', '다른 점이 많을수록 발견할 것도 많습니다.')
 + `<div class="card"><h3>① 내 의도 먼저 <span class="hint">AI 웹툰을 보기 전에</span></h3>${qbox('toon.intent', TOON_Q1, T.intent, 4, '예: 바통이 미끄러지는 순간이 가장 중요하다. 숨이 멎는 긴장, 그리고 다시 서는 용기를 느꼈으면 한다. “제가 첫 주자 할게요.”는 꼭 들어갔으면.')}</div>
 <div class="card"><h3>② AI에게 웹툰 받기</h3><p class="hint" style="margin-top:0">버튼을 누르면 글이 담긴 요청이 복사되고 ChatGPT가 열립니다. 실명이 있으면 먼저 바꿔 주세요.</p>
 <div class="row"><button class="btn p" onclick="openAI('chatgpt',toonPrompt(),'그림이 한 번에 다 안 나오면 ‘다음 컷 그려 줘’라고 이어서 요청하세요. 무료 사용량이 막히면 Gemini를 쓰세요.')">ChatGPT로 웹툰 만들기</button><button class="btn" onclick="openAI('gemini',toonPrompt())">✦ Gemini</button><button class="btn" onclick="openAI('copy',toonPrompt())">📋 복사만</button></div>
 <h4>받은 웹툰 올리기 <span class="hint">여러 장 또는 한 장 · 최대 10장</span></h4>${IMGS.toon && IMGS.toon.length ? `<div class="toonview">${IMGS.toon.map(x => `<img src="${x.data}" alt="웹툰" onclick="zoom(this.src)">`).join('')}</div>` : ''}${thumbs(IMGS.toon, 'toon', 1, 1)}${uplBtn('toon', '웹툰 그림 올리기')}</div>
 ${talkBox(4)}
 <div class="card"><h3>③ 비교하고 발견하기</h3>${qbox('toon.cmp', TOON_Q2, T.cmp, 8, '예: 조원은 “친구들한테 미안해하는 이야기”로 읽었다. 나는 다시 손을 드는 장면이 중요했는데 AI는 넣지 않았고, 결과(꼴찌)를 크게 그렸다. 내 글도 사건만 길고 다시 일어서는 과정이 짧았다는 걸 알았다. 전환점을 더 자세히 쓰고 싶다.')}</div>`;
};
AFTER.toon = () => { if (!IMGS.toon) loadImgs('toon').then(() => { if (STEPS[UI.step].k === 'toon') render() }) };

/* ---------- 5회차 · 플롯 짜고 고쳐 쓰기 ---------- */
const PLOT = [['start', '① 시작 장면', '독자를 처음 데려갈 장면'], ['dev', '② 일이 커지는 장면', '긴장이 쌓이는 장면 (선택)'], ['turn', '③ 전환점', '무언가 달라진 순간'], ['peak', '④ 가장 강한 장면', '감정이 가장 커지는 장면'], ['end', '⑤ 마무리', '지금 나에게 남은 것을 보여 주는 장면']];
const PMODE = [['시간 순서대로', '처음부터 차례로. 가장 안정적입니다.'], ['가장 강한 장면부터', '절정 장면으로 시작해 독자를 끌어당긴 뒤 처음으로 돌아갑니다.'], ['지금에서 돌아보며', '현재의 나로 시작해 그때를 떠올립니다.']];
const plotAsk = () => `아래는 내가 쓴 자기서사 글과, 내가 다시 짠 플롯이야. 글을 대신 고쳐 쓰지 말고, 플롯을 더 좋게 만들도록 돕는 질문 3개만 해 줘. (예: 왜 이 장면으로 시작하는지, 전환점이 충분히 보이는지)

[플롯 · ${W.plot.mode || '순서 미정'}]
${PLOT.map(([k, t]) => `${t}: ${W.plot[k] || ''}`).join('\n')}

[글]
${W.essay.text || ''}`;
VIEWS.plot = () => {
 const P = W.plot, chips = (W.design.eps || []).filter(x => len(x));
 return hero(stepNo('plot'), '<b>스토리</b>는 일이 일어난 순서, <b>플롯</b>은 독자에게 보여 줄 순서와 연결입니다. 지난 시간 웹툰에서 발견한 것을 바탕으로 플롯을 다시 짜고 글을 고쳐 씁니다.', '같은 일도 어디서 시작하느냐에 따라 다른 이야기가 됩니다.')
 + (len(W.toon.cmp) ? `<div class="notice a">🎨 <b>지난 시간 웹툰과 비교하며 발견한 것</b><br>${br(W.toon.cmp)}</div>` : '')
 + `<div class="card"><h3>① 어떻게 시작할까요?</h3><div class="pmodes">${PMODE.map(([t, d]) => `<button class="pmode ${P.mode === t ? 'on' : ''}" onclick="sv('plot.mode','${t}');render()"><b>${t}</b><small>${d}</small></button>`).join('')}</div></div>
 <div class="card"><h3>② 다섯 칸 플롯 <span class="hint">한 줄씩</span></h3>${chips.length ? `<p class="hint" style="margin:0 0 4px">에피소드를 누르면 지금 고른 칸에 들어갑니다.</p><div class="tags">${chips.map((c, i) => `<button class="tag chip" onclick="plotChip(${i})">${esc(c.length > 22 ? c.slice(0, 22) + '…' : c)}</button>`).join('')}</div>` : ''}
 ${PLOT.map(([k, t, h]) => `<label class="f">${t} <small>${h}</small></label>${inp('plot.' + k, P[k], '', `onfocus="UI.pf='${k}'" id="pl_${k}"`)}`).join('')}
 <div class="row" style="margin-top:10px"><button class="btn s" onclick="openAI('chatgpt',plotAsk())">🤖 AI에게 플롯 질문 받기 (선택)</button></div></div>
 ${talkBox(5)}
 <div class="card"><h3>③ 보여 주기 · 설명하기 표시하기</h3><p class="hint" style="margin-top:0">3회차 글의 문장을 눌러 표시합니다. 한 번 누르면 <span class="mk s">장면으로 보여 준 문장</span>, 두 번 누르면 <span class="mk t">설명·요약으로 넘어간 문장</span>, 세 번 누르면 표시가 지워집니다.</p>
 <div id="smark">${smarkHTML()}</div>
 <p class="hint">💡 <b>설명 문장 하나를 골라 장면으로</b> 바꿔 보세요. 예: “나는 너무 부끄러웠다.” → “나는 스탠드 아래 그늘에 앉아 운동화 끈만 몇 번이고 다시 묶었다.”</p></div>
 <div class="card slim"><b>✏️ 고쳐 쓰기</b><div class="hint">위 플롯 순서대로 글을 고칩니다. 3회차 글이 미리 들어가 있습니다.</div></div>`
 + writeBox('essay2', '고쳐 쓴 글', W.essay.text);
};
const sentsOf = t => (String(t || '').match(/[^.!?。\n]+[.!?。]*["”’]?|\n+/g) || []);
function smarkHTML() {
 const S = sentsOf(W.essay.text), M = W.plot.marks || {}; if (!S.some(x => len(x))) return '<p class="hint">3회차 글이 아직 없습니다.</p>';
 const ns = Object.values(M).filter(v => v === 's').length, nt = Object.values(M).filter(v => v === 't').length;
 return `<div class="mkcount"><span class="mk s">보여 주기 ${ns}</span> <span class="mk t">설명 ${nt}</span></div><div class="smark essay">${S.map((x, i) => /^\n+$/.test(x) ? '<br><br>' : `<span class="sm ${M[i] || ''}" onclick="smTap(${i})">${esc(x)}</span>`).join('')}</div>`;
}
function smTap(i) { const M = W.plot.marks = W.plot.marks || {}; M[i] = !M[i] ? 's' : M[i] === 's' ? 't' : ''; if (!M[i]) delete M[i]; save('plot'); const e = $('#smark'); if (e) e.innerHTML = smarkHTML() }
function plotChip(i) { const chips = (W.design.eps || []).filter(x => len(x)), k = UI.pf || PLOT.find(([x]) => !len(W.plot[x]))?.[0] || 'start'; W.plot[k] = chips[i]; save('plot'); const e = $('#pl_' + k); if (e) e.value = chips[i]; toast(PLOT.find(x => x[0] === k)[1] + '에 넣었습니다.') }
AFTER.plot = LIVEPAINT.essay2 = () => cntPaint('wT_essay2', 'wC_essay2');

/* ---------- 6회차 · 다른 사람의 눈으로 나를 보기: 같은 서사를, 그 자리에 있던 사람이 나를 바라보며 다시 말함 ---------- */
const OTHER_Q = ['(같은 서사) 아래 <b>내 플롯의 장면들</b>을 그 사람은 어디서, 어떻게 지켜보았을까요?', '그 사람 눈에 비친 <b>그때의 나</b>는 어땠을까요? 표정, 행동, 말, 뒷모습…', '그 사람은 <b>내가 스스로는 보지 못한 나</b>의 어떤 모습을 보았을까요?', '그 사람은 그때의 나를 <b>어떻게 이해했을까요?</b> 지금의 나에게 무슨 말을 해 줄까요?'];
const otherAsk = () => `나는 자기서사 글을 쓰고 있어. 같은 이야기를 '${W.interview.who || '그 자리에 있던 사람'}'의 눈으로, 그 사람이 나를 바라보는 이야기로 다시 쓰려고 해.
대신 써 주지 말고, 그 사람의 눈으로 나를 상상하는 데 도움이 되는 질문 5개만 해 줘. (예: 그 사람은 그때 어디에 서 있었는지, 내 어떤 표정을 보았는지)

[내 플롯]
${PLOT.map(([k, t]) => `${t}: ${W.plot[k] || ''}`).join('\n')}`;
VIEWS.other = () => {
 const O = W.interview, txt = essayNow(W), n = len(O.text), P = W.plot, hasPlot = PLOT.some(([k]) => len(P[k]));
 return hero(stepNo('other'), '<b>같은 서사</b>를, 그 자리에 있던 <b>다른 사람의 눈</b>으로 다시 말합니다. 주인공은 여전히 나입니다. 다만 이번에는 그 사람이 <b>나를 바라봅니다</b>.', '내가 몰랐던 그날의 나를, 누군가는 보고 있었을지도 모릅니다.')
 + `<div class="card"><h3>🎯 다른 사람의 눈으로 나를 보기</h3><ul style="margin:0;padding-left:20px"><li><b>같은 서사</b>: 5회차에 짠 플롯의 장면들을 그대로 따라갑니다. 이야기는 바꾸지 않고 <b>보는 눈</b>만 바꿉니다.</li><li><b>나를 보는 눈</b>: 그 사람이 ‘나는…’으로 말하고, 나는 ‘그 아이’, ‘○○이’처럼 <b>바라보이는 사람</b>이 됩니다.</li><li><b>왜?</b> 한 발짝 떨어져 나를 보면 그때는 몰랐던 내 모습이 보이고, 억울함이나 상처가 담긴 이야기라면 하소연에서 이해로 옮겨 갈 수 있습니다. 여기서 찾은 문장 하나가 최종 글을 바꿀 수 있습니다.</li></ul>
 <p class="hint" style="margin:8px 0 0">⚠ 나에게 상처를 준 사람의 눈으로 쓰지 않아도 됩니다. <b>옆에서 지켜본 사람</b>이나 <b>그 자리에 있던 물건·동물</b>(예: 바통, 운동장 벤치)도 좋습니다. 쓰다가 힘들면 멈추고 교수자에게 알려 주세요. 학생상담센터의 도움도 받을 수 있습니다.</p></div>
 ${talkBox(6)}
 <div class="card"><label class="f" style="margin-top:0">누구의 눈으로 나를 볼까요? <small>그 자리에 있던 사람 · 동물 · 물건</small></label>${inp('interview.who', O.who, '예: 출발선 뒤에 서 있던 코치 선생님')}
 <h4>📌 같은 서사: 내 플롯</h4>${hasPlot ? `<ol class="plotref">${PLOT.filter(([k]) => len(P[k])).map(([k, t]) => `<li><small>${t}</small> ${esc(P[k])}</li>`).join('')}</ol>` : '<p class="hint">5회차 플롯이 비어 있습니다. 내 글의 장면 순서대로 따라가면 됩니다.</p>'}
 ${len(txt) ? `<details class="concept" style="margin-top:8px"><summary>내 글 다시 보기</summary><div class="essay">${esc(txt)}</div></details>` : ''}
 <div class="row" style="margin-top:8px"><button class="btn s" onclick="openAI('chatgpt',otherAsk())">🤖 그 사람의 눈을 상상하는 질문 받기 (선택)</button></div></div>
 <div class="card"><h3>그 사람이 본 나 <span class="hint">그 사람이 ‘나는…’으로 말하는 한 편 · 300~600자</span></h3>${qbox('interview.text', OTHER_Q, O.text, 10, '예: 나는 그날 출발선 뒤에서 그 아이를 보고 있었다. 출발 전 그 아이는 손바닥을 반바지에 몇 번이나 닦았다. 바통이 굴러가는 순간, 그 아이보다 내가 먼저 숨을 삼켰다. 경기가 끝나고 아무도 그 아이를 탓하지 않았지만, 나는 알았다. 그 아이가 스스로를 가장 오래 탓하리라는 것을. …')}
 <p class="cnt ${n >= 300 && n <= 600 ? 'ok' : n ? 'w' : ''}" id="otCnt">${n.toLocaleString()}자</p></div>`;
};
AFTER.other = LIVEPAINT.interview = () => { const e = $('#otCnt'); if (!e) return; const n = len(W.interview.text), s = Math.round(n / 300 * 60); e.textContent = `${n.toLocaleString()}자 · 영상 길이 약 ${Math.floor(s / 60)}분 ${s % 60}초`; e.className = 'cnt ' + (n >= 300 && n <= 600 ? 'ok' : n ? 'w' : '') };
const otherText = I => (len(I.who) ? `[${I.who}의 눈으로 본 나]\n` : '') + (I.text || '');

/* ---------- 6회차 · 그 사람의 목소리 영상 (사이트 안에서 재생: 그림 + 자막 + 휴대폰 AI 목소리) ---------- */
const VP = { cur: null, mute: false, data: {} };
const DEF_AV = () => svgURI(ART.banner());
function vpHTML(key, w, imgs) {
 VP.data[key] = { w, imgs: imgs || {} }; const av = ((imgs || {}).avatar || [])[0];
 return `<div class="vp" id="vp_${key}"><div class="vps"><img class="vimg" src="${av ? av.data : DEF_AV()}" alt="그 사람"><span class="vtag">AI 목소리 · 다른 사람이 본 나</span><div class="vtxt"><span class="vwho"></span><div class="vcap">${esc(w.interview.who || '그 사람')}의 눈으로 본 나 · ▶ 재생</div></div></div>
 <div class="row vctl"><button class="btn p s" onclick="vpPlay('${key}')">▶ 재생</button><button class="btn s" onclick="vpStop()">■ 멈춤</button><label class="hint" style="display:flex;gap:4px;align-items:center"><input type="checkbox" ${VP.mute ? '' : 'checked'} onchange="VP.mute=!this.checked"> AI 목소리</label></div></div>`;
}
function vpSegs(key) {
 const { w, imgs } = VP.data[key], av = ((imgs.avatar || [])[0] || {}).data || DEF_AV(), T = imgs.toon || [], I = w.interview, S = [];
 const sents = String(I.text || '').replace(/\n+/g, ' ').match(/[^.!?。…]+[.!?。…]*["”’]?\s*/g) || [], chunks = [];
 sents.forEach(x => { x = x.trim(); if (!x) return; const L = chunks[chunks.length - 1]; if (L && (L + ' ' + x).length <= 70) chunks[chunks.length - 1] = L + ' ' + x; else chunks.push(x) });
 S.push({ who: '', t: `${I.who || '그 사람'}의 눈으로 본 나`, img: av, v: 0 });
 chunks.forEach((c, i) => S.push({ who: I.who ? I.who.slice(0, 14) : '그 사람', t: c, img: i % 2 && T.length ? T[Math.floor(i / 2) % T.length].data : av, v: 1 }));
 S.push({ who: '', t: '— 끝 —', img: av, v: 0 });
 return S;
}
function vpSay(t, v, run) {
 return new Promise(res => {
  let fin = false; const end = () => { if (!fin) { fin = true; clearTimeout(run.t); res() } };
  if (VP.mute || !('speechSynthesis' in window) || t === '— 끝 —') { run.t = setTimeout(end, Math.max(2000, t.length * 120)); run.end = end; return }
  try {
   const u = new SpeechSynthesisUtterance(t), vs = speechSynthesis.getVoices().filter(x => /^ko/i.test(x.lang));
   u.lang = 'ko-KR'; if (vs.length) u.voice = vs[v % vs.length]; u.pitch = v ? .9 : 1.1; u.rate = .95;
   u.onend = end; u.onerror = end; run.t = setTimeout(end, t.length * 260 + 5000); run.end = end; speechSynthesis.speak(u);
  } catch (e) { run.t = setTimeout(end, Math.max(2000, t.length * 120)); run.end = end }
 });
}
async function vpPlay(key) {
 vpStop(); const run = { stop: false }; VP.cur = run; const el = $('#vp_' + key); if (!el) return;
 const segs = vpSegs(key); if (segs.length <= 2) return tell('아직 쓴 글이 없습니다. ‘다른 사람의 눈으로’에서 먼저 써 주세요.');
 for (const s of segs) {
  if (run.stop || !document.body.contains(el)) return;
  el.querySelector('.vimg').src = s.img; const wh = el.querySelector('.vwho'); wh.textContent = s.who; wh.className = 'vwho ' + (s.v ? 'f' : 'n'); el.querySelector('.vcap').textContent = s.t;
  await vpSay(s.t, s.v, run);
 }
 if (run.stop) return;
 el.querySelector('.vcap').textContent = '끝 · 다시 보려면 ▶'; el.querySelector('.vwho').textContent = '';
 if (key === 'me' && !W.video.played) { W.video.played = true; save('video'); toast('🎬 영상을 끝까지 봤습니다. 소감을 써 주세요.'); const b = $('#vpDone'); if (b) b.innerHTML = '<span class="badge ok">✓ 끝까지 봄</span>' }
}
function vpStop() { if (VP.cur) { VP.cur.stop = true; clearTimeout(VP.cur.t); if (VP.cur.end) VP.cur.end() } try { window.speechSynthesis && speechSynthesis.cancel() } catch (e) { } }
try { window.speechSynthesis && speechSynthesis.getVoices() } catch (e) { }
const avPrompt = () => `${W.interview.who || '(그 사람)'}을(를) 따뜻한 일러스트로 그려 줘. 정면이나 옆모습, 단순한 배경. 실제 인물이나 유명인을 닮지 않은 가상의 모습으로, 사진처럼 보이지 않게. 글자는 넣지 마.${len(W.video.look) ? '\n겉모습: ' + W.video.look : ''}`;
const VIDEO_Q = ['다른 사람의 눈으로 본 나는 <b>내가 생각한 나와 무엇이 달랐나요?</b>', '그 눈으로 보니 <b>새로 보인 나의 모습</b>은?', '이 발견을 <b>최종 글에 넣는다면</b> 어느 장면에, 어떤 문장으로 넣고 싶나요?'];
VIEWS.video = () => {
 const V = W.video;
 return hero(stepNo('video'), '방금 쓴 ‘그 사람이 본 나’가 그대로 <b>영상</b>이 됩니다. 그 사람의 그림과 자막이 나오고, 휴대폰의 AI 목소리가 읽어 줍니다. <b>따로 설치하거나 편집할 것이 없습니다.</b>', '다른 사람의 목소리로 나에 대한 이야기를 들어 봅니다.')
 + `<div class="card"><h3>① 그 사람 그림 <span class="hint">선택 · 없으면 소나무와 학 그림으로 재생</span></h3>
 <div class="row"><button class="btn p s" onclick="openAI('gemini',avPrompt())">✦ Gemini로 그리기</button><button class="btn s" onclick="openAI('chatgpt',avPrompt())">ChatGPT로 그리기</button></div>
 <p class="hint">🔒 실제 사람의 사진은 넣지 않습니다. AI가 그린 가상의 모습을 씁니다.</p>
 ${thumbs(IMGS.avatar, 'avatar', 1)}${(IMGS.avatar || []).length ? '' : uplBtn('avatar', '그림 올리기', false)}</div>
 <div class="card"><h3>② 영상 보기 <span id="vpDone">${V.played ? '<span class="badge ok">✓ 끝까지 봄</span>' : ''}</span></h3>${IMGS.avatar !== undefined ? vpHTML('me', W, { avatar: IMGS.avatar, toon: IMGS.toon }) : '<p class="hint">불러오는 중…</p>'}
 <p class="hint">🔈 휴대폰 소리를 켜세요. 4회차 웹툰 그림도 사이사이 나옵니다. 영상 파일로 갖고 싶으면 <b>휴대폰 화면 녹화</b>를 쓰면 됩니다. 글을 고치려면 <a href="#" onclick="go(stepNo('other'));return false">다른 사람의 눈으로</a>로 돌아가세요.</p></div>
 <div class="card"><h3>③ 소감</h3>${qbox('video.refl', VIDEO_Q, V.refl, 5)}</div>`;
};
AFTER.video = () => { const need = ['avatar', 'toon'].filter(k => !IMGS[k]); if (need.length) Promise.all(need.map(k => loadImgs(k))).then(() => { if (STEPS[UI.step].k === 'video') render() }) };

/* ---------- 7회차 · 동료 피드백 ---------- */
async function loadPImg(sid, kind) { const key = sid + ':' + kind; if (PIMG[key] !== undefined) return; PIMG[key] = null; PIMG[key] = await API.images(sid, kind); if (['peer', 'show'].includes(STEPS[UI.step].k)) render() }
function worksHTML(w, sid) {
 const need = ['toon', 'avatar'].filter(k => PIMG[sid + ':' + k] === undefined); need.forEach(k => loadPImg(sid, k));
 const L = PIMG[sid + ':toon'], A = PIMG[sid + ':avatar'], txt = essayNow(w), ww = fill(blankWork(), w);
 return `<h4>📝 글</h4>${len(txt) ? `<div class="essay">${esc(txt)}</div>` : '<p class="hint">아직 올린 글이 없습니다.</p>'}
 <h4>🎨 AI 웹툰</h4>${!L ? '<p class="hint">불러오는 중…</p>' : L.length ? `<div class="toonview">${L.map(x => `<img src="${x.data}" alt="웹툰" onclick="zoom(this.src)" loading="lazy">`).join('')}</div>` : '<p class="hint">올린 웹툰 없음</p>'}
 ${len(ww.toon.cmp) ? `<p class="hint">비교와 발견: ${esc(ww.toon.cmp)}</p>` : ''}
 <h4>👁 다른 사람의 눈으로 본 나${len(ww.interview.who) ? ` · ${esc(ww.interview.who)}` : ''}</h4>${len(ww.interview.text) ? `<div class="essay">${esc(ww.interview.text)}</div>${A ? vpHTML('p_' + sid, ww, { avatar: A, toon: L || [] }) : ''}` : '<p class="hint">아직 쓰지 않았습니다.</p>'}`;
}
function fbBox(sid) {
 return KINDS.map(k => { const g = fbGiven(sid, k), id = `fb_${sid}_${k}`;
  return `<div class="cut"><div class="ch"><b>${KICON[k]} ${KNAME[k]}</b>${g ? `<span class="badge ok">올림</span>` : ''}</div>
  ${g && !(UI.fbEdit || {})[id] ? `<div class="fbk">${br(g.body)}</div><div class="row"><button class="btn s" onclick="UI.fbEdit=UI.fbEdit||{};UI.fbEdit['${id}']=1;render()">고치기</button><button class="btn s" onclick="fbDel('${sid}','${k}')">취소</button></div>`
   : `<textarea class="t" id="${id}" rows="3" placeholder="좋은 점: …\n고칠 점: …">${esc(g ? g.body : '좋은 점: \n고칠 점: ')}</textarea><div class="row" style="margin-top:6px"><button class="btn p s" onclick="fbUp('${sid}','${k}')">⬆ 올리기</button></div>`}</div>` }).join('');
}
async function fbUp(sid, k) { const id = `fb_${sid}_${k}`, v = ($('#' + id).value || '').trim(); if (v.replace(/좋은 점:|고칠 점:/g, '').trim().length < 8) return toast('좋은 점과 고칠 점을 구체적으로 써 주세요.'); try { await API.saveFb(sid, k, v, 1); FB = await API.fb(); if (UI.fbEdit) delete UI.fbEdit[id]; render(); toast('피드백을 올렸습니다.') } catch (e) { toast('올리지 못했습니다: ' + e.message) } }
async function fbDel(sid, k) { if (!await ask('올린 피드백을 취소할까요?', '취소하기', '아니요')) return; await API.delFb(sid, k); FB = await API.fb(); render() }
function oralAdd() { const t = ($('#orText').value || '').trim(); if (!t) return toast('들은 말을 써 주세요.'); W.final.oral = (W.final.oral || []).concat({ id: uid(), who: $('#orWho').value, kind: $('#orKind').value, text: t }); save('final'); render() }
async function oralDel(id) { if (!await ask('이 기록을 지울까요?', '지우기', '취소')) return; W.final.oral = W.final.oral.filter(o => o.id !== id); save('final'); render() }
VIEWS.peer = () => {
 const head = hero(stepNo('peer'), '조원이 한 사람씩 <b>세 버전</b>을 보여 줍니다. <b>지정 동료</b>는 글로 피드백을 남기고, 나머지 조원은 <b>말로</b> 전합니다. 듣는 사람은 들은 말을 기록합니다.', '“좋았어” 대신 “어느 장면이 왜”를 말해 주세요.');
 if (!UI.gwLoaded) return head + '<p class="hint">조원 작품을 불러오는 중…</p>';
 if (!GROUP.length) return head + '<div class="notice w">조 편성이 아직 없습니다. 교수자에게 알려 주세요.</div>';
 const others = GROUP.filter(g => g.student && g.student !== ME.id), card = g => { const w = GW.find(x => x.owner === g.student), sh = (GSH.find(x => x.owner === g.student) || {}).share, tg = TARGET && TARGET.student === g.student;
  return `<details class="peer ${tg ? 'tg' : ''}" ${tg ? 'open' : ''}><summary><span>${esc(g.name)}</span>${tg ? '<span class="badge wip">⭐ 내 지정 동료</span>' : '<span class="hint">말로 피드백</span>'}</summary><div class="pb">
   ${w ? worksHTML(w, g.student) : `<div class="notice a">${sh === 'teacher' ? '🔒 이 조원은 작품을 <b>교수자에게만</b> 공개했습니다. 조 모임에서 말로 듣고 피드백해 주세요.' : sh === 'peer' ? '🔒 이 조원은 <b>지정 동료에게만</b> 공개했습니다.' : '아직 올린 작품이 없습니다.'}</div>`}
   ${tg ? `<h4>✍️ 내 피드백 <span class="hint">세 버전 모두</span></h4>${fbBox(g.student)}` : ''}</div></details>` };
 const tg = others.filter(g => TARGET && g.student === TARGET.student), rest = others.filter(g => !(TARGET && g.student === TARGET.student)), oral = W.final.oral || [];
 return head + `<div class="card"><h3>⏱ 1시간 진행</h3><ol style="margin:0;padding-left:20px"><li>한 사람당 <b>10분 안팎</b>: 발표자가 글의 한 단락을 소리 내어 읽고, 웹툰과 ‘다른 사람이 본 나’ 영상을 보여 줍니다 (3분).</li><li>지정 동료가 준비한 피드백을 말하고 아래 칸에 올립니다 (3분).</li><li>나머지 조원이 말로 한마디씩 (3분). 발표자는 아래 ‘들은 말 기록’에 적습니다.</li></ol>${orderChips()}${UI.gwMissing ? '<div class="notice w">조원 작품을 불러오지 못했습니다. 교수자가 설정(SQL)을 마쳤는지 확인해 주세요.</div>' : ''}<button class="btn s" onclick="UI.gwLoaded=0;Object.keys(PIMG).forEach(k=>delete PIMG[k]);render();loadGW().then(render)">↻ 새로 불러오기</button></div>
 ${tg.map(card).join('')}${rest.map(card).join('')}
 <div class="card"><h3>📝 들은 말 기록 <span class="hint">내가 발표할 때 조원이 말로 해 준 것</span></h3>${oral.map(o => `<div class="fbk"><b>${esc(o.who)} · ${KNAME[o.kind] || ''}</b> <button class="btn s" onclick="oralDel('${o.id}')">지우기</button><div>${br(o.text)}</div></div>`).join('')}
 <div class="row2"><select class="t" id="orWho">${others.map(g => `<option>${esc(g.name)}</option>`).join('')}<option>교수자</option></select><select class="t" id="orKind">${KINDS.map(k => `<option value="${k}">${KNAME[k]}</option>`).join('')}</select></div><textarea class="t" id="orText" rows="2" style="margin-top:8px" placeholder="들은 말"></textarea><button class="btn p" style="margin-top:6px" onclick="oralAdd()">기록 추가</button></div>
 <div class="card"><h3>📬 지정 동료에게 받은 피드백</h3>${(FB.recv || []).length ? FB.recv.map(r => `<div class="fbk"><b>${esc(nameOf(r.writer))} · ${KICON[r.kind] || ''} ${KNAME[r.kind] || ''}</b><div>${br(r.body)}</div></div>`).join('') : '<p class="hint">아직 없습니다.</p>'}</div>`;
};
AFTER.peer = () => { if (!UI.gwLoaded) loadGW().then(() => { if (STEPS[UI.step].k === 'peer') render() }) };

/* ---------- 8회차 · AI 피드백 ---------- */
const peerSum = () => [].concat((FB.recv || []).map(r => `- (${KNAME[r.kind]}) ${r.body.replace(/\n/g, ' ')}`), (W.final.oral || []).map(o => `- (${KNAME[o.kind]}) ${o.text}`)).join('\n');
const aiPrompt = () => `아래는 대학생이 같은 경험을 세 가지로 표현한 자기서사 포트폴리오야: ① 고쳐 쓴 글 ② AI가 그린 웹툰과 내 의도를 비교한 기록 ③ 같은 서사를 그 자리에 있던 '다른 사람의 눈'으로, 그 사람이 나를 바라보며 다시 쓴 글.
대신 고쳐 쓰지 말고, 스스로 고칠 수 있도록 지적과 질문만 해 줘.
1. 글: 장면이 구체적인가? 플롯(시작 · 전환점 · 마무리)이 효과적인가? 의미가 교훈처럼 덧붙지 않고 장면 속에서 드러나는가?
2. 웹툰 비교에서 발견한 점이 고쳐 쓴 글에 반영되었는가?
3. 다른 사람의 눈: 같은 서사를 따라가는가? 그 사람이 본 '나'가 구체적인가? 그 시선에서 새로 보인 나의 모습을 글에 가져올 수 있는가?
4. 동료가 짚은 점 가운데 가장 먼저 고칠 것은 무엇인가?
마지막에 가장 먼저 고칠 점 한 가지를 꼽아 줘.

[① 글]
${curEssay(W)}

[② 웹툰과 내 의도]
내 의도: ${W.toon.intent}
비교와 발견: ${W.toon.cmp}

[③ 다른 사람의 눈으로 본 나]
${otherText(fill(blankWork().interview, { who: W.interview.who, text: curOther(W) }))}

[동료가 짚은 점]
${peerSum() || '(없음)'}`;
VIEWS.ai = () => {
 const A = W.ai, P = UI.aip != null ? UI.aip : aiPrompt();
 return hero(stepNo('ai'), '지난 시간 <b>동료가 짚은 점</b>을 함께 들고 세 버전을 AI에게 검토받습니다. AI 지적을 <b>내 말로</b> 옮겨 적고 <b>수용 · 부분 수용 · 보류</b>를 고릅니다.', '보류도 훌륭한 판단입니다.')
 + `<div class="notice w">🔒 보내기 전에 <b>실명, 학교·주소·연락처</b>를 지우거나 바꾸세요. 아래 칸에서 바로 고칠 수 있습니다.</div>
 <div class="card"><h3>① AI에게 보내기 <span class="hint">세 버전 + 동료 의견이 한 번에 들어 있습니다</span></h3><textarea class="t" id="aiP" rows="8" oninput="UI.aip=this.value">${esc(P)}</textarea>
 <div class="row" style="margin-top:8px"><button class="btn p" onclick="openAI('chatgpt',$('#aiP').value)">ChatGPT</button><button class="btn p" onclick="openAI('gemini',$('#aiP').value)">✦ Gemini</button><button class="btn" onclick="openAI('claude',$('#aiP').value)">Claude</button><button class="btn" onclick="openAI('copy',$('#aiP').value)">📋 복사만</button>${UI.aip != null ? '<button class="btn s" onclick="UI.aip=null;render()">처음 문구로</button>' : ''}</div></div>
 <div class="card"><h3>② 내 말로 정리하고 고르기 <span class="hint">2개 이상</span></h3>
 ${(A.items || []).map((x, j) => `<div class="aiitem"><div class="q"><b>${j + 1}</b><span>${br(x.t)}</span><button class="btn s" onclick="aiDel(${j})">지우기</button></div>
  <div class="vbtns">${VERD.map(v => `<button class="btn s ${x.v === v ? 'on' : ''}" onclick="W.ai.items[${j}].v=${x.v === v ? "''" : `'${v}'`};save('ai');render()">${v}</button>`).join('')}</div></div>`).join('') || '<p class="hint">아직 없습니다.</p>'}
 <div class="addrow" style="margin-top:8px"><input class="t" id="aiNew" placeholder="AI 지적을 한 줄로 내 말로" onkeydown="if(event.key==='Enter'){event.preventDefault();aiAdd()}"><button class="btn p" onclick="aiAdd()">＋</button></div></div>`;
};
function aiAdd() { const e = $('#aiNew'), v = (e.value || '').trim(); if (!v) return toast('내용이 비어 있습니다.'); W.ai.items.push({ t: v, v: '', why: '' }); save('ai'); render(); setTimeout(() => { const n = $('#aiNew'); if (n) n.focus() }, 30) }
async function aiDel(j) { if (!await ask('이 지적을 지울까요?', '지우기', '취소')) return; W.ai.items.splice(j, 1); save('ai'); render() }

/* ---------- 9회차 · 포트폴리오: 앞에서 한 것이 자동으로 채워지고, 새 버전을 올려도 이전 버전은 남음 ---------- */
function versOf(w, kind) {
 w = fill(blankWork(), w); const L = [], V = (w.final.vers || {})[kind] || [];
 if (kind === 'essay') { if (len(w.essay.text)) L.push({ label: '3회차 처음 쓴 글', t: w.essay.text, at: w.essay.at }); if (len(w.essay2.text)) L.push({ label: '5회차 고쳐 쓴 글', t: w.essay2.text, at: w.essay2.at }) }
 if (kind === 'other' && len(w.interview.text)) L.push({ label: '6회차 다른 사람의 눈', t: w.interview.text, at: null });
 V.forEach((x, i) => L.push({ label: `9회차 새 버전 ${i + 1}`, t: x.t, at: x.at }));
 return L;
}
const curEssay = w => { const L = versOf(w, 'essay'); return L.length ? L[L.length - 1].t : '' };
const curOther = w => { const L = versOf(w, 'other'); return L.length ? L[L.length - 1].t : '' };
const curToon = imgs => imgs.final && imgs.final.length ? imgs.final : imgs.toon;
function recvItems(w, recv, nm) {
 w = w || W; nm = nm || nameOf; const L = [];
 (recv || FB.recv || []).forEach(r => L.push({ key: `fb:${r.writer}:${r.kind}`, who: nm(r.writer) + ' (지정 동료)', kind: r.kind, html: br(r.body) }));
 ((w.final || {}).oral || []).forEach(o => L.push({ key: 'oral:' + o.id, who: o.who + ' (말)', kind: o.kind, html: br(o.text) }));
 return L;
}
function aiUseGuess() { const t = []; if (W.imagine.tool || icount('imagine')) t.push('상상 이미지: 이미지 AI'); if (icount('toon')) t.push('웹툰: AI가 그림 (ChatGPT 등)'); t.push('다른 사람의 눈 영상: 사이트의 AI 목소리' + (icount('avatar') ? ' + AI가 그린 그림' : '')); if ((W.ai.items || []).length) t.push('AI 피드백: 수용 여부는 직접 판단'); t.push('글은 모두 내가 직접 썼다.'); return t.join('\n') }
function verCard(kind, title, rows) {
 const L = versOf(W, kind), cur = L[L.length - 1], ed = UI.vedit === kind;
 return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${title}</h3>${cur ? `<span class="badge b">${esc(cur.label)}</span>` : ''}</div>
 ${ed ? `<p class="hint">지금 버전이 미리 들어가 있습니다. 고친 뒤 <b>새 버전으로 올리기</b>를 누르면 이전 버전은 그대로 남습니다.</p><textarea class="t essayin" id="vT" rows="${rows}" oninput="later('vc',()=>cntPaint('vT','vC'),150)">${esc(cur ? cur.t : '')}</textarea>${kind === 'essay' ? '<div class="cnt" id="vC"></div>' : ''}
  <div class="row" style="margin-top:8px"><button class="btn p" onclick="verPost('${kind}')">⬆ 새 버전으로 올리기</button><button class="btn" onclick="UI.vedit=null;render()">취소</button><label class="btn s">📂 파일에서<input type="file" hidden accept=".docx,.hwpx,.pdf,.txt" onchange="verFile(this.files[0]);this.value=''"></label></div>`
  : `${cur ? `<div class="essay">${esc(cur.t)}</div>` : '<p class="hint">아직 없습니다.</p>'}<div class="row" style="margin-top:8px"><button class="btn p" onclick="UI.vedit='${kind}';render();setTimeout(()=>cntPaint('vT','vC'),50)">✏️ 새 버전 쓰기</button></div>`}
 ${L.length > 1 ? `<details class="concept" style="margin-top:10px"><summary>이전 버전 보기 (${L.length - 1})</summary>${L.slice(0, -1).reverse().map(x => `<p class="hint" style="margin:10px 0 4px"><b>${esc(x.label)}</b>${x.at ? ' · ' + esc(fmt(x.at)) : ''}</p><div class="essay">${esc(x.t)}</div>`).join('')}</details>` : ''}</div>`;
}
async function verPost(kind) { const t = ($('#vT').value || '').trim(), L = versOf(W, kind); if (!t) return toast('내용이 비어 있습니다.'); if (L.length && t === L[L.length - 1].t) return toast('바뀐 내용이 없습니다.'); W.final.vers = W.final.vers || {}; (W.final.vers[kind] = W.final.vers[kind] || []).push({ t, at: new Date().toISOString() }); UI.vedit = null; save('final'); await flush(); render(); toast('새 버전을 올렸습니다. 이전 버전도 남아 있습니다.') }
async function verFile(f) { if (!f) return; try { const t = (await readAnyFile(f)).trim(); if (!t) return toast('내용이 비어 있습니다.'); $('#vT').value = t; cntPaint('vT', 'vC'); toast('파일을 불러왔습니다. 확인하고 올리세요.') } catch (e) { tell('파일을 읽지 못했습니다.\n\n' + e.message) } }
const REFL_Q = ['같은 이야기를 <b>세 번 다르게</b> 하면서 가장 달라진 것은?', '가장 <b>어려웠던</b> 것은?', '<b>새로 알게 된 것</b>, 또는 앞으로의 나에게 하고 싶은 말은?'];
VIEWS.final = () => {
 const F = W.final, L = recvItems(), imgs = { toon: IMGS.toon, final: IMGS.final, avatar: IMGS.avatar }, hasFinalToon = (IMGS.final || []).length > 0;
 return (F.done ? `<div class="celebrate"><div class="banner">${ART.banner(1)}</div><h3>🕊 포트폴리오 완성! 학이 소나무 위로 날아올랐습니다</h3><p>고칠 점이 생기면 새 버전을 올리고 다시 제출할 수 있습니다. 다음 시간은 나눔 발표입니다.</p></div>` : hero(stepNo('final'), '앞에서 한 것이 <b>자동으로 채워져</b> 있습니다. 반영할 피드백을 고르고, 고칠 것만 <b>새 버전</b>으로 올리세요. 이전 버전은 지워지지 않습니다.', '모든 의견을 받아들일 필요는 없습니다. 내 이야기의 주인은 나입니다.'))
 + `<div class="card"><h3>① 반영할 피드백 고르기</h3>
 ${L.map(x => { const v = (W.peer[x.key] || {}).v; return `<div class="aiitem"><div class="q"><b>${KICON[x.kind] || '💬'}</b><span><span class="badge">${esc(x.who)} · ${KNAME[x.kind] || ''}</span><br>${x.html}</span></div><div class="vbtns">${['반영', '보류'].map(t => `<button class="btn s ${v === t ? 'on' : ''}" onclick="fdSet('${x.key}','${t}')">${t}</button>`).join('')}</div></div>` }).join('')}
 ${(W.ai.items || []).map(x => `<div class="aiitem"><div class="q"><b>🤖</b><span><span class="badge">AI</span> ${br(x.t)} · <b>${esc(x.v || '미정')}</b></span></div></div>`).join('')}
 ${!L.length && !(W.ai.items || []).length ? '<p class="hint">받은 피드백이 없습니다.</p>' : ''}
 ${len(W.video.refl) ? `<div class="notice a">👁 <b>6회차 · 다른 사람의 눈으로 나를 보며 쓴 소감</b><br>${br(W.video.refl)}<br><span class="hint">여기서 건진 문장 하나를 글의 첫 장면이나 마지막 장면에 넣어 보세요.</span></div>` : ''}</div>
 ${verCard('essay', '📝 글', 14)}
 <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">🎨 AI 웹툰과 내 의도</h3><span class="badge b">${hasFinalToon ? '9회차 새 웹툰' : '4회차 웹툰'}</span></div>
  ${(curToon(imgs) || []).length ? `<div class="toonview" style="margin-top:8px">${curToon(imgs).map(x => `<img src="${x.data}" alt="웹툰" onclick="zoom(this.src)">`).join('')}</div>` : '<p class="hint">아직 웹툰이 없습니다.</p>'}
  ${len(W.toon.cmp) ? `<p class="hint">비교와 발견: ${esc(W.toon.cmp)}</p>` : ''}
  <details class="concept"><summary>${hasFinalToon ? '새 웹툰 그림 관리 · 4회차 웹툰 보기' : '새 웹툰 올리기 (선택)'}</summary>${hasFinalToon ? `${thumbs(IMGS.final, 'final', 1, 1)}<p class="hint"><b>4회차 웹툰</b> (그대로 남아 있습니다)</p>${(IMGS.toon || []).length ? `<div class="toonview">${IMGS.toon.map(x => `<img src="${x.data}" alt="4회차 웹툰">`).join('')}</div>` : ''}` : '<p class="hint">새로 받은 웹툰을 올리면 포트폴리오에는 새 웹툰이 실리고, 4회차 웹툰은 그대로 남습니다.</p>'}${uplBtn('final', '새 웹툰 올리기')}</details></div>
 ${verCard('other', '👁 다른 사람의 눈으로 본 나', 10)}
 <div class="card"><h3>💭 성찰</h3>${qbox('final.refl', REFL_Q, F.refl, 5)}</div>
 <div class="card"><h3>🤖 AI 사용 내역</h3>${!len(F.aiuse) ? `<button class="btn s" onclick="W.final.aiuse=aiUseGuess();save('final');render()">기록에서 자동으로 채우기</button>` : ''}${tarea('final.aiuse', F.aiuse, '', 3)}</div>
 <div class="row" style="margin:4px 0 16px">${F.done ? `<span class="badge ok">✓ 제출 · ${esc(fmt(F.at))}</span><button class="btn" onclick="finCancel()">제출 취소</button>` : '<button class="btn p" onclick="finSubmit()">🏁 포트폴리오 제출</button>'}<button class="btn" onclick="window.print()">🖨 인쇄 · PDF</button></div>
 <h3>👀 포트폴리오 미리 보기</h3>${pfHTML(W, ME.name, imgs, 'me_pf')}`;
};
function fdSet(key, v) { const d = W.peer[key] = W.peer[key] || {}; d.v = d.v === v ? '' : v; save('peer'); render() }
AFTER.final = () => { const need = ['toon', 'final', 'avatar'].filter(k => !IMGS[k]); if (need.length && STEPS[UI.step].k === 'final') Promise.all(need.map(k => loadImgs(k))).then(() => { if (STEPS[UI.step].k === 'final') render() }) };
async function finSubmit() {
 const F = W.final, miss = []; if (!len(curEssay(W))) miss.push('글'); if (!(curToon({ toon: IMGS.toon, final: IMGS.final }) || []).length) miss.push('웹툰'); if (!len(curOther(W))) miss.push('다른 사람의 눈으로 본 나'); if (len(F.refl) < 30) miss.push('성찰');
 if (miss.length && !await ask(`${miss.join(', ')}이(가) 비어 있거나 부족합니다. 그래도 제출할까요?`, '제출', '더 채우기')) return;
 if (!len(F.aiuse)) F.aiuse = aiUseGuess();
 F.done = true; F.at = new Date().toISOString(); W.status = '완료'; save('final', 'status'); await flush(); render(); scrollTo({ top: 0, behavior: 'smooth' }); toast('🕊 포트폴리오를 제출했습니다.');
}
async function finCancel() { if (!await ask('제출을 취소할까요? 쓴 내용은 그대로 남습니다.')) return; W.final.done = false; W.status = '진행 중'; save('final', 'status'); render() }
function pfHTML(w, name, imgs, key) {
 w = fill(blankWork(), w); const F = w.final, D = w.design, T = w.toon, essay = curEssay(w), toon = curToon(imgs), ow = Object.assign({}, w, { interview: Object.assign({}, w.interview, { text: curOther(w) }) });
 const imgL = L => L === undefined || L === null ? '<p class="hint">불러오는 중…</p>' : L && L.length ? `<div class="toonview">${L.map(x => `<img src="${x.data}" alt="웹툰" onclick="zoom(this.src)">`).join('')}</div>` : '<p class="hint">(없음)</p>';
 return `<div class="pf"><h2>${esc(D.event || '나의 이야기')}</h2><p class="by">${esc(name)} · 나를 쓰다, 그리다, 만나다${F.at ? ' · ' + esc(fmt(F.at)) : ''}</p>
 <section><h3><i>1</i> 글</h3>${len(essay) ? `<div class="essay" style="max-height:none">${esc(essay)}</div>` : '<p class="hint">(없음)</p>'}</section>
 <section><h3><i>2</i> AI 웹툰과 내 의도</h3>${imgL(toon)}${len(T.intent) ? `<p><b>내 의도</b><br>${br(T.intent)}</p>` : ''}${len(T.cmp) ? `<p><b>비교와 발견</b><br>${br(T.cmp)}</p>` : ''}</section>
 <section><h3><i>3</i> 다른 사람의 눈으로 본 나${len(w.interview.who) ? ' · ' + esc(w.interview.who) : ''}</h3>${len(curOther(w)) ? `<div class="essay" style="max-height:none">${esc(curOther(w))}</div>${imgs.avatar !== undefined && imgs.avatar !== null ? vpHTML(key || 'pf', ow, { avatar: imgs.avatar, toon: imgs.toon || [] }) : ''}` : '<p class="hint">(없음)</p>'}${len(w.video.refl) ? `<p><b>소감</b><br>${br(w.video.refl)}</p>` : ''}</section>
 <section><h3><i>4</i> 성찰</h3>${len(F.refl) ? `<p style="white-space:pre-wrap">${esc(F.refl)}</p>` : '<p class="hint">(없음)</p>'}</section>
 <section><h3><i>5</i> AI 사용 내역</h3>${len(F.aiuse) ? `<p style="white-space:pre-wrap">${esc(F.aiuse)}</p>` : '<p class="hint">(없음)</p>'}</section></div>`;
}

/* ---------- 10회차 · 나눔 발표 ---------- */
VIEWS.show = () => {
 const F = W.final, pick = F.pick || 'video', one = W.design.event || '나의 이야기', ow = Object.assign({}, W, { interview: Object.assign({}, W.interview, { text: curOther(W) }) }), firstRefl = String(F.refl || '').split(/\n|(?<=[.!?])\s/)[0];
 return hero(stepNo('show'), '포트폴리오를 나눕니다. <b>조별 발표</b>(1인 3분) 25분 → <b>조 대표 전체 발표</b> 25분 → <b>한 줄 소감</b> 10분.', '세 번 다시 말한 이야기, 이제 들려줄 차례입니다.')
 + `<div class="card"><h3>🎤 발표 순서 <span class="hint">우리 조</span></h3>${orderChips()}<ol style="margin:6px 0 0;padding-left:20px"><li>내 이야기를 한 문장으로 소개하기</li><li>세 버전 중 하나를 골라 보여 주기</li><li>가장 달라진 것 한 가지 말하기</li></ol><p class="hint">작품을 보여 주고 싶지 않으면 성찰만 말해도 됩니다.</p></div>
 <div class="card"><h3>보여 줄 것</h3><div class="vbtns">${[['video', '👁 다른 사람이 본 나 (영상)'], ['toon', '🎨 웹툰'], ['text', '📝 글'], ['none', '🙊 보여 주지 않기']].map(([k, t]) => `<button class="btn s ${pick === k ? 'on' : ''}" onclick="sv('final.pick','${k}');render()">${t}</button>`).join('')}</div>
 <button class="btn p" style="margin-top:8px" onclick="document.querySelector('.present').classList.toggle('big')">⛶ 발표 화면 크게 / 작게</button></div>
 <div class="present"><p class="pk">한 문장으로</p><h2>${esc(one)}</h2>
  ${pick === 'video' ? (IMGS.avatar !== undefined ? vpHTML('show', ow, { avatar: IMGS.avatar, toon: IMGS.toon }) : '<p class="hint">불러오는 중…</p>') : pick === 'toon' ? ((curToon({ toon: IMGS.toon, final: IMGS.final }) || []).length ? `<div class="toonview">${curToon({ toon: IMGS.toon, final: IMGS.final }).map(x => `<img src="${x.data}" alt="웹툰">`).join('')}</div>` : '') : pick === 'text' ? `<div class="essay">${esc(curEssay(W))}</div>` : ''}
  <p class="pk">가장 달라진 것</p><p class="big1">${esc(firstRefl || '(9회차 성찰 첫 문장이 여기에 나옵니다)')}</p></div>
 <div class="card"><h3>🕊 한 줄 소감</h3>${inp('final.one', F.one, '예: 같은 이야기를 세 번 하니, 처음엔 몰랐던 내가 보였다.')}</div>`;
};
AFTER.show = () => { const need = ['toon', 'avatar', 'final'].filter(k => !IMGS[k]); if (need.length) Promise.all(need.map(k => loadImgs(k))).then(() => { if (STEPS[UI.step].k === 'show') render() }) };

/* ---------- 매 단계: 교수자에게 한 마디 (단계마다 따로 저장) ---------- */
function noteBox(k) {
 if (k === 'start') return '';
 const n = (W.tnotes || {})[k] || {};
 return `<div class="card tnote"><h3>💬 교수자에게 한 마디 <span class="hint">이번 단계 · 선택 · 나와 교수자만 봄</span></h3><p class="hint" style="margin:0 0 6px">이번 단계에서 어려웠던 점, 궁금한 점, 주제를 바꾸고 싶은 마음, 도움이 필요한 일을 편하게 남기세요.</p>
 ${tarea('tnotes.' + k + '.t', n.t || '', '교수자에게 전할 말', 2, `onchange="W.tnotes['${k}'].at=new Date().toISOString();save('tnotes')"`)}</div>`;
}

/* ================= 교수자 ================= */
const TIMG = {}; // 교수자가 본 학생 그림 (학생id:종류)
async function loadTeacher() { try { TD = await API.teacherAll(UI.tclass); TD.missing = false } catch (e) { TD = { profiles: [], roster: [], work: [], fb: [], imeta: [], missing: e.message } } }
async function tgo(p, fromHist) { if (!fromHist && (p !== UI.tpage || UI.view)) try { history.pushState({ tp: p }, '', '#' + p) } catch (e) { } UI.tpage = p; UI.view = null; await loadTeacher(); render() }
async function tclass(c) { UI.tclass = c; UI.view = null; await loadTeacher(); render() }
function openView(id) { try { history.pushState({ tp: UI.tpage, v: id }, '', '#rec') } catch (e) { } UI.view = id; render(); scrollTo(0, 0) }
function renderTeacher() {
 $('#flow').innerHTML = `<div class="sflow wrap"><span class="sgrp">교수자</span>${[['dash', '★', '학생 현황'], ['groups', '🧩', '조 한눈에'], ['roster', '👥', '조 편성'], ['classes', '🔑', '분반·코드'], ['guide', '📘', '운영 안내']].map(([k, i, t]) => `<button class="sstep ${UI.tpage === k && !UI.view ? 'on' : ''}" onclick="tgo('${k}')"><i>${i}</i><span><b>${t}</b></span></button>`).join('')}
 <span class="sgrp">분반</span>${CLASSES.map(c => `<button class="sstep ${UI.tclass === c.code ? 'on' : ''}" onclick="tclass('${esc(c.code)}')"><span><b>${esc(c.name || c.code)}</b></span></button>`).join('')}</div>`;
 $('#main').innerHTML = UI.view ? studentPage(UI.view) : UI.tpage === 'groups' ? groupsPage() : UI.tpage === 'roster' ? rosterPage() : UI.tpage === 'classes' ? classesPage() : UI.tpage === 'guide' ? guidePage() : dashPage();
 if (UI.view) { AFTER.tview && AFTER.tview() }
}
const thero = (t, lead) => `<section class="hero"><div class="htext"><span class="hstep">교수자</span><h2>${t}</h2>${lead ? `<p class="lead">${lead}</p>` : ''}</div><div class="hart">${ART.hero(5)}</div></section>`;
function stRow(p) {
 const w = fill(blankWork(), TD.work.find(x => x.owner === p.id) || {}), ro = TD.roster.find(r => r.student === p.id);
 const gv = TD.fb.filter(r => r.writer === p.id), rc = TD.fb.filter(r => r.author === p.id), ic = k => icount(k, TD.imeta, p.id), f = x => len(x) > 0;
 const st = {
  mind: f(w.mind.center), manda: w.manda.pick >= 0, imagine: ic('imagine') > 0, design: f(w.design.event),
  essay: !!w.essay.at, toon: ic('toon') > 0 && f(w.toon.cmp), plot: !!w.essay2.at, other: f(w.interview.text),
  video: !!w.video.played, peer: gv.length > 0, ai: (w.ai.items || []).length > 0, final: !!w.final.done, show: f(w.final.one),
 };
 return { p, w, ro, gv, rc, st, ic };
}
const SHN = { group: '조원', peer: '지정 동료', teacher: '교수자만' };
function dashPage() {
 if (TD.missing) return thero('학생 현황') + `<div class="notice w">자기서사 기록 표를 읽지 못했습니다. Supabase SQL Editor에서 <b>setup_story.sql</b>을 실행하세요.<br><span class="hint">${esc(TD.missing)}</span></div>`;
 const rows = TD.profiles.map(stRow).sort((a, b) => ((a.ro || {}).grp || 99) - ((b.ro || {}).grp || 99) || ((a.ro || {}).ord || 0) - ((b.ro || {}).ord || 0));
 const ok = v => v ? '<span class="ok">✓</span>' : '<span class="no">·</span>', cnt = f => rows.filter(f).length;
 const notes = rows.filter(r => tnotesOf(r.w).length);
 return thero('학생 현황', '이름을 누르면 그 학생의 마인드맵부터 최종 포트폴리오까지 모든 기록을 볼 수 있습니다.')
 + (notes.length ? `<div class="card"><h3>💬 학생이 교수자에게 남긴 말 · ${notes.length}명 <span class="hint">최근 순</span></h3>${notes.map(r => tnotesOf(r.w).map(n => ({ r, n }))).flat().sort((a, b) => String(b.n.at || '').localeCompare(String(a.n.at || ''))).slice(0, 30).map(({ r, n }) => `<div class="fbk"><a href="#" onclick="openView('${r.p.id}');return false"><b>${esc(r.p.name)}</b></a> <span class="badge">${esc(n.step)}</span> <span class="hint">${esc(fmt(n.at))}</span><div>${br(n.t)}</div></div>`).join('')}</div>` : '')
 + `<div class="stats"><div class="stat"><b>${cnt(r => r.st.essay)}/${rows.length}</b>글</div><div class="stat"><b>${cnt(r => r.st.toon)}</b>웹툰 비교</div><div class="stat"><b>${cnt(r => r.st.plot)}</b>고쳐 쓴 글</div><div class="stat"><b>${cnt(r => r.st.video)}</b>인터뷰 영상</div><div class="stat"><b>${cnt(r => r.st.final)}</b>포트폴리오</div></div>
 <div class="card tbwrap"><table class="tb dash"><tr><th>조</th><th>이름</th><th>공개</th>${TCOL.map(([k, l]) => `<th>${l}</th>`).join('')}<th>FB 줌</th><th>FB 받음</th></tr>
 ${rows.map(r => `<tr class="${r.ro && r.ro.absent ? 'abs' : ''}"><td>${r.ro ? r.ro.grp + '-' + r.ro.ord : '-'}</td><td><a href="#" onclick="openView('${r.p.id}');return false">${esc(r.p.name)}</a>${idTag(r.p.dept || r.p.sid4 ? r.p : r.ro)}${r.ro ? ` <button class="mini ${r.ro.absent ? 'on' : ''}" onclick="absToggle(${r.ro.grp},${r.ro.ord},${!r.ro.absent})">${r.ro.absent ? '결석' : '출석'}</button>` : ''}</td>
  <td>${SHN[r.w.share] || '조원'}</td>${TCOL.map(([k]) => `<td>${ok(r.st[k])}</td>`).join('')}<td>${r.gv.length || ok(0)}</td><td>${r.rc.length + ((r.w.final.oral || []).length) || ok(0)}</td></tr>`).join('')}</table>
 ${rows.length ? '' : '<p class="hint">이 분반에 가입한 학생이 없습니다.</p>'}<p class="hint">회차: 1 마인드맵·만다라트 · 2 이미지·설계표 · 3 글 · 4 웹툰 · 5 플롯·수정 · 6 다른 눈·영상 · 7 동료 · 8 AI · 9 포트폴리오 · 10 발표. ‘출석/결석’을 누르면 바로 바뀝니다.</p></div>`;
}
const TCOL = [['mind', '맵'], ['manda', '만다'], ['imagine', '이미지'], ['design', '설계'], ['essay', '글'], ['toon', '웹툰'], ['plot', '수정'], ['other', '다른 눈'], ['video', '영상'], ['peer', '동료'], ['ai', 'AI'], ['final', '포트폴리오'], ['show', '발표']];
function studentPage(id) {
 const p = TD.profiles.find(q => q.id === id); if (!p) return '<p class="hint">학생을 찾을 수 없습니다.</p>';
 const r = stRow(p), w = r.w, nm = x => { const q = TD.profiles.find(z => z.id === x); return q ? q.name : '동료' }, ti = k => TIMG[id + ':' + k] === null ? undefined : TIMG[id + ':' + k];
 const sec = (t, b) => `<div class="card"><h3>${t}</h3>${b}</div>`, none = '<p class="hint">(비어 있음)</p>', D = w.design, T = w.toon, P = w.plot, V = w.video;
 const line = (l, v) => len(v) ? `<p style="margin:4px 0"><b>${l}</b> ${esc(v)}</p>` : '';
 return `<div class="row noprint" style="margin-bottom:8px"><button class="btn s" onclick="history.length>1?history.back():(UI.view=null,render())">← 뒤로</button><button class="btn s" onclick="resetPw('${p.id}','${esc(p.name)}')">🔑 비밀번호 초기화</button><button class="btn s" onclick="window.print()">🖨 인쇄</button></div><div id="pwbox"></div>
 <section class="hero"><div class="htext"><span class="hstep">교수자 · ${r.ro ? r.ro.grp + '조 ' + r.ro.ord + '번' : '조 미편성'} · 공개: ${SHN[w.share] || '조원'}</span><h2>${esc(p.name)} ${idTag(p.dept || p.sid4 ? p : r.ro)}</h2><p class="lead">${esc(w.status)} · 마지막 저장 ${esc(fmt(w.updated_at))}</p></div></section>
 ${tnoteList(w)}
 ${sec('1회차 · 마인드맵', len(w.mind.center) ? `<div class="mmwrap">${mmSVG(w.mind)}</div>` : none)}
 ${sec('1회차 · 만다라트', len(w.manda.theme) || w.manda.scenes.some(len) ? mandaHTML(w.manda) + (w.manda.pick >= 0 ? `<p>⭐ 고른 장면: <b>${esc(w.manda.scenes[w.manda.pick])}</b></p>` : '') : none)}
 ${sec('2회차 · 상상 이미지', `${thumbs(ti('imagine'), 'imagine', 0)}${line('장면', w.imagine.scene)}${len(w.imagine.memo) ? `<p>${br(w.imagine.memo)}</p>` : ''}`)}
 ${sec('2회차 · 서사 설계표', len(D.event) ? `${line('👤 인물', D.who)}${line('⚡ 사건', D.event)}${line('🏞 배경', D.where)}<p style="margin:4px 0"><b>🎞 에피소드</b> ${(D.eps || []).filter(x => len(x)).map(esc).join(' → ')}</p>` : none)}
 ${sec(`3회차 · A4 글 ${w.essay.at ? `<span class="badge ok">${esc(fmt(w.essay.at))} · ${(w.essay.text || '').length.toLocaleString()}자</span>` : ''}`, len(w.essay.text) ? `<div class="essay">${esc(w.essay.text)}</div>` : none)}
 ${sec('4회차 · AI 웹툰과 내 의도', `${(ti('toon') || []).length ? `<div class="toonview">${ti('toon').map(x => `<img src="${x.data}" alt="웹툰" onclick="zoom(this.src)">`).join('')}</div>` : ti('toon') === undefined ? '<p class="hint">불러오는 중…</p>' : '<p class="hint">올린 웹툰 없음</p>'}${len(T.intent) ? `<p><b>내 의도</b><br>${br(T.intent)}</p>` : ''}${len(T.cmp) ? `<p><b>비교와 발견</b><br>${br(T.cmp)}</p>` : ''}`)}
 ${sec(`5회차 · 플롯과 고쳐 쓴 글 ${w.essay2.at ? `<span class="badge ok">${esc(fmt(w.essay2.at))}</span>` : ''}`, `${line('시작 방식', P.mode)}${PLOT.map(([k, t]) => line(t, P[k])).join('')}${len(w.essay2.text) ? `<div class="essay">${esc(w.essay2.text)}</div>` : '<p class="hint">고쳐 쓴 글 없음</p>'}`)}
 ${sec('6회차 · 다른 사람의 눈으로 본 나', len(w.interview.text) ? `<p class="hint">👁 ${esc(w.interview.who)}</p><div class="essay">${esc(w.interview.text)}</div>${ti('avatar') !== undefined ? vpHTML('t_' + id, w, { avatar: ti('avatar'), toon: ti('toon') || [] }) : '<p class="hint">불러오는 중…</p>'}${line('영상 끝까지 봄', V.played ? '예' : '아니요')}${len(V.refl) ? `<p><b>소감</b><br>${br(V.refl)}</p>` : ''}` : none)}
 ${sec('7회차 · 동료 피드백', `<h4>이 학생이 준 피드백</h4>${r.gv.length ? r.gv.map(f => `<div class="fbk"><b>→ ${esc(nm(f.author))} · ${KNAME[f.kind] || ''}</b><div>${br(f.body)}</div></div>`).join('') : none}<h4>받은 피드백 (글 · 말)</h4>${recvItems(w, r.rc, nm).map(x => `<div class="fbk"><b>${esc(x.who)} · ${KNAME[x.kind] || ''}</b> <span class="badge">${esc((w.peer[x.key] || {}).v || '미정')}</span><div>${x.html}</div></div>`).join('') || none}`)}
 ${sec('8회차 · AI 피드백', (w.ai.items || []).length ? `<table class="tb"><tr><th>AI 지적 (학생이 정리)</th><th>판단</th><th>이유</th></tr>${w.ai.items.map(x => `<tr><td>${br(x.t)}</td><td><b>${esc(x.v || '미정')}</b></td><td>${br(x.why)}</td></tr>`).join('')}</table>` : none)}
 <h3>9회차 · 포트폴리오 ${w.final.done ? `<span class="badge ok">제출 · ${esc(fmt(w.final.at))}</span>` : '<span class="badge wip">미제출</span>'}</h3>${pfHTML(w, p.name, { toon: ti('toon'), final: ti('final'), avatar: ti('avatar') }, 'tp_' + id)}
 ${sec('10회차 · 한 줄 소감', len(w.final.one) ? `<p>${esc(w.final.one)}</p>` : none)}`;
}
function groupsPage() {
 const L = TD.roster.slice().sort((a, b) => a.grp - b.grp || a.ord - b.ord), G = {}; L.forEach(r => (G[r.grp] = G[r.grp] || []).push(r));
 const pf = id => TD.profiles.find(p => p.id === id), keys = Object.keys(G);
 if (!keys.length) return thero('🧩 조 한눈에', '아직 조 편성이 없습니다. ‘👥 조 편성’에서 먼저 만드세요.');
 const lab = TCOL;
 return thero('🧩 조 한눈에', '조마다 화살표 순서(→ 다음 사람이 지정 동료)와 단계별 진행이 보입니다.')
 + `<div class="ggrid">${keys.map(k => { const M = G[k], act = M.filter(r => r.student && !r.absent && pf(r.student));
  return `<div class="gcard"><div class="gh"><b>${k}조</b><span class="hint">${M.length}명${M.some(r => r.absent) ? ` · 결석 ${M.filter(r => r.absent).length}` : ''}</span></div>
   ${M.map(r => { const p = pf(r.student), i = act.indexOf(r), tgt = i >= 0 && act.length > 1 ? act[(i + 1) % act.length] : null, x = p ? stRow(p) : null;
    return `<div class="gm ${r.absent ? 'abs' : ''}"><div class="gmh"><span class="gord">${r.ord}</span>${p ? `<a href="#" onclick="openView('${p.id}');return false">${esc(r.name)}</a>` : `<span>${esc(r.name)}</span> <span class="hint">미가입</span>`}${tgt ? `<span class="garr">→ ${esc(tgt.name)}</span>` : ''}<button class="mini ${r.absent ? 'on' : ''}" onclick="absToggle(${r.grp},${r.ord},${!r.absent})">${r.absent ? '결석' : '출석'}</button></div>${x ? `<div class="gdots">${lab.map(([s, l]) => `<span class="gd ${x.st[s] ? 'on' : ''}">${l}</span>`).join('')}</div>` : ''}</div>` }).join('')}</div>` }).join('')}</div>`;
}
async function absToggle(g, o, v) { try { await API.setRoster(UI.tclass, g, o, { absent: v }); await loadTeacher(); render() } catch (e) { toast('바꾸지 못했습니다: ' + e.message) } }
async function resetPw(id, name) {
 if (!await ask(name + ' 학생의 비밀번호를 임시 비밀번호로 바꿀까요?')) return; const pw = 'hl' + String(Math.floor(100000 + Math.random() * 900000));
 try { await API.resetPw(id, pw); $('#pwbox').innerHTML = `<div class="notice i">임시 비밀번호: <b style="font-size:22px;letter-spacing:.05em">${pw}</b><br>학생에게 알려 주세요. 이 화면을 벗어나면 다시 볼 수 없습니다.${LIVE ? '' : '<br>(체험 모드라 실제로 바뀌지는 않습니다)'}</div>` } catch (e) { toast('초기화 실패: ' + e.message) }
}
function rosterPage() {
 const L = TD.roster.slice().sort((a, b) => a.grp - b.grp || a.ord - b.ord), G = {}; L.forEach(r => (G[r.grp] = G[r.grp] || []).push(r));
 const txt = Object.keys(G).map(k => G[k].map(r => r.name + (idTxt(r) ? `(${[r.dept, r.sid4].filter(Boolean).join(', ')})` : '')).join(', ')).join('\n'), linked = id => TD.profiles.find(p => p.id === id);
 return thero('👥 조 편성', '한 줄에 한 조씩, 화살표 순서대로 이름을 씁니다. 각 학생은 같은 조에서 <b>바로 다음 사람</b>의 지정 동료가 되고, 조의 마지막 사람은 첫 사람을 맡습니다. 4~5명 조를 권합니다.')
 + `<div class="card"><h3>${esc((CLASSES.find(c => c.code === UI.tclass) || {}).name || UI.tclass || '')} 조 편성</h3>
 <textarea class="t" id="rosterIn" rows="8" placeholder="김가나(간호학과, 20261234), 이다라(경영학과, 20265678), …\n한카타(컴퓨터공학과, 20262468), …">${esc(txt)}</textarea>
 <p class="hint">이름은 쉼표로 구분하고 괄호에 <b>학과와 학번</b>을 씁니다. 학번은 끝 4자리만 저장됩니다. 학생이 가입할 때 쓴 이름(과 학번 끝 4자리)이 같으면 자동으로 연결됩니다.</p>
 <div class="row"><button class="btn p" onclick="rosterSave()">💾 조 편성 저장</button></div></div>
 ${Object.keys(G).length ? `<div class="card"><h3>지금 조 편성</h3>${Object.keys(G).map(k => `<div class="rgrp"><b>${k}조</b> ${G[k].map(r => `<span class="rname ${r.absent ? 'abs' : ''} ${r.student && linked(r.student) ? '' : 'nolink'}">${esc(r.name)}${idTag(r)}${r.student && linked(r.student) ? '' : ' ⚠'}</span>`).join('<span class="oarr">→</span>')}</div>`).join('')}
  <p class="hint">⚠ = 아직 가입하지 않았거나 가입 이름이 다른 학생</p>${TD.profiles.filter(p => !TD.roster.some(r => r.student === p.id)).length ? `<p class="hint">가입했지만 조에 없는 학생: ${TD.profiles.filter(p => !TD.roster.some(r => r.student === p.id)).map(p => esc(p.name)).join(', ')}</p>` : ''}</div>` : ''}`;
}
async function rosterSave() {
 const groups = ($('#rosterIn').value || '').split('\n').map(l => l.split(/[,，、](?![^(（]*[)）])/).map(x => x.trim()).filter(Boolean)).filter(g => g.length);
 if (!await ask(`${groups.length}개 조, ${groups.flat().length}명으로 저장할까요?`)) return;
 try { await API.saveRoster(UI.tclass, groups, TD.profiles); await loadTeacher(); render(); toast('조 편성을 저장했습니다.') } catch (e) { toast('저장하지 못했습니다: ' + e.message) }
}
function classesPage() {
 return thero('🔑 분반 · 참여 코드', '학생은 가입할 때 이 코드를 넣어 프로그램에 들어옵니다.')
 + `<div class="card"><h3>분반 목록</h3>${CLASSES.length ? `<table class="tb"><tr><th>이름</th><th>참여 코드</th></tr>${CLASSES.map(c => `<tr><td>${esc(c.name)}</td><td><b style="font-size:18px">${esc(c.code)}</b></td></tr>`).join('')}</table>` : '<p class="hint">아직 분반이 없습니다.</p>'}
 <p class="hint">이 프로그램 전용 분반입니다. 〈사고와 표현〉 분반과 섞이지 않습니다.</p></div>
 <div class="card"><h3>분반 만들기</h3><label class="f">이름</label><input class="t" id="ncName" placeholder="예: 2027-1 자기서사 글쓰기"><label class="f">참여 코드 (영문·숫자 4자 이상)</label><input class="t" id="ncCode" placeholder="예: STORY-01" autocapitalize="characters">
 <div class="row" style="margin-top:10px"><button class="btn p" onclick="classAdd()">＋ 분반 만들기</button></div></div>`;
}
async function classAdd() {
 const name = ($('#ncName').value || '').trim(), code = ($('#ncCode').value || '').trim().toUpperCase();
 if (!name || code.length < 4) return toast('이름과 4자 이상의 코드를 넣으세요.');
 try { await API.addClass(code, name); CLASSES = await API.classes(); if (!UI.tclass) UI.tclass = code; render(); toast('분반을 만들었습니다.') } catch (e) { toast('만들지 못했습니다: ' + e.message) }
}
function guidePage() {
 return thero('📘 운영 안내', '10회 · 회당 1시간 · 과제 없이 수업 안에서 끝냅니다.')
 + `<div class="card"><h3>🗓 회차별 운영</h3><div class="sched">${SCHED.map(([n, g, t, c, talk]) => `<div class="srow k${g}"><b class="no">${n}회</b><div><b>${t}</b><div class="hint">${c}</div>${talk && !/그 자체/.test(talk) ? `<div class="hw">🗣 ${talk}</div>` : ''}</div></div>`).join('')}</div></div>
 <div class="card"><h3>✅ 수업 전 확인</h3><ul class="chkl">
  <li><span class="pchk">2</span>Gemini · ChatGPT · Copilot 무료 그림 생성이 되는지 확인 (무료 조건이 자주 바뀜)</li>
  <li><span class="pchk">4</span>ChatGPT에 글을 넣고 웹툰을 받는 과정을 한 번 해 보기 (무료 사용량이 막히면 Gemini)</li>
  <li><span class="pchk">6</span>‘다른 사람이 본 나’ 영상은 사이트 안에서 재생됩니다. 교실 PC와 휴대폰에서 소리(AI 목소리)가 나는지 확인</li>
  <li><span class="pchk">7</span>조 편성 · 결석 표시 확인 (지정 동료가 자동으로 바뀜)</li></ul></div>
 <div class="card"><h3>🔒 학생 보호</h3><ul><li>쓰고 싶지 않은 경험은 쓰지 않아도 되고, 짝과 나누기는 언제든 패스할 수 있다고 1회차에 말합니다.</li><li>6회차 ‘다른 사람의 눈으로 나를 보기’에서 상처를 준 사람의 시점으로 쓰게 하지 않습니다. 옆에서 지켜본 사람이나 물건·동물을 고르게 하고, 힘들어하면 멈추게 합니다. 필요하면 학생상담센터를 안내합니다.</li><li>학생의 실제 얼굴 사진을 AI에 넣지 않게 합니다.</li><li>학생은 매 단계 아래 ‘교수자에게 한 마디’를 남길 수 있고, 학생 현황 맨 위에 최근 순으로 모여 보입니다.</li></ul></div>`;
}

function tnotesOf(w) { const N = (w && w.tnotes) || {}, L = Object.keys(N).filter(k => len((N[k] || {}).t)).map(k => { const s = STEPS.find(x => x.k === k); return { k, t: N[k].t, at: N[k].at, step: s ? `${s.s} · ${s.st}` : k } }); if (len(w && w.note)) L.push({ k: 'old', t: w.note, at: w.note_at, step: '시작' }); return L }
function tnoteList(w) { const L = tnotesOf(w); return L.length ? `<div class="notice a">💬 <b>교수자에게 남긴 말</b>${L.map(n => `<div style="margin-top:6px"><span class="badge">${esc(n.step)}</span> <span class="hint">${esc(fmt(n.at))}</span><br>${br(n.t)}</div>`).join('')}</div>` : '' }

boot();
