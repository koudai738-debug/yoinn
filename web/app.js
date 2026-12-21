'use strict';
let store = localStore;
const app = document.getElementById('app');
const sheet = document.getElementById('sheet'); // 近づいて見る場面（理由を書く、写真と言葉、空間など）
const FIRST = 3; // 参加のはじめに出す「好き」の数（企画書 6ページ）

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n) n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.filter(k => k != null));
  return n;
}
const svg = (tag, props, ...kids) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};
// 写真がないときに入れる、細い線の絵
const LINES = {
  chair: 'M16 8h14l2 18H18zM18 26l-3 14M32 26l3 14M18 26l14 0 4 5H20z',
  lamp: 'M24 4v12M18 16h12l8 14H10zM20 34a4 4 0 0 0 8 0',
  fabric: 'M10 15c5-4 9 4 14 0s9 4 14 0v18c-5 4-9-4-14 0s-9-4-14 0zM10 24c5-4 9 4 14 0s9 4 14 0',
  record: 'M24 7a17 17 0 1 0 0 34 17 17 0 0 0 0-34zM24 13a11 11 0 0 1 11 11M24 35a11 11 0 0 1-11-11M24 20a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'
};
const line = kind => svg('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true' }, svg('path', { d: LINES[kind] || LINES.lamp }));
// 写真1枚。見本は1枚にまとめた画像の一部を見せる。
function pic(s) { const p = picture(s); p.dataset.id = s.id; return p; }
function picture(s) {
  if (isCut(s)) return el('span', { className: 'pic cut' }, cutImage(s));
  if (s.photo) return el('span', { className: 'pic' }, el('img', { src: s.photo, alt: '' }));
  if (s.sheet === undefined) return el('span', { className: 'pic' }, line(s.kind));
  const { file, count, col, row } = sheetOf(s.sheet), at = n => (count === 3 ? .5 + n * 49.5 : .8 + n * 24.6) + '%';
  return el('span', { className: 'pic' }, el('span', { className: 'tile', style: `background-image:url(${file});background-size:${count * 102}% ${count * 102}%;background-position:${at(col)} ${at(row)}` }));
}
const sort = s => KINDS[typeOf(s)] || ''; // 椅子、机など
const who = s => s.sample ? '見本' : s.got ? s.from : 'あなた';
const eyebrow = (a, b) => el('p', { className: 'eyebrow' }, a + '　 /　 ' + b);

// 近づいて見る場面。上に窓を重ねるのではなく、さわった写真がその場から大きくなり、まわりの世界も近づいてくる。
// 戻ると、写真は元の場所へ縮んで帰る。
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, GLIDE = 'cubic-bezier(.22,.72,.16,1)';
const onMap = () => galaxy && galaxy.box.isConnected;
let touched = null, flight = ''; // さわった写真。flight は帰り先（'stay' その場に残る、'window' 丸い窓の向こうへ）
document.addEventListener('click', e => {
  const p = e.target.closest?.('a,button')?.querySelector('.pic');
  if (p && !sheet.contains(p)) touched = p;
}, true);
// 写真が見えている場所
function placeOf(id) {
  if (touched?.isConnected && touched.dataset.id === id) { const b = touched.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, size: b.width }; }
  return onMap() ? galaxy.rectOf(id) : null;
}
// from から、いまの場所まで大きくなる
function growFrom(p, from, time = 780) {
  const b = p.getBoundingClientRect();
  if (still || !from || !b.width) return;
  sheet.style.overflow = 'hidden';
  p.style.transformOrigin = '0 0';
  p.animate([{ transform: `translate(${from.x - from.size / 2 - b.left}px,${from.y - from.size / 2 - b.top}px) scale(${from.size / b.width})` }, { transform: 'none' }], { duration: time, easing: GLIDE }).finished.catch(() => {}).then(() => { sheet.style.overflow = ''; });
}
function openSheet(title, ...kids) {
  kids = kids.filter(Boolean);
  const big = kids.find(k => k.classList?.contains('preview')), words = el('div', { className: 'words' }, title, ...kids.filter(k => k !== big));
  sheet.replaceChildren(el('button', { type: 'button', className: 'back', onclick: () => sheet.close() }, '←　戻る'), el('div', { className: 'stage' + (big ? ' wide' : '') }, ...(big ? [big] : []), words));
  const p = big?.querySelector('.pic'), from = p && (here()[0] === 'todoku' && onMap() ? galaxy.paneRect() : placeOf(p.dataset.id));
  if (onMap()) galaxy.focus(...(from ? [from.x, from.y] : [innerWidth / 2, innerHeight / 2]));
  if (!sheet.open) sheet.show();
  document.documentElement.classList.add('near'); app.inert = true;
  sheet.scrollTop = 0;
  if (still) return;
  if (p) growFrom(p, from || { x: innerWidth / 2, y: innerHeight / 2, size: 40 });
  words.animate([{ opacity: 0, transform: big ? 'translateY(18px)' : 'scale(.86)' }, { opacity: 1, transform: 'none' }], { duration: 620, delay: big ? 220 : 60, easing: GLIDE, fill: 'backwards' });
}
sheet.close = () => {
  if (!sheet.open) return;
  const p = sheet.querySelector('.preview .pic'), b = p?.getBoundingClientRect();
  if (b?.width && !still) {
    const mid = { x: b.left + b.width / 2, y: b.top + b.height / 2, size: 84 };
    const to = flight === 'stay' ? mid : flight === 'window' && onMap() ? galaxy.paneRect() : placeOf(p.dataset.id);
    if (flight === 'stay' && onMap()) galaxy.from(mid.x, mid.y);
    const ghost = el('div', { className: 'ghost', style: `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px` }, p.cloneNode(true));
    document.body.append(ghost);
    ghost.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .8 }, to ? { transform: `translate(${to.x - to.size / 2 - b.left}px,${to.y - to.size / 2 - b.top}px) scale(${to.size / b.width})`, opacity: 0 } : { transform: 'scale(.9)', opacity: 0 }], { duration: flight === 'stay' ? 380 : 620, easing: GLIDE }).finished.catch(() => {}).then(() => ghost.remove());
  }
  flight = '';
  document.documentElement.classList.remove('near'); app.inert = false; sheet.style.overflow = '';
  HTMLDialogElement.prototype.close.call(sheet);
};
sheet.addEventListener('close', () => {
  if (DIALOGS[here()[0]]) location.hash = under; // 戻ったら、後ろのページへ
  else if (galaxy?.box.isConnected) safeRoute(); // 近づいて見ている間に届いた変化を出す
});
sheet.addEventListener('click', e => { if ((e.target === sheet || e.target.classList.contains('stage')) && !sheet.querySelector('form')) sheet.close(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheet.open && !e.isComposing) sheet.close(); });
document.querySelector('header').addEventListener('click', e => { const a = e.target.closest('a'); if (a && sheet.open && a.hash === location.hash) sheet.close(); });
// 元に戻せないことは、同じボタンをもう一度押してもらう
function twice(e, ask) {
  const b = e.currentTarget, first = Number(b.dataset.sure);
  if (first) return performance.now() - first > 600; // 続けて押しただけのときは、進めない
  const old = b.textContent;
  b.dataset.sure = performance.now(); b.textContent = ask + '　もう一度押すと、進みます。'; b.classList.add('sure');
  setTimeout(() => { delete b.dataset.sure; b.textContent = old; b.classList.remove('sure'); }, 7000);
  return false;
}

