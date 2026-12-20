'use strict';
// 感性の銀河。HOME・漂流空間・銀河空間・滞在空間は、同じ1枚の地図を、近づいたり離れたりして見せている。
// 地図の点は3種類：見本（本物が少ないうちだけ写真になる）、本物の「好き」、さわって広がった点。
const SERIF = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif JP",serif';
const MOODS = ['静けさ', '不完全な美', '懐かしさ', '余白', '遊び心', '時間の痕跡', '素材の温かさ', '偶然性', '儚さ'];
const INK = ['87,139,169', '158,126,142', '197,126,93', '123,156,154', '216,161,69', '129,125,169', '177,130,73', '79,153,143', '195,122,146'];
const ANCHORS = [[.24, .38], [.69, .67], [.36, .78], [.44, .23], [.76, .33], [.52, .63], [.19, .65], [.60, .39], [.83, .56]];
const HINTS = [/静|落ち着|穏やか|安ら|ほっと|呼吸|癒/, /傷|欠け|歪|いびつ|不完全|しわ/, /懐か|昔|子供|子ども|記憶|思い出|故郷/, /余白|広|抜け|空っぽ|境目|空間/, /楽|笑|踊|遊|面白|わくわく/, /時間|年月|跡|古|歴史|経年/, /温|ぬく|暖|木|肌|手触り|柔らか/, /偶然|出会|ふと|たまたま|驚|こぼれ/, /儚|消え|一瞬|移ろ|夕|瞬間|光/];
const ENOUGH = 12; // 本物の「好き」がこの数になったら、見本の写真は出さない
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = x => x * x * (3 - 2 * x);
const random = seed => () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);

// 書かれた理由の言葉から、地図のどの領域に置くかを決める
function moodsOf(s) {
  if (s.moods) return s.moods;
  const hit = HINTS.flatMap((r, i) => r.test(s.why + s.name) ? [i] : []);
  return hit.length ? hit.slice(0, 2) : [3, 0];
}
const related = (a, b) => a.id !== b.id && moodsOf(a).some(g => moodsOf(b).includes(g));

