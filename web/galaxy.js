'use strict';
// 自分の空間（HOME）、漂流空間、銀河空間、滞在空間を描く。どれも同じひとつの世界で、見る場所と角度が違うだけ。
const SERIF = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP",serif';
const MOODS = ['静けさ', '不完全な美', '懐かしさ', '余白', '遊び心', '時間の痕跡', '素材の温かさ', '偶然性', '儚さ'];
const HAZE = '#e9edee'; // 漂流空間と銀河空間の、明るいもやの色（style.css の .haze と同じ）
const TINT = ['84,92,96', '98,105,108', '112,118,119']; // 粒の濃さの、わずかな違い。分類の意味はない
const HINTS = [/静|落ち着|穏やか|安ら|ほっと|呼吸|癒/, /傷|欠け|歪|いびつ|不完全|しわ/, /懐か|昔|子供|子ども|記憶|思い出|故郷/, /余白|広|抜け|空っぽ|境目|空間/, /楽|笑|踊|遊|面白|わくわく/, /時間|年月|跡|古|歴史|経年/, /温|ぬく|暖|木|肌|手触り|柔らか/, /偶然|出会|ふと|たまたま|驚|こぼれ/, /儚|消え|一瞬|移ろ|夕|瞬間|光/];
const ENOUGH = 12; // 本物の「好き」がこの数になったら、見本の写真は出さない
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = x => x * x * (3 - 2 * x);
const random = seed => () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);

// 書かれた理由の言葉から、感性を読みとる。近いものは、漂流空間でも近くに置く（画面には出さない）
function moodsOf(s) {
  if (s.moods) return s.moods;
  const hit = HINTS.flatMap((r, i) => r.test(s.why + s.name) ? [i] : []);
  return hit.length ? hit.slice(0, 2) : [3, 0];
}
const related = (a, b) => a.id !== b.id && moodsOf(a).some(g => moodsOf(b).includes(g));

// 写真。見本は1枚にまとめた画像から切り出す。
const images = new Map();
function sheetOf(n) {
  if (n >= 34) return { file: 'img/products.jpg', count: 4, col: (n - 34) % 4, row: Math.floor((n - 34) / 4) };
  const b = n >= 9, count = b ? 5 : 3, k = b ? n - 9 : n;
  return { file: b ? 'img/photos-b.jpg' : 'img/photos-a.jpg', count, col: k % count, row: Math.floor(k / count) };
}
function imageOf(s, done) {
  const src = s.photo || (s.sheet === undefined ? '' : sheetOf(s.sheet).file);
  if (!src) return null;
  const key = s.photo ? s.id : src;
  let img = images.get(key);
  if (!img) { img = new Image(); img.src = src; images.set(key, img); }
  if (!img.complete && done && !img.waiting) { img.waiting = true; img.addEventListener('load', done, { once: true }); }
  return img;
}
function drawPhoto(ctx, s, x, y, size, done) {
  if (isCut(s)) { drawCut(ctx, s, x, y, size, done); return; }
  const img = imageOf(s, done);
  if (img && img.naturalWidth) {
    const { count, col, row } = s.photo ? { count: 1, col: 0, row: 0 } : sheetOf(s.sheet);
    const a = img.naturalWidth / count, b = img.naturalHeight / count, side = Math.min(a, b) * (s.photo ? 1 : .958);
    ctx.drawImage(img, (col + .5) * a - side / 2, (row + .5) * b - side / 2, side, side, x - size / 2, y - size / 2, size, size);
    return;
  }
  ctx.fillStyle = '#f1f0eb';
  ctx.fillRect(x - size / 2, y - size / 2, size, size);
  if (img) return; // 読み込み中
  ctx.save();
  ctx.translate(x - size * .24, y - size * .24); ctx.scale(size * .01, size * .01);
  ctx.strokeStyle = '#8b8473'; ctx.lineWidth = 1.2; ctx.stroke(new Path2D(LINES[s.kind] || LINES.lamp));
  ctx.restore();
}

// 自分の空間（home）と漂流空間（drift）は、同じ場所に重なる、ふたつの世界（パラレルワールド）。
// いつも「窓」からもう一方が見えている。部屋の奥へ加速して、ワープを抜けると漂流空間に着く。帰りは逆にたどる。
// 銀河空間は、ふたつの世界を横から見たもの。turn が 0 なら正面（HOME と漂流空間）、1 なら横（銀河空間）。
// 長さの単位は、画面の短いほうの辺（拡大率1のとき）。
// 自分の空間の形。w, h は部屋の幅と高さ。blocks は白い台：u は左右（-1〜1）、t は奥行き（0が手前、1が奥）、w と d はその半分の幅と奥行き、h は高さ
const roomOf = () => ({ w: 1, h: 1, blocks: [
  { id: 'a', u: -.5, t: .98, w: .36, d: .2, h: .78 }, { id: 'b', u: .52, t: 1.02, w: .3, d: .16, h: 1.05 }, { id: 'c', u: .4, t: .6, w: .24, d: .14, h: .42 },
  { id: 'd', u: -.46, t: .5, w: .2, d: .13, h: .26 }, { id: 'e', u: .02, t: .86, w: .13, d: .1, h: .5 }] });
const map = { nodes: [], cam: { x: 0, y: 0, z: 1 }, turn: 0, seen: new Set(), home: { kind: 'fav', place: {}, spot: {}, room: roomOf() }, tab: 'all', page: 0, built: false }; // home.kind：並べ方 / tab：見ている種類 / page：棚の何ページ目か
const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* 覚えられなくても使える */ } };
try {
  const h = JSON.parse(localStorage.getItem('yoinn.home.v1'));
  if (h && h.place) map.home = { ...h, spot: h.spot || {}, room: h.room && Array.isArray(h.room.blocks) ? h.room : roomOf(), kind: ['type', 'from', 'time'].includes(h.kind) ? h.kind : 'fav' }; // fav：お気に入りの順（order）
} catch { /* 上と同じ */ }
const saveHome = () => keep('yoinn.home.v1', JSON.stringify(map.home));

// 中心のまわりに、ひまわりの種のように並べる
const seatOf = (j, turn) => [Math.cos(j * 2.39996 + turn) * .088 * Math.sqrt(j + 2), Math.sin(j * 2.39996 + turn) * .088 * Math.sqrt(j + 2)];
// ほかの「好き」といちばん多くつながるもの。集まりのまんなかに置く
function coreOf(items) {
  const ties = s => items.filter(o => related(s, o)).length;
  return items.reduce((a, b) => a && ties(a) >= ties(b) ? a : b, null);
}
const byMood = (a, b) => moodsOf(a)[0] - moodsOf(b)[0];
// 滞在空間の置き場所と、写真の並べ方（[横, 縦, 大きさ]。6枚まで）
const STAY = { x: 0, y: -3.4, z: 1.6 };
const ROOM = [[0, -.07, 1.14], [-.7, -.6, .34], [.69, -.43, .28], [-.74, .16, .28], [.74, .14, .34], [.1, -.8, .24]];