function inviteBox(invite) {
  const link = invite.open ? invite.url + '/' : `${invite.url}/#join=${invite.key}`;
  return el('div', { className: 'invite' }, el('p', {}, invite.open ? 'いまは、誰でも合言葉なしで入れます。広めるときは、このリンクを送ってください。' : 'いまは、招待した人だけが入れます。入れたい人だけに、このリンクを送ってください。'),
    el('b', {}, link), el('button', { type: 'button', className: 'line-btn', onclick: async () => {
      try { await navigator.clipboard.writeText(link); toast('リンクをコピーしました。'); } catch { toast('コピーできませんでした。リンクを長押しして選んでください。'); }
    } }, 'リンクをコピー'));
}
// 押すと入と切が変わるボタン
function toggle(on, texts, act) {
  const b = el('button', { type: 'button', className: 'cta', 'aria-pressed': String(on), onclick: async () => {
    b.disabled = true;
    try { await act(!on); on = !on; b.textContent = texts[+on]; b.setAttribute('aria-pressed', String(on)); } catch (e) { toast(e.message); }
    b.disabled = false;
  } }, texts[+on]);
  return b;
}

// ---- 地図のページ（HOME・漂流空間・銀河空間・滞在空間）。中身は galaxy.js ----
let galaxy = null;
function chosenSpace(spaces) { // 「泊まってみたい」がいちばん集まっている空間。数は見せない。
  return spaces.reduce((best, v, i) => v.voters.length > spaces[best].voters.length ? i : best, 0);
}
const look = s => s.draft ? draftSheet(s) : s.sample ? detail(s) : s.only ? openShared(s) : go('suki=' + s.id);
// はじめての人には、家具の入った見本の部屋を見せる。trial：見ている見本（1から）
let trial = 0;
const tryRoom = i => { trial = i + 1; galaxy.show(STARTERS[i]); return scene('home'); };
async function startRoom(filled) { // filled：見本の家具ごと始めるか、何もない部屋から始めるか
  const items = STARTERS[trial - 1].items, ids = new Map();
  if (filled) try {
    const list = await Promise.all(items.map(async s => stamp(await cut(s), s.type, s.sheet)));
    items.forEach((s, i) => { const id = 'draft-' + Date.now().toString(36) + i; ids.set(s.id, id); cuts.set(id, cuts.get(keyOf(s))); });
    drafts.save([...items.map((s, i) => ({ id: ids.get(s.id), photo: list[i], name: s.name })), ...drafts.list()]);
  } catch { toast(FULL); return; }
  trial = 0; galaxy.adopt(filled ? ids : null); await scene('home');
  if (filled) toast('あなたの部屋になりました');
}
async function placeSample(n) { try { drafts.add(stamp(await cut(SAMPLES[n]), SAMPLES[n].type, n), SAMPLES[n].name); await scene('home'); } catch { toast(FULL); } }
function ready() {
  if (!galaxy) galaxy = createGalaxy({
    try: tryRoom, begin: startRoom, place: placeSample,
    open: look,
    space: v => v.sample ? spaceSheet(v) : go('kukan=' + v.id),
    spaces: spacesSheet, room, lottery,
    make: () => go('tsukuru'), goto: k => go(k === 'home' ? '' : k),
    put: putSheet, release: releaseSheet,
    meet: () => toast('まだ出会っていない「好き」です。自分の「好き」を出すと、どれかに出会えます。'),
    already: s => toast(s.got ? `これは、${s.from}から届いた「好き」です。出せるのは、自分で置いた写真です。` : 'これは、もう漂流空間に出ています。')
  });
  return galaxy;
}
async function scene(mode, again) {
  const d = await store.all(), { mine, got, spaces, unmet } = d;
  ready(); if (galaxy.box.parentNode !== app) app.replaceChildren(galaxy.box);
  app.className = '';
  const list = spaces.length ? spaces : mode === 'taizai' ? SAMPLE_ROOMS : SAMPLE_SPACES;
  const have = new Set([...mine, ...got].map(s => s.id)), wild = new Map();
  // 漂流空間で見えるのは、公開された空間に入っているものだけ。ほかは光として数だけを出す
  for (const v of spaces) for (const s of v.items) if (s.got && !have.has(s.id)) wild.set(s.id, { ...s, only: true });
  kept.start(got); // 届いたものは、自分で加えるまで、漂流空間に浮かんでいる
  for (const s of got) if (!kept.has(s.id)) wild.set(s.id, s);
  const own = [...drafts.list(), ...got.filter(s => kept.has(s.id)), ...mine];
  if (own.length || mode === 'dasu') trial = 0; else if (!trial && !map.home.started && !map.home.moved) { trial = 1; galaxy.show(STARTERS[0]); }
  galaxy.go(mode, { intro: trial, home: trial ? STARTERS[trial - 1].items : own, wild: [...wild.values()], groups: peopleOf(d), spaces: list, unmet, chosen: chosenSpace(list) }, again);
}
// 銀河空間の集まり。人ごとに、自分に見えている「好き」だけを集める（自分のもの、届いたもの、公開された空間に入っているもの）
function peopleOf({ mine, got, spaces, people }) {
  const others = new Map(), have = new Set([...mine, ...got].map(s => s.id));
  const add = s => others.set(s.from, [...(others.get(s.from) || []), s]);
  [...got].reverse().forEach(add);
  [...spaces].reverse().forEach(v => v.items.forEach(s => { if (s.got && !have.has(s.id)) { have.add(s.id); add({ ...s, only: true }); } }));
  const list = [{ name: 'あなた', note: mine.length ? '' : '「好き」を出すと、ここに集まります', items: mine }, ...[...others].map(([name, items]) => ({ name, items }))];
  if (have.size < ENOUGH) list.push(...SAMPLE_PEOPLE);
  const unknown = Math.min(12, Math.max(0, (people || 0) - 1 - others.size));
  return [...list, ...Array.from({ length: unknown }, (_, i) => ({ name: 'unknown' + i, unknown: true, items: [] }))];
}
async function openShared(s) {
  const { spaces } = await store.all();
  detail(s, false, spaces.filter(v => v.items.some(x => x.id === s.id)));
}
async function spacesSheet() {
  const { spaces } = await store.all(), list = spaces.length ? spaces : SAMPLE_SPACES;
  openSheet(eyebrow('GALAXY', '空間案'), el('h2', {}, '「好き」を組み合わせた空間'),
    ...list.map(v => el('button', { type: 'button', className: 'history', onclick: () => v.sample ? spaceSheet(v) : go('kukan=' + v.id) },
      pic(v.items[0]), el('span', {}, el('b', {}, v.title), el('small', {}, v.sample ? '見本' : v.own ? 'あなたの空間' : v.by + 'の空間')), el('span', {}, '→'))),
    el('button', { type: 'button', className: 'cta', onclick: () => go('tsukuru') }, '空間をつくる'));
}
async function overlap(s) {
  const { spaces } = await store.all(), list = spaces.length ? spaces : SAMPLE_SPACES;
  const score = v => v.items.filter(x => x.id === s.id).length * 3 + v.items.filter(x => moodsOf(x).some(g => moodsOf(s).includes(g))).length;
  const v = list.reduce((a, b) => score(b) > score(a) ? b : a);
  if (v.sample) spaceSheet(v); else go('kukan=' + v.id);
}
function room(v) {
  spaceSheet(v, '滞在空間',
    el('img', { className: 'hotel', src: 'img/hotel.jpg', alt: 'アーチの窓が並ぶ、白い3階建ての建物' }), el('p', { className: 'muted' }, 'YOINN　／　ホテル外観イメージ'));
}
async function lottery() {
  const { spaces } = await store.all();
  openSheet(eyebrow('STAY', '宿泊抽選'), el('h2', {}, '抽選は、まだ準備中です'),
    el('p', {}, '試作版なので、実際の宿泊や予約はできません。いまは、空間の案に「泊まってみたい」を付けて、気持ちを伝えられます。'),
    spaces.length ? el('button', { type: 'button', className: 'cta', onclick: () => go('kukan=' + spaces[chosenSpace(spaces)].id) }, '選ばれた空間案を見る') : el('button', { type: 'button', className: 'cta', onclick: () => go('tsukuru') }, '空間をつくる'));
}