// 写真。見本は1枚にまとめた画像から切り出す。
const images = new Map();
function sheetOf(n) {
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

// 地図の状態。ページを移っても、見ていた場所と歩いた跡が残る。
const map = { base: [], real: [], more: [], cam: { x: .5, y: .5, z: 1 }, active: null, trail: [], mood: -1 };
try { map.mood = Number(localStorage.getItem('yoinn.mood') ?? -1); } catch { /* 覚えられなくても使える */ }
function saveMood(g) {
  map.mood = g;
  try { localStorage.setItem('yoinn.mood', String(g)); } catch { /* 上と同じ */ }
}
function buildBase() {
  const rand = random(241), pts = map.base, first = new Set();
  for (let i = 0; i < 216; i++) {
    const s = SAMPLES[i % SAMPLES.length], g = s.moods[Math.floor(i / SAMPLES.length) % 2], h = s.moods.find(j => j !== g);
    const [a, b] = ANCHORS[g], [l, m] = ANCHORS[h];
    let x, y;
    for (let n = 0; n < 130; n++) {
      const f = rand() ** 2 * .44, u = rand() * 6.28, r = .018 + rand() ** 1.6 * .196;
      x = a + (l - a) * f + r * Math.cos(u);
      y = b + (m - b) * f + r * Math.sin(u) * .68 + .049 * Math.sin(14 * (x - a) + g);
      if (x > .03 && x < .97 && y > .03 && y < .97 && pts.every(p => Math.hypot(x - p.x, y - p.y) > (p.s === s ? .173 : .032) - n * .00018)) break;
    }
    pts.push({ x: clamp(x, .025, .975), y: clamp(y, .025, .975), g, s, d: i % 3, r: rand(), first: !first.has(s) });
    first.add(s);
  }
}
// 本物の「好き」を、言葉に合う領域へ置く。すでに置いたものは動かさない。
function placeReal(items) {
  const old = new Map(map.real.map(p => [p.s.id, p]));
  map.real = [];
  for (const s of [...items].reverse()) {
    const g = moodsOf(s)[0], [ax, ay] = ANCHORS[g], taken = [...old.values(), ...map.real];
    let p = old.get(s.id);
    for (let n = 0; !p; n++) {
      const a = n * 2.39996 + g, r = .03 + .032 * Math.sqrt(n);
      const q = { x: clamp(ax + r * Math.cos(a), .05, .95), y: clamp(ay + r * Math.sin(a), .06, .94), d: 1, r: .9, real: true };
      if (n > 80 || taken.every(t => Math.hypot(t.x - q.x, t.y - q.y) > .085)) p = q;
    }
    map.real.push(Object.assign(p, { g, s }));
  }
  const now = new Map(items.map(s => [s.id, s]));
  map.more = map.more.filter(p => p.s.sample || now.has(p.s.id));
  for (const p of map.more) if (!p.s.sample) p.s = now.get(p.s.id);
  const live = new Set([...map.base, ...map.real, ...map.more]);
  for (const p of map.more) if (!live.has(p.parent)) p.parent = null;
  if (!live.has(map.active)) map.active = null;
  map.trail = map.trail.filter(p => live.has(p));
}
// いちばん親しんでいる領域
function favorite() {
  if (MOODS[map.mood]) return map.mood;
  const score = MOODS.map(() => 0), add = (s, w) => moodsOf(s).forEach((g, j) => { score[g] += w * (j ? .6 : 1); });
  for (const p of map.real) add(p.s, p.s.hibiita ? 6 : 4);
  for (const p of new Set(map.trail.slice(-16))) add(p.s, .75);
  return score.indexOf(Math.max(...score));
}

// 滞在空間の置き場所と、写真の並べ方（[横, 縦, 大きさ]。6枚まで）
const spaceSpot = i => [{ x: .26, y: .57 }, { x: .56, y: .26 }, { x: .75, y: .68 }][i] || { x: .5 + .4 * Math.cos(i * 2.4), y: .5 + .36 * Math.sin(i * 2.4) };
const ROOM = [[0, -.07, 1.14], [-.7, -.6, .34], [.69, -.43, .28], [-.74, .16, .28], [.74, .14, .34], [.1, -.8, .24]];

// on には、地図の上で選ばれたときにすることを渡す（app.js）
function createGalaxy(on) {
  if (!map.base.length) buildBase();
  const btn = (text, onclick, label) => el('button', { type: 'button', onclick, ...(label ? { 'aria-label': label } : {}) }, text);
  const c = el('canvas', { tabIndex: 0, role: 'img', 'aria-label': '感性の地図。矢印キーで移動、プラスとマイナスで拡大と縮小、Enterで近くの感性へ。あなたに関わる「好き」は、マイページでも読めます。' });
  const place = el('div', { className: 'place' }), hint = el('div', { className: 'key' }), out = el('output');
  const read = el('button', { type: 'button', className: 'chip right', hidden: true, onclick: () => current() && on.open(current().s) }, '写真と言葉を見る ↗');
  const picker = el('button', { type: 'button', className: 'chip left', hidden: true, onclick: () => on.moods() });
  const manage = el('button', { type: 'button', className: 'chip right', hidden: true });
  const path = el('div', { className: 'pathbar', hidden: true }, btn('次の感性へ　→', () => mode === 'ginga' ? nextStar() : next()), btn('重なる空間', () => current() && on.overlap(current().s)));
  const dock = el('div', { className: 'pathbar', hidden: true });
  const box = el('section', { className: 'space' }, c, place, picker, read, manage, hint, path, dock,
    el('div', { className: 'tools' }, btn('−', () => scale(.56, W / 2, mid(), 0, 0, true), '縮小'), out,
      btn('＋', () => scale(1.8, W / 2, mid(), 0, 0, true), '拡大'), btn('全体', () => overview())));
  const ctx = c.getContext('2d'), cam = map.cam, motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let mode = '', data = { items: [], pairs: [], groups: [], spaces: [], unmet: 0, chosen: 0 }, zone = -1, spot = 0, targets = [], arrival = 0;
  let W = 0, H = 0, mobile = false, raf = 0, tween = null, velocity = [0, 0], last = 0, clock = 0, timer, visible = [];
  let groups = [], nodes = [], star = null, seat = -1; // 銀河空間の集まり、写真、選んでいる写真、見ている集まり
  const drag = new Map(), seen = new Set();
  const current = () => mode === 'ginga' ? star : map.active;
  const points = () => [...map.base, ...map.more, ...map.real];
  const inSpaces = () => mode === 'ginga' || mode === 'taizai';
  const samples = () => map.real.length < ENOUGH;
  const request = () => { if (!raf && box.isConnected) raf = requestAnimationFrame(draw); };

  // 背景の霞、細かな塵、点どうしの細い糸
  const noise = random(119), haze = el('canvas', { width: 1920, height: 1380 }), hc = haze.getContext('2d');
  for (const p of map.base) {
    const r = 60 + noise() * 147;
    hc.save(); hc.translate(160 + p.x * 1600, 115 + p.y * 1150); hc.rotate(Math.sin(p.x * 8 + p.y * 5) * .93); hc.scale(1, .28 + noise() * .5);
    const fill = hc.createRadialGradient(0, 0, 0, 0, 0, r);
    fill.addColorStop(0, `rgba(${INK[p.g]},.073)`); fill.addColorStop(1, `rgba(${INK[p.g]},0)`);
    hc.fillStyle = fill; hc.fillRect(-r, -r, r * 2, r * 2); hc.restore();
  }
  const dust = Array.from({ length: 3400 }, (_, j) => {
    const p = map.base[j % map.base.length], a = noise() * 6.28, r = noise() ** 1.8 * .145;
    return { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * .66 + Math.cos(a) * r * .53 * Math.sin(p.x * 11), d: j % 3, r: noise(), g: p.g };
  });
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const strands = map.base.map((p, i) => [p, map.base.filter((q, j) => j > i && q.g === p.g && gap(p, q) < .125).sort((a, b) => gap(a, p) - gap(b, p))[0]]).filter(x => x[1]);

  // 地図の座標と画面の座標
  const vw = () => W * .93, vh = () => H - (mobile ? 130 : 102), mid = () => H / 2 - (mobile ? 24 : 8);
  function screen(p) {
    const z = cam.z, k = (p.d - 1) * .085, depth = 1 + k, sway = motion ? clamp(2.4 - z * .38) * (1 + p.d) : 0;
    return [Math.sin(clock + p.x * 11 + p.y * 5) * sway + W / 2 + (p.x - cam.x) * vw() * z * depth + (p.x - .5) * vw() * k * (1 / z - 1),
      Math.cos(clock * .71 + p.y * 12) * sway + mid() + (p.y - cam.y) * vh() * z * depth + (p.y - .5) * vh() * k * (1 / z - 1)];
  }
  function fly(x, y, z, duration = 860) {
    velocity = [0, 0];
    tween = { from: { ...cam }, to: { x, y, z }, time: performance.now(), duration: motion ? duration : 1 };
    request();
  }
  function focus(p, z) {
    const k = (p.d - 1) * .085, f = k * (1 / z - 1) / (z * (1 + k));
    fly(p.x + (p.x - .5) * f, p.y + (p.y - .5) * f, z);
  }
  function overview() {
    if (mode === 'ginga') { wholeGalaxy(); return; }
    let l = 0, r = 1, t = 0, b = 1;
    for (const p of points()) { l = Math.min(l, p.x - .02); r = Math.max(r, p.x + .02); t = Math.min(t, p.y - .02); b = Math.max(b, p.y + .02); }
    map.active = null;
    fly((l + r) / 2, (t + b) / 2, 1 / Math.max(r - l, b - t));
  }
  function scale(f, x = W / 2, y = mid(), dx = 0, dy = 0, smooth = false) {
    const z = clamp(cam.z * f, .28, 38);
    const nx = cam.x + ((x - W / 2) * (1 / cam.z - 1 / z) - dx / z) / vw(), ny = cam.y + ((y - mid()) * (1 / cam.z - 1 / z) - dy / z) / vh();
    if (smooth) fly(nx, ny, z, 440);
    else { tween = null; Object.assign(cam, { x: nx, y: ny, z }); request(); }
  }

  function thread(a, b, color, width) {
    if (!a || !b) return;
    const x = b.sx - a.sx, y = b.sy - a.sy, f = .14 * Math.sin(a.x * 90 + clock * .4);
    ctx.beginPath(); ctx.moveTo(a.sx, a.sy);
    ctx.bezierCurveTo(a.sx + x * .38 - y * f, a.sy + y * .38 + x * f, b.sx - x * .36 + y * f, b.sy - y * .36 - x * f, b.sx, b.sy);
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }
  function draw(now) {
    raf = 0;
    if (!box.isConnected) return;
    if (tween) {
      const { from, to, time, duration } = tween, u = clamp((now - time) / duration), q = ease(u);
      cam.z = from.z * Math.pow(to.z / from.z, q);
      const t = Math.abs(to.z - from.z) < .001 ? q : (1 / cam.z - 1 / from.z) / (1 / to.z - 1 / from.z);
      cam.x = from.x + (to.x - from.x) * t; cam.y = from.y + (to.y - from.y) * t;
      if (u === 1) tween = null; else request();
    }
    const z = cam.z, dt = Math.min(40, now - last);
    last = now; clock = motion ? now * .00022 : 0;
    if (!drag.size && !tween && Math.hypot(...velocity) > .14) {
      cam.x -= velocity[0] * dt / 16 / vw() / z; cam.y -= velocity[1] * dt / 16 / vh() / z;
      velocity = velocity.map(v => v * .91 ** (dt / 16));
      request();
    }
    clearTimeout(timer);
    if (motion && !sheet.open && !tween && !drag.size) timer = setTimeout(request, 42);

    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    const [hx, hy] = screen({ x: -.1, y: -.1, d: 1 });
    const soft = mode === 'ginga' ? .22 : 1; // 銀河空間では、集まりが見えるように背景を薄くする
    ctx.globalAlpha = clamp((5 - z) / 3.5) * soft; ctx.drawImage(haze, hx, hy, vw() * z * 1.2, vh() * z * 1.2); ctx.globalAlpha = 1;
    if (z < 9) for (const p of dust) {
      const [x, y] = screen(p);
      if (x < 0 || x > W || y < 0 || y > H) continue;
      const size = (.5 + p.r * 1.3) * Math.min(1.8, Math.sqrt(z));
      ctx.fillStyle = `rgba(${INK[p.g]},${(.17 + .48 * p.r) * clamp((9 - z) / 6) * (soft + 1) / 2})`;
      ctx.fillRect(x, y, size, size);
    }
    visible = [];
    for (const p of points()) {
      let [x, y] = screen(p);
      const u = p.born && p.parent ? clamp((now - p.born) / 660) : 1;
      if (u < 1) { x = p.parent.sx + (x - p.parent.sx) * ease(u); y = p.parent.sy + (y - p.parent.sy) * ease(u); request(); }
      const level = z * (mobile ? 1 : 1.4) * (p.real ? 1.3 : .8 + p.d * .22 + p.r * .19);
      p.sx = x; p.sy = y; p.opacity = u;
      p.mix = p.s.sample && !samples() ? 0 : ease(clamp((level - 1.95) / 2.2));
      p.text = p.mix && ease(clamp((level - 6) / 3));
      if (p === map.active) p.text = Math.max(p.text, p.mix * ease(clamp((z - 5) / 1.2)));
      p.size = Math.min(mobile ? 144 : 183, level * (mobile ? 10 : 12));
      if (x > -190 && x < W + 190 && y > -210 && y < H + 160) visible.push(p);
    }
    if (z < 4.5) for (const [a, b] of strands) thread(a, b, `rgba(${INK[a.g]},${clamp((4.5 - z) * .092) * soft})`, .65);
    if (inSpaces()) {
      for (const p of visible) { ctx.fillStyle = `rgba(${INK[p.g]},${mode === 'ginga' ? .2 : .38})`; ctx.beginPath(); ctx.arc(p.sx, p.sy, 1.3 + p.r * 2.2, 0, 7); ctx.fill(); }
      if (mode === 'ginga') drawStars(now); else drawSpaces(now);
    } else drawPoints();
    out.textContent = Math.round(z * 100) + '%';
  }

  // HOME と漂流空間
  function drawPoints() {
    const z = cam.z, at = id => map.real.find(p => p.s.id === id);
    for (const p of visible) if (p.parent) thread(p, p.parent, 'rgba(90,112,103,.47)', .88);
    for (const [mine, got] of data.pairs) thread(at(mine), at(got), 'rgba(153,105,57,.6)', 1.1); // 交換した2つを結ぶ糸
    map.trail.forEach((p, i) => { if (i) thread(map.trail[i - 1], p, 'rgba(153,105,57,.72)', 1.25); });
    if (z > 1.05 && z < 5.5) {
      ctx.save(); ctx.textAlign = 'center'; ctx.font = '15px ' + SERIF; ctx.globalAlpha = clamp((z - 1.05) * 2) * clamp((5.5 - z) / 2);
      ANCHORS.forEach(([x, y], g) => {
        if (mode === 'hyoryu' && zone === g) return;
        const [u, v] = screen({ x, y, d: 1 });
        ctx.lineWidth = 6; ctx.strokeStyle = '#ffffffdc'; ctx.strokeText(MOODS[g], u, v);
        ctx.fillStyle = '#465650'; ctx.fillText(MOODS[g], u, v);
      });
      ctx.restore();
    }
    const front = p => p === map.active ? 9 : p.real ? 5 : p.d, labels = [];
    visible.sort((a, b) => front(a) - front(b));
    for (const p of visible) {
      const x = p.sx, y = p.sy, t = p.mix, color = INK[p.g], active = p === map.active;
      const r = (.98 + p.r * 1.94 + p.d * 1.03) * (mobile ? .8 : 1) * Math.sqrt(Math.min(z, 3)) * (p.real ? 1.3 : 1);
      if (t < 1) {
        ctx.globalAlpha = p.opacity * (1 - t);
        ctx.fillStyle = `rgba(${color},${p.real ? 1 : .44 + p.d * .2})`;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
        if (p.real || active) { ctx.strokeStyle = p.s.got ? '#4f7a8f' : '#8d5e2b'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r * 1.95, 0, 7); ctx.stroke(); }
      }
      if (t > 0) {
        const size = p.size * (.48 + t * .52);
        ctx.save();
        ctx.globalAlpha = p.opacity * t * (p.s.sample && !active && map.real.length ? .5 : 1);
        ctx.beginPath(); ctx.roundRect(x - size / 2, y - size / 2, size, size, size * .5 * (1 - t)); ctx.clip();
        drawPhoto(ctx, p.s, x, y, size, request);
        ctx.restore();
        ctx.globalAlpha = p.opacity * t;
        if (active || p.real) { ctx.strokeStyle = `rgba(${color},.86)`; ctx.lineWidth = 1; ctx.strokeRect(x - size / 2 - 5, y - size / 2 - 5, size + 10, size + 10); }
        if (p.text > 0) labels.unshift(p);
      }
      ctx.globalAlpha = 1;
    }
    drawLabels(labels);

    const a = map.active, near = !!a && a.sx > 0 && a.sx < W && a.sy > 0 && a.sy < H && z > 2.3;
    place.textContent = near ? `${MOODS[a.g]}　 /　 ${who(a.s)}` : '感性の銀河';
    place.hidden = mode === 'hyoryu' && !near;
    picker.hidden = mode !== 'hyoryu' || near;
    read.hidden = path.hidden = !near;
    manage.hidden = mode !== 'hyoryu' || near;
    hint.textContent = near ? '' : z < 1.5 ? (data.unmet ? `まだ出会っていない「好き」が ${data.unmet} つ、漂っています` : '点をタップして近づく　·　ドラッグで移動')
      : !samples() ? '写真をタップして感性を広げる' : map.real.length ? 'うすい写真は見本です　·　タップして広げる' : '写真は見本です　·　タップして感性を広げる';
  }
  // 写真に添える言葉。重なるものは出さない。
  function drawLabels(labels) {
    const taken = [], w = mobile ? 168 : 194;
    for (const p of labels) {
      const y = p.sy + p.size / 2 + 12, x = clamp(p.sx, w / 2 + 4, W - w / 2 - 4);
      if (p.sx < 18 || p.sx > W - 18 || y < 0 || y > H - 48) continue;
      const covers = q => q !== p && Math.abs(q.sx - x) < w / 2 + q.size * q.mix / 2 + 5 && Math.abs(q.sy - y - 32) < q.size * q.mix / 2 + 42;
      if (p !== current() && (y > H - (mobile ? 155 : 115) || visible.some(covers))) continue;
      if (taken.some(([a, b]) => Math.abs(a - x) < w && Math.abs(b - y) < 82)) continue;
      taken.push([x, y]);
      ctx.save();
      ctx.globalAlpha = p.text; ctx.fillStyle = '#ffffffed'; ctx.fillRect(x - w / 2, y - 5, w, 76);
      ctx.fillStyle = '#363f39'; ctx.textAlign = 'center'; ctx.font = '13px ' + SERIF;
      const lines = [''];
      for (const ch of p.s.why.replace(/\s+/g, ' ')) {
        if (!'、。」』！？'.includes(ch) && ctx.measureText(lines.at(-1) + ch).width > w - 18) lines.push('');
        lines[lines.length - 1] += ch;
      }
      lines.slice(0, 3).forEach((text, j) => ctx.fillText(text + (j === 2 && lines.length > 3 ? '…' : ''), x, y + 12 + 18 * j));
      ctx.font = '12px ' + SERIF; ctx.fillStyle = '#65756e'; ctx.fillText('—  ' + who(p.s), x, y + 14 + Math.min(3, lines.length) * 18);
      ctx.restore();
    }
  }
  // ---- 銀河空間：ひとりの「好き」が、その人の中心になる「好き」のまわりに集まる。その集まりがいくつも浮かんで、銀河になる ----
  // 置き場所は、縦と横で同じ長さの単位（unit）で決める。まんなか（0, 0）が自分。
  const unit = () => Math.min(vw(), vh());
  const onMap = (x, y) => ({ x: .5 + x * unit() / vw(), y: .5 + y * unit() / vh(), d: 1 });
  const share = (a, b) => moodsOf(a.s).find(g => moodsOf(b.s).includes(g));
  function arrange() {
    const wide = Math.sqrt(clamp(vw() / vh(), .62, 1.9)), key = star?.key, here = groups[seat]?.name;
    groups = []; nodes = [];
    data.groups.forEach((g, i) => {
      // まんなかは、その人のほかの「好き」といちばん多くつながるもの。
      // まわりは、感性の近いものが隣に並ぶように、領域の順に輪の上へ置く。7つ目からは外側の輪へ
      const ties = s => g.items.filter(o => related(s, o)).length;
      const core = g.items.reduce((a, b) => a && ties(a) >= ties(b) ? a : b, null);
      const items = g.items.filter(s => s !== core).sort((a, b) => moodsOf(a)[0] - moodsOf(b)[0]), seats = [];
      let rings = 0;
      while (seats.length < items.length) {
        const n = Math.min(++rings * 6, items.length - seats.length), r = .06 + rings * .13;
        for (let j = 0; j < n; j++) { const a = i * .9 - Math.PI / 2 + j / n * Math.PI * 2; seats.push([Math.cos(a) * r, Math.sin(a) * r]); }
      }
      const r = g.unknown ? .13 : rings ? .18 + rings * .13 : .2;
      let x = 0, y = 0;
      for (let n = 0; n < 3000; n++) {
        x = Math.cos(n * 2.39996) * .05 * Math.sqrt(n) * wide; y = Math.sin(n * 2.39996) * .05 * Math.sqrt(n) / wide;
        if (groups.every(o => Math.hypot(o.x - x, o.y - y) > o.r + r)) break;
      }
      const own = items.map((s, j) => ({ key: i + g.name + s.id, s, g: moodsOf(s)[0], group: groups.length, x: x + seats[j][0], y: y + seats[j][1], mix: 1, text: 1 }));
      if (core) own.unshift({ key: i + g.name + core.id, s: core, g: moodsOf(core)[0], group: groups.length, x, y, mix: 1, text: 1, core: true });
      const count = MOODS.map((_, m) => own.filter(n => n.g === m).length);
      groups.push({ ...g, x, y, r, nodes: own, main: count.indexOf(Math.max(...count)) });
      nodes.push(...own);
    });
    star = nodes.find(n => n.key === key) || null;
    seat = groups.findIndex(g => g.name === here);
  }
  function flyTo(x, y, z, time) { const p = onMap(x, y); fly(p.x, p.y, clamp(z, .28, 6), time); }
  function wholeGalaxy(first) {
    const l = Math.min(...groups.map(g => g.x - g.r)), r = Math.max(...groups.map(g => g.x + g.r));
    const t = Math.min(...groups.map(g => g.y - g.r)), b = Math.max(...groups.map(g => g.y + g.r));
    const z = Math.min(vw() / (r - l), (vh() - 80) / (b - t)) / unit(); // 下のボタンの分をあける
    star = null; seat = -1;
    if (first && mobile && z < .7) flyTo(0, 0, .7, 1060); else flyTo((l + r) / 2, (t + b) / 2 + 26 / z / unit(), z, 1060);
  }
  function landGroup(step) {
    const list = groups.map((g, i) => i).filter(i => !groups[i].unknown), at = list.indexOf(seat);
    seat = list[at < 0 ? (step > 0 ? 0 : list.length - 1) : (at + step + list.length) % list.length]; star = null;
    const g = groups[seat];
    flyTo(g.x, g.y, .82 * Math.min(W, vh()) / (g.r * 2 * unit()), 1060);
  }
  function visitStar(n) {
    if (n === star) { on.open(n.s); return; }
    star = n; seat = n.group; seen.add(n.key);
    flyTo(n.x, n.y, Math.max(cam.z, mobile ? .95 : .8));
  }
  function nextStar() {
    if (!star) return;
    const score = n => seen.has(n.key) * 9 + (n.group === star.group) * 2 + Math.hypot(n.x - star.x, n.y - star.y);
    const to = nodes.filter(n => n !== star && share(star, n) !== undefined).sort((a, b) => score(a) - score(b))[0];
    if (to) visitStar(to);
  }
  function drawStars(now) {
    const size = .105 * unit() * cam.z, fade = motion ? clamp((now - arrival) / 560) : 1, lit = n => !star || n === star || share(star, n) !== undefined;
    if (fade < 1) request();
    for (const n of nodes) { [n.sx, n.sy] = screen(onMap(n.x, n.y)); n.size = Math.min(size, 240) * (n.core ? 1.45 : 1) * (n === star ? 1.15 : 1); }
    ctx.save(); ctx.textAlign = 'center';
    groups.forEach((g, i) => {
      const [x, y] = screen(onMap(g.x, g.y)), r = g.r * unit() * cam.z;
      if (x < -r || x > W + r || y < -r || y > H + r) return;
      ctx.globalAlpha = fade * (star && !g.nodes.some(lit) ? .35 : 1);
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r), color = INK[g.unknown ? i % 9 : g.main];
      glow.addColorStop(0, `rgba(${color},${g.unknown ? .14 : .3})`); glow.addColorStop(.55, `rgba(${color},${g.unknown ? .07 : .15})`); glow.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      if (g.unknown) { // まだ出会っていない人。人数だけがわかり、中身は見えない
        for (let j = 0; j < 6; j++) { ctx.fillStyle = `rgba(${color},.5)`; ctx.beginPath(); ctx.arc(x + Math.cos(j * 2.4 + i) * r * (.25 + j * .08), y + Math.sin(j * 2.4 + i) * r * (.25 + j * .08), 1.6, 0, 7); ctx.fill(); }
        if (r > 60) { ctx.font = '11px ' + SERIF; ctx.fillStyle = '#73786f'; ctx.fillText('まだ出会っていない人', x, y + r * .95); }
        return;
      }
      for (const n of g.nodes) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(n.sx, n.sy); ctx.strokeStyle = 'rgba(120,124,116,.28)'; ctx.lineWidth = .7; ctx.stroke(); }
      // 同じ領域の「好き」どうしを結ぶ
      MOODS.forEach((_, m) => {
        const same = g.nodes.filter(n => moodsOf(n.s).includes(m));
        same.forEach((n, j) => { if (j) thread(same[j - 1], n, `rgba(${INK[m]},.75)`, 1.3); });
      });
    });
    ctx.globalAlpha = fade;
    for (const [mine, got] of data.pairs) thread(nodes.find(n => n.s.id === mine), nodes.find(n => n.s.id === got), 'rgba(153,105,57,.7)', 1.2); // 交換した2つ
    if (star) for (const n of nodes) { const m = n === star ? undefined : share(star, n); if (m !== undefined) thread(star, n, `rgba(${INK[m]},.9)`, 1.4); }
    visible = nodes.filter(n => n.sx > -190 && n.sx < W + 190 && n.sy > -210 && n.sy < H + 160).sort((a, b) => (a === star) - (b === star));
    for (const n of visible) {
      const s = n.size;
      ctx.globalAlpha = fade;
      ctx.fillStyle = '#fff'; ctx.fillRect(n.sx - s / 2 - 2, n.sy - s / 2 - 2, s + 4, s + 4);
      ctx.globalAlpha = fade * (lit(n) ? 1 : .22);
      drawPhoto(ctx, n.s, n.sx, n.sy, s, request);
      if (star && lit(n)) { ctx.strokeStyle = `rgb(${INK[n === star ? n.g : share(star, n)]})`; ctx.lineWidth = n === star ? 2 : 1.2; ctx.strokeRect(n.sx - s / 2 - 3, n.sy - s / 2 - 3, s + 6, s + 6); }
    }
    for (const g of groups) { // 名前は集まりの下に小さく添える。まわりには感性の名前
      if (g.unknown) continue;
      const [x, y] = screen(onMap(g.x, g.y)), k = unit() * cam.z, room = g.r * 1.5 * k;
      if (room < 60 || x < -200 || x > W + 200 || y < -200 || y > H + 200) continue;
      ctx.globalAlpha = fade * (star && !g.nodes.some(lit) ? .35 : 1);
      const font = clamp(room / 13, 10, 15), low = y + (g.nodes.length ? (g.r - .02) * k + font * 1.8 : 0);
      ctx.font = font + 'px ' + SERIF; ctx.lineWidth = 5; ctx.strokeStyle = '#ffffffd8'; ctx.fillStyle = '#4d544c';
      const title = g.sample ? '見本　' + g.name : g.name;
      ctx.strokeText(title, x, low, room); ctx.fillText(title, x, low, room);
      if (g.note) { ctx.font = '11px ' + SERIF; ctx.strokeText(g.note, x, low + font * 1.5, room * 1.3); ctx.fillText(g.note, x, low + font * 1.5, room * 1.3); }
      if (size < 44 || star) continue;
      ctx.font = '12px ' + SERIF;
      MOODS.forEach((name, m) => {
        const n = g.nodes.find(n => n.g === m);
        if (!n) return;
        ctx.strokeText(name, n.sx, n.sy + n.size / 2 + 17); ctx.fillStyle = `rgb(${INK[m]})`; ctx.fillText(name, n.sx, n.sy + n.size / 2 + 17);
      });
    }
    ctx.restore();
    if (star) drawLabels([star]);
    const g = groups[seat];
    place.textContent = star ? `${MOODS[star.g]}　 /　 ${who(star.s)}` : g ? `銀河空間　 /　 ${g.sample ? '見本　' : ''}${g.name}` : '銀河空間';
    read.hidden = path.hidden = !star; manage.hidden = dock.hidden = !!star;
    hint.textContent = mobile || star ? '' : '写真をタップすると、響き合う「好き」がつながります';
  }

  // ---- 滞在空間 ----
  function drawSpaces(now) {
    const list = data.spaces, fade = motion ? clamp((now - arrival) / 560) : 1;
    if (fade < 1) request();
    targets = [];
    ctx.save(); ctx.textAlign = 'center';
    const v = list[spot];
    if (v) {
      const i = spot, [x, y] = screen({ ...spaceSpot(i), d: 1 });
      const size = Math.min(W * .49, H * .32, 275) * clamp(cam.z / 5.6, .14, 1.48);
      const parts = v.items.slice(0, 6).map((s, j) => {
        const [dx, dy, k] = ROOM[j];
        return { s, i, x: x + size * dx, y: y + size * dy + (motion ? Math.sin(clock + j * 3) * 2 : 0), w: size * k };
      });
      ctx.globalAlpha = fade;
      for (const b of parts.slice(1)) {
        ctx.beginPath(); ctx.moveTo(parts[0].x, parts[0].y); ctx.quadraticCurveTo(b.x, y, b.x, b.y);
        ctx.strokeStyle = '#a4a99f'; ctx.lineWidth = .75; ctx.stroke();
      }
      for (const b of parts) {
        ctx.fillStyle = 'white'; ctx.fillRect(b.x - b.w / 2 - 3, b.y - b.w / 2 - 3, b.w + 6, b.w + 6);
        drawPhoto(ctx, b.s, b.x, b.y, b.w, request);
        targets.push(b);
      }
      if (size > 60) {
        const ty = y + size * .55 + 22, max = Math.min(W - 24, size * 1.9);
        ctx.font = (mobile ? 16 : 20) + 'px ' + SERIF;
        const tw = Math.min(max, ctx.measureText(v.title).width);
        ctx.fillStyle = '#fffffff0'; ctx.fillRect(x - tw / 2 - 8, ty - 19, tw + 16, 28);
        ctx.fillStyle = '#343b34'; ctx.fillText(v.title, x, ty, max);
      }
    }
    ctx.restore();
    place.textContent = `滞在空間　 /　 ${!v ? '' : v.sample ? '見本' : v.own ? 'あなたの空間' : v.by + 'の空間'}`;
    hint.textContent = '';
  }
  function land(i) {
    const n = data.spaces.length;
    if (!n) return;
    spot = (i + n) % n; map.active = null;
    const p = spaceSpot(spot);
    fly(p.x, p.y, 5.6, 1060);
  }

  // 1回目のタップで近づき、もう一度タップすると、重なる感性を3つ広げる
  function visit(p, deep = false) {
    map.active = p;
    if (map.trail.at(-1) !== p) map.trail.push(p);
    if (map.trail.length > 40) map.trail.shift();
    if (!deep && p.mix < .55) { focus(p, mobile ? 4.6 : 3.65); return; }
    const seen = new Set(map.trail.map(q => q.s.id)), recent = new Set(map.more.slice(-9).map(q => q.s.id)), all = points();
    const pool = [...map.real, ...(samples() ? map.base.filter(q => q.first) : [])].map(q => q.s).filter(s => related(p.s, s))
      .sort((a, b) => seen.has(a.id) - seen.has(b.id) || recent.has(a.id) - recent.has(b.id));
    pool.slice(0, 3).forEach((s, j) => {
      let x, y;
      for (let n = 0; n < 200; n++) {
        const angle = all.length * 2.4 + j * 2.094 + n * 2.39996, r = .061 + n * .00043;
        x = p.x + Math.cos(angle) * r; y = p.y + Math.sin(angle) * r;
        if (all.every(q => Math.hypot(q.x - x, q.y - y) > .04)) break;
      }
      const q = { x, y, s, g: moodsOf(s).find(g => moodsOf(p.s).includes(g)), d: p.d, r: .5, parent: p, born: motion ? performance.now() + j * 90 : 0 };
      map.more.push(q); all.push(q);
    });
    if (map.more.length > 90) { // 広がりすぎたら、古いものから片づける
      const gone = new Set(map.more.splice(0, 30));
      for (const q of map.more) if (gone.has(q.parent)) q.parent = null;
      map.trail = map.trail.filter(q => !gone.has(q));
    }
    focus(p, mobile ? 7.2 : 6.6);
  }
  function next() {
    const a = map.active;
    if (!a) return;
    const seen = new Set(map.trail.map(p => p.s.id)), score = p => seen.has(p.s.id) * 4 + Math.abs(gap(p, a) - .12) - (p.real ? .3 : 0);
    const to = points().filter(p => related(a.s, p.s) && (!p.s.sample || samples())).sort((p, q) => score(p) - score(q))[0];
    if (to) visit(to, true);
  }

  // さわる、つまむ、回す
  function hit(x, y) {
    let best = null, d = Infinity;
    for (const p of visible) {
      const n = Math.hypot(p.sx - x, p.sy - y);
      if (n < d && n < Math.max(18, p.size * p.mix * .67)) { best = p; d = n; }
    }
    return best;
  }
  const targetAt = (x, y) => targets.slice().reverse().find(t => Math.abs(x - t.x) < t.w / 2 + 4 && Math.abs(y - t.y) < t.w / 2 + 4);
  function openSpot() {
    const v = data.spaces[spot];
    if (v) on.room(v);
  }
  const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  const center = () => { const [a, b = a] = drag.values(); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1]) || 1]; };
  let moved = false, origin = [0, 0], dragTime = 0;
  c.onpointerdown = e => {
    if (e.button) return;
    velocity = [0, 0]; tween = null; c.setPointerCapture(e.pointerId);
    moved = !!drag.size; origin = pos(e); drag.set(e.pointerId, origin);
  };
  c.onpointermove = e => {
    const p = pos(e);
    if (!drag.has(e.pointerId)) { c.style.cursor = (mode === 'taizai' ? targetAt(...p) : hit(...p)) ? 'pointer' : 'grab'; return; }
    if (!moved && Math.hypot(p[0] - origin[0], p[1] - origin[1]) < 5) return;
    dragTime = performance.now(); moved = true; c.style.cursor = 'grabbing';
    const a = center(); drag.set(e.pointerId, p);
    const b = center();
    velocity = motion && drag.size === 1 ? [b[0] - a[0], b[1] - a[1]].map(v => clamp(v, -24, 24)) : [0, 0];
    scale(b[2] / a[2], a[0], a[1], b[0] - a[0], b[1] - a[1]);
  };
  c.onpointercancel = e => drag.delete(e.pointerId);
  c.onpointerup = e => {
    if (!drag.delete(e.pointerId)) return;
    if (performance.now() - dragTime > 100) velocity = [0, 0];
    c.style.cursor = 'grab'; request();
    if (moved) return;
    if (mode === 'taizai') {
      if (targetAt(...pos(e))) { if (cam.z < 4) land(spot); else openSpot(); }
      return;
    }
    const p = hit(...pos(e));
    if (mode === 'ginga') { if (p) visitStar(p); else star = null; } // 何もない所をさわると、つながりを消す
    else if (p) visit(p);
  };
  c.addEventListener('wheel', e => { e.preventDefault(); scale(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .002)), ...pos(e)); }, { passive: false });
  c.onkeydown = e => {
    const k = e.key, far = p => Math.hypot(p.sx - W / 2, p.sy - mid());
    if (k === 'Enter') { if (mode === 'taizai') openSpot(); else if (mode === 'ginga' && star) on.open(star.s); else if (visible.length) (mode === 'ginga' ? visitStar : visit)(visible.reduce((a, b) => far(a) < far(b) ? a : b)); }
    else if (k === 'Home') overview();
    else if ('+=-'.includes(k)) scale(k === '-' ? .65 : 1.55);
    else if (k.startsWith('Arrow')) scale(1, W / 2, mid(), (k === 'ArrowLeft') * 60 - (k === 'ArrowRight') * 60, (k === 'ArrowUp') * 60 - (k === 'ArrowDown') * 60);
    else return;
    e.preventDefault();
  };
  function resize() {
    W = box.clientWidth; H = box.clientHeight;
    if (!W) return;
    mobile = W < 720;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (mode === 'ginga') arrange();
    c.width = W * ratio; c.height = H * ratio; ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    request();
  }
  new ResizeObserver(resize).observe(box);

  return {
    box, request,
    // ページを移る。同じページで中身だけ変わったときは、見ている場所を動かさない。
    go(to, d, again) {
      const changed = to !== mode || again, here = data.spaces[spot]?.id;
      mode = to; data = d; targets = [];
      placeReal(d.items); resize();
      spot = Math.max(0, d.spaces.findIndex(v => v.id === here));
      dock.hidden = !inSpaces(); manage.hidden = to === 'home';
      if (inSpaces()) { read.hidden = path.hidden = picker.hidden = true; place.hidden = false; }
      if (to === 'hyoryu') { manage.textContent = '交換の地図 ↗'; manage.onclick = () => on.exchange(); }
      if (to === 'ginga') {
        manage.textContent = '＋ 空間をつくる'; manage.onclick = () => on.make();
        dock.replaceChildren(btn('←', () => landGroup(-1), '前の人の「好き」へ'), btn('空間案を見る', () => on.spaces()), btn('→', () => landGroup(1), '次の人の「好き」へ'));
      }
      if (to === 'taizai') {
        manage.textContent = '選ばれた空間案 ↗'; manage.onclick = () => data.spaces[spot] && on.space(data.spaces[spot]);
        dock.replaceChildren(btn('客室を見る', openSpot), btn('宿泊抽選　→', () => on.lottery()));
      }
      if (!changed) { if (to === 'taizai' && spot !== d.chosen) land(d.chosen); request(); return; }
      arrival = performance.now();
      if (to === 'taizai') land(d.chosen);
      else if (to === 'ginga') wholeGalaxy(true);
      else if (to === 'home') { zone = -1; overview(); }
      else {
        zone = favorite(); map.active = null; picker.textContent = MOODS[zone] + '　⌄';
        const [x, y] = ANCHORS[zone], weight = p => Math.hypot(p.x - x, p.y - y) - (p.real ? .095 : 0);
        focus(points().filter(p => p.g === zone).sort((a, b) => weight(a) - weight(b))[0], mobile ? 4.25 : 3.35);
      }
    }
  };
}