// on には、選ばれたときにすることを渡す（app.js）
function createGalaxy(on) {
  const btn = (text, onclick, label) => el('button', { type: 'button', onclick, ...(label ? { 'aria-label': label } : {}) }, text);
  const c = el('canvas', { tabIndex: 0, role: 'img', 'aria-label': '自分の空間と、そのまわりの漂流空間。矢印キーで移動、プラスとマイナスで拡大と縮小、Enterで近くの「好き」へ。あなたに関わる「好き」は、マイページでも読めます。' });
  const place = el('div', { className: 'place' }), hint = el('div', { className: 'key' }), out = el('output');
  const left = el('button', { type: 'button', className: 'chip left', hidden: true }), right = el('button', { type: 'button', className: 'chip right', hidden: true });
  const dock = el('div', { className: 'pathbar' }), shelf = el('div', { className: 'shelf', hidden: true }); // shelf：自分の空間の見出しと、種類の切り替え
  let tools;
  const box = el('section', { className: 'space' }, c, shelf, place, left, right, hint, dock,
    tools = el('div', { className: 'tools' }, btn('−', () => scale(.56, W / 2, mid(), 0, 0, true), '縮小'), out,
      btn('＋', () => scale(1.8, W / 2, mid(), 0, 0, true), '拡大'), btn('全体', () => overview())));
  const ctx = c.getContext('2d'), cam = map.cam, motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let mode = '', back = 'home', data = { home: [], wild: [], groups: [], spaces: [], unmet: 0, chosen: 0 };
  let groups = [], room = { a: .45, b: .3, top: .3 }, pages = 1, kinds = [], look = { x: 0, y: 0, tx: 0, ty: 0 }, wide = 1, dusk = false, spot = 0, targets = [], arrival = 0, editing = false, sorting = false, held = null;
  let world = 'home', view = {}, pass = null, grow = 0; // いまいる世界、描くときの視点、通り抜けている途中、窓の開きぐあい
  // 「好き」を出す場面：90度まわって、部屋の断面と漂流空間が左右に並ぶ。swing は回りぐあい
  let enter = null, swing = 0, pick = null, carry = null, gone = null;
  let W = 0, H = 0, mobile = false, raf = 0, tween = null, velocity = [0, 0], last = 0, clock = 0, timer, visible = [], chrome = '';
  const drag = new Map();
  const request = () => { if (!raf && box.isConnected) raf = requestAnimationFrame(draw); };

  // ---- 座標 ----
  const vw = () => W * .93, vh = () => H - (mobile ? 130 : 102), mid = () => H / 2 - (mobile ? 24 : 8) - (world === 'home' && mode !== 'taizai' ? H * .165 * (1 - side) * (1 - ease(swing)) : 0), unit = () => Math.min(vw(), vh());
  let cos = 1, sin = 0, side = 0, bend = 0; // いまの角度
  function aim() { const a = map.turn * Math.PI / 2; cos = Math.cos(a); sin = Math.sin(a); side = sin * sin; bend = Math.sin(a * 2); }
  // (ax, ay) は正面から、(bx, by) は横から見た位置。回している途中は、奥行きで大きさが変わる
  function screen(ax, ay, bx = 0, by = 0, deep = 0) {
    let near = 1 + deep * (1 - side);
    if (view.go) { const far = 1 / near - view.go; if (far < .04) return [-9999, -9999, 0]; near = 1 / far; } // 奥へ進んだぶん近づく。通りすぎたものは後ろへ消える
    const k = view.k * (1 + bend * .28 * clamp(bx * cos - ax * sin, -1.6, 1.6)) * near;
    return [view.cx + (ax * cos + bx * sin - view.x) * k, view.cy + (ay * (1 - side) + by * side - view.y) * k, k];
  }
  function fly(x, y, z, time = 900, turn = mode === 'ginga' ? 1 : 0) {
    velocity = [0, 0];
    tween = { from: { ...cam, turn: map.turn }, to: { x, y, z: clamp(z, .12, 12), turn }, time: performance.now(), duration: motion ? time : 1 };
    request();
  }
  // 奥の壁が、画面の高さの半分あまりに見える大きさ
  const homeZoom = () => .56 * vh() / (2 * room.b * unit());
  // 自分の空間では、マウスの向きと時間で、少しだけ視点が動く（奥行きがわかるように）
  const gaze = i => world === 'home' && !editing && !held && motion ? (1 - side) * room.b * (i ? look.y * .1 + Math.cos(clock * .9) * .02 : look.x * .16 + Math.sin(clock * 1.1) * .05) : 0;
  const main = () => ({ x: cam.x + gaze(0), y: cam.y + gaze(1), k: unit() * cam.z, cx: W / 2, cy: mid() });
  const edge = i => i ? 1.04 / wide : 1.04 * wide; // 漂流空間の広がり
  const wholeSea = () => Math.min(vw() / (edge(0) + .12), (vh() - (mobile ? 90 : 20)) / (edge(1) + .06)) / 2 / unit(); // 漂流空間の全体が見える拡大率
  // 窓：もう一方の世界の全体が、小さく見えている
  const pane = () => mobile ? mode === 'hyoryu' ? { x: W - 58, y: H - 212, r: 44 } : { x: W - (W < 520 ? 44 : 60), y: W < 520 ? 146 : 154, r: W < 520 ? 30 : 38 } : mode === 'home' ? W < 1100 ? { x: W - 92, y: H * .32, r: 60 } : { x: W - 122, y: H * .34, r: 84 } : { x: W - 122, y: H * .5, r: 84 };
  const other = () => world === 'home' ? 'drift' : 'home';
  const peek = w => { const o = pane(); return { x: 0, y: 0, k: o.r / (w === 'home' ? room.b * 2.9 : Math.max(edge(0), edge(1)) * .9), cx: o.x, cy: o.y, small: true }; };
  const open = () => !pass && !swing && !editing && map.turn < .01 && (mode === 'home' || mode === 'hyoryu');
  const onPane = (x, y) => open() && Math.hypot(x - pane().x, y - pane().y) < pane().r + 6;
  function overview() {
    if (mode === 'ginga') { wholeGalaxy(); return; }
    if (mode === 'taizai') { fly(STAY.x, STAY.y, STAY.z); return; }
    if (world === 'home') { fly(0, 0, homeZoom()); return; }
    fly(0, 0, wholeSea(), 1100);
  }
  function scale(f, x = W / 2, y = mid(), dx = 0, dy = 0, smooth = false) {
    const z = clamp(cam.z * f, .12, 12), u = unit();
    const nx = cam.x + ((x - W / 2) * (1 / cam.z - 1 / z) - dx / z) / u, ny = cam.y + ((y - mid()) * (1 / cam.z - 1 / z) - dy / z) / u;
    if (smooth) fly(nx, ny, z, 440); else { tween = null; Object.assign(cam, { x: nx, y: ny, z }); request();
      // 部屋の奥へ拡大しつづけると漂流空間へ、漂流空間で引きつづけると自分の空間へ
      if (f > 1 && mode === 'home' && !editing && cam.z > homeZoom() * 2.6) on.goto('hyoryu');
      if (f < 1 && mode === 'hyoryu' && cam.z < .22) on.goto('home');
    }
  }
  // ---- 置き場所を決める ----
  // 自分の空間：プロダクトは、床と白い台の上に立つ。お気に入りほど手前に大きく見える。左右はばらばらに散らす。
  // 奥行きは、見ている所からの距離 D であらわす（奥の壁が1）。f はその逆数で、見える大きさの倍率
  const ORDER = Object.keys(KINDS);
  let geo = { near: .44, far: .87 }, spots = new Map(), spotKey = ''; // spots：ばらばらに決めた場所。自分で動かしたものは map.home.spot
  let live = [], sel = null, grab = null, past = []; // live：動いている途中の台 / sel：選んだ台 / grab：つかんでいるもの / past：ひとつ戻すための控え
  const depth = t => geo.near + (geo.far - geo.near) * t, back_ = D => (D - geo.near) / (geo.far - geo.near);
  const heightAt = (u, t) => map.home.room.blocks.reduce((h, q) => Math.abs(u - q.u) <= q.w && Math.abs(t - q.t) <= q.d ? Math.max(h, q.h) : h, 0);
  function sorted(items) {
    const { kind, order = [] } = map.home, mine = items.filter(s => !s.got), age = s => s.got ? mine.findIndex(m => m.id === s.with) - .5 : mine.indexOf(s);
    const seat = s => { const i = order.indexOf(s.id); return i < 0 ? -1 : i; }; // 新しく増えたものは、まず手前に
    const by = { type: s => ORDER.indexOf(typeOf(s)), from: s => +!!s.got, time: () => 0, fav: seat }[kind] || (() => 0);
    return [...items].sort((p, q) => by(p) - by(q) || age(p) - age(q));
  }
  function homeSeats(items) {
    const b = .3, k = .56 * vh() / (2 * b), shape = map.home.room;
    room = { a: W * (W < 520 ? .34 : .3) / k * shape.w, b, top: b * shape.h };
    const things = items.filter(isCut), photos = items.filter(s => !isCut(s)), has = ORDER.filter(t => things.some(s => typeOf(s) === t));
    kinds = [['all', 'すべて', things.length || photos.length], ...has.map(t => [t, KINDS[t], things.filter(s => typeOf(s) === t).length]), ...(photos.length && things.length ? [['photo', '写真', photos.length]] : [])];
    if (!kinds.some(t => t[0] === map.tab)) map.tab = 'all';
    const list = sorted(map.tab === 'all' ? things.length ? things : photos : map.tab === 'photo' ? photos : things.filter(s => typeOf(s) === map.tab)), n = list.length;
    const full = W < 520 ? 7 : mobile ? 10 : 16;
    pages = Math.max(1, Math.ceil(n / full)); if (map.added) { map.page = Math.max(0, Math.floor(list.findIndex(s => s.id === map.added) / full)); map.added = null; spots.clear(); } map.page = clamp(map.page, 0, pages - 1);
    const eye = H / 2 - (mobile ? 24 : 8) - H * .165, o = pane(), top = mobile ? 92 : 76, low = H - (mobile ? 84 : 96), here = list.slice(map.page * full, (map.page + 1) * full);
    geo = { near: b * k / (low - eye), far: 1 / 1.14 };
    const px = clamp(Math.sqrt(W * (low - top) * .3 / Math.max(here.length, 1)) / 1.6, 40, mobile ? 78 : 118), size = px / k;
    const key = [W, H, map.tab, map.page].join(); if (key !== spotKey) { spots.clear(); spotKey = key; }
    const own = map.tab === 'all' ? map.home.spot : {}, taken = [];
    const stand = (u, t) => { const D = depth(t), s = px / D, x = W / 2 + u * room.a * k / D, base = eye + b * (1 - heightAt(u, t)) * k / D; return { D, s, x, base, l: x - s * .38, r: x + s * .38, t: base - s * .86, b: base }; };
    const hidden = (q, t) => Math.max(0, ...shape.blocks.map(v => { const D = depth(v.t - v.d); if (v.t - v.d >= t || Math.abs(W / 2 + v.u * room.a * k / D - q.x) > v.w * room.a * k / D + q.s * .2) return 0; return clamp((q.base - eye - b * (1 - v.h) * k / D) / q.s); })); // 手前の台にかくれる割合
    const lap = (p, q) => { const w = Math.min(p.r, q.r) - Math.max(p.l, q.l), h = Math.min(p.b, q.b) - Math.max(p.t, q.t); return w > 0 && h > 0 ? w * h / Math.min((p.r - p.l) * (p.b - p.t), (q.r - q.l) * (q.b - q.t)) : 0; };
    const at = new Map();
    const set = (s, [u, t]) => { at.set(s.id, [u, t]); taken.push(stand(u, t)); };
    for (const s of here) { const p = own[s.id] || spots.get(s.id); if (p) set(s, p); }
    here.forEach((s, i) => {
      if (at.has(s.id)) return;
      const roll = random([...s.id].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0) | 0, 7 + (map.home.seed || 0) * 977)); roll(); roll();
      const want = here.length > 1 ? i / (here.length - 1) : .25;
      let best = [0, want], top_ = -1e9;
      for (let j = 0; j < 260; j++) {
        const t = clamp(want + (roll() - .5) * .5), D = depth(t), reach = Math.min(room.a * .96, (W / 2 - 6 - px / D * .42) * D / k), u = (roll() * 2 - 1) * reach / room.a, q = stand(u, t), foot = size * .26 / room.a, h = heightAt(u, t);
        const step = Math.max(Math.abs(heightAt(u - foot, t) - h), Math.abs(heightAt(u + foot, t) - h)), apart = Math.min(1, ...taken.map(p => Math.hypot(p.x - q.x, (p.base - q.base) * 1.5) / q.s));
        const v = -3 * taken.reduce((p, c) => p + lap(c, q), 0) - 4 * hidden(q, t) - (step > .02 ? .9 : 0) - 1.1 * Math.abs(t - want) - Math.max(0, top - q.t) / 30 + (h ? .22 : 0) + .5 * apart - (Math.hypot(Math.max(0, o.x - q.r), Math.max(0, q.t - o.y)) < o.r + 14 && q.t < o.y + o.r + 22 ? 2 : 0);
        if (v > top_) { top_ = v; best = [u, t]; }
      }
      spots.set(s.id, best); set(s, best);
    });
    const done = here.map(s => { const [u, t] = at.get(s.id), D = depth(t); return { s, x: u * room.a, y: b * (1 - heightAt(u, t)) - size / 2, f: 1 / D, size, want: 1, u, t, hide: hidden(stand(u, t), t) }; });
    list.forEach((s, i) => { const p = Math.floor(i / full); if (p !== map.page) done.push({ s, x: Math.sign(p - map.page) * W * .8 / k, y: 0, f: 1.5, size, want: 0 }); });
    for (const s of items) if (!list.includes(s)) done.push({ s, f: 1.2, size: size * .6, want: 0 }); // ほかの種類のもの。その場で小さくなって消える
    return done;
  }
  // 台やプロダクトを動かしている間は、部屋の中だけを置き直す。now：すべらせずに、すぐ動かす
  function settle(now) {
    const seats = new Map(homeSeats(data.home).map(h => [h.s.id, h]));
    for (const n of map.nodes) { const h = n.home && seats.get(n.s.id); if (!h || !h.want) continue; Object.assign(n, { tx: h.x, ty: h.y, tf: h.f, sizeA: h.size, u: h.u, t: h.t, hide: h.hide }); if (now) { n.ax = n.tx; n.ay = n.ty; n.f = n.tf; } }
    if (now) live = map.home.room.blocks.map(q => ({ ...q }));
    request();
  }
  function arrange() {
    wide = Math.sqrt(clamp(vw() / vh(), .62, 1.9));
    const old = new Map(map.nodes.map(n => [n.key, n])), nodes = new Map(), home = homeSeats(data.home);
    { // 横から見たときの席。出せるものを先に、まっすぐ並べる
      const list = [...home].sort((p, q) => !!q.s.draft - !!p.s.draft || q.want - p.want).slice(0, mobile ? 12 : 24), cols = mobile ? 3 : 6, rows = Math.ceil(list.length / cols);
      list.forEach((n, i) => { n.qD = .5 + (cols - 1 - i % cols + .5) / cols * .44; n.qy = room.b * ((Math.floor(i / cols) + .5) / Math.max(rows, 2) * 1.5 - .78); });
    }
    // 漂流空間：「好き」が、渦の腕にそって散らばる。似た感性のものは近くに
    const taken = [], drift = (g, i) => {
      const roll = random(i * 977 + 31); roll();
      let best = [0, 0], score = -1e9;
      for (let j = 0; j < 70; j++) {
        const t = roll(), [x, y] = arm(t, j % 2), px = clamp(x + (roll() - .5) * .7, -1, 1) * wide, py = clamp(y + (roll() - .5) * .7, -1, 1) / wide;
        const v = Math.min(.2, ...taken.map(q => Math.hypot(q[0] - px, q[1] - py))) - .05 * Math.abs(t - (g + .5) / 9);
        if (v > score) { score = v; best = [px, py]; }
      }
      taken.push(best);
      return best;
    };
    let order = 0;
    const put = (key, n) => { nodes.set(key, { key, tint: TINT[key.charCodeAt(key.length - 1) % 3], mag: key.charCodeAt(key.length - 2) % 7 / 7, deep: 0, sizeA: .11, sizeB: .105, showA: 1, showB: 0, bx: 0, by: 0, group: -1, ...n }); };
    for (const { s, x, y, f, size, qD, qy, want, u, t, hide } of home) { const p = old.get(s.id); put(s.id, { s, qD, qy, tx: x ?? (p && p.home ? p.tx : 0), ty: y ?? (p && p.home ? p.ty : 0), f: p && p.home && p.on > .02 ? p.f : f, tf: f, u, t, hide, home: true, sizeA: size, want, on: p && p.home ? p.on : want }); }
    for (const s of data.wild) { const [tx, ty] = drift(moodsOf(s)[0], order++); put(s.id, { s, tx, ty, deep: order % 5 * .09 - .18 }); }
    const lights = Math.min(24, data.unmet - data.wild.filter(s => s.only).length);
    for (let i = 0; i < lights; i++) { const g = i * 4 % 9, [tx, ty] = drift(g, 200 + i); put('light' + i, { tx, ty, deep: i % 4 * .1 - .2, sizeA: .07, light: true, bx: Math.cos(i * 2.4) * (1.1 + i * .04) * wide, by: Math.sin(i * 2.4) * (1.1 + i * .04) / wide, showB: .5 }); }
    const guests = data.unmet < ENOUGH;
    SAMPLES.forEach((s, i) => { if (nodes.has(s.id)) return; const g = s.moods[0], [tx, ty] = drift(g, 400 + i); put(s.id, { s, tx, ty, deep: i % 5 * .09 - .18, sizeA: .085 + i % 4 * .012, showA: guests ? 1 : 0, bx: tx * 1.1, by: ty * .5 }); });
    // 銀河空間：持ち主ごとの集まり
    const flat = mobile ? 1 : 1.3, lean = mobile ? 0 : -.26; // 横から見た銀河。平たく、少し傾いている
    groups = [];
    data.groups.forEach((g, i) => {
      const core = coreOf(g.items), items = g.items.filter(s => s !== core).sort(byMood);
      const r = g.unknown ? .13 : .16 + .088 * Math.sqrt(items.length + 1);
      let x = 0, y = 0;
      for (let n = 0; n < 3000; n++) {
        const gx = Math.cos(n * 2.39996) * .05 * Math.sqrt(n) * wide * flat, gy = Math.sin(n * 2.39996) * .05 * Math.sqrt(n) / wide / flat;
        x = gx * Math.cos(lean) - gy * Math.sin(lean); y = gx * Math.sin(lean) + gy * Math.cos(lean);
        if (groups.every(o => Math.hypot(o.x - x, o.y - y) > o.r + r)) break;
      }
      const own = (core ? [core, ...items] : []).map((s, j) => {
        let n = nodes.get(s.id);
        if (n.group >= 0) { const key = i + '+' + s.id; put(key, { s, tx: n.tx, ty: n.ty, showA: 0 }); n = nodes.get(key); } // 見本は、いくつもの集まりに出ることがある
        return Object.assign(n, { bx: x + (j ? seatOf(j, i)[0] : 0), by: y + (j ? seatOf(j, i)[1] : 0), group: i, showB: 1, sizeB: j ? .105 : .15 });
      });
      groups.push({ ...g, x, y, r, nodes: own });
    });
    for (const n of nodes.values()) {
      const p = old.get(n.key);
      if (p && !p.home === !n.home) { n.ax = p.ax; n.ay = p.ay; }
      else if (map.built && n.home) { const o = pane(), [ex, ey] = enter || [o.x, o.y], k = unit() * homeZoom(); [n.ax, n.ay] = n.s.got ? [(ex - W / 2) / k / n.f, (ey - mid()) / k / n.f] : [0, 0]; enter = null; } // 届いたものは、窓の向こうからやって来る
      else { n.ax = n.tx; n.ay = n.ty; }
    }
    map.built = true; map.nodes = [...nodes.values()];
  }

  // ---- 背景：明るいもやと、漂う細かな粒。ゆるい流れにそって散らばる ----
  let grainSeed = 20261;
  const noise = () => { let t = grainSeed = grainSeed + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; // かたよりの少ない乱数
  const bell = () => (noise() + noise() + noise() - 1.5) / 1.5;
  function arm(t, j) { const a = j * Math.PI - .5 + 4.4 * t ** .8, d = .1 + .86 * t; return [Math.cos(a) * d, Math.sin(a) * d]; }
  const glowOf = color => {
    const p = el('canvas', { width: 64, height: 64 }), g = p.getContext('2d'), fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fill.addColorStop(0, `rgba(${color},.95)`); fill.addColorStop(.26, `rgba(${color},.85)`); fill.addColorStop(.34, `rgba(${color},.2)`); fill.addColorStop(.6, `rgba(${color},.07)`); fill.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = fill; g.fillRect(0, 0, 64, 64);
    return p;
  };
  const glows = Object.fromEntries(TINT.map(t => [t, glowOf(t)])), mist = el('canvas', { width: 128, height: 128 });
  { const g = mist.getContext('2d'), fill = g.createRadialGradient(64, 64, 0, 64, 64, 64); fill.addColorStop(0, 'rgba(255,255,255,.36)'); fill.addColorStop(.3, 'rgba(255,255,255,.22)'); fill.addColorStop(.65, 'rgba(255,255,255,.07)'); fill.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = fill; g.fillRect(0, 0, 128, 128); }
  const tilt = (x, y) => [x * .97 + y * .05, y * .2 - x * .25]; // 同じ粒を、横から見た位置
  const clouds = Array.from({ length: 64 }, (_, i) => { const [x, y] = arm(i / 64, i % 2), [bx, by] = tilt(x, y); return { x: x + bell() * .5, y: y + bell() * .5, bx: bx + bell() * .2, by: by + bell() * .12, r: .22 + noise() * .34, flat: .55 + noise() * .4, lean: noise() * 3 }; });
  const dust = Array.from({ length: 1700 }, (_, i) => {
    const field = i % 4 === 0, [ax, ay] = arm(noise(), (i >> 2) % 2), loose = .16 + noise() * .3;
    const x = field ? (noise() - .5) * 4.4 : ax + bell() * loose * 1.6, y = field ? (noise() - .5) * 4.4 : ay + bell() * loose * 1.6, [bx, by] = field ? [y, -x] : tilt(x, y);
    return { x, y, bx, by: by + (field ? 0 : bell() * .07), d: field ? -.3 - noise() * .3 : (i % 5 - 2) * .06, r: noise() ** 2.4, c: TINT[i % 3], beat: noise() * 6 };
  });
  const WARP = 2600, rays = Array.from({ length: 260 }, (_, i) => ({ c: TINT[i % 3], a: noise() * 6.283, s: noise(), w: .6 + noise() * 2 }));
  function drawBack(w) {
    const here = w === 'home' ? 1 - side : 0, z = view.k / unit();
    if (here > .98) return; // 自分の空間は何もない、白い部屋
    ctx.save();
    for (const p of clouds) {
      const [x, y, k] = screen(p.x * wide, p.y / wide, p.bx * wide, p.by / wide), R = p.r * k;
      if (x < -R || x > W + R || y < -R || y > H + R) continue;
      ctx.save(); ctx.globalAlpha = (1 - here) * (1 - side * .5) * clamp(1.35 - z * .6, .18, 1); ctx.translate(x, y); ctx.rotate(p.lean); ctx.drawImage(mist, -R, -R * p.flat, R * 2, R * 2 * p.flat); ctx.restore();
    }
    const grain = clamp(Math.sqrt(z * 1.8), .7, 1.6);
    for (const p of dust) {
      const [x, y] = screen(p.x * wide, p.y / wide, p.bx * wide, p.by / wide, p.d);
      if (x < 0 || x > W || y < 0 || y > H) continue;
      const size = (.7 + p.r * 1.5) * grain;
      ctx.fillStyle = `rgba(${p.c},${(.16 + .5 * p.r) * (.88 + .12 * Math.sin(clock * 5 + p.beat)) * (1 - here)})`; ctx.fillRect(x, y, size, size);
    }
    ctx.restore();
  }
  function words(text, x, y, size, color, max) {
    ctx.font = size + 'px ' + SERIF; ctx.lineWidth = 5; ctx.strokeStyle = mode === 'home' || mode === 'taizai' ? '#ffffffd8' : HAZE + 'd8'; ctx.fillStyle = color;
    ctx.strokeText(text, x, y, max); ctx.fillText(text, x, y, max);
  }

  // ---- 描く ----
  function draw(now) {
    raf = 0;
    if (!box.isConnected) return;
    const dt = Math.min(40, now - last);
    last = now; clock = motion ? now * .00022 : 0;
    if (tween) {
      const { from, to, time, duration } = tween, u = clamp((now - time) / duration), q = ease(u), z = from.z * Math.pow(to.z / from.z, q);
      const t = Math.abs(to.z - from.z) < .001 ? q : (1 / z - 1 / from.z) / (1 / to.z - 1 / from.z);
      cam.x = from.x + (to.x - from.x) * t; cam.y = from.y + (to.y - from.y) * t;
      cam.z = z * (1 - .22 * Math.sin(Math.PI * q) * Math.min(1, Math.hypot(to.x - from.x, to.y - from.y) + Math.abs(to.turn - from.turn))); // 遠くへ行くときは、いちど引いて見せる
      map.turn = from.turn + (to.turn - from.turn) * q;
      if (u === 1) tween = null; else request();
    }
    if (!drag.size && !tween && Math.hypot(...velocity) > .14) {
      cam.x -= velocity[0] * dt / 16 / unit() / cam.z; cam.y -= velocity[1] * dt / 16 / unit() / cam.z;
      velocity = velocity.map(v => v * .91 ** (dt / 16));
      request();
    }
    if (!tween && !pass && (mode === 'home' || mode === 'hyoryu')) { // 何もない所まで流されないように、端で止める
      const own = world === 'home', near = clamp(.32 * cam.z / homeZoom(), .1, .85), x = own ? room.a * near : edge(0) + .1, y = own ? room.b * near * .8 : edge(1) + .1; // 部屋の外には出ない
      cam.x = clamp(cam.x, -x, x); cam.y = clamp(cam.y, -y, y);
    }
    { // 台が動く、のびる、しずんで消える
      const goal = map.home.room.blocks;
      for (const q of goal) if (!live.some(v => v.id === q.id)) live.push({ ...q, h: live.length || past.length ? 0 : q.h });
      for (const v of live) { const q = goal.find(q => q.id === v.id) || { ...v, h: 0 }; for (const i of ['u', 't', 'w', 'd', 'h']) { const d = q[i] - v[i]; if (Math.abs(d) > .0006) { v[i] += d * (motion ? 1 - Math.exp(-dt / 220) : 1); request(); } else v[i] = q[i]; } }
      live = live.filter(v => v.h > .002 || goal.some(q => q.id === v.id));
    }
    for (const n of map.nodes) if (n.home && n.on !== n.want) { // 種類やページを変えたとき、大きくなって現れ、小さくなって消える
      n.on += (n.want - n.on) * (motion ? 1 - Math.exp(-dt / 160) : 1);
      if (Math.abs(n.want - n.on) < .01) n.on = n.want;
      request();
    }
    for (const i of ['x', 'y']) look[i] += (look['t' + i] - look[i]) * (1 - Math.exp(-dt / 380));
    if (world === 'home' && mode === 'home' && motion && !sheet.open && Math.hypot(look.tx - look.x, look.ty - look.y) > .01) request();
    aim();
    const u = pass ? clamp((now - pass.time) / WARP) : 0;
    clearTimeout(timer);
    if (motion && !sheet.open && !tween && !drag.size) timer = setTimeout(request, 42);
    for (const n of map.nodes) if (n !== held && !sheet.open && (!n.home || !pass)) {
      // 置き場所が変わったら、すべるように移る。窓を開いている間は待つ
      const f = motion ? 1 - Math.exp(-dt / 420) : 1, dx = n.tx - n.ax, dy = n.ty - n.ay;
      if (n.home && n.tf && n.f !== n.tf) { n.f += (n.tf - n.f) * f; if (Math.abs(n.tf - n.f) < .002) n.f = n.tf; request(); }
      if (Math.hypot(dx, dy) > .0015) { n.ax += dx * f; n.ay += dy * f; request(); } else { n.ax = n.tx; n.ay = n.ty; }
    }
    const to = mode === 'dasu' ? 1 : 0;
    if (swing !== to) { swing = motion ? clamp(swing + (to * 2 - 1) * dt / 1500) : to; request(); }
    if (carry) {
      const t = carry.hold || pick ? 1 : 0;
      carry.pull += (t - carry.pull) * (motion ? 1 - Math.exp(-dt / 150) : 1);
      if (Math.abs(t - carry.pull) > .004) request(); else if (!t) carry = null;
    }
    if (swing > 0 && !pass) { abreast(ease(swing), now); paint(); return; }
    if (pass) warp(u);
    if (pass) {
      grow = 0;
      if (u === 1) pass = null;
      request();
    } else {
      if (mode === 'taizai') { // 白い客室。漂流空間から来たときは、もやが晴れるように
        const day = motion && dusk ? clamp((now - arrival) / 700) : 1;
        if (day < 1) render(world, main()); else { view = main(); locate(world); }
        ctx.globalAlpha = day; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; drawStay(now); paint(); return;
      }
      render(world, main()); if (editing) drawHandles();
      grow = clamp(grow + (open() ? 1 : -1) * dt / (motion ? 420 : 1));
      if (grow > 0 && map.turn < .5) {
        const o = pane(), r = o.r * ease(grow) * (1 + (motion ? .012 * Math.sin(clock * 5) : 0)), seen = visible;
        through(o.x, o.y, r, other(), { ...peek(other()), k: peek(other()).k * ease(grow) });
        ctx.save(); ctx.textAlign = 'center'; ctx.globalAlpha = grow;
        words(world === 'home' ? '漂流空間へ' : '自分の空間へ', o.x, o.y + o.r + 20, 12, '#4d544c'); ctx.restore();
        view = main(); locate(world); visible = seen; // さわる判定は、いまいる世界のもの
      }
      if (grow > 0 && grow < 1) request();
    }
    paint();
  }
  // 90度まわした場面。q は、0が正面、1が真横。奥の壁を軸に回るので、部屋は左へ、その奥にあった漂流空間は右へ出る
  function abreast(q, now) {
    const { a, b, top: c_ } = room, kh = unit() * homeZoom(), C = Math.cos(q * Math.PI / 2), S = Math.sin(q * Math.PI / 2), L = .42 * W / (kh * .6);
    const v = world === 'home' ? main() : { x: 0, y: 0, k: kh }, ox = v.x * (1 - q), oy = v.y * (1 - q), k = kh + (v.k - kh) * (1 - q), fade = world === 'home' ? 1 : clamp((q - .3) / .5);
    const at = (x, y, D) => { // D は、見ている人からの距離（奥の壁が1）
      const Z = L * (D - 1), X = x - ox, f = L / Math.max(.04 * L, L + Z * C - X * S * .5);
      return [W / 2 + (X * C + Z * S) * k * f, mid() + (y - oy) * k * f, k * f];
    };
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    // 漂流空間。画面のぜんぶに広がり、端はない
    view = main();
    const cx = W * .755, seen = world === 'home' ? clamp((q - .15) / .6) : 1, ks = W * .24 / edge(0), tall = Math.min(H * .33, b * kh * 1.25);
    const sea = (x, y) => {
      const p = world === 'drift' ? screen(x, y) : [cx + x * 30, mid() + y * 30, ks * .3], sx = cx + x / edge(0) * W * .215, sy = mid() + y / edge(1) * tall;
      return [p[0] + (sx - p[0]) * q, p[1] + (sy - p[1]) * q, p[2] + (ks - p[2]) * q];
    };
    const over = carry && pick && carry.x > W / 2;
    ctx.save(); ctx.globalAlpha = seen; ctx.fillStyle = HAZE; ctx.fillRect(0, 0, W, H);
    if (over) { ctx.globalAlpha = .8; ctx.drawImage(mist, carry.x - 190, carry.y - 190, 380, 380); ctx.globalAlpha = seen; }
    for (const p of clouds) {
      const [x, y, z] = sea(p.x * wide, p.y / wide), R = p.r * z;
      ctx.save(); ctx.translate(x, y); ctx.rotate(p.lean); ctx.drawImage(mist, -R, -R * p.flat, R * 2, R * 2 * p.flat); ctx.restore();
    }
    for (let i = 0; i < dust.length; i += mobile ? 2 : 1) {
      const p = dust[i], [x, y] = sea(p.x * wide, p.y / wide);
      ctx.fillStyle = `rgba(${p.c},${.16 + .5 * p.r})`; ctx.fillRect(x, y, .6 + p.r * 1.4, .6 + p.r * 1.4);
    }
    for (const n of map.nodes) if (!n.home) {
      [n.sx, n.sy] = sea(n.ax, n.ay); n.show = n.showA * seen;
      const z = view.k * n.sizeA; n.size = z + (16 - z) * (world === 'home' ? 1 : q);
      if (n.show > .03) drawNode(n);
    }
    ctx.restore(); ctx.globalAlpha = 1;
    // 部屋。手前の壁は消えて、断面になる
    const front = .1 + .32 * q, face = (pts, near, far, alpha = 1) => {
      const P = pts.map(p => at(...p)), m = (i, j) => [(P[i][0] + P[j][0]) / 2, (P[i][1] + P[j][1]) / 2], g = ctx.createLinearGradient(...m(0, 1), ...m(2, 3));
      g.addColorStop(0, near); g.addColorStop(1, far); ctx.globalAlpha = fade * alpha; ctx.fillStyle = g;
      ctx.beginPath(); P.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.fill();
    };
    { // 部屋の地。もやの中に浮かぶ、白い箱
      const P = [[a, -c_, 1], [a, -c_, front], [a, b, front], [a, b, 1]].map(p => at(...p));
      ctx.save(); ctx.globalAlpha = fade * clamp((q - .3) / .5); ctx.shadowColor = 'rgba(88,100,106,.28)'; ctx.shadowBlur = 46; ctx.shadowOffsetY = 18; ctx.fillStyle = '#fff';
      ctx.beginPath(); P.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.fill(); ctx.restore();
    }
    face([[-a, -c_, 1], [a, -c_, 1], [a, b, 1], [-a, b, 1]], '#ffffff', '#fbfbfa');
    face([[-a, -c_, 1], [-a, b, 1], [-a, b, front], [-a, -c_, front]], '#f3f3f2', '#f9f9f8');
    face([[-a, -c_, 1], [a, -c_, 1], [a, -c_, front], [-a, -c_, front]], '#f4f4f3', '#fbfbfb');
    face([[-a, b, 1], [a, b, 1], [a, b, front], [-a, b, front]], '#e7e7e5', '#f3f3f2');
    if (q < .46) drawBlocks(at, fade * clamp(1 - q * 2.2), { sink: clamp(q * 1.8), near: front, eye: [v.x, v.y] });
    if (q < .45) face([[a, -c_, 1], [a, b, 1], [a, b, front], [a, -c_, front]], '#f3f3f2', '#f9f9f8', 1 - q / .45);
    const line = (pts, color, width, dash = []) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.beginPath(); pts.map(p => at(...p)).forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); ctx.setLineDash([]); };
    ctx.globalAlpha = fade * clamp((q - .4) / .5);
    line([[a, -c_, 1], [a, -c_, front], [a, b, front], [a, b, 1]], '#b9bab4', 1.2); // 切り口
    line([[a, -c_, 1], [a, b, 1]], over ? 'rgba(153,105,57,.95)' : 'rgba(153,105,57,.6)', over ? 2 : 1.2, [3, 6]); // ふたつの世界の境目
    const homes = map.nodes.filter(n => n.home && n.qD).map(n => ({ n, D: 1 / n.f + (n.qD - 1 / n.f) * q, y: n.ay + (n.qy - n.ay) * q, x: n.want ? n.ax * (1 - q) : 0 }));
    for (const { n, D, y, x } of homes) {
      const [sx, sy, z] = at(x, b, D), high = clamp((b - y) / b / 2);
      ctx.globalAlpha = fade; ctx.save(); ctx.translate(sx, sy); ctx.scale(1, .2); halo(0, 0, n.sizeA * z * (.5 + high * .2), '52,50,46', (.2 - high * .12) * (n.on + (1 - n.on) * q)); ctx.restore();
    }
    homes.sort((p, r) => !!p.n.s.draft - !!r.n.s.draft || r.D - p.D);
    for (const { n, D, y, x } of homes) {
      const [sx, sy, z] = at(x, y, D), mine = n.s.draft;
      n.sx = sx; n.sy = sy; const far = n.sizeA * z * (n.want ? 1 : 1.6); n.size = Math.min(far + ((mobile ? 42 : Math.min(72, W * .05)) * (mine ? 1.1 : 1) - far) * q, 250); n.show = fade * (n.on + (1 - n.on) * q) * (mine ? 1 : 1 - .55 * q); n.mix = n.text = 1;
      if (carry && carry.id === n.s.id) { const t = carry.pull; n.sx += (carry.x - n.sx) * t; n.sy += (carry.y - n.sy) * t; n.size *= 1 + .18 * t; continue; }
      drawNode(n);
    }
    const inHand = carry && homes.find(h => h.n.s.id === carry.id);
    if (inHand) drawNode(inHand.n);
    visible = homes.map(h => h.n);
    // 出した「好き」が、光になって漂っていく
    if (gone) {
      const t = clamp((now - gone.time) / 2000), x = gone.x + (W * .78 - gone.x) * ease(t), y = gone.y + (mid() - b * kh * .3 - gone.y) * ease(t) + Math.sin(t * 7) * 8, size = 74 * (1 - t * .75);
      ctx.globalAlpha = Math.min(1, (1 - t) * 3); halo(x, y, size * (.8 + t * 1.4), '255,255,255', .9 * t);
      ctx.globalAlpha = clamp(1.5 - t * 1.6); drawPhoto(ctx, gone.s, x, y, size, request);
      ctx.globalAlpha = clamp(t * 2 - .8) * Math.min(1, (1 - t) * 5); ctx.fillStyle = `rgb(${TINT[0]})`; ctx.beginPath(); ctx.arc(x, y, 3.4, 0, 7); ctx.fill();
      if (t === 1) gone = null; else request();
    }
    // 言葉
    const ready = homes.filter(h => h.n.s.draft), up = at(a, -c_, .75)[1] - 18, down = Math.min(at(a, b, .75)[1] + 34, H - 88);
    ctx.save(); ctx.textAlign = 'center'; ctx.globalAlpha = clamp((q - .7) / .3);
    words('自分の空間', W * .29, up, mobile ? 13 : 15, '#4d544c'); words('漂流空間', cx, up, mobile ? 13 : 15, '#4d544c');
    words(gone ? '漂流空間へ、出ていきました' : over ? 'ここで放すと、理由を書いて出せます' : ready.length ? 'つかんで、漂流空間へ運んでください' : 'まず、自分の空間にプロダクトを置いてください', W / 2, down, 13, '#5d635a', W - 20);
    if (ready.length && !carry && !gone) { // 運ぶ向き
      const { sx, sy } = ready[0].n, x = W * .66, y = mid(); ctx.globalAlpha *= .85;
      ctx.strokeStyle = '#c99a62'; ctx.lineWidth = 1.3; ctx.setLineDash([2, 7]); ctx.lineDashOffset = -clock * 60;
      ctx.beginPath(); ctx.moveTo(sx + ready[0].n.size / 2 + 8, sy); ctx.quadraticCurveTo((sx + x) / 2, Math.min(sy, y) - 46, x, y); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(x - 8, y - 9); ctx.lineTo(x, y); ctx.lineTo(x - 12, y + 1); ctx.stroke();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // p は、0が自分の空間、1が漂流空間
  function warp(u) {
    const out = world === 'drift', p = out ? u : 1 - u, room_ = out ? pass.view : main(), sea = out ? main() : pass.view, far = Math.hypot(W, H);
    const go = .985 * clamp(p / .72) ** 2.6, r = room.b * .62 * ease(clamp((p - .04) / .3)) * room_.k / (1 - go); // 奥の壁に開く、漂流空間への入口
    const t = clamp((p - .3) / .7), k = sea.k * Math.pow(.05, (1 - t) ** 1.6);
    const gate = () => through(room_.cx - room_.x * room_.k / (1 - go), room_.cy - room_.y * room_.k / (1 - go), r, 'drift', { ...sea, k, small: r < 140 });
    if (r < far) render('home', { ...room_, go }, r > 1 && gate); else render('drift', { ...sea, k });
    // 光のすじ。速いほど長く、濃い
    const speed = Math.sin(Math.PI * clamp((p - .12) / .86)) ** 1.5, flow = p * p * 5;
    ctx.save(); ctx.lineCap = 'round';
    for (const l of rays) {
      const q = (l.s + flow) % 1, a = q * q * far * .62 + 12, b = a + speed * (30 + q * far * .42), c = Math.cos(l.a), d = Math.sin(l.a), g = ctx.createLinearGradient(W / 2 + c * a, room_.cy + d * a, W / 2 + c * b, room_.cy + d * b);
      const hue = b < r ? '255,255,255' : '132,144,152'; // もやの中では白く、白い部屋では灰色に
      g.addColorStop(0, `rgba(${hue},0)`); g.addColorStop(1, `rgba(${hue},${speed * (.25 + q * .65)})`);
      ctx.strokeStyle = g; ctx.lineWidth = .7 + q * l.w * 1.5; ctx.beginPath(); ctx.moveTo(W / 2 + c * a, room_.cy + d * a); ctx.lineTo(W / 2 + c * b, room_.cy + d * b); ctx.stroke();
    }
    ctx.restore();
  }
  function locate(w) {
    for (const n of map.nodes) {
      const sway = motion && !n.home ? .006 * (1 - side) : 0;
      const [x, y, k] = screen(n.ax + Math.sin(clock * 3 + n.tx * 9) * sway, n.ay + Math.cos(clock * 2.3 + n.ty * 9) * sway, n.bx, n.by, n.home ? n.f - 1 : n.deep);
      n.sx = x; n.sy = y; n.show = (!!n.home === (w === 'home') ? n.home ? n.on : n.showA : 0) * (1 - side) + n.showB * side;
      if (view.go && n.home) n.show *= clamp((1 / n.f - view.go - .04) / .08); // すぐ横を通りすぎるときに消える
      n.size = Math.min((n.sizeA * (n.home ? .55 + .45 * n.on : 1) * (1 - side) + n.sizeB * side) * k, view.go ? 900 : n.home ? 460 : mobile ? 190 : 250);
      n.mix = 1; n.text = 1;
    }
  }
  function render(w, v, behind) {
    view = v;
    ctx.fillStyle = w === 'home' && !side ? '#fff' : HAZE; ctx.fillRect(0, 0, W, H);
    if (w === 'home' && side < 1) drawRoom();
    if (behind) { behind(); view = v; } // 奥の壁の入口。浮かんでいる「好き」より奥に描く
    drawBack(w); locate(w); drawWorld(w);
  }
  // 自分の空間：ホワイトキューブ。奥の壁と、床、天井、左右の壁だけ
  function drawRoom() {
    const { a, b, top } = room, [l, t] = screen(-a, -top), [rr, bb] = screen(a, b), A = [l, t], B = [rr, t], C = [rr, bb], D = [l, bb];
    const x = view.cx, y = view.cy, out = (px, py) => [x + (px - x) * 6, y + (py - y) * 6]; // 手前へのびる線は、見ている点に集まる
    const face = (p, q, from, to, near, far) => { // 奥ほど、ほんの少し暗い
      const o = out(...p), o2 = out(...q), fill = ctx.createLinearGradient(...from, ...to);
      fill.addColorStop(0, near); fill.addColorStop(1, far);
      ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(...p); ctx.lineTo(...q); ctx.lineTo(...o2); ctx.lineTo(...o); ctx.fill();
    };
    const w = (rr - l) * .5, h = (bb - t) * .5;
    ctx.save(); ctx.globalAlpha = 1 - side; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    face(A, B, [0, t], [0, t - h], '#f6f6f5', '#ffffff');
    face(A, D, [l, 0], [l - w, 0], '#f1f1f0', '#fafafa');
    face(B, C, [rr, 0], [rr + w, 0], '#f1f1f0', '#fafafa');
    face(D, C, [0, bb], [0, bb + h], '#e7e7e5', '#f5f5f4');
    const light = ctx.createLinearGradient(0, t, 0, bb); light.addColorStop(0, '#ffffff'); light.addColorStop(1, '#fbfbfa');
    ctx.fillStyle = light; ctx.fillRect(l, t, rr - l, bb - t);
    ctx.restore();
  }
  // 白い台。重なった所はひとつながりの段になる。奥の列から手前へ描き、その間に between で、そこに立つプロダクトをはさむ。
  // to は、部屋の中の位置（左右、上下、奥行き）を画面の位置に変えるもの
  function drawBlocks(to, alpha, { sink = 0, near = 0, eye = [0, 0], between = () => {} } = {}) {
    const { a, b } = room, boxes = live.map(q => ({ l: (q.u - q.w) * a, r: (q.u + q.w) * a, n: Math.max(near, depth(q.t - q.d)), f: Math.min(1, depth(q.t + q.d)), h: q.h * (1 - sink) })).filter(q => q.f > q.n && q.h > .002);
    const cuts = list => [...new Set(list)].sort((p, q) => p - q), xs = cuts(boxes.flatMap(q => [q.l, q.r])), ds = cuts(boxes.flatMap(q => [q.n, q.f]));
    const rise = (x, D) => boxes.reduce((h, q) => x > q.l && x < q.r && D > q.n && D < q.f ? Math.max(h, q.h) : h, 0);
    const mix = (p, q, t) => `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * clamp(t))).join()})`, WHITE = [255, 255, 255], DIM = [243, 243, 241], LIT = [246, 246, 244], LOW = [225, 225, 221], SIDE = [233, 233, 230], DARK = [214, 214, 209];
    const quad = (pts, c0, c1, flat) => {
      const Q = pts.map(p => to(...p)), g = flat ? ctx.createLinearGradient(Q[0][0], 0, Q[2][0], 0) : ctx.createLinearGradient(0, Q[0][1], 0, Q[2][1]);
      g.addColorStop(0, c0); g.addColorStop(1, c1); ctx.fillStyle = ctx.strokeStyle = g; ctx.lineWidth = .7;
      ctx.beginPath(); Q.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); if (!flat) ctx.stroke(); // すきまが見えないように、ふちも同じ色で
    };
    ctx.save(); ctx.globalAlpha = alpha;
    for (const q of boxes) { const e = Math.max(near, q.n - .05 * clamp(q.h * 3)), s = to(q.l, b, q.n), v = to(q.r, b, e), g = ctx.createLinearGradient(0, s[1], 0, v[1]); g.addColorStop(0, 'rgba(60,57,50,.15)'); g.addColorStop(1, 'rgba(60,57,50,0)'); ctx.fillStyle = g; ctx.beginPath(); [s, to(q.r, b, q.n), v, to(q.l, b, e)].forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.fill(); } // 床に落ちる影
    for (let j = ds.length - 2; j >= 0; j--) {
      const n = ds[j], f = ds[j + 1], D = (n + f) / 2, ahead = j ? (ds[j - 1] + n) / 2 : -1, parts = [];
      between(f); ctx.globalAlpha = alpha;
      for (let i = 0; i < xs.length - 1; i++) { const h = rise((xs[i] + xs[i + 1]) / 2, D), p = parts.at(-1); if (p && p.h === h) p.r = xs[i + 1]; else parts.push({ l: xs[i], r: xs[i + 1], h }); }
      const off = p => p.l > eye[0] ? p.l - eye[0] : p.r < eye[0] ? eye[0] - p.r : 0, beside = (p, d) => { const q = parts[parts.indexOf(p) + d]; return q ? q.h : 0; };
      for (const p of [...parts].sort((p, q) => off(q) - off(p))) {
        if (!p.h) continue;
        const y = b * (1 - p.h), tone = h => mix(LOW, LIT, .25 + h * .75);
        for (const [x, d, seen] of [[p.l, -1, p.l > eye[0]], [p.r, 1, p.r < eye[0]]]) if (seen && beside(p, d) < p.h) quad([[x, y, n], [x, y, f], [x, b, f], [x, b, n]].map(q => q), mix(DARK, SIDE, .55 + p.h * .3), mix(DARK, SIDE, .2), true);
        if (y > eye[1]) quad([[p.l, y, n], [p.r, y, n], [p.r, y, f], [p.l, y, f]], mix(WHITE, DIM, (n - .4) * 1.2), mix(WHITE, DIM, (f - .4) * 1.5));
        const free = xs.slice(0, -1).map((x, i) => [x, xs[i + 1]]).filter(([x, z]) => x >= p.l && z <= p.r && (ahead < 0 || rise((x + z) / 2, ahead) < p.h));
        if (!free.length) continue;
        quad([[p.l, y, n], [p.r, y, n], [p.r, b, n], [p.l, b, n]], tone(p.h), tone(0));
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; for (const [x, z] of free) { const s = to(x, y, n), e = to(z, y, n); ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.stroke(); }
      }
    }
    between(0); ctx.restore();
  }
  // ---- 部屋をつくる：台をつかんで動かす。丸い印で、高さと広さを変える ----
  const inRoom = (x, y, D) => screen(x, y, 0, 0, 1 / D - 1), block = () => map.home.room.blocks.find(q => q.id === sel);
  const floorAt = (x, y, up = 0) => { const D = clamp((room.b * (1 - up) - view.y) * view.k / Math.max(1, y - view.cy), .2, 1); return [((x - view.cx) * D / view.k + view.x) / room.a, back_(D)]; }; // 画面の位置が、床のどこか
  function handles() {
    const { a, b, top } = room, q = block(), safe = ([x, y]) => [clamp(x, 24, W - 24), clamp(y, 24, H - (mobile ? 92 : 100))];
    const list = q ? [['high', inRoom(q.u * a, b * (1 - q.h), depth(q.t - q.d)), '↕'], ['size', inRoom((q.u + q.w) * a, b, depth(q.t - q.d)), '⤡']] : [['wide', inRoom(a, (b - top) / 2, 1), '↔'], ['tall', inRoom(0, -top, 1), '↕']];
    return list.map(([type, p, sign]) => { const [x, y] = safe(p); return { type, x, y, sign }; });
  }
  const cornersOf = q => { const { a, b } = room, [l, r, n, f, y] = [(q.u - q.w) * a, (q.u + q.w) * a, depth(q.t - q.d), Math.min(1, depth(q.t + q.d)), b * (1 - q.h)]; return [[[l, y, n], [r, y, n], [r, b, n], [l, b, n]], [[l, y, n], [r, y, n], [r, y, f], [l, y, f]]].map(s => s.map(p => inRoom(...p))); };
  function drawHandles() {
    const q = block(), trace = pts => { pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); };
    ctx.save(); ctx.globalAlpha = 1; ctx.strokeStyle = '#996939'; ctx.lineWidth = 1.2;
    if (q) { const [front, lid] = cornersOf(q); ctx.beginPath(); trace(front); if (q.h < 1) trace(lid); ctx.stroke(); }
    else { const { a, b, top } = room, p = inRoom(-a, -top, 1), r = inRoom(a, b, 1); ctx.setLineDash([3, 5]); ctx.strokeRect(p[0], p[1], r[0] - p[0], r[1] - p[1]); ctx.setLineDash([]); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '16px sans-serif';
    for (const h of handles()) { ctx.shadowColor = 'rgba(60,50,36,.28)'; ctx.shadowBlur = 8; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(h.x, h.y, 15, 0, 7); ctx.fill(); ctx.shadowColor = 'transparent'; ctx.stroke(); ctx.fillStyle = '#996939'; ctx.fillText(h.sign, h.x, h.y + 1); }
    ctx.restore();
  }
  const inside = (pts, x, y) => pts.reduce((on, p, i) => { const q = pts[(i + 3) % 4]; return (p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0] ? !on : on; }, false);
  const blockAt = (x, y) => [...map.home.room.blocks].sort((p, q) => p.t - p.d - q.t + q.d).find(q => { const [front, lid] = cornersOf(q); return inside(front, x, y) || (q.h < 1 && inside(lid, x, y)); });
  const remember = () => { const { room: shape, spot, order } = map.home; past.push(JSON.stringify({ room: shape, spot, order, spots: [...spots] })); if (past.length > 40) past.shift(); };
  function undo() { const { spots: old, ...was } = JSON.parse(past.pop()); Object.assign(map.home, was); spots = new Map(old); if (!block()) sel = null; saveHome(); settle(); }
  function addBlock() {
    const list = map.home.room.blocks, id = 'n' + Date.now().toString(36);
    const [u, t] = [[0, .4], [-.35, .3], [.35, .3], [0, .75], [-.6, .7], [.6, .7], [0, .1]].find(([u, t]) => list.every(q => Math.abs(q.u - u) > q.w + .1 || Math.abs(q.t - t) > q.d + .08)) || [0, .3];
    remember(); list.push({ id, u, t, w: .17, d: .12, h: .36 }); sel = id; saveHome(); settle();
  }
  function removeBlock() { remember(); map.home.room.blocks = map.home.room.blocks.filter(q => q.id !== sel); sel = null; saveHome(); settle(); }
  function moveBlock(q, u, t) { q.u = clamp(u, -1 + q.w, 1 - q.w); q.t = clamp(t, q.d - .12, back_(1) - q.d); }
  function grabAt(x, y) {
    const h = handles().find(h => Math.hypot(h.x - x, h.y - y) < 25), n = !h && hit(x, y), q = h ? block() : !n && blockAt(x, y);
    grab = h ? { type: h.type } : n && n.home ? { type: 'thing', n, dx: n.sx - x, dy: n.sy + n.size / 2 - y } : q ? { type: 'block' } : null;
    if (grab && grab.type === 'block') sel = q.id; else if (!h) sel = null;
    if (!grab) { request(); return; }
    const shape = map.home.room; Object.assign(grab, { q, was: q ? { ...q } : { ...shape }, x, y });
    if (q) { grab.foot = inRoom(q.u * room.a, room.b, depth(q.t - q.d)); grab.corner = inRoom((q.u + q.w) * room.a, room.b, depth(q.t - q.d)); grab.riders = map.nodes.filter(n => n.home && n.want && n.t !== undefined && Math.abs(n.u - q.u) <= q.w && Math.abs(n.t - q.t) <= q.d && heightAt(n.u, n.t) === q.h).map(n => ({ id: n.s.id, u: n.u, t: n.t })); }
    if (grab.n) held = grab.n;
    request();
  }
  function grabMove(x, y) {
    const { type, q, was } = grab, shape = map.home.room, dx = x - grab.x, dy = y - grab.y;
    if (!grab.kept) { remember(); grab.kept = true; }
    if (type === 'block') { // 上に乗っているものも、いっしょに動く
      const [u, t] = floorAt(grab.foot[0] + dx, grab.foot[1] + dy); moveBlock(q, u, t + q.d);
      for (const r of grab.riders) map.home.spot[r.id] = [r.u + q.u - was.u, r.t + q.t - was.t];
    } else if (type === 'high') q.h = clamp(was.h - dy * depth(q.t - q.d) / view.k / room.b, .06, 1.7);
    else if (type === 'size') { // 左の端と奥の端は動かさない
      const [u, t] = floorAt(grab.corner[0] + dx, grab.corner[1] + dy), l = was.u - was.w, far = was.t + was.d, r = clamp(u, l + .12, 1), n = clamp(t, -.12, far - .1);
      Object.assign(q, { u: (l + r) / 2, w: (r - l) / 2, t: (n + far) / 2, d: (far - n) / 2 });
    } else if (type === 'wide') shape.w = clamp(was.w * (1 + dx / (room.a / shape.w * was.w * view.k)), .6, 1.35);
    else if (type === 'tall') shape.h = clamp(was.h - dy / view.k / room.b, .8, 1.35);
    else { // プロダクト。指の下にある、床か台の上に立たせる
      const px = x + grab.dx, py = y + grab.dy; let best = null, miss = 1e9;
      for (let i = 0; i <= 90; i++) { const t = i / 90 * 1.05, D = depth(t), u = clamp(((px - view.cx) * D / view.k + view.x) / room.a, -.97, .97), gap = Math.abs(inRoom(0, room.b * (1 - heightAt(u, t)), D)[1] - py); if (gap < miss - .5) { miss = gap; best = [u, t]; } }
      map.home.spot[grab.n.s.id] = best;
    }
    settle(true);
  }
  // 丸い窓の中に、もう一方の世界を描く
  function through(x, y, r, w, v) {
    ctx.save(); ctx.shadowColor = 'rgba(96,84,62,.3)'; ctx.shadowBlur = 26; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip(); render(w, v); ctx.restore();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(160,132,92,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r + 3, 0, 7); ctx.stroke();
  }
  const share = (a, b) => a.s && b.s && !a.s.draft && !b.s.draft ? moodsOf(a.s).find(g => moodsOf(b.s).includes(g)) : undefined;
  function halo(x, y, r, color, power) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, `rgba(${color},${power})`); glow.addColorStop(.6, `rgba(${color},${power * .5})`); glow.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  function drawWorld(w) {
    const own = w === 'home' ? 1 - side : 0;
    ctx.save(); ctx.textAlign = 'center';
    if (side > .02) for (const g of groups) { // 持ち主ごとの集まり。淡い光だけで示す
      const [x, y, k] = screen(0, 0, g.x, g.y), r = g.r * k;
      if (x < -r || x > W + r || y < -r || y > H + r) continue;
      ctx.globalAlpha = side; ctx.globalAlpha = side * (g.unknown ? .5 : 1); ctx.drawImage(mist, x - r * 1.5, y - r * 1.5, r * 3, r * 3); ctx.globalAlpha = side;
      if (g.unknown) for (let j = 0; j < 6; j++) star_(x + Math.cos(j * 2.4 + g.x * 9) * r * (.25 + j * .08), y + Math.sin(j * 2.4 + g.x * 9) * r * (.25 + j * .08), 3.4, TINT[j % 3]); // 人数だけがわかり、中身は見えない
    }
    ctx.globalAlpha = 1;
    const order = n => n.home ? 3 + n.f * .1 : n.light ? 2 : 1;
    visible = map.nodes.filter(n => n.show > .03 && n.sx > -190 && n.sx < W + 190 && n.sy > -210 && n.sy < H + 160).sort((a, b) => order(a) - order(b));
    const things = visible.filter(n => n.home), go = view.go || 0; // 奥から順に
    for (const n of visible) if (!n.home) drawNode(n);
    if (w === 'home' && side < 1) drawBlocks((x, y, D) => inRoom(x, y, D), 1 - side, { near: go ? go + .04 : 0, eye: [view.x, view.y], between: D => { while (things.length && 1 / things[0].f >= D) drawNode(things.shift()); } });
    for (const n of things) drawNode(n);
    // 名前
    if (own > .02 && !view.small) {
      const [x, y, k] = screen(0, 0), n = data.home.length;
      ctx.globalAlpha = own;
      if (!n && !view.go) { words('あなたの空間', x, y - 4, clamp(k * .035, 11, 20), '#3d443c'); if (k > 260) words('椅子、机、照明、植栽。好きなものを、ここに並べます', x, y + 24, 12, '#6d7168', room.a * 1.9 * k); }
    }
    ctx.restore();
  }
  // 粒ひとつ。用意した絵を重ねるだけなので、たくさんあっても軽い
  function star_(x, y, r, tint) { ctx.drawImage(glows[tint], x - r, y - r, r * 2, r * 2); }
  function drawNode(n) {
    const { sx: x, sy: y, size: s } = n, space = n.home ? side : 1; // space：漂流空間や銀河空間にいる度合い
    const [lo, hi] = mobile ? [34, 58] : [60, 96], open = n.light ? 0 : 1 - space * (1 - clamp((s - lo) / (hi - lo))); // 遠くでは粒、近づくと写真がひらく
    if (open < 1) {
      const beat = 1 + .12 * Math.sin(clock * 9 + n.tx * 20), r = n.light ? clamp(s * .5, 8, 34) : clamp(8 + n.mag * 5 + s * .1, 9, 20);
      ctx.globalAlpha = n.show * (1 - open) * clamp(.82 + n.deep * 1.6, .5, 1); if (n.light) halo(x, y, r * 1.7 * beat, '255,255,255', 1); ctx.globalAlpha *= n.light ? .4 : 1; star_(x, y, r * (n.light ? .6 : 1) * (n.light ? beat : 1), n.tint);
    }
    n.drawn = Math.max(12, s * open);
    if (open <= .01) return;
    if (n.home && !isCut(n.s) && s < (view.small ? 6 : 11)) { ctx.globalAlpha = n.show; ctx.fillStyle = '#8d8f8a'; ctx.beginPath(); ctx.arc(x, y, Math.max(1.8, s * .3), 0, 7); ctx.fill(); return; }
    const size = s * (.35 + .65 * ease(open)), own = n.home && side < 1, cut = isCut(n.s);
    if (cut && own && cutOf(n.s, request)) { // 足もとの影
      const w = cutBox(cutOf(n.s), n.s, s)[0];
      ctx.save(); ctx.globalAlpha = n.show * (1 - side) * open; ctx.translate(x, y + s / 2 - s * .012); ctx.scale(1, n === held ? .12 : .15); halo(0, 0, w * .66, '54,50,44', n === held ? .2 : .34); ctx.restore();
    }
    if (!cut && own) {
      ctx.globalAlpha = n.show * (1 - side) ** 4; ctx.fillStyle = '#fff';
      if (side < .5 && !view.small) { ctx.shadowColor = 'rgba(40,40,38,.15)'; ctx.shadowBlur = s * .16; ctx.shadowOffsetY = s * .07; } // 壁に掛かった影
      ctx.fillRect(x - s / 2 - 2, y - s / 2 - 2, s + 4, s + 4); ctx.shadowColor = 'transparent'; ctx.shadowBlur = ctx.shadowOffsetY = 0;
    }
    ctx.globalAlpha = n.show * open;
    drawPhoto(ctx, n.s, x, y, size, request);
  }
  function drawStay(now) {
    const v = data.spaces[spot], fade = motion ? clamp((now - arrival - 350) / 700) : 1;
    targets = [];
    if (fade < 1) request();
    if (!v) return;
    ctx.save(); ctx.textAlign = 'center'; ctx.globalAlpha = fade;
    const [x, y] = screen(STAY.x, STAY.y), size = Math.min(W * .49, H * .32, 275) * clamp(cam.z / STAY.z, .14, 1.48);
    const parts = v.items.slice(0, 6).map((s, j) => { const [dx, dy, k] = ROOM[j]; return { s, x: x + size * dx, y: y + size * dy + (motion ? Math.sin(clock + j * 3) * 2 : 0), w: size * k }; });
    for (const b of parts.slice(1)) { ctx.beginPath(); ctx.moveTo(parts[0].x, parts[0].y); ctx.quadraticCurveTo(b.x, y, b.x, b.y); ctx.strokeStyle = '#a4a99f'; ctx.lineWidth = .75; ctx.stroke(); }
    for (const b of parts) { ctx.fillStyle = '#fff'; ctx.fillRect(b.x - b.w / 2 - 3, b.y - b.w / 2 - 3, b.w + 6, b.w + 6); drawPhoto(ctx, b.s, b.x, b.y, b.w, request); targets.push(b); }
    if (size > 60) words(v.title, x, y + size * .55 + 22, mobile ? 16 : 20, '#343b34', Math.min(W - 24, size * 1.9));
    ctx.restore();
  }

  // ---- まわりのボタンと言葉。変わったときだけ書きかえる ----
  function paint() {
    const percent = Math.round(cam.z * 100) + '%', v = data.spaces[spot];
    if (out.textContent !== percent) out.textContent = percent;
    const close = cam.z > wholeSea() * 1.5 && mode !== 'home'; // 近づいたら、案内の言葉は消す
    const still_ = mode === 'home' && Math.abs(cam.z / homeZoom() - 1) < .06; // いつもの大きさのときは、拡大のボタンを出さない
    const now = [mode, editing, sorting, map.home.kind, back, v?.id, close, data.home.length, data.unmet, mobile, still_, map.tab, map.page, pages, kinds, sel, past.length, map.home.room.blocks.length].join('|');
    if (now === chrome) return;
    chrome = now;
    place.textContent = mode === 'taizai' ? `滞在空間　 /　 ${!v ? '' : v.sample ? '見本' : v.own ? 'あなたの空間' : v.by + 'の空間'}` : '';
    box.dataset.mode = mode; paintShelf();
    const l = mode === 'dasu' ? ['←　戻る', () => on.goto(back)] : null;
    const r = mode === 'ginga' ? ['＋ 空間をつくる', () => on.make()]
        : mode === 'taizai' ? ['選ばれた空間案 ↗', () => v && on.space(v)] : null;
    for (const [b, x] of [[left, l], [right, r]]) { b.hidden = !x; if (x) { b.textContent = x[0]; b.onclick = x[1]; } }
    dock.hidden = mode === 'hyoryu'; tools.hidden = mode === 'dasu' || still_;
    dock.classList.toggle('sorting', sorting);
    const way = (kind, name) => { const b = btn(name, () => lay(kind)); b.setAttribute('aria-pressed', String(map.home.kind === kind)); return b; };
    dock.replaceChildren(...(editing ? [...(map.home.room.blocks.length < 10 ? [btn('＋ 台を足す', addBlock)] : []), ...(block() ? [btn('台を消す', removeBlock)] : []), Object.assign(btn('ひとつ戻す', undo), { disabled: !past.length }), Object.assign(btn('できた', () => edit(false)), { className: 'main end' })]
      : sorting ? [way('fav', 'お気に入り順'), way('type', '種類ごと'), way('from', '自分のと、集めたもの'), way('time', '新しい順'), btn('散らしなおす', () => { map.home.seed = (map.home.seed || 0) + 1; lay(map.home.kind); }), btn('できた', () => { sorting = false; request(); })]
      : mode === 'home' || mode === 'dasu' ? [...(mode === 'home' ? [Object.assign(btn('「好き」を出す', () => on.goto('dasu')), { className: 'main' })] : []), btn(mobile ? '＋ 置く' : '＋ プロダクトを置く', () => on.put(), 'プロダクトを置く'), ...(mode === 'home' && data.home.length > 1 ? [btn('並べ方', () => { sorting = true; request(); })] : []), ...(mode === 'home' ? [btn(mobile ? '部屋' : '部屋をつくる', () => edit(true), '部屋をつくる')] : [])]
        : mode === 'hyoryu' ? []
          : mode === 'ginga' ? [btn('空間案を見る', () => on.spaces())]
            : [btn('客室を見る', openStay), btn('宿泊抽選　→', () => on.lottery())]));
    const guests = data.unmet < ENOUGH ? '（いまは見本も浮かんでいます）' : '';
    hint.textContent = close || sorting ? '' : mode === 'hyoryu' ? '粒に近づくと、「好き」が見えてきます' + (mobile ? '' : guests) : mode === 'ginga' ? (mobile ? '' : '持ち主ごとに集まった、ひとつの銀河です' + guests)
      : mobile && !editing ? '' : editing ? block() ? '丸い印で、高さと広さを変えます' : '台もプロダクトも、つかんで動かせます' : mode === 'home' && map.home.kind === 'fav' && data.home.length > 1 ? '手前にあるものほど、お気に入り' : '';
  }

  // 自分の空間の見出し。種類を選ぶと、その種類だけが集まって大きくなる
  function paintShelf() {
    shelf.hidden = mode !== 'home' || !data.home.length || editing;
    if (shelf.hidden) return;
    const tab = ([key, name, n]) => { const b = btn('', () => turn(key, 0)); b.append(name, el('small', {}, String(n))); b.setAttribute('aria-pressed', String(map.tab === key)); return b; };
    const flip = (d, sign, name) => Object.assign(btn(sign, () => turn(map.tab, map.page + d), name), { disabled: map.page + d < 0 || map.page + d >= pages });
    shelf.replaceChildren(el('h1', {}, 'あなたの空間'), el('div', { className: 'tabs', role: 'group', 'aria-label': '種類' }, ...kinds.map(tab)),
      el('div', { className: 'pager' }, ...(pages > 1 ? [flip(-1, '←', '前のページ'), el('output', {}, `${map.page + 1} / ${pages}`), flip(1, '→', '次のページ')] : [])));
  }
  function turn(tab, page) { map.tab = tab; map.page = clamp(page, 0, 999); arrange(); fly(0, 0, homeZoom(), 500); }

  // ---- 動く ----
  function wholeGalaxy(time = 1500) {
    const l = Math.min(...groups.map(g => g.x - g.r)), r = Math.max(...groups.map(g => g.x + g.r)), t = Math.min(...groups.map(g => g.y - g.r)), b = Math.max(...groups.map(g => g.y + g.r));
    const z = Math.min(vw() / (r - l), (vh() - 80) / (b - t)) / unit(); // 下のボタンの分をあける
    fly((l + r) / 2, (t + b) / 2 + 26 / z / unit(), z, time);
  }
  function visit(n) {
    if (n.light) { on.meet(); return; }
    map.seen.add(n.key); on.open(n.s);
  }
  // つながる「好き」。まだ見ていないものから、近い順に
  function nextOf(s) {
    const a = map.nodes.find(n => n.s && n.s.id === s.id);
    if (!a) return null;
    const score = n => map.seen.has(n.key) * 9 + Math.hypot(n.tx - a.tx, n.ty - a.ty);
    const to = map.nodes.filter(n => n !== a && share(a, n) !== undefined && n.show > .3).sort((p, q) => score(p) - score(q))[0];
    if (to) map.seen.add(to.key);
    return to ? to.s : null;
  }
  // 画面のどこに、どの大きさで見えているか。ここから大きくなり、ここへ帰る
  function rectOf(id) {
    const n = map.nodes.find(n => n.s && n.s.id === id && n.show > .05), b = box.getBoundingClientRect();
    return n ? { x: b.left + n.sx, y: b.top + n.sy, size: n.drawn || 12 } : null;
  }
  function paneRect() { const o = pane(), b = box.getBoundingClientRect(); return { x: b.left + o.x, y: b.top + o.y, size: 26 }; }
  function lay(kind) { map.home.kind = kind; map.home.spot = {}; spots.clear(); map.page = 0; saveHome(); editing = false; arrange(); fly(0, 0, homeZoom(), 500); }
  function edit(on_) {
    if (on_ === editing) return;
    editing = on_; held = grab = sel = null; past = []; sorting = false;
    if (on_) { // いまの並びから始める
      if (map.home.kind !== 'fav') { map.home.order = sorted(data.home).map(s => s.id); map.home.kind = 'fav'; }
      if (map.tab !== 'all') { map.tab = 'all'; map.page = 0; }
      saveHome(); arrange(); fly(0, 0, homeZoom(), 500);
    } else { for (const n of map.nodes) if (n.home && n.hide > .5) spots.delete(n.s.id); settle(); } // 台のうしろにかくれたものは、見える所へ
    request();
  }
  // お気に入りの順を変える。いちばん手前か、いちばん奥へ
  function rank(id, first) {
    if (map.home.kind !== 'fav') { map.home.order = sorted(data.home).map(s => s.id); map.home.kind = 'fav'; }
    const o = sorted(data.home).map(s => s.id).filter(x => x !== id);
    map.home.order = first ? [id, ...o] : [...o, id]; delete map.home.spot[id]; map.added = id; saveHome(); arrange(); request();
  }
  function openStay() { const v = data.spaces[spot]; if (v) on.room(v); }

  // ---- さわる、つまむ、回す ----
  function hit(x, y) {
    let best = null, d = Infinity;
    for (const n of visible) { const r = Math.hypot(n.sx - x, n.sy - y); if (n.show > .3 && r < d && r < Math.max(18, n.size * (editing ? .42 : .6))) { best = n; d = r; } }
    return best;
  }
  const targetAt = (x, y) => targets.find(t => Math.abs(x - t.x) < t.w / 2 + 4 && Math.abs(y - t.y) < t.w / 2 + 4);
  const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  const center = () => { const [a, b = a] = drag.values(); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1]) || 1]; };
  let moved = false, origin = [0, 0], dragTime = 0;
  function drop() {
    if (!grab) return;
    if (grab.n && grab.kept) { // 手前にあるものほど、お気に入り
      const now = map.nodes.filter(n => n.home && n.want && n.t !== undefined).sort((p, q) => p.t - q.t).map(n => n.s.id), o = sorted(data.home).map(s => s.id), seats = o.flatMap((id, i) => now.includes(id) ? [i] : []);
      seats.forEach((at, i) => { o[at] = now[i]; }); map.home.order = o;
    }
    grab = held = null; saveHome(); request();
  }
  // 押すだけでも運べる
  function release(n) { carry = { id: n.s.id, x: W * .7, y: mid(), pull: 0, hold: true }; on.release(n.s); request(); }
  c.onpointerdown = e => {
    if (e.button) return;
    velocity = [0, 0]; tween = tween && tween.to.turn !== map.turn ? tween : null; // 角度を変えている途中は止めない
    c.setPointerCapture(e.pointerId);
    moved = !!drag.size; origin = pos(e); drag.set(e.pointerId, origin);
    if (mode === 'dasu') { if (drag.size === 1 && !gone && !(carry && carry.hold)) { const n = hit(...origin); pick = n && n.home ? n : null; } return; }
    if (editing) { if (drag.size === 1 && !tween) grabAt(...origin); return; }
    drop();
  };
  c.onpointermove = e => {
    const p = pos(e);
    if (pass) return;
    look.tx = e.pointerType === 'mouse' ? p[0] / W * 2 - 1 : 0; look.ty = e.pointerType === 'mouse' ? p[1] / H * 2 - 1 : 0;
    if (!drag.has(e.pointerId)) { c.style.cursor = onPane(...p) || (mode === 'taizai' ? targetAt(...p) : hit(...p)) ? 'pointer' : 'grab'; return; }
    if (!moved && Math.hypot(p[0] - origin[0], p[1] - origin[1]) < 5) return;
    dragTime = performance.now(); moved = true; c.style.cursor = 'grabbing';
    if (mode === 'dasu') { if (pick && pick.s.draft) { carry = { id: pick.s.id, x: p[0], y: p[1], pull: carry ? carry.pull : 0 }; request(); } return; }
    if (editing) { if (grab) grabMove(...p); return; }
    if (tween) return;
    const a = center(); drag.set(e.pointerId, p);
    const b = center();
    velocity = motion && drag.size === 1 ? [b[0] - a[0], b[1] - a[1]].map(v => clamp(v, -24, 24)) : [0, 0];
    scale(b[2] / a[2], a[0], a[1], b[0] - a[0], b[1] - a[1]);
  };
  c.onpointercancel = e => { drag.delete(e.pointerId); pick = null; request(); drop(); };
  c.onpointerup = e => {
    if (!drag.delete(e.pointerId)) return;
    if (mode === 'dasu') {
      const n = pick; pick = null; c.style.cursor = 'grab'; request();
      if (!n) return;
      if (!n.s.draft) on.already(n.s); else if (!moved) release(n); else if (carry && carry.x > W / 2) { carry.hold = true; on.release(n.s); }
      return;
    }
    drop();
    if (performance.now() - dragTime > 100) velocity = [0, 0];
    c.style.cursor = 'grab'; request();
    if (moved && mode === 'home' && !editing && pages > 1 && Math.abs(cam.z / homeZoom() - 1) < .06) { const dx = pos(e)[0] - origin[0]; if (Math.abs(dx) > 70) turn(map.tab, clamp(map.page - Math.sign(dx), 0, pages - 1)); }
    if (moved || editing) return;
    if (mode === 'taizai') { if (targetAt(...pos(e))) openStay(); return; }
    if (pass) return;
    if (onPane(...pos(e))) { on.goto(world === 'home' ? 'hyoryu' : 'home'); return; }
    const n = hit(...pos(e));
    if (n) visit(n);
  };
  c.addEventListener('wheel', e => { e.preventDefault(); if (!pass && !editing && mode !== 'dasu' && (!tween || tween.to.turn === map.turn)) scale(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .002)), ...pos(e)); }, { passive: false });
  c.onkeydown = e => {
    const k = e.key, far = n => Math.hypot(n.sx - W / 2, n.sy - mid());
    if (mode === 'dasu') { const n = map.nodes.find(n => n.home && n.s.draft); if (k === 'Enter') { if (n) release(n); else on.put(); e.preventDefault(); } return; }
    if (editing) {
      const q = block(), arrows = { ArrowLeft: [-.04, 0], ArrowRight: [.04, 0], ArrowUp: [0, .04], ArrowDown: [0, -.04] }[k];
      if (k === 'Enter') { const list = map.home.room.blocks; sel = list.length ? list[(list.indexOf(q) + 1) % list.length].id : null; request(); } // Enter で、次の台を選ぶ
      else if (k === 'Escape') edit(false);
      else if (q && (arrows || '+=-'.includes(k))) { remember(); if (arrows) moveBlock(q, q.u + arrows[0], q.t + arrows[1]); else q.h = clamp(q.h + (k === '-' ? -.06 : .06), .06, 1.7); saveHome(); settle(); }
      else if (q && k === 'Delete') removeBlock();
      else return;
      e.preventDefault(); return;
    }
    if (k === 'Enter') { if (mode === 'taizai') openStay(); else if (visible.length) visit(visible.reduce((a, b) => far(a) < far(b) ? a : b)); }
    else if (k === 'Home') overview();
    else if ('+=-'.includes(k)) scale(k === '-' ? .65 : 1.55);
    else if (k.startsWith('Arrow')) scale(1, W / 2, mid(), (k === 'ArrowLeft') * 60 - (k === 'ArrowRight') * 60, (k === 'ArrowUp') * 60 - (k === 'ArrowDown') * 60);
    else return;
    e.preventDefault();
  };
  function resize() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || (w === W && h === H)) { request(); return; }
    const turned = W && (W !== w || H !== h);
    W = w; H = h; mobile = W < 720;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    c.width = W * ratio; c.height = H * ratio; ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (mode) arrange();
    if (turned && mode === 'home' && !pass) { fly(0, 0, homeZoom(), 1); } // 画面の大きさが変わったら、部屋を合わせ直す
    request();
  }
  new ResizeObserver(resize).observe(box);

  return {
    box, request, edit,
    launch(s) { gone = { s, x: carry ? carry.x : W * .7, y: carry ? carry.y : mid(), time: performance.now() + 450 }; carry = null; request(); },
    nextOf, rectOf, paneRect, rank,
    from(x, y) { const b = box.getBoundingClientRect(); enter = [x - b.left, y - b.top]; }, // 次に加わる「好き」が、現れる場所
    focus(x, y) { const b = box.getBoundingClientRect(); c.style.transformOrigin = `${x - b.left}px ${y - b.top}px`; }, // 近づいていく先
    // ページを移る。同じページで中身だけ変わったときは、見ている場所を動かさない。
    go(to, d, again) {
      const from = mode, size = room.b, was = W ? main() : null;
      mode = to; data = d;
      if (to !== 'home') editing = sorting = false;
      const fresh = to === 'home' && map.built && d.home.find(s => !map.nodes.some(n => n.home && n.s.id === s.id)); // 増えたものがあるページを開く
      if (fresh) { map.tab = 'all'; map.added = fresh.id; }
      resize(); arrange();
      spot = d.chosen; chrome = '';
      if (!sheet.open && carry) carry.hold = false; // 理由を書かずに閉じたら、部屋へ戻る
      if (to === from && !again) { if (to === 'home' && size !== room.b && !tween) fly(0, 0, homeZoom()); request(); return; }
      arrival = performance.now(); dusk = from === 'ginga' || from === 'hyoryu';
      if (to === 'ginga' || to === 'taizai') { pass = null; swing = 0; }
      if (to === 'dasu') {
        back = from === 'hyoryu' ? 'hyoryu' : 'home';
        if (from !== 'home' && from !== 'hyoryu') { world = 'home'; map.turn = 0; Object.assign(cam, { x: 0, y: 0, z: homeZoom() }); if (!from) swing = 1; }
        pass = tween = null; velocity = [0, 0]; request(); return;
      }
      if (to === 'ginga') { back = from === 'hyoryu' ? 'hyoryu' : 'home'; wholeGalaxy(from ? 2200 : 1); }
      else if (to === 'taizai') fly(STAY.x, STAY.y, STAY.z, from ? 1500 : 1);
      else {
        const next = to === 'home' ? 'home' : 'drift', [x, y, z] = to === 'home' ? [0, 0, homeZoom()] : [0, 0, wholeSea()];
        if (from === 'dasu') { world = next; tween = pass = null; map.turn = 0; Object.assign(cam, { x, y, z }); }
        else if (motion && next !== world && (from === 'home' || from === 'hyoryu') && map.turn < .01) {
          pass = { from: world, view: was, time: performance.now() }; world = next; tween = null; velocity = [0, 0]; map.turn = 0;
          Object.assign(cam, { x, y, z });
        } else { pass = null; world = next; fly(x, y, z, from ? (from === 'ginga' ? 2200 : 1200) : 1); }
      }
      request();
    }
  };
}
