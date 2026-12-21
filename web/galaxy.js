'use strict';
// 自分の空間（HOME）、漂流空間、銀河空間、滞在空間を描く。どれも同じひとつの世界で、見る場所と角度が違うだけ。
const SERIF = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP",serif';
const MOODS = ['静けさ', '不完全な美', '懐かしさ', '余白', '遊び心', '時間の痕跡', '素材の温かさ', '偶然性', '儚さ'];
const HAZE = '#d4d4d4'; // 漂流空間と銀河空間の、明るい灰色（style.css の .haze と同じ）
const TINT = ['255,255,255', '244,247,250', '255,250,242']; // 星の白の、わずかな違い。分類の意味はない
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
  if (n >= 34) return { file: `img/p${n}.webp`, count: 1, col: 0, row: 0 }; // 白抜きのプロダクトは、細部まで見えるように1点ずつ
  const b = n >= 9, count = b ? 5 : 3, k = b ? n - 9 : n;
  return { file: b ? 'img/photos-b.jpg' : 'img/photos-a.jpg', count, col: k % count, row: Math.floor(k / count) };
}
function imageOf(s, done) {
  const src = s.photo || (s.sheet === undefined ? '' : sheetOf(s.sheet).file);
  if (!src) return null;
  const key = s.photo ? s.id : src;
  let img = images.get(key);
  if (!img) { img = new Image(); img.src = src; images.set(key, img); }
  if (!img.complete && done) img.addEventListener('load', done, { once: true }); // 同じ done は、重ねて頼んでも1回だけ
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
// 自分の空間の形。w, h は部屋の幅と高さ。win は丸窓の左右の位置。blocks は白い台：u は左右（-1〜1）、t は奥行き（0が手前、1が奥、1.28が奥の壁）、
// w と d はその半分の幅と奥行き、h は高さ（2で天井まで）。seats は、その部屋に似合う置き場所（種類ごとに、お気に入りから順に使う）。
// chair・desk・plant・goods は [左右, 奥行き]、light（吊るす照明）は [左右, 奥行き, 床からの高さ]、wall（壁に掛けるもの）は [左右, 高さ]
const slab = (id, l, r, n, f, h) => ({ id, u: (l + r) / 2, w: (r - l) / 2, t: (n + f) / 2, d: (f - n) / 2, h });
// 円い台。w は左右の半径、d は奥行きの半径（同じくらいの数にすると、まるく見える）
const drum = (id, u, t, w, h, d = w * 1.05) => ({ id, u, t, w, d, h, round: true });
const ROOMS = {
  mado: { name: '丸窓の間', win: .38, blocks: [
    slab('a', -.98, -.1, .42, 1.28, .14), slab('b', -.98, -.4, 1.06, 1.28, .62), // 小上がりと、壁ぎわの棚
    slab('c', .1, .66, .56, 1.28, .15), slab('d', .1, .66, .7, 1.28, .3), slab('e', .1, .66, .84, 1.28, .45), slab('f', .1, .66, .98, 1.28, .6), // 丸窓へ上がる階段
    slab('g', .84, 1, .86, 1.28, 2.4), drum('h', .14, .16, .24, .09), drum('i', -.24, 1.02, .062, .66), drum('j', -.2, .8, .062, .4)], // 柱、いちばんのお気に入りの舞台、小物の展示台
    wide: { desk: [[-.56, .6], [.66, .2], [-.42, .1]], chair: [[.14, .15], [-.84, .62], [-.28, .54], [.86, .42]], light: [[-.56, .66, 1.24], [.66, .24, 1.2], [.02, .98, 1.55], [-.8, .9, 1.5]], plant: [[-.82, .14], [.78, .66], [-.94, .9], [.02, .62]], goods: [[-.24, 1.02], [-.2, .8], [-.62, 1.17], [.55, .77], [-.84, 1.17]], wall: [[-.62, 1.4], [-.02, 1.36], [-.36, 1.44]] },
    narrow: { desk: [[-.5, .56], [.62, .22]], chair: [[.14, .14], [-.72, .78], [-.3, .5]], light: [[-.5, .6, 1.16], [.1, .9, 1.45]], plant: [[-.6, .1], [.76, .6]], goods: [[-.24, 1.02], [-.7, 1.17], [-.2, .8]], wall: [[-.66, 1.42], [-.3, 1.46]] } },
  engawa: { name: '縁側の間', win: -.3, blocks: [
    slab('a', -1, 1, .56, 1.28, .18), slab('b', -.6, 0, .44, .56, .09), // 部屋いっぱいの縁側と、踏み石
    slab('c', -.64, .04, 1, 1.28, .46), slab('d', -.98, -.76, .92, 1.28, 2.4), slab('e', .3, .35, .8, 1.28, 2.4), slab('f', .35, 1, 1.08, 1.28, .74), drum('g', .34, .2, .25, .08), drum('h', .2, .96, .06, .62)], // 丸窓の前の床の間、柱、棚、円い舞台、展示台
    wide: { desk: [[.66, .72], [-.62, .16], [.02, .1]], chair: [[.34, .18], [-.3, .74], [.9, .7], [-.24, .1]], light: [[.66, .76, 1.24], [-.62, .2, 1.18], [.1, .9, 1.5], [.86, .9, 1.45]], plant: [[-.68, .8], [.84, .16], [.12, .74], [-.92, .3]], goods: [[.2, .96], [-.12, 1.1], [.62, 1.17], [.86, 1.17], [-.5, 1.1]], wall: [[.66, 1.44], [.18, 1.4], [.86, 1.5]] },
    narrow: { desk: [[.62, .74], [-.5, .16]], chair: [[.34, .16], [-.3, .74], [.86, .5]], light: [[.6, .76, 1.2], [-.4, .6, 1.5]], plant: [[-.68, .74], [.84, .04]], goods: [[.2, .96], [-.1, 1.1], [.7, 1.17]], wall: [[.68, 1.46], [.18, 1.46]] } },
  dandan: { name: '円い舞台の間', win: 0, blocks: [
    drum('a', 0, 1.2, .94, .12, .8), drum('b', 0, 1.2, .74, .24, .62), drum('c', 0, 1.2, .54, .36, .44), drum('d', 0, 1.2, .34, .48, .26), drum('e', -.72, .96, .062, .62), drum('f', .72, .96, .062, .44)], // 丸窓へ集まる、半円の大きな段と、展示台
    wide: { desk: [[-.5, .18], [.36, .52], [.62, .12]], chair: [[-.02, .5], [.1, .14], [-.44, .66], [.88, .4]], light: [[-.5, .22, 1.2], [.36, .56, 1.28], [-.6, .8, 1.5], [.5, .95, 1.6]], plant: [[-.9, .66], [.92, .72], [-.86, .12], [.42, .9]], goods: [[-.72, .96], [.72, .96], [-.2, 1.08], [.2, 1.08], [0, 1.02]], wall: [[-.66, 1.36], [.66, 1.36], [.5, 1.5]] },
    narrow: { desk: [[-.42, .12], [.4, .58]], chair: [[0, .5], [.4, .06], [-.5, .74]], light: [[-.4, .16, 1.16], [.5, .7, 1.4]], plant: [[.82, .56], [-.84, .5]], goods: [[-.72, .96], [.72, .96], [0, 1.04]], wall: [[-.66, 1.4], [.66, 1.4]] } }
};
const roomOf = (kind = 'mado') => ({ kind, v: 2, w: 1, h: 1, win: ROOMS[kind].win, blocks: ROOMS[kind].blocks.map(q => ({ ...q })) });
const WINDOW = { r: .46, foot: .34 }; // 丸窓の大きさと、下の端の高さ（部屋の高さの半分が1）
const SCALE = { chair: 1.05, desk: 1.16, light: .82, plant: 1.22, goods: .56, photo: .9 }; // 種類ごとの、見た目の大きさ
const map = { nodes: [], cam: { x: 0, y: 0, z: 1 }, turn: 0, seen: new Set(), home: { kind: 'fav', place: {}, spot: {}, how: {}, room: roomOf() }, tab: 'all', page: 0, built: false }; // home.kind：並べ方 / tab：見ている種類 / page：棚の何ページ目か
const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* 覚えられなくても使える */ } };
try {
  const h = JSON.parse(localStorage.getItem('yoinn.home.v1'));
  if (h && h.place) map.home = { ...h, spot: h.room && h.room.kind ? h.spot || {} : {}, how: h.how || {}, room: h.room && Array.isArray(h.room.blocks) && (h.room.kind || h.room.blocks.map(q => q.id).join('') !== 'abcde') ? { win: .38, kind: 'mado', ...h.room } : roomOf(), kind: ['type', 'from', 'time'].includes(h.kind) ? h.kind : 'fav' }; // fav：お気に入りの順（order）
} catch { /* 上と同じ */ }
{ // 段の形を新しくしたので、前の部屋をそのまま使っていた人は、新しい部屋に替える（自分で台を作り変えた部屋と、自分で動かした家具と窓の場所は、そのまま）
  const OLD = { mado: '.16,.7,.15,.3,.45,.6,2.4', engawa: '.2,.1,.5,2.4,2.4,.78', dandan: '.16,.32,.48,.64' }, r = map.home.room;
  if (r.v !== 2) { if (r.blocks.map(q => String(q.h).replace(/^0/, '')).join() === OLD[r.kind]) { map.home.room = { ...roomOf(r.kind), ...(map.home.moved ? Object.fromEntries(['w', 'h', 'win', 'wy', 'ws'].filter(k => Number.isFinite(r[k])).map(k => [k, r[k]])) : {}) }; if (!map.home.moved) map.home.spot = {}; } else r.v = 2; }
}
const saveHome = () => map.trial || keep('yoinn.home.v1', JSON.stringify(map.home));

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
  const dock = el('div', { className: 'pathbar' }), tray = el('div', { className: 'tray', hidden: true, role: 'group', 'aria-label': '台と部屋を選ぶ' }), shelf = el('div', { className: 'shelf', hidden: true }); // shelf：自分の空間の見出しと、種類の切り替え
  let tools;
  const lead = el('div', { className: 'intro', hidden: true }), stock = el('div', { className: 'tray stock', hidden: true, role: 'group', 'aria-label': '見本のプロダクト' });
  const box = el('section', { className: 'space' }, c, lead, stock, shelf, place, left, right, hint, tray, dock,
    tools = el('div', { className: 'tools' }, btn('−', () => scale(.56, W / 2, mid(), 0, 0, true), '縮小'), out,
      btn('＋', () => scale(1.8, W / 2, mid(), 0, 0, true), '拡大'), btn('全体', () => overview())));
  const ctx = c.getContext('2d'), cam = map.cam, motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let mode = '', back = 'home', data = { home: [], wild: [], groups: [], spaces: [], unmet: 0, chosen: 0 };
  let groups = [], room = { a: .45, b: .3, top: .3 }, pages = 1, kinds = [], look = { x: 0, y: 0, tx: 0, ty: 0 }, wide = 1, dusk = false, spot = 0, targets = [], arrival = 0, editing = false, sorting = false, held = null, maybe = null, calm_ = [0, 0]; // maybe：押しているもの。動かしはじめたら、つかむ
  let world = 'home', view = {}, pass = null, grow = 0; // いまいる世界、描くときの視点、通り抜けている途中、窓の開きぐあい
  // 「好き」を出す場面：90度まわって、部屋の断面と漂流空間が左右に並ぶ。swing は回りぐあい
  // 部屋を見る向き。yaw は左右、pitch は見おろす角度。t のつくほうへ、なめらかに動く
  const deep3 = createRoom3d(), SEE = { yaw: 0, pitch: .27 }, FROM_ABOVE = { yaw: 0, pitch: .38 }, orb = { vx: 0, vy: 0, yaw: motion ? .5 : SEE.yaw, pitch: motion ? .52 : SEE.pitch, // プロダクトは写真なので、写真がいちばん正しく見える正面から見る
     ty: SEE.yaw, tp: SEE.pitch, x: 0, y: 0 }, solid3 = () => !!deep3 && deep3.ok;
  let baking = false;
  let enter = null, swing = 0, pick = null, carry = null, gone = null;
  let W = 0, H = 0, mobile = false, raf = 0, tween = null, velocity = [0, 0], last = 0, clock = 0, timer, visible = [], chrome = '';
  const drag = new Map();
  const request = () => { if (!raf && box.isConnected) raf = requestAnimationFrame(draw); };

  // ---- 座標 ----
  const sharp = () => { const d = devicePixelRatio || 1; return Math.min(3, Math.max(d, Math.min(2, Math.sqrt(9e6 / (W * H || 1))))); }; // 画面1点を、いくつの点で描くか。少なくとも2倍で描いて縮めるので、輪郭がなめらか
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
  // 部屋の中の点を、見る向きのぶんだけ、部屋のまん中を軸に回す。un は、その逆
  // LENS は遠近の強さ（0 で遠近なし、1 で部屋のすぐ前から見た強さ）。遠くから望遠で撮ったように弱くして、写真のプロダクトとそろえる
  const LENS = .28, nearOf = (Z, go = 0) => 1 - (solid3() ? LENS : 1) * (1 - Z) - go, EYE = () => solid3() ? 1 - 1 / LENS : 0; // EYE は、目の場所
  const spinTo = (yaw, pitch) => { const far = mobile ? .5 : .72; orb.ty = clamp(yaw, -far, far); orb.tp = clamp(pitch, .04, .56); }, turned = () => solid3() && !editing && (Math.abs(orb.ty - SEE.yaw) > .07 || Math.abs(orb.tp - SEE.pitch) > .07), front_ = () => { orb.ty = SEE.yaw; orb.tp = SEE.pitch; request(); };
  const PD = .72, turned_ = v => { const k = solid3() ? 1 - (v.flat || 0) : 0; return [(orb.yaw + orb.x) * k + map.turn * .7 * !!k, (orb.pitch + orb.y) * k]; };
  function spun(x, y, D, v = view) { const [q, p] = turned_(v), c = Math.cos(q), s = Math.sin(q), C = Math.cos(p), S = Math.sin(p), py = room.b * .5, Y = y - py, Z = ROOM_L * (D - PD), X = x * c + Z * s, z = Z * c - x * s; return [X, Y * C - z * S + py, PD + (Y * S + z * C) / ROOM_L]; }
  function unspun(x, y, D, v = view) { const [q, p] = turned_(v), c = Math.cos(q), s = Math.sin(q), C = Math.cos(p), S = Math.sin(p), py = room.b * .5, Y = y - py, Z = ROOM_L * (D - PD), z = Z * C - Y * S; return [x * c - z * s, Y * C + Z * S + py, PD + (x * s + z * c) / ROOM_L]; }
  function put3(v, x, y, D) { const [X, Y, Z] = spun(x, y, D, v), near = nearOf(Z, v.go); if (near < .04) return [-9999, -9999, 0]; const k = v.k / near; return [v.cx + (X - v.x) * k, v.cy + (Y - v.y) * k, k]; }
  // 画面の点から部屋の中へのびる線。axis（0 左右、1 上下、2 奥行き）が value になる所を返す
  function ray(px, py, axis, value, v = main()) { const x = (px - v.cx) / v.k, y = (py - v.cy) / v.k, a = unspun(v.x, v.y, EYE(), v), b = unspun(v.x + x, v.y + y, 1, v), t = (value - a[axis]) / (b[axis] - a[axis] || 1e-6); return t > 0 ? a.map((q, i) => q + (b[i] - q) * t) : null; }
  function fly(x, y, z, time = 900, turn = mode === 'ginga' ? 1 : 0) {
    velocity = [0, 0];
    tween = { from: { ...cam, turn: map.turn }, to: { x, y, z: clamp(z, .12, 12), turn }, time: performance.now(), duration: motion ? time : 1 };
    request();
  }
  // 奥の壁が、画面の高さの半分あまりに見える大きさ
  const homeZoom = () => .56 * vh() / (2 * room.b * unit());
  const stand = (time, on_ = editing) => solid3() && on_ ? fly(0, room.b * (mobile ? .3 : .5), homeZoom() * (mobile ? .88 : .8), time) : fly(0, 0, homeZoom(), time); // 模様替えのときは少し下がって、道具箱のぶんを空ける
  // 自分の空間では、マウスの向きと時間で、少しだけ視点が動く（奥行きがわかるように）
  // つかんでいる間は、部屋が動かないように視点を止める
  const gaze = i => held || grab ? calm_[i] : calm_[i] = world === 'drift' && mode === 'hyoryu' && motion ? (1 - side) * (i ? look.y * .05 : look.x * .08) : world === 'home' && !editing && motion && !solid3() ? (1 - side) * room.b * (i ? look.y * .1 + Math.cos(clock * .9) * .02 : look.x * .16 + Math.sin(clock * 1.1) * .05) : 0;
  const back_off = () => world === 'home' && solid3() && !editing ? 1 - (mobile ? .24 : .16) * Math.min(1, Math.hypot(orb.yaw / (mobile ? .5 : .72), Math.max(0, orb.pitch - SEE.pitch) / .3)) : 1; // 回したぶんだけ、少し引いて全体を見せる
  const main = () => ({ x: cam.x + gaze(0) + (world === 'home' && solid3() ? ROOM_L * (.46 - PD) * Math.sin(orb.yaw) : 0), y: cam.y + gaze(1), k: unit() * cam.z * back_off(), cx: W / 2, cy: mid() });
  const edge = i => i ? 1.04 / wide : 1.04 * wide; // 漂流空間の広がり
  const wholeSea = () => Math.min(vw() / (edge(0) + .12), (vh() - (mobile ? 90 : 20)) / (edge(1) + .06)) / 2 / unit(); // 漂流空間の全体が見える拡大率
  // 窓：もう一方の世界の全体が、小さく見えている
  const pane = () => world === 'home' ? windowOf(main()) : pane_();
  const pane_ = () => mobile ? { x: W - 58, y: H - 212, r: 44 } : { x: W - 122, y: H * .5, r: 84 };
  // 自分の空間の奥の壁にある丸窓。その向こうに、漂流空間が広がっている
  // win と wy は動かした位置、ws は変えた大きさ。細い部屋では、はじめから小さい
  const baseR = () => Math.min(WINDOW.r * room.b, room.a * .42), winR = () => Math.min(baseR() * (+map.home.room.ws || 1), Math.min(room.a, (room.b + room.top) / 2) * .97);
  const spotOf = () => { const s = map.home.room, r = winR(); return [clamp((+s.win || 0) * room.a, r - room.a, room.a - r), clamp(Number.isFinite(s.wy) ? s.wy * room.b : WINDOW.foot * room.b - baseR(), r - room.top, room.b - r)]; };
  const windowOf = v => { const [x, y] = spotOf(), [X, Y, k] = put3(v, x, y, 1); return { x: X, y: Y, r: winR() * k }; };
  const other = () => world === 'home' ? 'drift' : 'home';
  const peek = w => { const o = pane(); return { x: 0, y: 0, k: o.r / (w === 'home' ? room.b * 2.9 : Math.max(edge(0), edge(1)) * .8), cx: o.x, cy: o.y, small: true, span: o.r }; };
  const open = () => !pass && !swing && !editing && map.turn < .01 && (mode === 'home' || mode === 'hyoryu');
  const onPane = (x, y) => open() && Math.hypot(x - pane().x, y - pane().y) < pane().r + 6;
  function overview() {
    if (mode === 'ginga') { wholeGalaxy(); return; }
    if (mode === 'taizai') { fly(STAY.x, STAY.y, STAY.z); return; }
    if (world === 'home') { Object.assign(orb, { ty: SEE.yaw * (mobile ? .6 : 1), tp: SEE.pitch }); fly(0, 0, homeZoom()); return; }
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
  const roundR = q => q.w * Math.max(room.a, .55), wideOf = q => q.round ? roundR(q) / room.a : q.w, deepOf = q => q.round && solid3() ? roundR(q) / (geo.far - geo.near) / ROOM_L : q.d; // 円い台は、部屋の形が変わっても真円
  const heightAt = (u, t) => map.home.room.blocks.reduce((h, q) => (q.round ? Math.hypot((u - q.u) / wideOf(q), (t - q.t) / deepOf(q)) <= 1 : Math.abs(u - q.u) <= q.w && Math.abs(t - q.t) <= q.d) ? Math.max(h, q.h) : h, 0);
  function sorted(items) {
    const { kind, order = [] } = map.home, mine = items.filter(s => !s.got), age = s => s.got ? mine.findIndex(m => m.id === s.with) - .5 : mine.indexOf(s);
    const seat = s => { const i = order.indexOf(s.id); return i < 0 ? -1 : i; }; // 新しく増えたものは、まず手前に
    const by = { type: s => ORDER.indexOf(typeOf(s)), from: s => +!!s.got, time: () => 0, fav: seat }[kind] || (() => 0);
    return [...items].sort((p, q) => by(p) - by(q) || age(p) - age(q));
  }
  function homeSeats(items) {
    const b = .3, k = .56 * vh() / (2 * b), shape = map.home.room;
    room = { a: W * (W < 520 ? .36 : solid3() ? .345 : .3) / k * shape.w, b, top: b * shape.h };
    const things = items.filter(isCut), photos = items.filter(s => !isCut(s)), has = ORDER.filter(t => things.some(s => typeOf(s) === t));
    kinds = [['all', 'すべて', things.length || photos.length], ...has.map(t => [t, KINDS[t], things.filter(s => typeOf(s) === t).length]), ...(photos.length && things.length ? [['photo', '写真', photos.length]] : [])];
    if (!kinds.some(t => t[0] === map.tab)) map.tab = 'all';
    const list = sorted(map.tab === 'all' ? things.length ? things : photos : map.tab === 'photo' ? photos : things.filter(s => typeOf(s) === map.tab)), n = list.length;
    const sizeAt = W < 520 ? 0 : mobile ? 1 : 2, full = [7, 10, 16][sizeAt], quota = [{ chair: 2, desk: 1, light: 1, plant: 1, goods: 2 }, { chair: 2, desk: 2, light: 2, plant: 2, goods: 2 }, { chair: 3, desk: 3, light: 3, plant: 3, goods: 4 }][sizeAt];
    // ひとつのページが、ひとつの部屋の場面になるように、いろいろな種類を混ぜる
    const sheets = [], rest = [...list], mixed = map.tab === 'all' && map.home.kind !== 'type';
    while (rest.length) {
      const some = mixed ? Object.entries(quota).flatMap(([t, m]) => rest.filter(s => typeOf(s) === t).slice(0, m)) : [];
      for (const s of rest) if (some.length < full && !some.includes(s)) some.push(s);
      sheets.push(rest.filter(s => some.includes(s))); rest.splice(0, rest.length, ...rest.filter(s => !some.includes(s)));
    }
    pages = Math.max(1, sheets.length); if (map.added) { map.page = Math.max(0, sheets.findIndex(p => p.some(s => s.id === map.added))); map.added = null; spots.clear(); } map.page = clamp(map.page, 0, pages - 1);
    const eye = H / 2 - (mobile ? 24 : 8) - H * .165, top = mobile ? 92 : 76, low = H - (mobile ? 84 : 96), here = sheets[map.page] || [];
    geo = { near: b * k / (low - eye), far: 1 / 1.14 };
    // 部屋の中の場所が、画面のどこに見えるか（いつもの向きから見たとき）
    const C = Math.cos(SEE.pitch), S = Math.sin(SEE.pitch), seen = (x, y, D) => { if (!solid3()) return [W / 2 + x * k / D, eye + y * k / D, k / D]; const Y = y - b * .5, Z = ROOM_L * (D - PD), m = k / nearOf(PD + (Y * S + Z * C) / ROOM_L); return [W / 2 + x * m, eye + (Y * C - Z * S + b * .5) * m, m]; };
    if (solid3()) { let l = .12, r = .6; for (let i = 0; i < 24; i++) { const D = (l + r) / 2; if (seen(0, b, D)[1] > low) l = D; else r = D; } geo.near = r; } // いちばん手前の席が、画面の下にちょうど入る奥行き
    const px = clamp(Math.sqrt(W * (low - top) * .3 / Math.max(here.length, 1)) / (solid3() ? 1.16 : 1.42), 40, solid3() ? mobile ? 116 : 172 : mobile ? 92 : 134);
    const key = [W, H, map.tab, map.page, shape.kind].join(); if (key !== spotKey) { spots.clear(); spotKey = key; }
    const own = map.tab === 'all' ? map.home.spot : {}, seats = ROOMS[shape.kind][sizeAt ? 'wide' : 'narrow'], taken = [], at = new Map();
    const o = { x: W / 2 + shape.win * room.a * k, y: eye + spotOf()[1] * k, r: winR() * k };
    const how = new Map(here.map(s => [s.id, howOf(s)])), sizeOf = s => px / k * (how.get(s.id) === 'desk' ? .74 : how.get(s.id) === 'wall' ? .92 : SCALE[typeOf(s)]);
    const stand = (s, { u, t, up }) => { const D = depth(t), [x, base, m] = seen(u * room.a, b * (1 - (up ?? heightAt(u, t))), D), q = sizeOf(s) * m; return { D, s: q, x, base, l: x - q * .38, r: x + q * .38, t: base - q * .86, b: base }; };
    const hidden = (q, t) => Math.max(0, ...shape.blocks.map(v => { const D = depth(v.t - deepOf(v)); if (v.t - deepOf(v) >= t || Math.abs(seen(v.u * room.a, b, D)[0] - q.x) > wideOf(v) * room.a * seen(0, b, D)[2] + q.s * .2) return 0; return clamp((q.base - seen(0, b * (1 - v.h), D)[1]) / q.s); })); // 手前の台にかくれる割合
    const lap = (p, q) => { const w = Math.min(p.r, q.r) - Math.max(p.l, q.l), h = Math.min(p.b, q.b) - Math.max(p.t, q.t); return w > 0 && h > 0 ? w * h / Math.min((p.r - p.l) * (p.b - p.t), (q.r - q.l) * (q.b - q.t)) : 0; };
    const reach = (s, t, u) => { const z = seen(0, b, depth(t))[2], m = Math.min(.97, (W / 2 - 4 - sizeOf(s) * z * .42) / z / room.a); return clamp(u, -m, m); }; // 画面からはみ出さない
    const set = (s, p) => { if (how.get(s.id) === 'wall') p = { ...p, t: back_(.995) }; at.set(s.id, p); // 壁の物は、画面の形が変わっても壁の表面に
      if (!p.on) taken.push(stand(s, p)); };
    const desks = here.filter(s => typeOf(s) === 'desk'), load = new Map(desks.map(s => [s.id, 0]));
    for (const s of here) { // 自分で動かしたものと、もう決めた場所
      const p = own[s.id] || spots.get(s.id), w = how.get(s.id);
      if (!p || (p.on ? !load.has(p.on) : (p.up !== undefined) !== (w === 'hang' || w === 'wall'))) continue;
      set(s, p); if (p.on) load.set(p.on, load.get(p.on) + 1);
    }
    const free = {}, pick_ = (name, s) => { // その部屋に似合う席を、順に使う
      free[name] ||= (seats[name] || []).map(p => name === 'wall' ? { u: p[0], t: back_(.995), up: p[1] } : { u: p[0], t: p[1], ...(p.length > 2 ? { up: p[2] } : {}) });
      const i = free[name].findIndex(p => taken.every(q => lap(q, stand(s, { ...p, u: reach(s, p.t, p.u) })) < .34)); if (i < 0) return null;
      const [p] = free[name].splice(i, 1); return { ...p, u: reach(s, p.t, p.u) };
    };
    const rank_ = s => ({ desk: 0, chair: 1, plant: 2 }[typeOf(s)] ?? 3); // 大きな家具から決める
    [...here].sort((p, q) => rank_(p) - rank_(q)).forEach(s => {
      if (at.has(s.id)) return;
      const w = how.get(s.id), type = typeOf(s), i = here.indexOf(s);
      let p = null;
      if (w === 'desk' || (w === 'floor' && type === 'goods')) { // 小物と手もとの照明は、机の上に
        const d = desks.filter(d => load.get(d.id) < (w === 'desk' ? 2 : 1)).sort((p, q) => load.get(p.id) - load.get(q.id))[0];
        if (d) { p = { on: d.id, dx: load.get(d.id) ? .24 : w === 'desk' ? -.16 : -.03 }; load.set(d.id, load.get(d.id) + 1); }
      }
      p ||= pick_(w === 'hang' ? 'light' : w === 'wall' ? 'wall' : type === 'light' ? 'goods' : type, s);
      if (!p) { // 席が足りないときは、かくれず重ならない所をさがす
        const roll = random([...s.id].reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0) | 0, 7 + (map.home.seed || 0) * 977)); roll(); roll();
        const want = here.length > 1 ? i / (here.length - 1) * .95 : .25;
        let top_ = -1e9;
        for (let j = 0; j < 260; j++) {
          const t = w === 'wall' ? back_(.995) : clamp(want + (roll() - .5) * .5), u = reach(s, t, roll() * 2 - 1), c = { u, t, ...(w === 'floor' || w === 'desk' ? {} : { up: 1.15 + roll() * .45 }) }, q = stand(s, c), foot = sizeOf(s) * .3 / room.a, h = heightAt(u, t);
          const step = c.up ? 0 : Math.max(Math.abs(heightAt(u - foot, t) - h), Math.abs(heightAt(u + foot, t) - h)), apart = Math.min(1, ...taken.map(p => Math.hypot(p.x - q.x, (p.base - q.base) * 1.5) / q.s));
          const v = -3 * taken.reduce((p, c) => p + lap(c, q), 0) - (c.up ? 0 : 4 * hidden(q, t)) - (step > .02 ? .9 : 0) - (!c.up && h > .9 ? 9 : 0) - 1.1 * Math.abs(t - want) - Math.max(0, top - q.t) / 30 + (h ? .22 : 0) + .5 * apart - (Math.abs(q.x - o.x) < o.r + q.s * .3 && q.t < o.y + o.r && q.b > o.y - o.r ? 1.5 : 0);
          if (v > top_) { top_ = v; p = c; }
        }
      }
      spots.set(s.id, p); set(s, p);
    });
    const done = here.map(s => {
      const p = at.get(s.id), size = sizeOf(s);
      if (p.on) { // 机の上。天板の高さは、机の写真から読む
        const d = desks.find(d => d.id === p.on), q = at.get(d.id), c = cutOf(d, relay), [cw, ch] = c ? cutBox(c, d, sizeOf(d)) : [1, .6].map(v => v * sizeOf(d)), D = depth(q.t) - .006;
        return { s, x: q.u * room.a + p.dx * sizeOf(d), y: b * (1 - heightAt(q.u, q.t)) - ch * (cw > ch * 1.6 ? .8 : .91) - size / 2, f: 1 / D, size, want: 1, u: q.u, t: q.t, hide: 0, how: 'on', on: p.on, dx: p.dx };
      }
      const w = p.up === undefined ? 'floor' : how.get(s.id);
      return { s, x: p.u * room.a, y: b * (1 - (p.up ?? heightAt(p.u, p.t))) - size / 2, f: 1 / depth(p.t), size, want: 1, u: p.u, t: p.t, hide: w === 'floor' ? hidden(stand(s, p), p.t) : 0, how: w };
    });
    sheets.forEach((list, p) => { if (p !== map.page) for (const s of list) done.push({ s, x: Math.sign(p - map.page) * W * .8 / k, y: 0, f: 1.5, size: px / k * SCALE[typeOf(s)], want: 0 }); });
    for (const s of items) if (!list.includes(s)) done.push({ s, f: 1.2, size: px / k * .6, want: 0 }); // ほかの種類のもの。その場で小さくなって消える
    return done;
  }
  // 照明は天井から吊るす。手もとの照明は机に、足のある照明は床に。時計や絵は壁に
  function howOf(s) {
    const type = typeOf(s), said = map.home.how[s.id];
    if (type === 'light') {
      if (said) return said;
      if (/デスク|テーブル|卓上|机/.test(s.name)) return 'desk';
      if (/スタンド|フロア|置き/.test(s.name)) return 'floor';
      const cut = cutOf(s, relay); return cut && footed(cut) ? 'floor' : 'hang';
    }
    if (type === 'goods') return said || (/時計|鏡|ミラー|絵|額|ポスター|壁/.test(s.name) ? 'wall' : 'floor');
    return 'floor';
  }
  const footed = cut => { // いちばん下が、離れた細い足になっているか
    if (cut.feet === undefined) { const y = Math.floor(cut.h * .88), d = cut.c.getContext('2d').getImageData(0, y, cut.w, 1).data; let runs = 0, on = false, sum = 0; for (let i = 3; i < d.length; i += 4) { const v = d[i] > 90; if (v && !on) runs++; on = v; sum += v; } cut.feet = runs > 1 && sum < cut.w * .2; }
    return cut.feet;
  };
  const relay = () => { if (mode) settle(); }; // 写真が届いて形がわかったら、置き直す
  // 台やプロダクトを動かしている間は、部屋の中だけを置き直す。now：すべらせずに、すぐ動かす
  function settle(now) {
    const seats = new Map(homeSeats(data.home).map(h => [h.s.id, h]));
    for (const n of map.nodes) { const h = n.home && seats.get(n.s.id); if (!h || !h.want) continue; Object.assign(n, { tx: h.x, ty: h.y, tf: h.f, sizeA: h.size, u: h.u, t: h.t, hide: h.hide, how: h.how, on_: h.on }); if (now) { n.ax = n.tx; n.ay = n.ty; n.f = n.tf; } }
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
    const sea = pane_(), zs = unit() * wholeSea(), gate = [(sea.x - W / 2) / zs, (sea.y - H / 2) / zs, sea.r / zs + .1]; // 自分の空間への窓のまわりはあける
    const taken = [], drift = (g, i) => {
      const roll = random(i * 977 + 31); roll();
      let best = [0, 0], score = -1e9;
      for (let j = 0; j < 70; j++) {
        const t = roll(), [x, y] = arm(t, j % 2), px = clamp(x + (roll() - .5) * .7, -1, 1) * wide, py = clamp(y + (roll() - .5) * .7, -1, 1) / wide;
        const v = Math.min(.42, ...taken.map(q => Math.hypot(q[0] - px, q[1] - py))) - .05 * Math.abs(t - (g + .5) / 9) - (Math.hypot(px - gate[0], py - gate[1]) < gate[2] ? .5 : 0);
        if (v > score) { score = v; best = [px, py]; }
      }
      taken.push(best);
      return best;
    };
    let order = 0;
    const put = (key, n) => { nodes.set(key, { key, tint: TINT[key.charCodeAt(key.length - 1) % 3], vol: VOL[nodes.size % VOL.length], deep: 0, sizeA: .11, sizeB: .105, showA: 1, showB: 0, bx: 0, by: 0, group: -1, ...n }); };
    for (const { s, x, y, f, size, qD, qy, want, u, t, hide, how, on: on_ } of home) { const p = old.get(s.id); put(s.id, { s, qD, qy, tx: x ?? (p && p.home ? p.tx : 0), ty: y ?? (p && p.home ? p.ty : 0), f: p && p.home && p.on > .02 ? p.f : f, tf: f, u, t, hide, how, on_, home: true, sizeA: size, want, on: p && p.home ? p.on : want });
      if (!(p && p.home) && want && motion && (data.intro || map.built)) Object.assign(nodes.get(s.id), { on: 0 }); } // 静かに現れる
    for (const s of data.wild) { const [tx, ty] = drift(moodsOf(s)[0], order++); put(s.id, { s, tx, ty, deep: order % 5 * .09 - .18 }); }
    const lights = Math.min(24, data.unmet - data.wild.filter(s => s.only).length);
    for (let i = 0; i < lights; i++) { const g = i * 4 % 9, [tx, ty] = drift(g, 200 + i); put('light' + i, { tx, ty, deep: i % 4 * .1 - .2, sizeA: .07, light: true, bx: Math.cos(i * 2.4) * (1.1 + i * .04) * wide, by: Math.sin(i * 2.4) * (1.1 + i * .04) / wide, showB: .5 }); }
    const guests = data.unmet < ENOUGH;
    SAMPLES.forEach((s, i) => { if (nodes.has(s.id)) return; const g = s.moods[0], [tx, ty] = PRODUCTS.includes(s) ? drift(g, 400 + i) : [0, 0]; put(s.id, { s, tx, ty, deep: i % 5 * .09 - .18, sizeA: .085 + i % 4 * .012, showA: guests && PRODUCTS.includes(s) ? 1 : 0, bx: tx * 1.1, by: ty * .5 }); });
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
        return Object.assign(n, { bx: x + (j ? seatOf(j, i)[0] : 0), by: y + (j ? seatOf(j, i)[1] : 0), group: i, showB: 1, sizeB: (j ? .105 : .15) * (isCut(s) ? 1.25 : 1) });
      });
      groups.push({ ...g, x, y, r, nodes: own });
    });
    for (const n of nodes.values()) {
      const p = old.get(n.key);
      if (p && !p.home === !n.home) { n.ax = p.ax; n.ay = p.ay; }
      else if (map.built && n.home && !data.intro) { const o = pane(), [ex, ey] = enter || [o.x, o.y], k = unit() * homeZoom(); [n.ax, n.ay] = n.s.got ? [(ex - W / 2) / k / n.f, (ey - mid()) / k / n.f] : [0, 0]; enter = null; } // 届いたものは、窓の向こうからやって来る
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
  const dust = Array.from({ length: 1700 }, (_, i) => {
    const field = i % 4 === 0, [ax, ay] = arm(noise(), (i >> 2) % 2), loose = .16 + noise() * .3;
    const x = field ? (noise() - .5) * 4.4 : ax + bell() * loose * 1.6, y = field ? (noise() - .5) * 4.4 : ay + bell() * loose * 1.6, [bx, by] = field ? [y, -x] : tilt(x, y);
    return { x, y, bx, by: by + (field ? 0 : bell() * .07), d: field ? -.3 - noise() * .3 : (i % 5 - 2) * .06, r: noise() ** 2.4, c: TINT[i % 3], beat: noise() * 6 };
  });
  // 明るい灰色の空。細かな白い粒が、渦を巻いて流れる。写真ではなく、ここで描いている
  const lattice = Array.from({ length: 4096 }, noise);
  const soft = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j), at = (a, b) => lattice[(a & 63) + (b & 63) * 64]; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  const billow = (x, y) => { let sum = 0, a = .5; for (let i = 0; i < 5; i++) { sum += a * soft(x, y); x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; a *= .5; } return sum / .97; };
  function airAt(x, y) { // その場所の、明るさと、白い粒の多さ
    const a = billow(x * 1.5 + 3, y * 1.5 + 9), b = billow(x * 1.5 + 31, y * 1.5 + 17), X = x * 1.25 + a * 2.6, Y = y * 1.9 + b * 2.6; // 流れをゆがめて、渦にする
    const m = billow(X, Y), ridge = Math.max(0, 1 - Math.abs(m - .5) * 9) ** 1.7, where = clamp(billow(x * 1.1 + 50, y * 1.1 + 40) * 3.4 - 1.15), veil = clamp(billow(X * 1.7 + 8, Y * 1.7 + 4) * 2.6 - 1.05);
    return [clamp(.2 + .42 * (m - .3) + .36 * ridge * where + .3 * veil * where), clamp(.025 + 1 * ridge * where + .5 * veil * where * where)];
  }
  const AIR = [[196, 196, 197], [207, 207, 208], [216, 216, 216], [229, 229, 229], [247, 247, 247]];
  let sky = null, skyKey = '';
  function makeSky() {
    const ratio = c.width / W || 1, key = [W, H, ratio].join(); if (key === skyKey) return; skyKey = key;
    const w = Math.round(W * 1.3), h = Math.round(H * 1.3), fogW = 260, fogH = Math.max(120, Math.round(260 * h / w)), fog = el('canvas', { width: fogW, height: fogH }), f = fog.getContext('2d'), img = f.createImageData(fogW, fogH);
    const many = new Float32Array(fogW * fogH), aspect = 2 / Math.sqrt(w * h);
    for (let j = 0; j < fogH; j++) for (let i = 0; i < fogW; i++) {
      const air = airAt(i / fogW * w * aspect, j / fogH * h * aspect), t = air[0] * 3.999, q = Math.floor(t), r = t - q, at = (i + j * fogW) * 4; many[i + j * fogW] = air[1];
      for (let l = 0; l < 3; l++) img.data[at + l] = AIR[q][l] + (AIR[q + 1][l] - AIR[q][l]) * r; img.data[at + 3] = 255;
    }
    f.putImageData(img, 0, 0);
    sky = el('canvas', { width: Math.round(w * ratio), height: Math.round(h * ratio) }); const g = sky.getContext('2d'); g.scale(ratio, ratio); g.imageSmoothingQuality = 'high'; g.drawImage(fog, 0, 0, w, h);
    const at = (u, v) => many[Math.min(fogW - 1, u * fogW | 0) + Math.min(fogH - 1, v * fogH | 0) * fogW];
    for (let i = 0, end = Math.min(260000, w * h / 5); i < end; i++) { // 白い粒。流れの濃いところほど多い
      const u = noise(), v = noise(); if (noise() > at(u, v)) continue;
      const r = noise(), size = .5 + r ** 4 * 1.5; g.fillStyle = `rgba(255,255,255,${.35 + .6 * noise()})`;
      if (size < 1.1) g.fillRect(u * w, v * h, size, size); else { g.beginPath(); g.arc(u * w, v * h, size * .62, 0, 7); g.fill(); }
    }
    for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(120,120,122,.5)'; g.fillRect(noise() * w, noise() * h, 1, 1); }
  }
  // 空を描く。r は、丸窓の中に見えるときの半径（x, y は窓の中心）
  function drawSky(x, y, r) {
    makeSky(); const a = ctx.globalAlpha, whole = r === undefined, grow_ = whole ? 1 : clamp(r / (Math.hypot(W, H) * .6)), zoom = whole && view.k ? clamp(Math.log2(view.k / unit() / wholeSea()), 0, 4) * .05 : 0;
    const size = (whole ? 1 : .42 + .58 * grow_) * (1 + zoom + .3 * side), w = W * 1.3 * size, h = H * 1.3 * size, slip = whole ? .1 * view.k : 0;
    const lim = i => (i ? h - H : w - W) / 2 * (1 - side * .7), px = whole ? clamp(-(view.x || 0) * slip, -lim(0), lim(0)) : 0, py = whole ? clamp(-(view.y || 0) * slip, -lim(1), lim(1)) : 0;
    ctx.save(); ctx.translate(whole ? W / 2 + px : x + (W / 2 - x) * grow_, whole ? H / 2 + py : y + (H / 2 - y) * grow_); ctx.rotate(-.12 * side); ctx.drawImage(sky, -w / 2, -h / 2, w, h); ctx.restore();
    if (whole) { const top = ctx.createLinearGradient(0, 0, 0, 90); top.addColorStop(0, HAZE); top.addColorStop(1, HAZE + '00'); ctx.fillStyle = top; ctx.fillRect(0, 0, W, 90); } // 上の帯と、なめらかにつなぐ
    ctx.globalAlpha = a;
  }
  const WARP = 2600, rays = Array.from({ length: 260 }, (_, i) => ({ c: TINT[i % 3], a: noise() * 6.283, s: noise(), w: .6 + noise() * 2 }));
  function drawBack(w) {
    const here = w === 'home' ? 1 - side : 0, z = view.k / unit();
    if (here > .98) return; // 自分の空間は何もない、白い部屋
    ctx.save();
    ctx.globalAlpha = 1 - here; drawSky(...(view.span ? [view.ox ?? view.cx, view.oy ?? view.cy, view.span] : [])); ctx.globalAlpha = 1;
    const grain = clamp(Math.sqrt(z * 1.8), .7, 1.6);
    for (let i = 0; i < dust.length; i += view.small ? 4 : 1) {
      const p = dust[i], [x, y] = screen(p.x * wide, p.y / wide, p.bx * wide, p.by / wide, p.d);
      if (x < 0 || x > W || y < 0 || y > H) continue;
      const size = (.6 + p.r * 1.1) * grain;
      ctx.fillStyle = `rgba(${p.c},${(.2 + .7 * p.r) * (.72 + .28 * Math.sin(clock * 9 + p.beat)) * (1 - here)})`; ctx.fillRect(x, y, size, size);
    }
    ctx.restore();
  }
  function words(text, x, y, size, color, max) {
    ctx.font = size + 'px ' + SERIF; ctx.lineWidth = 5; ctx.strokeStyle = mode === 'home' || mode === 'taizai' ? '#ffffffd8' : HAZE + '70'; ctx.fillStyle = color;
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
      const goal = map.home.room.blocks, first = !live.length && !past.length; // 開いたときは、台は最初からある
      for (const q of goal) if (!live.some(v => v.id === q.id)) live.push({ ...q, h: first ? q.h : 0 });
      for (const v of live) { const q = goal.find(q => q.id === v.id) || { ...v, h: 0 }; v.round = q.round; for (const i of ['u', 't', 'w', 'd', 'h']) { const d = q[i] - v[i]; if (Math.abs(d) > .0006) { v[i] += d * (motion ? 1 - Math.exp(-dt / 220) : 1); request(); } else v[i] = q[i]; } }
      live = live.filter(v => v.h > .002 || goal.some(q => q.id === v.id));
    }
    for (const n of map.nodes) if (n.home && n.on !== n.want) { // 種類やページを変えたとき、大きくなって現れ、小さくなって消える
      n.on += (n.want - n.on) * (motion ? 1 - Math.exp(-dt / 160) : 1);
      if (Math.abs(n.want - n.on) < .01) n.on = n.want;
      request();
    }
    for (const i of ['x', 'y']) look[i] += (look['t' + i] - look[i]) * (1 - Math.exp(-dt / 380));
    if ((mode === 'home' || mode === 'hyoryu') && motion && !sheet.open && Math.hypot(look.tx - look.x, look.ty - look.y) > .01) request();
    fresh = 0;
    if (solid3()) { // 見る向きと、持ち上げたときの浮きぐあい
      const f = motion ? 1 - Math.exp(-dt / 300) : 1, quick = motion ? 1 - Math.exp(-dt / (orb.hand ? 70 : 340)) : 1, still = held || grab || orb.hand || editing || !motion; // 指についていき、離すと、すべるように止まる
      const calm = still ? 0 : (1 - side), gx = still ? orb.x : calm * (look.x * .07 + Math.sin(clock * .42) * .045), gy = still ? orb.y : calm * (-look.y * .04 + Math.sin(clock * .31) * .018); // 触れていないときも、ゆっくり息をするように角度が動く
      const was = orb.yaw;
      for (const [i, goal] of [['yaw', orb.ty], ['pitch', orb.tp], ['x', gx], ['y', gy]]) { const d = goal - orb[i]; if (Math.abs(d) > .0004) { orb[i] += d * (i === 'yaw' || i === 'pitch' ? quick : f); if (world === 'home' && !sheet.open) request(); } }
      if (motion && world === 'home') for (const n of map.nodes) if (n.home) sway(n, Math.min(.034, dt / 1000), orb.yaw - was);
      { const goal = editing || (held && (n_floor(held) || (grab && grab.lamp && grab.type === 'thing'))) ? 1 : 0; if (Math.abs(goal - lines) > .004) { lines += (goal - lines) * f; request(); } else lines = goal; }
      for (const n of map.nodes) if (n.home && (n === held || n.lift || rides(n))) { const goal = (n === held && n.how !== 'hang') || rides(n) ? 1 : 0; n.lift = (n.lift || 0) + (goal - (n.lift || 0)) * (motion ? 1 - Math.exp(-dt / 90) : 1); if (Math.abs(goal - n.lift) < .004) n.lift = goal; request(); }
    }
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
      render(world, main()); if (mode === 'home' && map.turn < .01) drawHandles();
      grow = clamp(grow + (open() ? 1 : -1) * dt / (motion ? 420 : 1));
      if (grow > 0 && map.turn < .5) {
        const o = pane(), r = o.r * ease(grow) * (1 + (motion ? .012 * Math.sin(clock * 5) : 0)), seen = visible;
        if (world === 'drift') through(o.x, o.y, r, 'home', { ...peek('home'), k: peek('home').k * ease(grow), span: r });
        ctx.save(); ctx.textAlign = 'center'; ctx.globalAlpha = grow;
        words(world === 'home' ? '漂流空間へ' : '自分の空間へ', o.x, world === 'home' ? o.y - o.r * 1.07 - 10 < (mobile ? 112 : 78) ? o.y + o.r * 1.07 + 20 : o.y - o.r * 1.07 - 10 : o.y + o.r + 20, 12, '#4d544c'); ctx.restore();
        view = main(); locate(world); visible = seen; // さわる判定は、いまいる世界のもの
      }
      if (grow > 0 && grow < 1) request();
    }
    paint();
  }
  // 90度まわした場面。q は、0が正面、1が真横。奥の壁を軸に回るので、部屋は左へ、その奥にあった漂流空間は右へ出る
  function abreast(q, now) {
    const { a, b, top: c_ } = room, kh = unit() * homeZoom(), C = Math.cos(q * Math.PI / 2), S = Math.sin(q * Math.PI / 2), L = .42 * W / (kh * .6);
    const v = world === 'home' ? main() : { x: 0, y: 0, k: kh }, ox = v.x * (1 - q), oy = v.y * (1 - q), lens = solid3() ? LENS + (1 - LENS) * q : 1, k = kh + (v.k - kh) * (1 - q), fade = world === 'home' ? 1 : clamp((q - .3) / .5);
    const bare = (x, y, D) => { [x, y, D] = spun(x, y, D, { flat: q }); const Z = L * (D - 1), X = x - ox; return [X * C + Z * S, y - oy, (L + Z * C * lens - X * S * .5) / L]; };
    const at = (x, y, D) => { // D は、見ている人からの距離（奥の壁が1）
      [x, y, D] = spun(x, y, D, { flat: q });
      const Z = L * (D - 1), X = x - ox, f = L / Math.max(.04 * L, L + Z * C * lens - X * S * .5);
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
    ctx.save(); ctx.globalAlpha = seen; drawSky();
    if (over) { ctx.globalAlpha = .8; ctx.drawImage(mist, carry.x - 190, carry.y - 190, 380, 380); ctx.globalAlpha = seen; }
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
    const thick = solid3() ? 1 - ease(clamp((q - .25) / .4)) : 0; // 立体の部屋は、回るうちに、線だけの断面へとけていく
    if (thick < 1) {
    face([[-a, -c_, 1], [a, -c_, 1], [a, b, 1], [-a, b, 1]], '#ffffff', '#fbfbfa');
    face([[-a, -c_, 1], [-a, b, 1], [-a, b, front], [-a, -c_, front]], '#f3f3f2', '#f9f9f8');
    face([[-a, -c_, 1], [a, -c_, 1], [a, -c_, front], [-a, -c_, front]], '#f4f4f3', '#fbfbfb');
    face([[-a, b, 1], [a, b, 1], [a, b, front], [-a, b, front]], '#e7e7e5', '#f3f3f2');
    if (q < .9) { // 丸窓は、壁といっしょに細くなっていく
      const [wx, wy] = spotOf(), [x, y, z] = at(wx, wy, 1), r = winR() * z; ctx.save(); ctx.globalAlpha = fade * (1 - q / .9); ctx.beginPath(); ctx.ellipse(x, y, r * C, r, 0, 0, 7); ctx.clip(); drawSky(x, y, r); ctx.restore();
    }
    if (q < .46 && !solid3()) drawBlocks(at, fade * clamp(1 - q * 2.2), { sink: clamp(q * 1.8), near: front, eye: [v.x, v.y] });
    if (q < .45 && !solid3()) face([[a, -c_, 1], [a, b, 1], [a, b, front], [a, -c_, front]], '#f3f3f2', '#f9f9f8', 1 - q / .45);
    }
    if (thick > .01) {
      if (q < .9) { const [wx, wy] = spotOf(), [x, y, z] = at(wx, wy, 1); ctx.save(); ctx.globalAlpha = fade * thick; ctx.beginPath(); ctx.ellipse(x, y, winR() * z * (C * .9 + .3), winR() * z * 1.15, 0, 0, 7); ctx.clip(); drawSky(x, y, winR() * z); ctx.restore(); }
      model(v, { at: bare, alpha: fade * thick, k, cx: W / 2, cy: mid(), front: front * ROOM_L, sink: clamp(q * 1.8), plain: true, bake: false, grid: 0 });
    }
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
    words('自分の空間', W * .29, up, mobile ? 13 : 15, '#3b3e3a'); words('漂流空間', cx, up, mobile ? 13 : 15, '#3b3e3a');
    words(gone ? '漂流空間へ、出ていきました' : over ? 'ここで放すと、理由を書いて出せます' : ready.length ? 'つかんで、漂流空間へ運んでください' : 'まず、自分の空間にプロダクトを置いてください', W / 2, down, 13, '#4a4d48', W - 20);
    if (ready.length && !carry && !gone) { // 運ぶ向き
      const { sx, sy } = ready[0].n, x = W * .66, y = mid(); ctx.globalAlpha *= .85;
      ctx.strokeStyle = '#a27a4a'; ctx.lineWidth = 1.3; ctx.setLineDash([2, 7]); ctx.lineDashOffset = -clock * 60;
      ctx.beginPath(); ctx.moveTo(sx + ready[0].n.size / 2 + 8, sy); ctx.quadraticCurveTo((sx + x) / 2, Math.min(sy, y) - 46, x, y); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(x - 8, y - 9); ctx.lineTo(x, y); ctx.lineTo(x - 12, y + 1); ctx.stroke();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // p は、0が自分の空間、1が漂流空間
  function warp(u) {
    const out = world === 'drift', p = out ? u : 1 - u, room_ = out ? pass.view : main(), sea = out ? main() : pass.view, far = Math.hypot(W, H);
    const go = .985 * clamp(p / .72) ** 2.6, [wx, wy] = spotOf(), e = ease(clamp(p / .55)), v = { ...room_, x: room_.x + (wx - room_.x) * e, y: room_.y + (wy - room_.y) * e, go, flat: e };
    const { x, y, r } = windowOf(v);
    const t = clamp((p - .12) / .88), small = winR() * room_.k / (Math.max(edge(0), edge(1)) * .8), k = sea.k * Math.pow(small / sea.k, (1 - t) ** 1.6), wide_ = clamp(r / far);
    const drift = { ...sea, k, cx: x + (sea.cx - x) * wide_, cy: y + (sea.cy - y) * wide_, x: sea.x * t, y: sea.y * t };
    if (r < far) render('home', v, () => arch(x, y, r, () => render('drift', { ...drift, small: r < 140, span: Math.min(r, far), ox: x, oy: y }))); else render('drift', drift);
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
      const sway = motion && !n.home ? .022 * (1 - side) : 0;
      if (n.home && solid3() && n.f) { // 立体の部屋では、足もとの場所から決める
        const size = n.sizeA * (.55 + .45 * n.on), up = (n.lift || 0) * .03, [x, y, k] = put3(view, n.ax, n.ay + n.sizeA / 2 - up, 1 / n.f), foot = put3(view, n.ax, n.ay + n.sizeA / 2, 1 / n.f);
        n.size = Math.min(size * k, view.go ? 900 : 520); n.sx = x; n.sy = y - n.size / 2; n.fx = foot[0]; n.fy = foot[1]; n.mix = n.text = 1; n.show = (w === 'home' ? n.on : 0) * (1 - side) + n.showB * side; if (view.go) n.show *= clamp((nearOf(1 / n.f, view.go) - .04) / .08); continue;
      }
      const [x, y, k] = screen(n.ax + Math.sin(clock * 3 + n.tx * 9) * sway, n.ay + Math.cos(clock * 2.3 + n.ty * 9) * sway, n.bx, n.by, n.home ? n.f - 1 : n.deep);
      const room_for = !n.home && !view.span && !view.small; // つながってひらいたものは、少し場所をゆずりあう
      n.sx = x + (room_for ? n.ox || 0 : 0); n.sy = y + (room_for ? n.oy || 0 : 0); n.show = (!!n.home === (w === 'home') ? n.home ? n.on : n.showA : 0) * (1 - side) + n.showB * side;
      if (view.go && n.home) n.show *= clamp((1 / n.f - view.go - .04) / .08); // すぐ横を通りすぎるときに消える
      n.size = Math.min((n.sizeA * (n.home ? .55 + .45 * n.on : 1) * (1 - side) + n.sizeB * side) * k, view.go ? 900 : n.home ? 460 : mobile ? 230 : 330);
      n.mix = 1; n.text = 1;
    }
  }
  function render(w, v, behind) {
    view = v;
    ctx.fillStyle = w === 'home' && !side ? '#fff' : HAZE; ctx.fillRect(0, 0, W, H);
    if (w === 'home' && side < 1 && !solid3()) drawRoom();
    if (w === 'home' && side < .9) { (behind || (() => lookOut(v)))(); view = v; if (solid3()) model(v); } // 奥の壁の入口。浮かんでいる「好き」より奥に描く
    drawBack(w); locate(w); drawWorld(w);
  }
  // ---- 立体の部屋（room3d.js）。丸窓の所は穴があいていて、先に描いた空が見える ----
  const sunOf = () => { const t = .2, q = -1.25 + 2.5 * t, up = .85 + .5 * Math.sin(Math.PI * t), n = Math.hypot(.8, up); return [Math.sin(q) * .8 / n, -up / n, -Math.cos(q) * .8 / n]; };
  const rides = n => n.how === 'on' && held && held.s && held.s.id === n.on_; // 机を持ち上げると、上のものもついてくる
  // 部屋を回したり、つかんで動かしたりすると、吊るした照明と植物が、少し遅れてついてくる
  const hung = n => n.how === 'hang', leafy = n => n.how === 'floor' && n.s && typeOf(n.s) === 'plant';
  function sway(n, h, turn) {
    if (!h) return; const vx = (n.ax - (n.ox_ ?? n.ax)) / h; n.ox_ = n.ax; if (!hung(n) && !leafy(n)) return;
    const key = hung(n) ? 'tilt' : 'bend', v = n[key] || 0, s = n[key + '_'] || 0, push = clamp((n === held ? -vx * .16 : 0) - turn / h * .07, -.16, .16); if (!v && !s && Math.abs(push) < .002) return;
    const s1 = s + ((push - v) * (hung(n) ? 26 : 40) - s * (hung(n) ? 3.6 : 7)) * h; n[key + '_'] = s1; n[key] = v + s1 * h; if (Math.abs(push) < .002 && Math.abs(n[key]) < .0008 && Math.abs(s1) < .004) n[key] = n[key + '_'] = 0; request();
  }
  let fresh = 0; // 切り抜きの用意は重いので、1コマにひとつずつ
  const in3 = n => { if (!n.home || n.on <= .02 || !isCut(n.s)) return false; if (cutReady(n.s)) return true; if (fresh) { request(); return false; } const cut = cutOf(n.s, relay); if (cut) { solidOf(cut); fresh = 1; } return !!cut; };
  const cards = () => map.nodes.filter(in3).map(n => { const cut = cutOf(n.s), size = n.sizeA * (.55 + .45 * n.on), [w, h] = cutBox(cut, n.s, size); return { pose: { tilt: n.tilt || 0, bend: (n.bend || 0) * .6, grip: hung(n) ? h + room.b * .9 : 0 }, id: n.s.id, canvas: solidOf(cut), x: n.ax, y: n.ay + n.sizeA / 2 - (n.lift || 0) * .03, z: ROOM_L / n.f, w, h, alpha: n.on, cord: n.how === 'hang', wall: n.how === 'wall', stand: n.how === 'floor' }; });
  function model(v, { at, alpha = 1, ...more } = {}) { // at：部屋の中の位置を [横, 縦, 遠さ] に変える式
    at ||= (x, y, D) => { const [X, Y, Z] = spun(x, y, D, v); return [X - v.x, Y - v.y, nearOf(Z, v.go)]; };
    const o = at(0, 0, 0), d = [at(1, 0, 0), at(0, 1, 0), at(0, 0, 1)], m = [0, 1, 2].map(i => [d[0][i] - o[i], d[1][i] - o[i], d[2][i] - o[i], o[i]]);
    const det = (a, b, c) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]), T = m.map(r => -r[3]), swap = i => m.map((r, j) => r.slice(0, 3).map((q, k) => k === i ? T[j] : q)), D0 = det(...m.map(r => r.slice(0, 3))) || 1e-9, eye = [0, 1, 2].map(i => det(...swap(i)) / D0);
    const { a, b } = room, [wx, wy] = spotOf(), [yaw] = turned_(v), ratio = sharp();
    const blocks = live.filter(q => q.h > .002).map(q => ({ l: q.round ? (q.u - wideOf(q)) * a : Math.max(-a, (q.u - q.w) * a), r: q.round ? (q.u + wideOf(q)) * a : Math.min(a, (q.u + q.w) * a), n: (q.round ? depth(q.t - deepOf(q)) : Math.max(-.04, depth(q.t - q.d))) * ROOM_L, f: (q.round ? depth(q.t + deepOf(q)) : Math.min(1, depth(q.t + q.d))) * ROOM_L, h: q.h * b, round: !!q.round }));
    const more_ = deep3.draw({ a, b, blocks, hole: [wx, wy, winR()], cards: cards(), sun: sunOf(), m, eye: [eye[0], eye[1], eye[2] * ROOM_L], k: v.k, cx: v.cx, cy: v.cy, W, H, ratio, face: [Math.cos(yaw), Math.sin(yaw)], bake: !pass, grid: (n => n < .01 ? 0 : n)(lines), ...more });
    ctx.save(); ctx.globalAlpha = alpha * (1 - side) ** 1.5; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(deep3.canvas, 0, 0); ctx.restore(); // 点と点をぴったり合わせて写す。伸び縮みさせると、ぼける
    if (more_ && !pass) request();
  }
  let lines = 0; // 床の目もり。模様替えのときと、つかんでいるときだけ出る
  // 平らな描き方（立体が使えない端末のため）。ホワイトキューブ。奥の壁と、床、天井、左右の壁だけ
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
    face(D, C, [0, bb], [0, bb + h], '#e4e2de', '#f6f5f3');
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
    const mix = (p, q, t) => `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * clamp(t))).join()})`, WHITE = [255, 254, 252], DIM = [246, 243, 238], LIT = [243, 242, 239], LOW = [221, 219, 214], SIDE = [230, 228, 223], DARK = [207, 204, 198];
    const quad = (pts, c0, c1, flat) => {
      const Q = pts.map(p => to(...p)), g = flat ? ctx.createLinearGradient(Q[0][0], 0, Q[2][0], 0) : ctx.createLinearGradient(0, Q[0][1], 0, Q[2][1]);
      g.addColorStop(0, c0); g.addColorStop(1, c1); ctx.fillStyle = ctx.strokeStyle = g; ctx.lineWidth = .7;
      ctx.beginPath(); Q.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.fill(); if (!flat) ctx.stroke(); // すきまが見えないように、ふちも同じ色で
    };
    ctx.save(); ctx.globalAlpha = alpha;
    { // 丸窓から床へのびる光
      const [wx] = spotOf(), r = winR() * .8, P = [[wx - r, 1], [wx + r, 1], [wx + r * 1.2 - .1 * a, .5], [wx - r * 1.6 - .1 * a, .5]].map(([x, D]) => to(x, b, Math.max(D, near + .02))), g = ctx.createLinearGradient(0, P[0][1], 0, P[2][1]);
      g.addColorStop(0, 'rgba(212,220,224,.5)'); g.addColorStop(1, 'rgba(222,228,232,0)'); ctx.fillStyle = g; ctx.beginPath(); P.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.fill();
    }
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
  const inRoom = (x, y, D) => solid3() ? put3(view, x, y, D) : screen(x, y, 0, 0, 1 / D - 1), block = () => map.home.room.blocks.find(q => q.id === sel);
  const floorAt = (x, y, up = 0) => { if (solid3()) { const p = ray(x, y, 1, room.b * (1 - up), view); return p ? [clamp(p[0] / room.a, -1, 1), back_(clamp(p[2], .05, 1))] : [0, .5]; } const D = clamp((room.b * (1 - up) - view.y) * view.k / Math.max(1, y - view.cy), .2, 1); return [((x - view.cx) * D / view.k + view.x) / room.a, back_(D)]; }; // 画面の位置が、床のどこか
  // 吊るした照明。つかむと床の上をすべるように左右と奥行きが動き、「↕」で高さが変わる。lamp：「↕」を出している照明
  let lamp = null;
  const hangs = () => mode === 'home' && !data.intro ? map.nodes.filter(n => n.home && n.want && n.how === 'hang' && n.on > .5 && (editing ? !sel : n.s.id === lamp)) : [];
  const knob = n => { const w = cutBox(cutOf(n.s), n.s, n.size)[0] / 2 + (mobile ? 22 : 18); return [n.sx + (n.sx + w > W - 20 ? -w : w), n.sy]; };
  function moveLamp(dx, dy) {
    const { a, b } = room, { u, t, up, foot } = grab.lamp, end = back_(1) - .05, n = grab.n, k = z => inRoom(u * a, b, z), [w, tall] = cutBox(cutOf(n.s), n.s, n.sizeA), side_ = Math.max(.3, 1 - w / 2 / a - .01);
    const highest = z => { const m = k(depth(z)); return Math.min(1 + room.top / b - .3, (m[1] - tall * m[2] - 14) / m[2] / Math.cos(orb.pitch) / b); }; // 画面の上に出ていかない高さ
    if (grab.type === 'cord') { place_(n.s.id, { u, t, up: clamp(up - dy / k(depth(t))[2] / Math.cos(orb.pitch) / b, .4, highest(t)) }); return; }
    const X = foot[0] + dx, want = foot[1] + dy, end_ = k(depth(end)), p = ray(X, want, 1, b, view), far = !p || back_(p[2]) > end; // 床のはしまで来たら、残りは高さになる
    let U = p ? p[0] / a : u, T = p ? back_(p[2]) : end, over = null, miss = mobile ? 26 : 22; if (far) { T = end; U = u + (X - end_[0]) / end_[2] / Math.cos(orb.yaw + orb.x) / a; } T = clamp(T, 0, end); U = clamp(U, -side_, side_);
    const y = T === end || T === 0 ? inRoom(U * a, b, depth(T))[1] : want;
    if (Math.abs(want - y) < miss) for (const q of [...map.nodes.filter(d => d.home && d.want && d.how === 'floor' && typeOf(d.s) === 'desk'), ...map.home.room.blocks.filter(q => q.h < 1.2)]) { // 机や台のまんなかに近づくと、ぴたりとそろう
      const m = inRoom(q.u * a, b, depth(q.t)), gap = Math.hypot(m[0] - X, m[1] - y); if (gap < miss) { miss = gap; over = q; }
    }
    if (over) { U = over.u; T = clamp(over.t, 0, end); }
    const h = heightAt(U, T); grab.over = over;
    place_(n.s.id, { u: clamp(U, -side_, side_), t: T, up: clamp(up - (over ? 0 : (want - y) / k(depth(T))[2] / b), h < 1.2 ? h + .3 : .4, highest(T)) });
  }
  function lampGuide() { // 照明の真下を示す線と輪
    const n = held, d = grab && grab.over, D = 1 / n.f, k = inRoom(n.ax, room.b * (1 - heightAt(n.u, n.t)), D), r = n.size * .4; let [x, y] = k;
    if (d && d.s) { const c_ = cutOf(d.s), h = c_ ? cutBox(c_, d.s, d.size)[1] : d.size * .6; y = d.sy + d.size / 2 - h * .88; x = d.sx; }
    ctx.save(); ctx.globalAlpha = 1; ctx.strokeStyle = ctx.fillStyle = '#996939'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(n.fx, Math.min(n.fy, y)); ctx.lineTo(x, y); ctx.stroke();
    ctx.setLineDash(d ? [] : [4, 4]); ctx.beginPath(); ctx.ellipse(x, y, r, r * Math.sin(orb.pitch + .04), 0, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, d ? 3.4 : 2, 0, 7); ctx.fill(); ctx.restore();
  }
  const rimOf = q => q.round ? inRoom((q.u + wideOf(q) * .707) * room.a, room.b, depth(q.t - deepOf(q) * .707)) : inRoom((q.u + q.w) * room.a, room.b, depth(q.t - q.d)); // 大きさを変える印の場所
  function handles() {
    const { a, b, top } = room, q = editing && block(), safe = ([x, y]) => [clamp(x, 24, W - 24), clamp(y, 24, H - (mobile ? 92 : 100))], o = windowOf(main());
    const rim = ['winsize', [o.x + o.r * .757, o.y + o.r * .757], '⤡'], list = q ? [['high', inRoom(q.u * a, b * (1 - q.h), depth(q.t - deepOf(q))), '↕'], ['size', rimOf(q), '⤡']] : editing ? [['wide', inRoom(a, mobile ? b * .7 : (b - top) / 2, 1), '↔'], ['tall', inRoom(0, -top, 1), '↕'], rim] : [rim];
    for (const n of hangs()) list.push(['cord', knob(n), '↕', n]);
    return list.map(([type, p, sign, n]) => { const [x, y] = safe(p); return { type, x, y, sign, n }; });
  }
  const cornersOf = q => { const { a, b } = room, [l, r, n, f, y] = [(q.u - q.w) * a, (q.u + q.w) * a, depth(q.t - q.d), Math.min(1, depth(q.t + q.d)), b * (1 - q.h)]; return [[[l, y, n], [r, y, n], [r, b, n], [l, b, n]], [[l, y, n], [r, y, n], [r, y, f], [l, y, f]]].map(s => s.map(p => inRoom(...p))); };
  function drawHandles() {
    const q = block(), trace = pts => { pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); };
    ctx.save(); ctx.globalAlpha = 1; ctx.strokeStyle = '#996939'; ctx.lineWidth = 1.2;
    if (q) { const [front, lid] = cornersOf(q); ctx.beginPath(); if (q.round) for (const h of [q.h, 0]) trace([...Array(49)].map((_, i) => { const g = i / 48 * Math.PI * 2; return inRoom((q.u + Math.cos(g) * wideOf(q)) * room.a, room.b * (1 - h), Math.min(1, depth(q.t + Math.sin(g) * deepOf(q)))); })); else { trace(front); if (q.h < 1) trace(lid); } ctx.stroke(); }
    else if (editing && !solid3()) { const { a, b, top } = room; ctx.setLineDash([3, 5]); ctx.beginPath(); trace([[-a, -top], [a, -top], [a, b], [-a, b]].map(([x, y]) => inRoom(x, y, 1))); ctx.stroke(); ctx.setLineDash([]); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = (editing ? 16 : 13) + 'px sans-serif'; if (!editing) ctx.globalAlpha = grab ? 1 : .82 * grow;
    for (const h of handles()) { ctx.shadowColor = 'rgba(60,50,36,.28)'; ctx.shadowBlur = 8; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(h.x, h.y, editing ? 15 : 11, 0, 7); ctx.fill(); ctx.shadowColor = 'transparent'; ctx.stroke(); ctx.fillStyle = '#996939'; ctx.fillText(h.sign, h.x, h.y + 1); }
    ctx.restore();
  }
  const inside = (pts, x, y) => pts.reduce((on, p, i) => { const q = pts[(i + 3) % 4]; return (p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0] ? !on : on; }, false);
  const flatAt = (x, y) => [...map.home.room.blocks].sort((p, q) => p.t - p.d - q.t + q.d).find(q => { const [front, lid] = cornersOf(q); return inside(front, x, y) || (q.h < 1 && inside(lid, x, y)); });
  function blockAt(x, y) { // 目から指の先へのびる線が、最初に当たる台
    if (!solid3()) return flatAt(x, y);
    const v = main(), px = (x - v.cx) / v.k, py = (y - v.cy) / v.k, p = unspun(v.x, v.y, EYE(), v), q = unspun(v.x + px, v.y + py, 1, v);
    for (let i = 0; i < 900; i++) {
      const [X, Y, D] = p.map((o, j) => o + (q[j] - o) * (.4 + i / 1000)); if (D < .05 || D > 1 || Y > room.b) continue;
      const u = X / room.a, t = back_(D), h = 1 - Y / room.b, hits = map.home.room.blocks.filter(q => h <= q.h && (q.round ? Math.hypot((u - q.u) / wideOf(q), (t - q.t) / deepOf(q)) <= 1 : Math.abs(u - q.u) <= q.w && Math.abs(t - q.t) <= q.d));
      if (hits.length) return hits.reduce((a, b) => a.w * a.d < b.w * b.d ? a : b);
    }
  }
  const remember = () => { const { room: shape, spot, order } = map.home; past.push(JSON.stringify({ room: shape, spot, order, spots: [...spots] })); if (past.length > 40) past.shift(); };
  function undo() { const { spots: old, ...was } = JSON.parse(past.pop()); Object.assign(map.home, was); spots = new Map(old); if (!block()) sel = null; saveHome(); settle(); }
  const PIECES = { box: ['四角い台', { w: .2, d: .15, h: .2 }], drum: ['円い台', { w: .2, d: .21, h: .16, round: true }], stand: ['展示台', { w: .062, d: .065, h: .56, round: true }], wall: ['壁', { w: .3, d: .02, h: 1.3 }] }, MOST = 14;
  function addBlock(kind = 'box', at) { // at：画面の位置。なければ、空いている所に置く
    const list = map.home.room.blocks, id = 'n' + Date.now().toString(36), shape = PIECES[kind][1]; if (list.length >= MOST) return null;
    const [u, t] = at ? floorAt(...at) : [[0, .4], [-.35, .3], [.35, .3], [0, .75], [-.6, .7], [.6, .7], [0, .1]].find(([u, t]) => list.every(q => Math.abs(q.u - u) > q.w + .1 || Math.abs(q.t - t) > q.d + .08)) || [0, .3];
    remember(); const q = { id, u, t, ...shape }; moveBlock(q, u, t + (at ? shape.d : 0)); list.push(q); sel = id; saveHome(); settle(); return q;
  }
  function removeBlock() { remember(); map.home.room.blocks = map.home.room.blocks.filter(q => q.id !== sel); sel = null; saveHome(); settle(); }
  function toRoom(kind) { // 用意した部屋に替える。プロダクトも、その部屋に似合う所へ
    remember(); map.home.room = roomOf(kind); map.home.spot = {}; spots.clear(); sel = null; saveHome(); settle();
  }
  // 台や部屋の、小さな模型の絵
  function mini(blocks, w = 64, h = 40) {
    const c = el('canvas', { width: w * 2, height: h * 2 }), g = c.getContext('2d'), P = (u, t, y) => [u + t * .42, -t * .62 + u * .2 - y * .5], all = [];
    blocks = blocks.map(q => ({ ...q, h: Math.min(q.h, 1.5) })).sort((a, b) => !!b.floor - !!a.floor || (Math.abs(a.t + a.d - b.t - b.d) < .02 ? a.h - b.h || b.w - a.w : 0) || b.t - a.t);
    for (const q of blocks) for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0, q.h]) all.push(P(q.u + x * q.w, q.t + z * q.d, y));
    const xs = all.map(p => p[0]), ys = all.map(p => p[1]), l = Math.min(...xs), t = Math.min(...ys), k = Math.min((w * 2 - 8) / (Math.max(...xs) - l), (h * 2 - 8) / (Math.max(...ys) - t)), ox = w - (Math.max(...xs) + l) / 2 * k, oy = h * 2 - 4 - Math.max(...ys) * k;
    const face = (pts, color) => { g.fillStyle = g.strokeStyle = color; g.beginPath(); pts.forEach(p => g.lineTo(ox + p[0] * k, oy + p[1] * k)); g.closePath(); g.fill(); g.stroke(); }, deep_ = q => q.floor ? '#fafaf8' : '#f4f4f1', ring = (q, y) => [...Array(40)].map((_, i) => P(q.u + Math.cos(i * .157) * q.w, q.t + Math.sin(i * .157) * q.d, y));
    for (const q of blocks) {
      const [x0, x1, n, f] = [q.u - q.w, q.u + q.w, q.t - q.d, q.t + q.d];
      if (q.round) { for (let i = 0; i <= 40; i++) face(ring(q, q.h * i / 40), '#c3c3be'); face(ring(q, q.h), '#f4f4f1'); continue; }
      face([P(x1, n, 0), P(x1, f, 0), P(x1, f, q.h), P(x1, n, q.h)], '#aeaea8'); face([P(x0, n, 0), P(x1, n, 0), P(x1, n, q.h), P(x0, n, q.h)], '#cfcfca'); face([P(x0, n, q.h), P(x1, n, q.h), P(x1, f, q.h), P(x0, f, q.h)], deep_(q));
    }
    return c;
  }
  function paintTray() { // 模様替えの道具。台は部屋へ引き出すか、押して置く。部屋は押して替える
    const full = map.home.room.blocks.length >= MOST;
    if (!tray.childElementCount) {
      for (const [kind, [name, shape]] of Object.entries(PIECES)) {
        const b = el('button', { type: 'button', className: 'piece', title: '部屋へ引き出す' }, mini([{ u: 0, t: 0, ...shape }]), el('span', {}, name)); let from = null, out = false;
        b.onpointerdown = e => { if (e.button || b.disabled) return; from = pos(e); out = false; b.setPointerCapture(e.pointerId); };
        b.onpointermove = e => { if (!from) return; const p = pos(e); if (!out && from[1] - p[1] > 34) { const q = addBlock(kind, p); if (!q) return; out = true; const foot = inRoom(q.u * room.a, room.b, depth(q.t - deepOf(q))); hold('block', q, foot[0], foot[1]); grab.kept = true; grab.riders = []; } if (out && grab) grabMove(...p); };
        b.onpointerup = b.onpointercancel = () => { if (out) drop(); from = null; };
        b.onclick = () => { if (!out) addBlock(kind); out = false; };
        tray.append(b);
      }
      tray.append(el('i'));
      for (const [kind, r] of Object.entries(ROOMS)) tray.append(el('button', { type: 'button', className: 'plan', onclick: () => toRoom(kind) }, mini([{ u: 0, t: .58, w: 1, d: .7, h: .001, floor: true }, ...r.blocks.map(q => ({ ...q, h: Math.min(q.h, 1) }))], 100, 46), el('span', {}, r.name)));
    }
    [...tray.querySelectorAll('.piece')].forEach(b => { b.disabled = full; });
    [...tray.querySelectorAll('.plan')].forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(ROOMS)[i] === map.home.room.kind)));
  }
  function growWindow(f) { const s = map.home.room; if (!Number.isFinite(f * winR())) return; if (!Number.isFinite(s.wy)) s.wy = spotOf()[1] / room.b; s.ws = clamp(winR() / baseR() * f, .45, 3); request(); }
  function clearWall() { // 窓に重なった壁の物は、窓の横へよける
    const o = windowOf(main());
    for (const n of map.nodes) if (n.home && n.want && n.how === 'wall' && spots.has(n.s.id) && Math.hypot(n.sx - o.x, n.sy - o.y) < o.r + n.size * .5) {
      const gap = (o.r + n.size * .75) / view.k / room.a, c = spotOf()[0] / room.a, side_ = n.sx < o.x ? -1 : 1, u = [c + side_ * gap, c - side_ * gap].find(u => Math.abs(u) < .92);
      if (u !== undefined) place_(n.s.id, { ...spots.get(n.s.id), u });
    }
    settle();
  }
  function place_(id, p) { if (map.tab === 'all') map.home.spot[id] = p; else spots.set(id, p); } // 種類ごとに見ているときの移動は、その場かぎり
  function moveBlock(q, u, t) { q.u = clamp(u, -1 + q.w, 1 - q.w); const d = deepOf(q); q.t = clamp(t, d - .12, q.round ? back_(1) : back_(1) - d); }
  const STEP = .075; // 床の目もりの幅（room3d.js の線と同じ）
  function snap(q) { // 目もりや、となりの台の端に近づくと、ぴたりとそろう
    if (q.round) return; const others = map.home.room.blocks.filter(v => v !== q && !v.round), pull = (v, list, near) => { const goal = [Math.round(v / STEP) * STEP, ...list].sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0]; return Math.abs(goal - v) < near ? goal : v; };
    const l = pull((q.u - q.w) * room.a, others.flatMap(v => [(v.u - v.w) * room.a, (v.u + v.w) * room.a]), .016), n = back_(pull(depth(q.t - q.d) * ROOM_L, others.map(v => depth(v.t - v.d) * ROOM_L), .016) / ROOM_L);
    moveBlock(q, l / room.a + q.w, n + q.d);
  }
  function grabAt(x, y) {
    const h = handles().find(h => h.type === 'cord' && Math.hypot(h.x - x, h.y - y) < 22) || handles().find(h => Math.hypot(h.x - x, h.y - y) < 25), n = !h && hit(x, y), q = h ? h.type !== 'winsize' && h.type !== 'cord' && block() : !n && editing && blockAt(x, y), o = windowOf(main()), w = !h && !n && !q && Math.hypot(o.x - x, o.y - y) < o.r;
    grab = h ? { type: h.type, n: h.n } : n && n.home ? { type: 'thing', n, dx: n.sx - x, dy: n.sy + n.size / 2 - y } : q ? { type: 'block' } : w ? { type: 'win', dx: o.x - x, dy: o.y - y } : null;
    if (grab && grab.type === 'block') sel = q.id; else if (!h || h.type === 'winsize' || h.type === 'cord') sel = null;
    lamp = grab && grab.n && grab.n.how === 'hang' ? grab.n.s.id : null;
    if (!grab) { request(); return; }
    hold(grab.type, q, x, y);
    if (grab.n) held = grab.n;
    request();
  }
  function hold(type, q, x, y) {
    grab = { ...grab, type };
    const shape = map.home.room; Object.assign(grab, { q, was: q ? { ...q } : { ...shape }, x, y });
    if (grab.n && grab.n.how === 'hang') { const n = grab.n; grab.lamp = { u: n.u, t: n.t, up: 1 - (n.ay + n.sizeA / 2) / room.b, foot: inRoom(n.u * room.a, room.b, depth(n.t)) }; }
    if (q) { grab.foot = inRoom(q.u * room.a, room.b, depth(q.t - deepOf(q))); grab.corner = rimOf(q); grab.riders = map.nodes.filter(n => n.home && n.want && n.how === 'floor' && Math.abs(n.u - q.u) <= wideOf(q) && Math.abs(n.t - q.t) <= deepOf(q) && heightAt(n.u, n.t) === q.h).map(n => ({ id: n.s.id, u: n.u, t: n.t })); }
  }
  function grabMove(x, y) {
    const { type, q, was } = grab, shape = map.home.room, dx = x - grab.x, dy = y - grab.y;
    if (!grab.kept) { remember(); grab.kept = true; }
    if (type === 'win') { const [wx, wy] = ray(x + grab.dx, y + grab.dy, 2, 1, view) || [NaN, NaN]; if (!Number.isFinite(wx + wy)) return; shape.win = wx / room.a; shape.wy = wy / room.b; const [cx, cy] = spotOf(); shape.win = cx / room.a; shape.wy = cy / room.b; request(); return; }
    if (type === 'winsize') { const o = windowOf(view), r = Math.hypot(x - o.x, y - o.y) / 1.07; growWindow(r / o.r); return; }
    if (type === 'block') { // 上に乗っているものも、いっしょに動く
      const [u, t] = floorAt(grab.foot[0] + dx, grab.foot[1] + dy); moveBlock(q, u, t + deepOf(q)); snap(q);
      for (const r of grab.riders) map.home.spot[r.id] = { u: r.u + q.u - was.u, t: r.t + q.t - was.t };
    } else if (type === 'high') q.h = clamp(was.h - dy / inRoom(q.u * room.a, room.b, depth(q.t - deepOf(q)))[2] / room.b, .06, 2.4);
    else if (type === 'size') { // 左の端と奥の端は動かさない
      const [u, t] = floorAt(grab.corner[0] + dx, grab.corner[1] + dy); if (q.round) { q.w = clamp(Math.hypot((u - q.u) * room.a, (depth(t) - depth(q.t)) * ROOM_L) / Math.max(room.a, .55), .05, 1); q.d = q.w * 1.05; settle(true); return; }
      const l = was.u - was.w, far = was.t + was.d, r = clamp(u, l + .12, 1), n = clamp(t, -.12, far - .1);
      Object.assign(q, { u: (l + r) / 2, w: (r - l) / 2, t: (n + far) / 2, d: (far - n) / 2 });
    } else if (type === 'wide') shape.w = clamp(was.w * (1 + dx / (room.a / shape.w * was.w * view.k)), .6, 1.35);
    else if (type === 'tall') shape.h = clamp(was.h - dy / view.k / room.b, .8, 1.35);
    else { // プロダクト。吊るすものと掛けるものは上下左右に、ほかは指の下にある机か床か台の上に
      const px = x + grab.dx, py = y + grab.dy, n = grab.n, small = typeOf(n.s) === 'goods' || howOf(n.s) === 'desk';
      if (grab.lamp && solid3()) moveLamp(dx, dy);
      else if (n.how === 'hang' || n.how === 'wall') { const D = depth(n.t), p = ray(px, py, 2, D, view); if (p) place_(n.s.id, { u: clamp(p[0] / room.a, -.97, .97), t: n.t, up: clamp(1 - p[1] / room.b, .5, 1 + room.top / room.b - .3) }); }
      else {
        const d = small && map.nodes.find(d => { if (!d.home || !d.want || !d.s || typeOf(d.s) !== 'desk') return false; const c = cutOf(d.s), [w, h] = c ? cutBox(c, d.s, d.size) : [d.size, d.size * .6]; return Math.abs(px - d.sx) < w * .46 && Math.abs(py - (d.sy + d.size / 2 - h * .88)) < Math.max(16, h * .28); });
        let best = null, miss = 1e9;
        if (solid3()) { // 指の先にある、いちばん手前の面（床か、台の上）
          let at = 9; for (const h of new Set([0, ...shape.blocks.map(q => q.h)])) { const p = ray(px, py, 1, room.b * (1 - h), view); if (!p || p[2] > .995 || p[2] < .05) continue; const u = p[0] / room.a, t = back_(p[2]), d = spun(p[0], p[1], p[2])[2]; if (Math.abs(u) <= .98 && Math.abs(heightAt(u, t) - h) < .001 && d < at) { at = d; best = { u, t }; } }
        }
        if (!best) for (let i = 0; i <= 90; i++) { const t = i / 90 * 1.2, D = depth(t), m = inRoom(0, room.b, D), u = clamp((px - m[0]) / m[2] / room.a, -.97, .97), gap = Math.abs(inRoom(u * room.a, room.b * (1 - heightAt(u, t)), D)[1] - py); if (gap < miss - .5) { miss = gap; best = { u, t }; } }
        place_(n.s.id, d ? { on: d.s.id, dx: (px - d.sx) / d.size } : best);
      }
    }
    settle(true);
  }
  // 丸窓をあける。壁の厚みと、もれてくる光。draw で、向こうの景色を描く
  function arch(x, y, r, draw) {
    if (solid3()) { ctx.save(); ctx.beginPath(); ctx.arc(x, y, r * 1.2, 0, 7); ctx.clip(); draw(); ctx.restore(); ctx.globalAlpha = 1; return; } // 壁の厚みは、立体のほうで描く
    ctx.save(); ctx.globalAlpha = 1 - side; halo(x, y, r * 2.2, '196,206,212', .34); // 壁にもれる光
    const rim = ctx.createLinearGradient(x - r, y - r, x + r, y + r); rim.addColorStop(0, '#cfd5db'); rim.addColorStop(.5, '#e9ecef'); rim.addColorStop(1, '#ffffff');
    ctx.fillStyle = rim; ctx.beginPath(); ctx.arc(x, y, r * 1.07, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(x + r * .018, y + r * .018, r, 0, 7); ctx.clip(); draw(); ctx.restore(); ctx.globalAlpha = 1;
  }
  function lookOut(v) {
    const o = windowOf(v), s = o.r * (solid3() ? 1 : 1 - ease(clamp(side * 1.6)));
    if (s < 1) return;
    arch(o.x, o.y, s, () => v.small ? drawSky(o.x, o.y, s) : render('drift', { ...peekSea(o), span: s }));
  }
  const peekSea = o => ({ x: 0, y: 0, k: o.r / (Math.max(edge(0), edge(1)) * .8), cx: o.x, cy: o.y, small: true });
  // 丸い窓の中に、もう一方の世界を描く
  function through(x, y, r, w, v) {
    ctx.save(); ctx.shadowColor = 'rgba(96,84,62,.3)'; ctx.shadowBlur = 26; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip(); render(w, v); ctx.restore();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(160,132,92,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r + 3, 0, 7); ctx.stroke();
  }
  const share = (a, b) => a.s && b.s && !a.s.draft && !b.s.draft ? moodsOf(a.s).find(g => moodsOf(b.s).includes(g)) : undefined;
  function halo(x, y, r, color, power) {
    if (!(r > 0)) return;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, `rgba(${color},${power})`); glow.addColorStop(.6, `rgba(${color},${power * .5})`); glow.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  // 触れた星から、近い感性の星へ、線がのびていく。通り道の小さな星も結ぶ
  const VOL = [64, 4, 30, 3, 46, 5, 24, 3.5, 54, 4, 34, 3, 40]; // 漂流空間での大きさ。大きな円と、ただの点をまぜて、奥行きをつくる
  let bond = null, near_ = null, nearAt = 0, greeted = false, arrive = 0;
  function reach(n) { // 触れているもの。離れたら、しばらくしてほどける
    if (n && n.home) n = null;
    if (n && n.light) n = null; // まだ出会っていない「好き」は、中身を明かさない
    if (n !== near_) { near_ = n; nearAt = performance.now(); request(); }
  }
  // 触れたものを中心に、白い粒の軌道がひらく。内側ほど近い「好き」で、みな同じ向きにゆっくり巡る
  const RINGS = [{ n: 2, d: 2.7, r: [.5, .36] }, { n: 3, d: 4.15, r: [.34, .6, .42] }, { n: 3, d: 5.75, r: [.46, .3, .56] }], FLAT = .42, SPIN = .034;
  function seatAt(q, spin) { // 軌道の上の場所。手前ほど大きい
    const a = q.a + spin, x = Math.cos(a) * q.d, y = Math.sin(a) * q.d * FLAT, c = Math.cos(bond.tilt), t = Math.sin(bond.tilt), z = Math.sin(a);
    return { x: x * c - y * t, y: x * t + y * c, z, r: q.r * (.86 + .24 * z) };
  }
  function connect(root, free) {
    const now = performance.now(), size = Math.max(60, 100 * clamp(Math.hypot(W, H) / 1450, .5, 1.12)), pool = map.nodes.filter(n => !n.home && !n.light && n.s && n.showA > .5), linked = new Set([root]), found = [];
    for (let from = [root]; from.length && found.length < 8;) { // まず直に近いもの、つぎに、その先
      const next = []; for (const a of from) for (const b of pool.filter(n => !linked.has(n) && (related(a.s, n.s) || typeOf(a.s) === typeOf(n.s) && isCut(n.s))).sort((p, q) => related(a.s, q.s) - related(a.s, p.s) || Math.hypot(p.sx - a.sx, p.sy - a.sy) - Math.hypot(q.sx - a.sx, q.sy - a.sy))) { linked.add(b); next.push(b); }
      found.push(...next); from = next;
    }
    const wide_ = W > H * 1.15, mx = W * (wide_ ? .46 : .5), my = H * (wide_ ? .47 : .44), off = Math.hypot(mx - root.sx, my - root.sy) || 1, go_ = free ? 1 : Math.min(1, size * .64 / off), cx = root.sx + (mx - root.sx) * go_, cy = root.sy + (my - root.sy) * go_, // マウスの下から外れないぶんだけ、まん中へ寄る
      base = [root.sx - (root.ox || 0), root.sy - (root.oy || 0)], home_ = pane_();
    bond = { root, size, tilt: wide_ ? -.2 : -.98, hold0: [cx - base[0], cy - base[1]], power: bond ? bond.power : 0, touched: now, at: now + (motion ? 120 : 0), rings: [], seats: [] };
    let best = null;
    for (let k = 0; k < 260; k++) { // 重ならず、画面におさまる並びをえらぶ
      const put = []; let i = 0, bad = 0;
      RINGS.forEach((g, j) => { const a0 = Math.random() * 6.283, m = Math.min(g.n, found.length - i); for (let h = 0; h < m; h++) put.push({ ring: j, n: found[i++], a: a0 + (h + (Math.random() - .5) * .34) / m * 6.283, d: g.d * size * (wide_ ? 1 : .92), r: g.r[h] * size }); });
      for (const spin of [0, .3]) { const at = put.map(q => seatAt(q, spin)); at.forEach((p, h) => {
        const X = cx + p.x, Y = cy + p.y; bad += Math.max(0, p.r + 10 - X, X + p.r + 10 - W, p.r + 10 - Y + (mobile ? 16 : 0), Y + p.r + (mobile ? 110 : 60) - H) * 1.5 + Math.max(0, p.r + home_.r + 26 - Math.hypot(X - home_.x, Y - home_.y)) * 2 + Math.max(0, size + p.r * .55 - Math.hypot(p.x, p.y)) * 2;
        if (mobile ? Y < p.r + 96 && X < W * .72 : X < W * .05 + 250 && Y > H - 210) bad += 60; // 名前と理由を置く場所
        for (let g = 0; g < h; g++) bad += Math.max(0, p.r + at[g].r + 16 - Math.hypot(p.x - at[g].x, p.y - at[g].y)) * 2;
      }); }
      if (!best || bad < best.bad) best = { put, bad };
    }
    bond.seats = best.put; const bell = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    bond.rings = RINGS.filter((g, j) => best.put.some(q => q.ring === j)).map((g, j) => ({ d: g.d * size * (wide_ ? 1 : .92), a0: -1.9 + j * .7, grains: Array.from({ length: mobile ? 330 + j * 120 : 700 + j * 260 }, () => [Math.random() * 6.283, bell() * (Math.random() < .7 ? .035 : .1), .5 + Math.random() ** 4 * 1.7, .35 + Math.random() * .65]) }));
  }
  function drawBond() {
    const now = performance.now(), dt = clamp((now - (drawBond.last || now)) / 1000, 0, .1), live_ = mode === 'hyoryu' && !pass && side < .01; drawBond.last = now; drawBond.live = live_ ? drawBond.live || now : 0;
    if (live_ && !greeted && !sheet.open && now - drawBond.live > 1200) { greeted = true; const n = map.nodes.filter(n => !n.home && n.s && !n.light && n.show > .5).sort((p, q) => Math.hypot(p.sx - W * .4, p.sy - H * .45) - Math.hypot(q.sx - W * .4, q.sy - H * .45))[0]; if (n) { connect(n, true); bond.until = now + 6500; } } // はじめに一度だけ、つながるようすを見せる
    if (near_ && live_ && (!bond || bond.root !== near_)) { if (now - nearAt > 110) connect(near_); else request(); }
    if (bond) { if (near_ === bond.root) { bond.touched = now; bond.until = 0; } const keep = live_ && now < (bond.until || bond.touched + 900) || bond.hold && live_; bond.power += ((keep ? 1 : 0) - bond.power) * (motion ? 1 - Math.exp(-dt / (keep ? .16 : .4)) : 1); if (!keep && bond.power < .02) bond = null; }
    const near_all = map.nodes.filter(n => !n.home && n.s && n.show > .3 && n.vol > 6), gate_ = pane_(); // となりの円や入口とは、触れあわない大きさにする
    if (!bond) for (const n of near_all) { let cap = Math.hypot(n.sx - gate_.x, n.sy - gate_.y) - gate_.r - 16; for (const m of near_all) if (m !== n) cap = Math.min(cap, (Math.hypot(n.sx - m.sx, n.sy - m.sy) - 14) * n.vol / (n.vol + m.vol)); n.cap = Math.max(4, cap); }
    arrive = motion ? clamp(arrive + (pass ? 0 : dt / 1.3)) : 1; if (arrive < 1) request();
    const slow = motion ? 1 - Math.exp(-dt / .22) : 1, on_ = bond && bond.power > .3, spin = bond && motion ? Math.max(0, now - bond.at) / 1000 * SPIN : 0, open_ = j => motion ? ease(clamp((now - bond.at - j * 260) / 1300)) : 1; // 軌道のひらきぐあい
    const seat = new Map(); if (bond) { seat.set(bond.root, { lit: true, r: bond.size, z: 0, to: bond.hold0 }); for (const q of bond.seats) { const p = seatAt(q, spin), way = ((q.a - bond.rings[q.ring].a0) % 6.283 + 6.283) % 6.283; seat.set(q.n, { lit: open_(q.ring) * 6.283 > way, r: p.r, z: p.z, to: [bond.root.sx + p.x - q.n.sx + (q.n.ox || 0), bond.root.sy + p.y - q.n.sy + (q.n.oy || 0)] }); } }
    for (const n of map.nodes) if (!n.home) {
      const q = on_ && seat.get(n), goal = q && q.lit ? 1 : 0, hush = on_ && !goal ? 1 : 0, [gx, gy] = q ? q.to : [0, 0]; // hush：つながっていないものは、小さな点に退く
      if (q) { n.rank = n === bond.root ? 1 : 2; n.wide = q.r; n.z = q.z; }
      n.lit = (n.lit || 0) + (goal - (n.lit || 0)) * slow; n.hush = (n.hush || 0) + (hush - (n.hush || 0)) * slow; n.ox = (n.ox || 0) + (gx - (n.ox || 0)) * slow; n.oy = (n.oy || 0) + (gy - (n.oy || 0)) * slow;
      if (Math.abs(goal - n.lit) < .004) n.lit = goal; if (Math.abs(hush - n.hush) < .004) n.hush = hush; if (!q && Math.hypot(n.ox, n.oy) < .4) n.ox = n.oy = 0;
      if (n.lit !== goal || n.hush !== hush || n.ox || n.oy) request();
    }
    hint.style.opacity = bond ? 1 - bond.power : '';
    if (!bond) return;
    request();
    const { sx, sy } = bond.root, far = bond.size * 6.4, c = Math.cos(bond.tilt), t = Math.sin(bond.tilt);
    ctx.save(); const dim = ctx.createRadialGradient(0, 0, 0, 0, 0, far); dim.addColorStop(0, 'rgba(88,92,98,.42)'); dim.addColorStop(.55, 'rgba(100,104,110,.24)'); dim.addColorStop(1, 'rgba(120,124,130,0)');
    ctx.globalAlpha = bond.power; ctx.translate(sx, sy); ctx.rotate(bond.tilt); ctx.scale(1, .66); ctx.fillStyle = dim; ctx.fillRect(-far, -far, far * 2, far * 2); ctx.restore(); // まわりの空を、すこしだけ沈める
    const top = ctx.createLinearGradient(0, 0, 0, 110); top.addColorStop(0, HAZE); top.addColorStop(1, HAZE + '00'); ctx.save(); ctx.globalAlpha = bond.power; ctx.fillStyle = top; ctx.fillRect(0, 0, W, 110); ctx.restore(); // メニューとの境目をなくす
    ctx.save(); ctx.fillStyle = ctx.strokeStyle = '#fff';
    bond.rings.forEach((g, j) => {
      const u = open_(j) * 6.283; if (!u) return;
      ctx.globalAlpha = bond.power * .8; ctx.lineWidth = .8; ctx.beginPath(); ctx.ellipse(sx, sy, g.d, g.d * FLAT, bond.tilt, g.a0, g.a0 + u); ctx.stroke();
      for (const [a, off, r, lum] of g.grains) { // 軌道にそって流れる、白い粒の帯
        if (a > u) continue; const b = g.a0 + a + spin * 1.6, z = Math.sin(b), d = g.d * (1 + off), x = Math.cos(b) * d, y = z * d * FLAT, w = r * (.8 + .5 * z);
        ctx.globalAlpha = bond.power * lum * (.62 + .38 * z); ctx.fillRect(sx + x * c - y * t, sy + x * t + y * c, w, w);
      }
    });
    ctx.restore(); label_(bond.root.s, bond.power);
  }
  // 触れたものの名前と理由。作品の札のように、画面のすみに置く
  function label_(s, a) {
    ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'left'; ctx.fillStyle = '#232522';
    const x = mobile ? 22 : W * .05, wide_ = mobile ? W * .62 : 300, big = mobile ? 19 : 25, lines = []; let line = '';
    ctx.font = (mobile ? 11 : 12.5) + 'px ' + SERIF; for (const ch of s.why || '') { if (ctx.measureText(line + ch).width > wide_) { if (/[、。」]/.test(ch)) { line += ch; continue; } lines.push(line); line = ''; if (lines.length === 2) break; } line += ch; }
    if (lines.length < 2 && line) lines.push(line); else if (line || lines.join('').length < (s.why || '').length) lines[1] = lines[1].slice(0, -1) + '…';
    let y = mobile ? 40 : H - 88 - lines.length * 22; const small = ctx.font;
    ctx.font = big + 'px ' + SERIF; ctx.fillText(s.name || KINDS[typeOf(s)] || '', x, y, wide_ * 1.2); ctx.font = small; ctx.fillStyle = '#4a4d48'; lines.forEach((l, i) => ctx.fillText(l, x, y + (mobile ? 24 : 30) + i * (mobile ? 18 : 22))); ctx.restore();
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
    if (w === 'drift' && !view.small && !view.span) drawBond();
    for (const n of visible) if (!n.home && !n.lit) drawNode(n);
    for (const n of visible.filter(n => !n.home && n.lit).sort((p, q) => (p.z || 0) - (q.z || 0))) drawNode(n); // 軌道の奥から手前へ
    if (w === 'home' && solid3()) { for (const n of things) if (in3(n)) n.drawn = Math.max(12, n.size); else if (n !== held) drawNode(n); things.length = 0; }
    else if (w === 'home' && side < 1) drawBlocks((x, y, D) => inRoom(x, y, D), (1 - side) * clamp(1.5 - go * 2.6), { sink: clamp(go * 2), near: go ? go + .04 : 0, eye: [view.x, view.y], between: D => { while (things.length && 1 / things[0].f >= D) { const n = things.shift(); if (n !== held) drawNode(n); } } });
    for (const n of things) if (n !== held) drawNode(n);
    if (held && w === 'home') { // つかんでいるもの。足もとの輪が、置かれる場所
      if (grab && grab.lamp && solid3()) lampGuide();
      if (n_floor(held)) { ctx.save(); ctx.globalAlpha = 1; ctx.strokeStyle = '#996939'; ctx.lineWidth = 1.3; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.ellipse(held.fx ?? held.sx, held.fy ?? held.sy + held.size / 2, held.size * .46, held.size * .46 * Math.sin(orb.pitch + .04), 0, 0, 7); ctx.stroke(); ctx.restore(); }
      if (!solid3() || !in3(held)) drawNode(held);
    }
    ctx.restore();
  }
  function disc(n, x, y, r, star) {
    ctx.save(); ctx.globalAlpha = n.show; ctx.translate(x, y); ctx.imageSmoothingQuality = 'high';
    if (r > 9) { ctx.save(); ctx.translate(0, r * .05); halo(0, 0, r * 1.12, '50,54,60', .26); ctx.restore(); } // 円を空から切りはなす、ごく短い影
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
    const clear = star || n.light || !n.s ? 0 : clamp((r - 9) / 7);
    if (clear) {
      ctx.globalAlpha = n.show * clear; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.clip();
      if (!isCut(n.s)) drawPhoto(ctx, n.s, 0, 0, r * 2, request);
      else { const cut = cutOf(n.s, request); if (cut) {
        const how = n.way ||= howOf(n.s), k = r * 1.58 / Math.hypot(cut.w, cut.h), w = cut.w * k, h = cut.h * k, top = -h / 2 + (how === 'hang' ? r * .1 : -r * .03);
        if (how === 'hang') { ctx.strokeStyle = '#2f2e2a'; ctx.lineWidth = Math.max(.6, r * .012); ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, top + 1.5); ctx.stroke(); } // 照明は、円の上のふちから吊るす
        else if (how !== 'wall') { ctx.save(); ctx.translate(0, top + h - r * .015); ctx.scale(1, .13); halo(0, 0, w * .62, '40,40,38', .3); ctx.restore(); } // 白い床に落ちる影
        ctx.drawImage(solidOf(cut), -w / 2, top, w, h);
      } }
    }
    ctx.restore();
  }
  const n_floor = n => n.how === 'floor' || n.how === 'on';
  // 粒ひとつ。用意した絵を重ねるだけなので、たくさんあっても軽い
  function star_(x, y, r, tint) { ctx.drawImage(glows[tint], x - r, y - r, r * 2, r * 2); }
  function drawNode(n) {
    const { sx: x, sy: y, size: s } = n;
    if (!n.home) { // 白い円でくり抜いたプロダクト。近づくか、触れると大きくなる
      const tiny = view.span || view.small, dot = n.light ? 2 : clamp(n.vol * .07, 1.3, 2.6); if (tiny && mode !== 'dasu') { if (world === 'home') arrive = 0; n.drawn = 12; disc(n, x, y, view.go ? dot : Math.min(dot, view.span ? view.span * .02 : 2), true); return; } // 窓の中では、細かな星
      const [lo, hi] = mobile ? [34, 70] : [60, 120], lit = tiny ? 0 : ease(n.lit || 0) * (1 - side), hush = tiny ? 0 : ease(n.hush || 0) * (1 - side), near = clamp((s - lo) / (hi - lo)), u = clamp(Math.hypot(W, H) / 1450, .56, 1.12);
      const calm = (mobile ? 11 : 16) + n.vol * .1, wild = n.light ? 3 : n.vol < 6 ? n.vol : n.vol * u, rest = n.light ? 3 : tiny ? calm : Math.min(wild, n.cap || 999) + (calm - Math.min(wild, n.cap || 999)) * Math.max(side, mode === 'dasu' ? 1 : 0), wake = tiny ? 1 : Math.max(side, mode === 'dasu' ? ease(clamp(swing)) : 0, ease(clamp(arrive * 1.7 - (n.vol % 7) * .1)));
      const side_ = Math.min(x, W - x, y + 6, H - y) - 14, far = Math.min(dot + (rest + Math.max(0, s * .5 - rest) * near - dot) * wake, near < 1 && !tiny ? Math.max(dot, side_ + near * 400) : 999), r0 = far + (2.4 - far) * hush, r = r0 + ((n.wide || r0) - r0) * lit;
      n.drawn = Math.max(12, r * 2); disc(n, x, y, r);
      return;
    }
    const open = 1; n.drawn = Math.max(12, s);
    if (n.home && !isCut(n.s) && s < (view.small ? 6 : 11)) { ctx.globalAlpha = n.show; ctx.fillStyle = '#8d8f8a'; ctx.beginPath(); ctx.arc(x, y, Math.max(1.8, s * .3), 0, 7); ctx.fill(); return; }
    const size = s * (.35 + .65 * ease(open)), own = n.home && side < 1, cut = isCut(n.s);
    if (cut && own && n.how === 'hang' && cutOf(n.s, request)) { // 天井からのコードと、灯り
      const h = cutBox(cutOf(n.s), n.s, s)[1], up = swing || view.go ? y - s * 2.2 : view.cy + (-room.top - view.y) * view.k * n.f, y0 = y + s / 2 - h;
      ctx.save(); ctx.globalAlpha = n.show * (1 - side) * (1 - clamp(swing * 2)); ctx.strokeStyle = '#2f2e2a'; ctx.lineWidth = Math.max(.7, s * .011); ctx.beginPath(); ctx.moveTo(x, up); ctx.lineTo(x, y0 + 1.5); ctx.stroke();
      ctx.restore();
    } else if (cut && own && n.how === 'wall' && cutOf(n.s, request)) { // 壁に落ちる影
      const [w, h] = cutBox(cutOf(n.s), n.s, s); ctx.save(); ctx.globalAlpha = n.show * (1 - side) * (1 - swing); halo(x + s * .05, y + s / 2 - h / 2 + s * .07, w * .66, '62,54,44', .3); ctx.restore();
    } else if (cut && own && cutOf(n.s, request)) { // 足もとの影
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
    const now = [mode, editing, sorting, map.home.kind, back, v?.id, close, data.home.length, data.unmet, mobile, still_, data.intro, data.gate, map.trial, map.tab, map.page, pages, kinds, sel, past.length, map.home.room.blocks.length, map.home.room.kind, map.home.moved, map.home.spun, mode === 'home' && turned()].join('|');
    if (now === chrome) return;
    chrome = now;
    place.textContent = mode === 'taizai' ? `滞在空間　 /　 ${!v ? '' : v.sample ? '見本' : v.own ? 'あなたの空間' : v.by + 'の空間'}` : '';
    box.dataset.mode = mode; paintShelf();
    const l = mode === 'dasu' ? ['←　戻る', () => on.goto(back)] : null;
    const r = mode === 'ginga' ? ['＋ 空間をつくる', () => on.make()]
        : mode === 'taizai' ? ['選ばれた空間案 ↗', () => v && on.space(v)] : null;
    for (const [b, x] of [[left, l], [right, r]]) { b.hidden = !x; if (x) { b.textContent = x[0]; b.onclick = x[1]; } }
    dock.hidden = mode === 'hyoryu' || data.gate; paintWords(); tools.hidden = mode === 'dasu' || still_ || editing;
    dock.classList.toggle('sorting', sorting); tray.hidden = !editing; if (editing) paintTray();
    const way = (kind, name) => { const b = btn(name, () => lay(kind)); b.setAttribute('aria-pressed', String(map.home.kind === kind)); return b; };
    dock.replaceChildren(...(data.intro && mode === 'home' ? [Object.assign(btn('この部屋から始める', () => on.begin(true)), { className: 'main' }), btn('何もない部屋から', () => on.begin(false))] : editing ? [...(block() ? [btn('台を消す', removeBlock)] : []), Object.assign(btn(mobile ? '戻す' : 'ひとつ戻す', undo, 'ひとつ戻す'), { disabled: !past.length }), Object.assign(btn('できた', () => edit(false)), { className: 'main end' })]
      : sorting ? [way('fav', 'お気に入り順'), way('type', '種類ごと'), way('from', '自分のと、集めたもの'), way('time', '新しい順'), btn('散らしなおす', () => { map.home.seed = (map.home.seed || 0) + 1; lay(map.home.kind); }), btn('できた', () => { sorting = false; request(); })]
      : mode === 'home' || mode === 'dasu' ? [...(mode === 'home' ? [Object.assign(btn('「好き」を出す', () => on.goto('dasu')), { className: 'main' })] : []), btn(mobile ? '＋ 置く' : '＋ プロダクトを置く', () => on.put(), 'プロダクトを置く'), ...(mode === 'home' && data.home.length > 1 && !(mobile && turned()) ? [btn('並べ方', () => { sorting = true; request(); })] : []), ...(mode === 'home' ? [btn('模様替え', () => edit(true), '模様替え'), ...(turned() ? [btn('正面へ', front_, '部屋を正面から見る')] : []), ...(past.length ? [btn('戻す', undo, '動かす前に戻す')] : [])] : [])]
        : mode === 'hyoryu' ? []
          : mode === 'ginga' ? [btn('空間案を見る', () => on.spaces())]
            : [btn('客室を見る', openStay), btn('宿泊抽選　→', () => on.lottery())]));
    const guests = data.unmet < ENOUGH ? '（いまは見本も浮かんでいます）' : '';
    hint.textContent = data.intro && mode === 'home' ? data.gate || !mobile ? solid3() ? '部屋は、なぞると回ります。家具は、つかんで動かせます' : '家具は、つかんで動かせます' : '' : mode === 'home' && !data.home.length && !editing ? '' : close || sorting || (editing && mobile) ? '' : mode === 'hyoryu' ? (mobile ? '触れると、つながります。もう一度でひらきます' : '触れると、近い「好き」がつながっていきます' + guests) : mode === 'ginga' ? (mobile ? '' : '持ち主ごとに集まった、ひとつの銀河です' + guests)
      : mode === 'home' && !editing && solid3() && !map.home.spun && data.home.length ? '部屋は、なぞると回ります'
      : mode === 'home' && !editing && !map.home.moved && data.home.length ? solid3() ? '家具は、つかんで動かせます' : '家具も丸窓も、つかんで動かせます' : mobile && !editing ? '' : editing ? block() ? '丸い印で、高さと広さを変えます' : '下の台を、部屋へ引き出してみてください' : mode === 'home' && map.home.kind === 'fav' && data.home.length > 1 ? '手前にあるものほど、お気に入り' : '';
  }

  // はじめての人への言葉と、部屋の見本の切り替え。何もない部屋では、ひとつ目を置くための見本をならべる
  function paintWords() {
    const first = mode === 'home' && data.intro, bare = mode === 'home' && !data.home.length && !editing;
    lead.hidden = data.gate || !(first || bare); stock.hidden = !bare;
    if (first) lead.replaceChildren(el('h1', {}, '好きなものを、置いていく部屋。'), el('p', {}, '家具は、あとで好きなものに替えられます。'),
      el('div', { className: 'tabs', role: 'group', 'aria-label': '部屋の見本' }, ...STARTERS.map((r, i) => { const b = btn(r.name, () => on.try(i)); b.setAttribute('aria-pressed', String(data.intro === i + 1)); return b; })));
    else if (bare) {
      lead.replaceChildren(el('h1', {}, '最初のひとつを、置いてみる。'), el('p', {}, '見本を押すか、自分の写真を置いてください。'), btn('家具の入った部屋を見る　→', () => on.try(0)));
      if (!stock.childElementCount) stock.append(...[34, 37, 40, 43, 47, 35, 39, 41].map(n => { const b = el('button', { type: 'button', 'aria-label': `見本「${SAMPLES[n].name}」を置く`, onclick: () => on.place(n) }, cutImage(SAMPLES[n])); return b; }));
    }
  }
  // 自分の空間の見出し。種類を選ぶと、その種類だけが集まって大きくなる
  function paintShelf() {
    shelf.hidden = mode !== 'home' || !data.home.length || editing || !!data.intro;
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
    if (n.home && data.intro) return; // 見本の部屋では、動かすだけ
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
    editing = on_; held = grab = sel = null; past = []; sorting = false; Object.assign(orb, on_ ? { ty: FROM_ABOVE.yaw * (mobile ? .6 : 1), tp: FROM_ABOVE.pitch } : { ty: SEE.yaw * (mobile ? .6 : 1), tp: SEE.pitch });
    if (on_) { // いまの並びから始める
      if (map.home.kind !== 'fav') { map.home.order = sorted(data.home).map(s => s.id); map.home.kind = 'fav'; }
      if (map.tab !== 'all') { map.tab = 'all'; map.page = 0; }
      saveHome(); arrange(); stand(700);
    } else { for (const n of map.nodes) if (n.home && n.hide > .5) spots.delete(n.s.id); settle(); stand(700); } // 台のうしろにかくれたものは、見える所へ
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
    for (const n of visible) { const r = Math.hypot(n.sx - x, n.sy - y); if (n.show > .3 && r < d && r < Math.max(n.home ? 18 : 24, (n.home ? n.size : Math.max(n.drawn || 0, n.lit || n.hush ? 0 : n.size)) * (editing ? .42 : .6))) { best = n; d = r; } }
    return best;
  }
  const targetAt = (x, y) => targets.find(t => Math.abs(x - t.x) < t.w / 2 + 4 && Math.abs(y - t.y) < t.w / 2 + 4);
  const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  const center = () => { const [a, b = a] = drag.values(); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1]) || 1]; };
  let wheelEnd = 0, pinch = false, moved = false, origin = [0, 0], dragTime = 0;
  function drop() {
    if (!grab) return;
    if (grab.n && grab.kept && map.tab === 'all') {
      map.home.moved = true;
      for (const n of map.nodes) if (n.home && n.want && !map.home.spot[n.s.id] && spots.has(n.s.id)) map.home.spot[n.s.id] = spots.get(n.s.id); // いま見えている並びを、そのまま覚えておく
      if (map.home.kind === 'fav') { // 同じ種類の中では、手前にあるものほど、お気に入り
        const here = map.nodes.filter(n => n.home && n.want && n.t !== undefined).sort((p, q) => p.t - q.t), o = sorted(data.home).map(s => s.id);
        for (const type of new Set(here.map(n => typeOf(n.s)))) { const now = here.filter(n => typeOf(n.s) === type).map(n => n.s.id), seats = o.flatMap((id, i) => now.includes(id) ? [i] : []); seats.forEach((at, i) => { o[at] = now[i]; }); }
        map.home.order = o;
      }
    }
    if (grab.kept && grab.type.startsWith('win')) { map.home.moved = true; clearWall(); }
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
    drop(); maybe = null;
    if (mode === 'home' && !pass && !tween && grow > .9 && drag.size === 1) { const [x, y] = origin, n = hit(x, y); if ((n && n.home) || handles().some(h => Math.hypot(h.x - x, h.y - y) < 25) || onPane(x, y)) maybe = origin; }
  };
  c.onpointermove = e => {
    const p = pos(e);
    if (pass) return;
    look.tx = e.pointerType === 'mouse' ? p[0] / W * 2 - 1 : 0; look.ty = e.pointerType === 'mouse' ? p[1] / H * 2 - 1 : 0;
    if (!drag.has(e.pointerId) && mode === 'home' && !editing && e.pointerType === 'mouse') { const n = hit(...p), near = lamp && handles().some(h => h.type === 'cord' && Math.hypot(h.x - p[0], h.y - p[1]) < 34), next = n && n.home && n.how === 'hang' ? n.s.id : near ? lamp : null; if (next !== lamp) { lamp = next; request(); } } // 照明に近づくと「↕」が出る
    if (!drag.has(e.pointerId)) { c.style.cursor = mode === 'home' && handles().some(h => Math.hypot(h.x - p[0], h.y - p[1]) < 20) ? 'nwse-resize' : onPane(...p) || (mode === 'taizai' ? targetAt(...p) : hit(...p)) ? 'pointer' : 'grab'; if (mode === 'hyoryu' && e.pointerType === 'mouse') reach(onPane(...p) ? null : hit(...p)); return; }
    if (!moved && Math.hypot(p[0] - origin[0], p[1] - origin[1]) < 5) return;
    dragTime = performance.now(); moved = true; c.style.cursor = 'grabbing';
    if (mode === 'dasu') { if (pick && pick.s.draft) { carry = { id: pick.s.id, x: p[0], y: p[1], pull: carry ? carry.pull : 0 }; request(); } return; }
    if (maybe && drag.size === 1 && !grab) grabAt(...maybe); // 家具も丸窓も、押したまま動かせば、ついてくる
    if (grab) { grabMove(...p); return; }
    if (mode === 'home' && solid3() && drag.size === 1 && !pinch) { const a = drag.get(e.pointerId); drag.set(e.pointerId, p); velocity = [0, 0]; const vx = -(p[0] - a[0]) / (mobile ? 420 : 760), vy = (p[1] - a[1]) / 620; orb.hand = true; orb.vx = orb.vx * .6 + vx * .4; orb.vy = orb.vy * .6 + vy * .4; spinTo(orb.ty + vx, orb.tp + vy); request(); return; } // 何もない所を動かすと、部屋が上下左右に回る。離しても、その角度のまま
    if (editing || tween) return;
    const a = center(); drag.set(e.pointerId, p);
    const b = center();
    velocity = motion && drag.size === 1 ? [b[0] - a[0], b[1] - a[1]].map(v => clamp(v, -24, 24)) : [0, 0];
    if (mode === 'home' && drag.size === 2 && grow > .9 && (pinch || onPane(a[0], a[1]))) { if (!pinch) { remember(); pinch = true; } velocity = [0, 0]; growWindow(b[2] / a[2]); return; } // 窓の上で指をひらくと、窓が大きくなる
    scale(b[2] / a[2], a[0], a[1], b[0] - a[0], b[1] - a[1]);
  };
  c.ondblclick = e => { if (mode === 'home' && turned() && !hit(...pos(e))) front_(); }; // 何もない所を2回押すと、正面へ
  c.onpointercancel = e => { drag.delete(e.pointerId); orb.hand = false; pick = maybe = null; if (!drag.size) pinch = false; request(); drop(); };
  c.onpointerup = e => {
    if (!drag.delete(e.pointerId)) return;
    if (mode === 'dasu') {
      const n = pick; pick = null; c.style.cursor = 'grab'; request();
      if (!n) return;
      if (!n.s.draft) on.already(n.s); else if (!moved) release(n); else if (carry && carry.x > W / 2) { carry.hold = true; on.release(n.s); }
      return;
    }
    if (orb.hand && !drag.size) { orb.hand = false; if (!map.home.spun) { map.home.spun = true; saveHome(); } if (motion && performance.now() - dragTime < 90) spinTo(orb.ty + orb.vx * 9, orb.tp + orb.vy * 9); orb.vx = orb.vy = 0; request(); }
    const took = !!grab || pinch; drop(); maybe = null; if (!drag.size && pinch) { pinch = false; map.home.moved = true; clearWall(); saveHome(); }
    if (took) velocity = [0, 0];
    if (performance.now() - dragTime > 100) velocity = [0, 0];
    c.style.cursor = 'grab'; request();
    if (moved && !took && !solid3() && mode === 'home' && !editing && pages > 1 && Math.abs(cam.z / homeZoom() - 1) < .06) { const dx = pos(e)[0] - origin[0]; if (Math.abs(dx) > 70) turn(map.tab, clamp(map.page - Math.sign(dx), 0, pages - 1)); }
    if (moved || editing) return;
    if (mode === 'taizai') { if (targetAt(...pos(e))) openStay(); return; }
    if (pass) return;
    const n = hit(...pos(e));
    if (n && n.home) { visit(n); return; }
    if (onPane(...pos(e))) { on.goto(world === 'home' ? 'hyoryu' : 'home'); return; }
    if (mode === 'hyoryu' && e.pointerType !== 'mouse') { // 指では、一度めでつながり、もう一度でひらく
      if (!n) { near_ = null; if (bond) bond.hold = false; return; }
      if (!n.light && !(bond && bond.root === n)) { connect(n, true); near_ = null; bond.hold = true; return; }
    }
    if (n) visit(n);
  };
  c.addEventListener('pointerleave', () => reach(null));
  c.addEventListener('wheel', e => { e.preventDefault(); const at = pos(e); if (mode === 'home' && !pass && !tween && grow > .9 && onPane(...at)) { growWindow(Math.exp(-e.deltaY * .0015)); clearTimeout(wheelEnd); wheelEnd = setTimeout(() => { map.home.moved = true; clearWall(); saveHome(); request(); }, 300); return; } if (!pass && !editing && mode !== 'dasu' && (!tween || tween.to.turn === map.turn)) scale(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .002)), ...pos(e)); }, { passive: false });
  c.onkeydown = e => {
    const k = e.key, far = n => Math.hypot(n.sx - W / 2, n.sy - mid());
    if (mode === 'dasu') { const n = map.nodes.find(n => n.home && n.s.draft); if (k === 'Enter') { if (n) release(n); else on.put(); e.preventDefault(); } return; }
    if (editing) {
      const q = block(), arrows = { ArrowLeft: [-.04, 0], ArrowRight: [.04, 0], ArrowUp: [0, .04], ArrowDown: [0, -.04] }[k];
      if (k === 'Enter') { const list = map.home.room.blocks; sel = list.length ? list[(list.indexOf(q) + 1) % list.length].id : null; request(); } // Enter で、次の台を選ぶ
      else if (k === 'Escape') edit(false);
      else if (q && (arrows || '+=-'.includes(k))) { remember(); if (arrows) moveBlock(q, q.u + arrows[0], q.t + arrows[1]); else q.h = clamp(q.h + (k === '-' ? -.06 : .06), .06, 2.4); saveHome(); settle(); }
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
    if (!W && w < 720) orb.ty *= .6; W = w; H = h; mobile = W < 720;
    const ratio = sharp();
    c.width = W * ratio; c.height = H * ratio; ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (mode) arrange();
    if (turned && mode === 'home' && !pass) { stand(1); } // 画面の大きさが変わったら、部屋を合わせ直す
    request();
  }
  new ResizeObserver(resize).observe(box);

  return {
    box, request, edit,
    launch(s) { gone = { s, x: carry ? carry.x : W * .7, y: carry ? carry.y : mid(), time: performance.now() + 450 }; carry = null; request(); },
    nextOf, rectOf, paneRect, rank,
    // 見本の部屋を、部屋ごと見せる。始めるまでは、どこにも保存しない
    show(r) { map.trial ||= { room: map.home.room, spot: map.home.spot, how: map.home.how }; Object.assign(map.home, { room: { ...roomOf(r.room) }, spot: Object.fromEntries(Object.entries(r.spot || {}).map(([n, [u, t, up]]) => ['mihon-' + n, { u, t, up }])), how: {}, order: r.items.map(s => s.id), kind: 'fav', moved: false }); map.tab = 'all'; map.page = 0; spots.clear(); past = []; map.nodes = map.nodes.filter(n => !n.home); chrome = ''; },
    // 見本の部屋を、自分の部屋にする。ids：見本の番号から、置いたものの番号へ
    adopt(ids) {
      const h = map.home, to = id => ids.get(id) || id;
      if (ids) { for (const n of map.nodes) if (n.home && n.want && spots.has(n.s.id)) h.spot[n.s.id] ||= spots.get(n.s.id);
        h.spot = Object.fromEntries(Object.entries(h.spot).map(([id, p]) => [to(id), p.on ? { ...p, on: to(p.on) } : p])); h.order = (h.order || []).map(to);
        for (const n of map.nodes) if (n.home && ids.has(n.key)) n.key = to(n.key); }
      else Object.assign(h, { room: roomOf(), spot: {}, how: {}, order: [] });
      map.trial = null; h.started = true; spots.clear(); chrome = ''; saveHome();
    },
    howOf, put(id, how) { map.home.how[id] = how; delete map.home.spot[id]; spots.clear(); saveHome(); settle(); }, // 吊るす、掛ける、置く
    from(x, y) { const b = box.getBoundingClientRect(); enter = [x - b.left, y - b.top]; }, // 次に加わる「好き」が、現れる場所
    focus(x, y) { const b = box.getBoundingClientRect(); c.style.transformOrigin = `${x - b.left}px ${y - b.top}px`; }, // 近づいていく先
    // ページを移る。同じページで中身だけ変わったときは、見ている場所を動かさない。
    go(to, d, again) {
      if (map.trial && !d.intro) { Object.assign(map.home, map.trial); map.trial = null; spots.clear(); }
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