// ---- 交換の地図：出した「好き」と、返ってきた「好き」を線で結ぶ ----
async function exchangeMap() {
  const { mine, got, unmet } = await store.all();
  const world = el('div', { className: 'world' }), lines = svg('svg', { 'aria-hidden': 'true' }), out = el('output');
  world.append(lines);
  const area = el('div', { className: 'atlas' }, world);
  const nodes = [], tall = innerWidth < 650;
  const add = (s, x, y, size, from, warm) => {
    nodes.push({ x, y, size });
    if (from) {
      lines.append(svg('line', { x1: from.x, y1: from.y, x2: x, y2: y, pathLength: 1, class: warm ? 'warm' : '' }));
      lines.append(svg('circle', { cx: (from.x + x) / 2, cy: (from.y + y) / 2, r: 2.8 }));
    }
    world.append(el('a', { className: 'leaf', href: '#suki=' + s.id, draggable: false, style: `left:${x}px;top:${y}px;width:${size}px;height:${size * (nodes.length % 3 === 2 ? .86 : 1.05)}px;--dx:${from ? from.x - x : 0}px;--dy:${from ? from.y - y : 0}px;animation-delay:${Math.min(nodes.length * 70, 900)}ms` },
      pic(s), el('small', {}, `${who(s)}　${s.name}`)));
    return nodes.at(-1);
  };
  const back = m => got.find(g => g.with === m.id);
  if (mine.length) {
    // まんなかに、いちばん新しい投稿。まわりに、ほかの投稿と返ってきた「好き」。
    const root = add(mine[0], 0, 0, 178), around = [back(mine[0]), ...mine.slice(1, 12)].filter(Boolean);
    const long = Math.max(300, around.length * 40), short = Math.max(225, around.length * 30);
    around.forEach((s, i) => {
      const a = (tall ? -1.1 : -.45) + i * Math.PI * 2 / around.length, cos = Math.cos(a), sin = Math.sin(a);
      const n = add(s, cos * (tall ? short * .8 : long), sin * (tall ? long : short), 104 + i * 37 % 35, root, s.got);
      const g = !s.got && back(s);
      if (g) add(g, n.x + cos * 190, n.y + sin * 180, 104 + i * 23 % 30, n, true);
    });
  }
  const waiting = mine.filter(m => !back(m)).length;
  app.className = '';
  app.replaceChildren(el('section', { className: 'hero' }, area, el('div', { className: 'caption' },
    el('h1', {}, mine.length ? '交換の地図' : 'ひとつ出すと、ひとつ返ってくる。'),
    el('p', {}, !mine.length ? '写真と、心が動いた理由を出すと、誰かの「好き」が届きます。' : waiting && store.shared ? `${waiting}つは、相手が「好き」を出すと返ってきます。` : 'タップして読む　·　ドラッグで移動'),
    el('a', { className: 'cta', href: '#dasu' }, '「好き」を出す　→'), el('p', {}, el('a', { className: 'link', href: '#hyoryu' }, '漂流空間へ')))));
  if (!mine.length) { area.remove(); return; }

  const view = { x: 0, y: 0, z: 1 };
  const move = () => { world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.z})`; world.classList.toggle('tiny', view.z < .46); out.textContent = Math.round(view.z * 100) + '%'; };
  const zoom = (f, x = 0, y = 0, dx = 0, dy = 0) => {
    const z = clamp(view.z * f, .15, 4), r = z / view.z;
    view.x = x + (view.x - x) * r + dx; view.y = y + (view.y - y) * r + dy; view.z = z; move();
  };
  const frame = () => {
    const l = Math.min(...nodes.map(n => n.x - n.size * .6)), r = Math.max(...nodes.map(n => n.x + n.size * .6));
    const t = Math.min(...nodes.map(n => n.y - n.size * .55)), b = Math.max(...nodes.map(n => n.y + n.size * .55 + 24));
    view.z = Math.min(1.25, (area.clientWidth - 38) / (r - l), (area.clientHeight - 70) / (b - t));
    view.x = -(l + r) * view.z / 2; view.y = -(t + b) * view.z / 2 - 8; move();
  };
  area.append(el('div', { className: 'tools' }, el('button', { type: 'button', 'aria-label': '縮小', onclick: () => zoom(.8) }, '−'), out,
    el('button', { type: 'button', 'aria-label': '拡大', onclick: () => zoom(1.25) }, '＋'), el('button', { type: 'button', onclick: frame }, '全体')));
  const fingers = new Map();
  let dragged = false, start = [0, 0];
  const pos = e => { const r = area.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
  const center = () => { const [a, b = a] = fingers.values(); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1]) || 1]; };
  area.onpointerdown = e => { if (e.button) return; if (!fingers.size) { dragged = false; start = pos(e); } fingers.set(e.pointerId, pos(e)); };
  area.onpointermove = e => {
    if (!fingers.has(e.pointerId)) return;
    const p = pos(e);
    if (!dragged && Math.hypot(p[0] - start[0], p[1] - start[1]) < 6) return;
    if (!dragged) { dragged = true; area.setPointerCapture(e.pointerId); }
    const a = center(); fingers.set(e.pointerId, p); const b = center();
    zoom(b[2] / a[2], a[0], a[1], b[0] - a[0], b[1] - a[1]);
  };
  area.onpointerup = area.onpointercancel = area.onpointerleave = e => fingers.delete(e.pointerId);
  area.addEventListener('click', e => { if (dragged && e.detail && !e.target.closest('.tools')) { e.preventDefault(); e.stopPropagation(); } }, true);
  area.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .002)), ...pos(e)); }, { passive: false });
  frame();
}

// ---- 「好き」を出す。自分の空間にプロダクトを置き、漂流空間へ運んで、理由を書く ----
function putSheet() {
  const err = el('p', { className: 'err', role: 'alert', hidden: true }), fail = t => { err.textContent = t; err.hidden = false; };
  const file = el('input', { type: 'file', id: 'photo', accept: 'image/*', onchange: async () => {
    if (!file.files[0]) return;
    err.hidden = true;
    try { cutSheet(await createCutter(file.files[0])); } catch { fail('この写真は読み込めませんでした。JPEGかPNGの写真を選んでください。'); }
  } });
  openSheet(eyebrow('HOME', 'プロダクトを置く'), el('h2', {}, '好きなプロダクトを、ひとつ選ぶ'),
    el('p', {}, '椅子、机、照明、植栽など。背景を消して、ものだけを残します。置いただけでは、ほかの人には見えません。'),
    el('label', { className: 'upload', htmlFor: 'photo' }, el('div', { className: 'chosenpic' }, '写真を選ぶ'), file),
    el('small', {}, 'ひとつだけが写った、無地の背景の写真だと、きれいに抜けます。'),
    el('p', { className: 'ask' }, el('small', {}, '見本で試す')),
    el('div', { className: 'samples five' }, ...[0, 3, 7, 9, 13, 1, 5, 6, 10, 12].map(n => el('button', { type: 'button', 'aria-label': `見本「${PRODUCTS[n].name}」を置く`, onclick: async () => {
      try { drafts.add(stamp(await cut(PRODUCTS[n]), PRODUCTS[n].type, PRODUCTS[n].sheet), PRODUCTS[n].name); sheet.close(); } catch { fail(FULL); }
    } }, pic(PRODUCTS[n])))),
    err);
}
const FULL = 'この端末に、もう置けません。置いてあるものを出すか、外してから試してください。';
// 背景を消したところを見て、必要なら直し、種類を選んで置く
function cutSheet(cutter) {
  const err = el('p', { className: 'err', role: 'alert', hidden: true }), fail = t => { err.textContent = t; err.hidden = false; };
  const name = el('input', { type: 'text', id: 'thing', maxLength: 40, placeholder: '木の椅子、祖母の机など' });
  const tools = [['erase', '消す'], ['keep', '戻す']].map(([k, t], i) => el('button', { type: 'button', 'aria-pressed': String(!i), onclick: e => { cutter.tool = k; tools.forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, t));
  const types = Object.entries(KINDS).map(([k, t]) => el('label', {}, el('input', { type: 'radio', name: 'type', value: k }), el('span', {}, t)));
  const share = cutter.share(), poor = share > .93 || share < .02;
  openSheet(eyebrow('HOME', 'プロダクトを置く'), el('div', { className: 'preview bench' }, cutter.view), el('form', { className: 'fields', onsubmit: e => {
    e.preventDefault(); err.hidden = true;
    const type = new FormData(e.currentTarget).get('type');
    if (!type) return fail('種類を選んでください。');
    const photo = cutter.result(type);
    if (!photo) return fail('何も残っていません。「戻す」でなぞってください。');
    try { drafts.add(photo, name.value.trim()); } catch { return fail(FULL); }
    sheet.close();
  } },
    el('h2', {}, poor ? '背景を、うまく分けられませんでした' : '背景を消しました'),
    el('p', { className: 'muted' }, poor ? '無地の背景の写真に替えるか、左の写真の消したい所をなぞってください。' : '残った所は「消す」で、消えすぎた所は「戻す」で、写真をなぞって直せます。'),
    el('div', { className: 'segment' }, ...tools, el('button', { type: 'button', onclick: () => cutter.undo() }, 'なぞった所を元に戻す')),
    cutter.ready ? null : el('label', { htmlFor: 'power' }, '背景を消す強さ'),
    cutter.ready ? null : el('input', { type: 'range', id: 'power', min: 0, max: 100, value: cutter.power, oninput: e => { cutter.power = Number(e.target.value); } }),
    el('fieldset', { className: 'types' }, el('legend', {}, '種類'), ...types),
    el('label', { htmlFor: 'thing' }, '名前（書かなくても置けます）'), name,
    err, el('button', { className: 'cta' }, '自分の空間に置く'), el('button', { type: 'button', className: 'link quiet', onclick: putSheet }, '別の写真にする')));
}
// お気に入りの度合いで、部屋の中の場所を変える
const ranks = s => el('p', { className: 'links' }, ...[['いちばん手前に置く', true], ['奥に置く', false]].map(([t, first]) => el('button', { type: 'button', className: 'link', onclick: () => { galaxy.rank(s.id, first); sheet.close(); } }, t)));
// 照明は吊るすか置くか、小物は掛けるか置くかを選べる
const hangs = s => {
  const list = { light: [['hang', '天井から吊るす'], ['desk', '机に置く'], ['floor', '床に置く']], goods: [['wall', '壁に掛ける'], ['floor', '机や台に置く']] }[typeOf(s)];
  return list ? el('p', { className: 'links' }, ...list.filter(([how]) => how !== galaxy.howOf(s)).map(([how, t]) => el('button', { type: 'button', className: 'link', onclick: () => { galaxy.put(s.id, how); sheet.close(); } }, t))) : null;
};
function draftSheet(s) {
  openSheet(eyebrow('HOME', 'まだ出していない「好き」'), el('div', { className: 'preview' }, pic(s)),
    el('h2', {}, s.name || sort(s) || '名前のないもの'), el('p', {}, 'まだ、あなたにしか見えません。'),
    el('button', { type: 'button', className: 'cta', onclick: () => { sheet.close(); go('dasu'); } }, '「好き」を出す　→'),
    ranks(s), hangs(s),
    el('button', { type: 'button', className: 'link quiet', onclick: () => { drafts.drop(s.id); sheet.close(); } }, '自分の空間から外す'));
}
// 漂流空間へ運んだ写真に、理由を添える
async function releaseSheet(s) {
  const { mine } = await store.all(), left = FIRST - mine.length;
  const err = el('p', { className: 'err', role: 'alert', hidden: true });
  const fail = t => { err.textContent = t; err.hidden = false; };
  const text = (tag, id, max, required, placeholder) => el(tag, { id, maxLength: max, required, placeholder, ...(tag === 'input' ? { type: 'text' } : { rows: 3 }) });
  const why = text('textarea', 'why', 400, true, 'どんな瞬間に、何を感じましたか？'), name = text('input', 'name', 40, false, '木の椅子、祖母の机など');
  name.value = s.name || '';
  const memory = text('textarea', 'memory', 400, false, ''), place = text('textarea', 'place', 400, false, '');
  const send = el('button', { className: 'cta' }, '漂流空間に出す');
  openSheet(eyebrow('DRIFT', '「好き」を出す'), el('div', { className: 'preview' }, pic(s)), el('form', { className: 'fields', onsubmit: async e => {
    e.preventDefault();
    err.hidden = true;
    const v = x => x.value.trim();
    if (!v(why)) return fail('心が動いた理由を書いてください。');
    send.disabled = true;
    try {
      const item = { name: v(name) || sort(s) || '名前のないもの', why: v(why), memory: v(memory), place: v(place), photo: s.photo, kind: 'lamp' };
      const id = await store.exchange(item);
      if (id) known.add(id);
      drafts.drop(s.id);
      galaxy.launch({ ...s, ...item, draft: false });
      sheet.close();
      setTimeout(() => { // 漂っていくのを見届けてから
        if (here()[0] !== 'dasu' || sheet.open) { if (id) toast('「好き」がひとつ返ってきました。見る', '#todoku=' + id); return; }
        if (id) { under = ''; go('todoku=' + id); } // 後ろで自分の空間に戻り、閉じると、届いたものが窓からやって来る
        else { go(''); toast(store.shared ? '出しました。相手が「好き」を出すと、返ってきます。' : '見本は、すべて届きました。'); }
      }, 2600);
    } catch (e2) {
      send.disabled = false;
      fail(store.shared ? e2.message : '保存できませんでした。ブラウザの空き容量が足りない可能性があります。');
    }
  } },
    left > 0 ? el('p', { className: 'muted' }, `はじめに、選び抜いた「好き」を${FIRST}つ出してください。あと${left}つです。`) : null,
    el('label', { htmlFor: 'why' }, '心が動いた理由'), why,
    el('label', { htmlFor: 'name' }, 'それは何ですか（書かなくても出せます）'), name,
    el('details', {}, el('summary', {}, 'もう少し書く（任意）'),
      el('label', { htmlFor: 'memory' }, 'どこで出会いましたか'), memory,
      el('label', { htmlFor: 'place' }, 'どんな空間に置きたいですか'), place),
    err, send));
  if (matchMedia('(hover: hover)').matches) why.focus(); // スマホでは、いきなりキーボードを出さない
}
// 見本を1つだけ切り出す
async function cut(s) {
  const img = imageOf(s);
  await img.decode();
  const { count, col, row } = sheetOf(s.sheet), side = img.naturalWidth / count, n = Math.min(side, 700), c = el('canvas', { width: n, height: n }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.imageSmoothingQuality = 'high'; g.drawImage(img, col * side, row * side, side, side, 0, 0, n, n);
  return small(c);
}

// ---- 写真と言葉 ----
function detail(s, arrived, spaces = []) {
  const part = (t, v) => v ? el('div', { className: 'part' }, el('small', {}, t), el('p', {}, v)) : null;
  const far = under === 'ginga'; // 銀河空間では、人の名前を出さない
  openSheet(eyebrow(far ? 'GALAXY' : 'DRIFT', arrived ? '返ってきた「好き」' : far ? sort(s) || '「好き」' : [sort(s), who(s)].filter(Boolean).join('　·　')), el('div', { className: 'preview' }, pic(s)),
    arrived ? el('p', {}, store.shared ? `${s.from}の「好き」が返ってきました。` : '「好き」の見本が返ってきました。') : null,
    el('h2', {}, s.name), el('p', { className: 'quote' }, s.why), far ? null : el('p', {}, '—　' + who(s)),
    part('出会った場所', s.memory), part('置きたい空間', s.place),
    s.heard?.length ? el('p', { className: 'thanks' }, `${s.heard.join('、')}から、ありがとうが届きました`) : null,
    ...spaces.map(v => el('p', {}, el('a', { className: 'link', href: '#kukan=' + v.id }, `空間「${v.title}」に使われています　→`))),
    s.got && !s.sample && !s.only ? el('div', { className: 'pair' },
      toggle(s.hibiita, ['ありがとう', 'ありがとう　✓'], on => store.hibiita(s.id, on)),
      kept.has(s.id) ? el('button', { type: 'button', className: 'cta', onclick: () => { kept.set(s.id, false); if (under === '') flight = 'window'; sheet.close(); toast('自分の空間から外しました。漂流空間とマイページで見られます。'); } }, '自分の空間から外す')
        : el('button', { type: 'button', className: 'cta', onclick: () => { kept.set(s.id, true); flight = under === '' ? 'stay' : 'window'; sheet.close(); toast('自分の空間に加えました。'); } }, '自分の空間に加える')) : null,
    arrived && !kept.has(s.id) ? el('p', { className: 'muted' }, '加えなくても、漂流空間とマイページでいつでも見られます。') : null,
    !arrived && onMap() && under === '' && !s.sample && !s.only && (!s.got || kept.has(s.id)) ? [ranks(s), hangs(s)] : null,
    !s.got && !s.sample ? el('button', { className: 'link quiet', type: 'button', onclick: async e => {
      if (!twice(e, `「${s.name}」を取り下げますか？ 元に戻せません。`)) return;
      try { await store.remove(s.id); sheet.close(); } catch (e) { toast(e.message); }
    } }, '取り下げる') : null,
    !arrived && onMap() && (under === '' || under === 'hyoryu') ? el('p', { className: 'links' },
      el('button', { type: 'button', className: 'link', onclick: () => { const n = galaxy.nextOf(s); if (n) look(n); else toast('つながる「好き」は、まだありません。'); } }, 'つながる「好き」へ　→'),
      el('button', { type: 'button', className: 'link', onclick: () => overlap(s) }, '重なる空間')) : null,
    s.sample ? el('p', { className: 'muted' }, '見本の写真と言葉です。実在の人の「好き」ではありません。') : null);
}
async function one(id, arrived) {
  const { mine, got, spaces } = await store.all();
  const s = [...got, ...mine].find(x => x.id === id);
  if (!s) { go(under); return; }
  detail(s, arrived, spaces.filter(v => v.items.some(x => x.id === id)));
}

// ---- 空間 ----
const wish = v => v.voters.length ? el('p', { className: 'thanks' }, `${v.voters.join('、')}が、泊まってみたい`) : null;
function spaceSheet(v, title = '', ...more) {
  const big = el('div', { className: 'preview' }, pic(v.items[0])), word = el('div', { className: 'part' });
  const read = s => { big.replaceChildren(pic(s)); word.replaceChildren(el('small', {}, `${s.name}　—　${who(s)}`), el('p', {}, s.why)); };
  read(v.items[0]);
  openSheet(eyebrow(title ? 'STAY' : 'GALAXY', title || '銀河空間'), el('h2', {}, v.title), el('p', { className: 'muted' }, v.sample ? '見本' : v.own ? 'あなたの空間' : v.by + 'の空間'),
    big, el('div', { className: 'samples' }, ...v.items.map(s => el('button', { type: 'button', 'aria-label': `「${s.name}」を見る`, onclick: e => { const b = e.currentTarget.getBoundingClientRect(); read(s); growFrom(big.firstChild, { x: b.left + b.width / 2, y: b.top + b.height / 2, size: b.width }, 560); } }, pic(s)))), word,
    el('p', { className: 'quote' }, v.story), wish(v),
    v.sample ? el('button', { type: 'button', className: 'cta', onclick: () => go('tsukuru') }, '自分の空間をつくる')
      : v.own ? el('button', { className: 'link quiet', type: 'button', onclick: async e => {
        if (!twice(e, `空間「${v.title}」を取り下げますか？ 元に戻せません。`)) return;
        try { await store.unmake(v.id); sheet.close(); } catch (e) { toast(e.message); }
      } }, '取り下げる')
        : toggle(v.voted, ['泊まってみたい', '泊まってみたい　✓'], on => store.vote(v.id, on)), ...more);
}
async function space(id) {
  const v = (await store.all()).spaces.find(x => x.id === id);
  if (!v) { go(under); return; }
  spaceSheet(v);
}
async function curate() {
  const { mine, got } = await store.all(), all = [...got, ...mine], picked = [];
  if (all.length < 2) {
    openSheet(eyebrow('CURATION', '空間をつくる'), el('h2', {}, '「好き」を2つ集めると、つくれます'),
      el('p', {}, '自分が出したものと、返ってきたものを組み合わせて、ひとつの空間の案にします。'), el('a', { className: 'cta', href: '#dasu' }, '「好き」を出す　→'));
    return;
  }
  const count = el('small', { role: 'status' }), err = el('p', { className: 'err', role: 'alert', hidden: true });
  const title = el('input', { type: 'text', id: 'title', maxLength: 40, required: true, placeholder: '空間に名前をつける' });
  const story = el('textarea', { id: 'story', maxLength: 400, required: true, rows: 3, placeholder: '組み合わせた理由や、泊まる人の過ごし方' });
  const send = el('button', { className: 'cta' }, '空間を公開する');
  const boxes = all.map(s => el('button', { type: 'button', 'aria-label': s.name, onclick: () => {
    const i = picked.indexOf(s);
    if (i >= 0) picked.splice(i, 1); else picked.push(s);
    paint();
  } }, pic(s), el('span', {}, s.name)));
  function paint() {
    count.textContent = `2枚から6枚まで。最初に選んだ写真が、大きく出ます（いま${picked.length}枚）。`;
    boxes.forEach((b, i) => { const on = picked.includes(all[i]); b.setAttribute('aria-pressed', String(on)); b.disabled = !on && picked.length >= 6; });
  }
  paint();
  openSheet(eyebrow('CURATION', '空間をつくる'), el('form', { className: 'fields', onsubmit: async e => {
    e.preventDefault();
    const fail = t => { err.textContent = t; err.hidden = false; send.disabled = false; };
    err.hidden = true;
    if (picked.length < 2) return fail('写真を2枚以上選んでください。');
    if (!title.value.trim() || !story.value.trim()) return fail('名前と、過ごし方を書いてください。');
    send.disabled = true;
    try {
      const id = await store.make({ title: title.value.trim(), story: story.value.trim(), items: picked.map(s => s.id) });
      known.add(id); under = 'ginga'; await scene('ginga'); go('kukan=' + id);
    } catch (e2) { fail(e2.message); }
  } }, el('h2', {}, '写真を選ぶ'), count, el('div', { className: 'choose' }, ...boxes),
    el('label', { htmlFor: 'title' }, '空間の名前'), title,
    el('label', { htmlFor: 'story' }, 'ここで、どんな時間が生まれますか'), story, err, send));
}

// ---- マイページ ----
const page = (eye, title, ...kids) => { app.className = 'page'; app.replaceChildren(el('p', { className: 'eyebrow' }, eye), el('h1', {}, title), ...kids.filter(Boolean)); };
async function mypage() {
  const { mine, got, spaces, me, invite, admin } = await store.all(), own = spaces.filter(v => v.own), thanked = got.filter(g => g.hibiita);
  const card = (href, s, name, sub) => el('a', { href }, pic(s), el('b', {}, name), sub ? el('small', {}, sub) : null);
  const section = (title, list, empty) => [el('h2', {}, title), list.length ? el('div', { className: 'cards' }, ...list) : el('p', { className: 'muted' }, empty)];
  page('MY PAGE', 'マイページ', el('p', {}, 'mover　／　' + (me || 'ゲスト')),
    el('h2', {}, '出した「好き」'),
    ...mine.map(m => {
      const g = got.find(x => x.with === m.id);
      return el('a', { className: 'history', href: '#suki=' + m.id }, pic(m), el('span', {}, el('b', {}, m.name), el('small', {}, g ? `「${g.name}」（${g.from || '見本'}）が返ってきました` : '返ってくるのを待っています')), el('span', {}, '→'));
    }),
    mine.length ? null : el('p', { className: 'muted' }, 'まだありません。1つ出すと、1つ返ってきます。'),
    el('p', { className: 'links' }, el('a', { className: 'link', href: '#dasu' }, '「好き」を出す'), el('a', { className: 'link', href: '#koukan' }, '交換の地図を見る')),
    ...section('返ってきた「好き」', got.map(g => card('#suki=' + g.id, g, g.name, g.from)), 'まだありません。'),
    ...section('つくった空間', own.map(v => card('#kukan=' + v.id, v.items[0], v.title, '')), 'まだありません。銀河空間の「＋ 空間をつくる」から始められます。'),
    ...section('贈ったありがとう', thanked.map(g => card('#suki=' + g.id, g, g.name, g.from)), 'まだありません。'),
    el('section', { className: 'account' }, admin ? el('a', { className: 'history', href: '#unei' }, el('span', {}, el('b', {}, '運営'), el('small', {}, '利用の様子と、参加している人')), el('span', {}, '→')) : null,
      invite ? inviteBox(invite) : null,
      store.shared ? el('button', { type: 'button', className: 'history', onclick: () => passSheet(me) }, el('span', {}, el('b', {}, '別の端末でも使う'), el('small', {}, 'スマホとPCの両方で使うときや、機種を替えるときに')), el('span', {}, '→')) : null,
      store.shared ? el('p', { className: 'muted' }, `${me}として入っています。ブラウザの履歴やデータを消すと入れなくなるので、上の「別の端末でも使う」のリンクを残しておくと安心です。`) : el('p', { className: 'muted' }, '試作版です。ほかの人とはまだつながっていません。返ってくる「好き」は見本で、入力した内容はこのブラウザの中だけに保存されます。'),
      store.shared ? el('button', { type: 'button', className: 'link quiet', onclick: async e => {
        if (!twice(e, '退会しますか？ 呼び名、出した「好き」、届いた「好き」、つくった空間がすべて消え、元に戻せません。')) return;
        try { await store.leave(); known.clear(); drafts.clear(); kept.clear(); go(''); toast('退会しました。データを消しました。'); } catch (e) { toast(e.message); }
      } }, '退会して、データを消す') : null));
}

// ---- 運営ページ：利用の様子を見る ----
const when = t => new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const DID = { join: () => 'が入りました', give: () => 'が「好き」を出しました', make: t => `が空間「${t}」を公開しました`, vote: t => `が「${t}」に、泊まってみたいと付けました` };
async function office() {
  const { invite, admin } = await store.all();
  if (!admin) { go('mypage'); return; }
  const { members, events } = await store.report();
  page('OFFICE', '運営', el('p', {}, '利用の様子です。このページに、「好き」の中身は出ません。'),
    el('div', { className: 'office' },
      el('section', {}, el('h2', {}, `参加している人（${members.length}人）`),
        el('ul', { className: 'lines' }, ...members.map(m => el('li', {},
          el('b', {}, m.name + (m.admin ? '（運営）' : '')),
          el('small', {}, `最後に使った日時　${when(m.seen)}`), el('small', {}, `出した「好き」 ${m.gave}　つくった空間 ${m.spaces}`),
          m.self ? null : el('button', { type: 'button', className: 'line-btn', onclick: async e => {
            if (!twice(e, m.admin ? `${m.name}を運営からはずしますか？` : `${m.name}を運営にしますか？ このページと招待リンクが見えるようになります。`)) return;
            try { await store.appoint(m.name, !m.admin); } catch (e) { toast(e.message); }
            await safeRoute();
          } }, m.admin ? '運営からはずす' : '運営にする'),
          m.admin ? null : el('button', { type: 'button', className: 'link quiet out', onclick: async e => {
            if (!twice(e, `${m.name}を退会させますか？ この人の「好き」と空間がすべて消え、元に戻せません。`)) return;
            try { await store.expel(m.name); } catch (e) { toast(e.message); }
            await safeRoute();
          } }, '退会させる')))),
        invite ? inviteBox(invite) : null,
        invite ? el('button', { type: 'button', className: 'line-btn', onclick: async e => {
          if (!twice(e, invite.open ? '招待した人だけが入れるようにしますか？ すでに入っている人は、そのまま使えます。' : '誰でも入れるようにしますか？')) return;
          try { await store.door(!invite.open); } catch (e) { toast(e.message); }
          await safeRoute();
        } }, invite.open ? '招待した人だけにする' : '誰でも入れるようにする') : null),
      el('section', {}, el('h2', {}, '最近の動き'),
        el('ul', { className: 'lines' }, ...events.map(e => el('li', {}, el('span', {}, e.name + DID[e.what](e.title)), el('small', {}, when(e.at))))))));
}

// ---- ページの切り替え（アドレスの # のうしろで決まる） ----
const PAGES = { '': () => scene('home'), hyoryu: () => scene('hyoryu'), ginga: () => scene('ginga'), taizai: () => scene('taizai'), dasu: () => scene('dasu'), koukan: exchangeMap, mypage, kiroku: mypage, unei: office };
const DIALOGS = { tsukuru: curate, kukan: space, suki: id => one(id), todoku: id => one(id, true) };
const TAB = { koukan: 'hyoryu', kiroku: 'mypage', unei: 'mypage' }; // メニューのどこを光らせるか
const here = () => location.hash.slice(1).split('=');
const go = hash => { if (location.hash.slice(1) === hash) safeRoute(); else location.hash = hash; };
let under = null; // 近づいて見ている間、後ろにあるページ
async function route() {
  if (store.shared && here()[0] === 'tsuzuki') {
    coming = here()[1] || '';
    history.replaceState(null, '', location.pathname); // 鍵をアドレス欄と履歴に残さない
  }
  if (coming !== null) return resume(coming);
  const [k, v] = here(), out = !!store.shared && !store.joined();
  document.body.classList.toggle('outside', out);
  if (out) { sheet.close(); under = null; document.body.classList.remove('haze'); return join(k === 'join' ? v : ''); }
  await store.all();
  if (DIALOGS[k]) {
    if (under === null || k === 'todoku') { under ??= ''; await PAGES[under](); }
    light(under);
    return DIALOGS[k](v);
  }
  if (sheet.open) sheet.close();
  under = PAGES[k] ? k : '';
  light(under);
  await PAGES[under]();
}
function light(k) {
  document.body.classList.toggle('haze', ['hyoryu', 'ginga', 'dasu'].includes(k)); // 漂流空間と銀河空間では、まわりも同じもやの色にする
  document.querySelectorAll('nav a').forEach(a => {
    if (a.getAttribute('href') === '#' + (TAB[k] ?? k)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

// ---- ここから、みんなで使うとき ----
const known = new Set(); // もう知らせた「好き」
const tip = el('a', { className: 'toast', role: 'status', popover: 'manual' });
document.body.append(tip);
let tipTimer;
const hideTip = () => { if (tip.matches(':popover-open')) tip.hidePopover(); };
function toast(text, href) {
  clearTimeout(tipTimer);
  tip.textContent = text;
  if (href) tip.setAttribute('href', href); else tip.removeAttribute('href');
  hideTip(); tip.showPopover(); // 窓を開いていても、いちばん手前に出す
  tipTimer = setTimeout(hideTip, href ? 15000 : 6000);
}
tip.addEventListener('click', hideTip);

// ---- 別の端末でも使う ----
let coming = null; // 続きから使うリンクで来たときの鍵
async function resume(key) {
  if (sheet.open) sheet.close();
  under = null;
  document.body.classList.add('outside');
  const leave = () => { coming = null; go(''); };
  let name;
  try { name = await store.peek(key); }
  catch (e) {
    page('WELCOME', '続きから使えませんでした', el('p', {}, e.message.includes('入り直して') ? 'リンクが途中で切れているか、その人はもう退会しています。リンクを全部コピーして、もう一度開いてください。' : e.message),
      el('div', { className: 'door' }, el('button', { type: 'button', className: 'cta', onclick: leave }, '最初の画面へ')));
    return;
  }
  if (coming !== key) return;
  if (store.joined() && store.same(key)) { leave(); toast(`${name}として、もう入っています。`); return; }
  const now = store.joined() ? (await store.all()).me : '';
  page('WELCOME', `${name}として、続きから使いますか？`,
    el('p', {}, 'このブラウザでも、同じ「好き」や空間が使えるようになります。自分のリンクでないときは、使わないでください。'),
    now ? el('p', { className: 'err' }, `このブラウザは、いま「${now}」として入っています。切り替えると、「${now}」に戻るには「${now}」の引き継ぎリンクが必要です。`) : null,
    el('div', { className: 'door' },
      el('button', { type: 'button', className: 'cta', onclick: async () => {
        store.adopt(key); known.clear(); kept.clear(); coming = null;
        await begin().catch(() => {});
        go(''); toast(`${name}として入りました。`);
      } }, `${name}として使う`),
      el('button', { type: 'button', className: 'link quiet', onclick: leave }, 'やめる')));
}
function passSheet(me) {
  const link = store.pass(), shown = el('p', { className: 'secret', hidden: true }, link);
  openSheet(eyebrow('MY PAGE', '別の端末でも使う'), el('h2', {}, `${me}専用のリンク`),
    el('p', {}, '別の端末やブラウザでこのリンクを開くと、同じ人として続きから使えます。自分のLINEやメモに残しておくと、スマホを替えたときにも使えます。'),
    el('p', { className: 'err' }, 'ほかの人には送らないでください。リンクを持っている人は、あなたとして入れてしまいます。'),
    el('button', { type: 'button', className: 'cta', onclick: async () => {
      try { await navigator.clipboard.writeText(link); toast('コピーしました。自分だけが見られる場所に残してください。'); }
      catch { shown.hidden = false; toast('コピーできませんでした。下に出たリンクを長押しして選んでください。'); }
    } }, 'リンクをコピー'), shown);
}

function join(key) {
  const name = el('input', { type: 'text', id: 'who', maxLength: 20, required: true, autocomplete: 'nickname' });
  const word = el('input', { type: 'text', id: 'word', maxLength: 20, value: key || '', autocapitalize: 'off', autocomplete: 'off', spellcheck: false });
  const err = el('p', { className: 'err', role: 'alert', hidden: true });
  const ask = el('div', { className: 'ask', hidden: true }, el('label', { htmlFor: 'word' }, '合言葉'), word); // 「招待だけ」のときに出す
  const again = el('details', {}, el('summary', {}, '前に入ったことがある人'),
    el('p', { className: 'muted' }, '前に入った端末とブラウザで開くと、そのまま続きが出ます。ここでも使うには、前の端末のマイページで「別の端末でも使う」を押し、出てきたリンクをこのブラウザで開いてください。'));
  const send = el('button', { className: 'cta' }, '入る');
  const door = el('div', { className: 'page' }), show = (eye, title, ...kids) => door.replaceChildren(el('p', { className: 'eyebrow' }, eye), el('h1', {}, title), ...kids);
  show('WELCOME', '「好き」を、交換しにいく。', el('p', { className: 'lead' }, '心が動いたものを部屋に置いて、ひとつ出すと、誰かの「好き」がひとつ返ってきます。'), el('form', { className: 'fields door', onsubmit: async e => {
    e.preventDefault(); err.hidden = true; send.disabled = true;
    try { await store.join(name.value.trim(), word.value.trim()); await begin(); go(''); }
    catch (e2) { err.textContent = e2.message; if (e2.message.includes('もう使われて')) { err.textContent += '前に自分で入った名前なら、下の「前に入ったことがある人」を見てください。'; again.open = true; } err.hidden = false; send.disabled = false; if (e2.message.includes('合言葉')) ask.hidden = false; }
  } },
    el('label', { htmlFor: 'who' }, 'あなたの呼び名'), el('small', {}, '出した「好き」に添えて、相手に見えます。'), name,
    ask,
    el('p', { className: 'muted' }, `YOINN は試作中です。呼び名、書いた内容、写真は、ネット上の保存先（Supabase）に保存され、交換した相手と、空間の案を見る人に見えます。住所や連絡先など、知られて困ることは書かないでください。運営の人には、使った日時、出した数、つくった空間、「泊まってみたい」を付けた記録も見えます。保存先の管理者は、書いた内容と写真も見ることができます。ほかの人が嫌な思いをする内容は、運営が消すことがあります。退会すると、すべて消えます。`),
    err, send, again));
  ready(); app.className = 'gate'; app.replaceChildren(el('div', { className: 'show' }, galaxy.box), door);
  if (!trial) { trial = 1; galaxy.show(STARTERS[0]); }
  galaxy.go('home', { intro: trial, gate: true, home: STARTERS[trial - 1].items, wild: [], groups: [], spaces: [], unmet: 0, chosen: 0 });
}
async function begin() {
  const d = await store.all();
  kept.start(d.got);
  [...d.got, ...d.spaces].forEach(x => known.add(x.id));
}
let lost = false;
async function watch() {
  if (store.joined() && !document.hidden) {
    try {
      const changed = await store.refresh();
      if (lost) { lost = false; toast('つながりました。'); }
      if (changed) {
        const d = await store.all();
        const fresh = d.got.filter(g => !known.has(g.id)), built = d.spaces.filter(s => !known.has(s.id));
        [...fresh, ...built].forEach(x => known.add(x.id));
        if (fresh.length) toast(`${fresh[0].from}の「好き」が返ってきました。見る`, '#todoku=' + fresh[0].id);
        else if (built.length) toast(`${built[0].by}が空間「${built[0].title}」を公開しました。見る`, '#kukan=' + built[0].id);
        if (!sheet.open) await route(); // 書いている途中や読んでいる途中の画面は、描き直さない
      }
    } catch (e) {
      if (!store.joined()) safeRoute();
      else if (!lost) { lost = true; toast(e.message); }
    }
  }
  setTimeout(watch, 5000);
}

async function safeRoute() {
  try { await route(); }
  catch (e) {
    if (store.shared && !store.joined()) { document.body.classList.add('outside'); return join(''); }
    document.body.classList.remove('haze');
    page('YOINN', 'つながりません', el('p', {}, e.message), el('button', { className: 'cta', onclick: () => location.reload() }, 'もう一度'));
  }
}
async function start() {
  if (ONLINE.url && ONLINE.key) store = onlineStore();
  if (store.shared && store.joined()) await begin().catch(e => { if (store.joined()) toast(e.message); });
  addEventListener('hashchange', async e => {
    const dialog = DIALOGS[here()[0]] || DIALOGS[new URL(e.oldURL).hash.slice(1).split('=')[0]];
    await safeRoute();
    if (!dialog) { scrollTo(0, 0); app.focus({ preventScroll: true }); }
  });
  await safeRoute();
  if (store.shared) watch();
}
start();
