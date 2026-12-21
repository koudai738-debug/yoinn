'use strict';
// 白抜き：プロダクトだけを残した写真をつくる、見分ける、描く。
// 保存するのは、背景を真っ白にした JPEG。種類（椅子、机など）は、JPEG の「コメント」の場所に書いておく。
// 写真と一緒に相手へ届くので、保存先（Supabase）の形を変えなくてすむ。
const KINDS = { chair: '椅子', desk: '机', light: '照明', plant: '植栽', goods: '小物' };

// sheet：見本から置いたときの番号。細かい元の写真を使えるように、種類と一緒に書いておく
function stamp(url, type, sheet) {
  const head = 'data:image/jpeg;base64,', bin = atob(url.slice(head.length)), text = 'yoinn:' + type + (sheet ? '.' + sheet : '');
  return head + btoa(bin.slice(0, 2) + '\xff\xfe\x00' + String.fromCharCode(text.length + 2) + text + bin.slice(2));
}
// 'chair' など。白抜きでない写真は 'photo'
function typeOf(s) {
  if (s.type === undefined) {
    let m = null;
    try { m = /yoinn:([a-z]+)/.exec(atob((s.photo || '').split(',')[1]?.slice(0, 64) || '')); } catch { /* 読めない写真は、ふつうの写真として扱う */ }
    s.type = m && KINDS[m[1]] ? m[1] : 'photo';
  }
  return s.type;
}
const isCut = s => typeOf(s) !== 'photo';

// 白を透明にして、まわりの余白を落とした絵。もやの上でも、白い四角が出ない
const cuts = new Map();
const keyOf = s => s.sheet === undefined ? s.id : 'sheet' + s.sheet, cutReady = s => !!cuts.get(keyOf(s))?.solid;
function sourceOf(s) { // 見本から置いたものなら、その番号
  if (s.sheet !== undefined) return s.sheet;
  if (s.from_ === undefined) { let m = null; try { m = /yoinn:[a-z]+\.(\d+)/.exec(atob((s.photo || '').split(',')[1]?.slice(0, 64) || '')); } catch { /* 読めない写真 */ } s.from_ = m && PRODUCTS.some(p => p.sheet === +m[1]) ? +m[1] : null; }
  return s.from_;
}
function cutOf(s, done) {
  const key = keyOf(s);
  if (cuts.has(key)) return cuts.get(key);
  let img = imageOf(s, done), sheet = sourceOf(s);
  if (!img || !img.complete || !img.naturalWidth) return null; // 読み込みの途中では切り抜かない
  if (sheet === null && [360, 560].includes(img.naturalWidth)) sheet = PRODUCTS.find(p => p.name === s.name && p.type === typeOf(s))?.sheet ?? null; // 番号を書く前に、見本から置いたもの
  if (sheet >= 34) { // もともと背景が透明な写真は、そのまま使う
    img = imageOf({ sheet }, done); if (!img.complete || !img.naturalWidth) return null;
    const n = img.naturalWidth, c = el('canvas', { width: n, height: n }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const p = g.getImageData(0, 0, n, n).data; let l = n, t = n, r = 0, b = 0;
    for (let y = 0, i = 3; y < n; y++) for (let x = 0; x < n; x++, i += 4) if (p[i] > 24) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
    const w = r - l + 1, h = b - t + 1, k = el('canvas', { width: w, height: h }); k.getContext('2d').drawImage(c, -l, -t);
    const out = { c: k, w, h, solid: k }; cuts.set(key, out); return out;
  }
  const { count, col, row } = s.photo ? { count: 1, col: 0, row: 0 } : sheetOf(s.sheet), side = img.naturalWidth / count, n = Math.min(1000, Math.round(side));
  const c = el('canvas', { width: n, height: n }), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, col * side, row * side, side, side, 0, 0, n, n);
  const d = g.getImageData(0, 0, n, n), p = d.data;
  let l = n, t = n, r = 0, b = 0;
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) {
    let a = 1 - Math.min(p[i], p[i + 1], p[i + 2]) / 255;
    if (a < .022) { p[i + 3] = 0; continue; } // JPEG の細かなにごりは捨てる
    for (let j = 0; j < 3; j++) p[i + j] = (p[i + j] - 255 * (1 - a)) / a;
    p[i + 3] = a * 255;
    if (a > .07) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
  }
  if (r <= l || b <= t) { l = t = 0; r = b = n - 1; }
  g.putImageData(d, 0, 0);
  const w = r - l + 1, h = b - t + 1, cut = el('canvas', { width: w, height: h });
  cut.getContext('2d').drawImage(c, l, t, w, h, 0, 0, w, h);
  const out = { c: cut, w, h };
  cuts.set(key, out);
  return out;
}
// 輪郭の中が透けない絵。灰色の空の上や、ほかの物の手前に置いても、向こうが見えない
function solidOf(cut) {
  if (cut.solid) return cut.solid;
  const { w, h } = cut, N = w * h, c = el('canvas', { width: w, height: h }), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(cut.c, 0, 0);
  const d = g.getImageData(0, 0, w, h), p = d.data, ink = new Float32Array(N), kind = new Uint8Array(N), queue = new Int32Array(N); // kind：1 は背景、2 は中身
  for (let i = 0; i < N; i++) ink[i] = 1 - Math.min(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]) / 255;
  const spread = (seeds, into, ok) => { let a = 0, b = 0; for (const i of seeds) if (!kind[i] && ok(i)) { kind[i] = into; queue[b++] = i; } while (a < b) { const i = queue[a++], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && !kind[j] && ok(j)) { kind[j] = into; queue[b++] = j; } } return b; };
  const rim = []; for (let x = 0; x < w; x++) rim.push(x, N - 1 - x); for (let y = 0; y < h; y++) rim.push(y * w, y * w + w - 1);
  spread(rim, 1, i => ink[i] < .05);
  for (let i = 0; i < N; i++) if (!kind[i] && ink[i] < .03) { const n = spread([i], 1, j => ink[j] < .03); if (n < N * .0012) for (let q = 0; q < n; q++) kind[queue[q]] = 2; } // 椅子の脚のあいだは抜く。小さなつやは残す
  for (let i = 0; i < N; i++) if (!kind[i]) { const n = spread([i], 2, () => true); if (n < N * .002) for (let q = 0; q < n; q++) kind[queue[q]] = 1; } // 離れた小さな点は、写真のにごり
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (kind[i] === 1) { p[i * 4 + 3] = 0; continue; }
    let edge = false, most = ink[i];
    for (let Y = Math.max(0, y - 2); Y <= Math.min(h - 1, y + 2); Y++) for (let X = Math.max(0, x - 2); X <= Math.min(w - 1, x + 2); X++) { const j = Y * w + X; if (kind[j] === 1) edge = true; else if (ink[j] > most) most = ink[j]; }
    if (!edge) continue;
    const a = Math.max(.02, Math.min(1, ink[i] / most * 1.04)); for (let j = 0; j < 3; j++) p[i * 4 + j] = Math.max(0, (p[i * 4 + j] - 255 * (1 - a)) / a); p[i * 4 + 3] = a * 255; // ふちに白が残らないように
  }
  g.putImageData(d, 0, 0);
  return cut.solid = c;
}
// size の枠の中に、足もとをそろえて描く。細長いものも丸いものも、同じくらいの大きさに見えるようにする
function cutBox(cut, s, size) {
  const k = Math.min(size * .76 / Math.sqrt(cut.w * cut.h), size / Math.max(cut.w, cut.h)) * (typeOf(s) === 'goods' ? .86 : 1);
  return [cut.w * k, cut.h * k];
}
function drawCut(ctx, s, x, y, size, done) {
  const cut = cutOf(s, done);
  if (!cut) return;
  const [w, h] = cutBox(cut, s, size);
  ctx.drawImage(solidOf(cut), x - w / 2, y + size / 2 - h, w, h);
}
// 画面に置く <img>
function cutImage(s) {
  const img = el('img', { alt: '' }), show = () => { const cut = cutOf(s, show); if (cut) img.src = cut.url ||= solidOf(cut).toDataURL('image/webp', .92); };
  show();
  return img;
}

// ---- 選んだ写真の背景を消す ----
// まわりの色とつながっている所を背景とみなす。無地の背景ならきれいに抜ける。残りは指でなぞって直す
async function createCutter(file) {
  const bmp = await createImageBitmap(file), r = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  const W = Math.max(1, Math.round(bmp.width * r)), H = Math.max(1, Math.round(bmp.height * r)), N = W * H;
  const src = el('canvas', { width: W, height: H }), g = src.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, W, H);
  const p = g.getImageData(0, 0, W, H).data;
  let clear = 0;
  for (let i = 3; i < p.length; i += 4) if (p[i] < 128) clear++;
  const ready = clear > N * .03; // すでに背景が透明な写真
  const auto = new Uint8Array(N), hand = new Uint8Array(N); // auto：1 は背景 / hand：1 は消した所、2 は戻した所

  // 画面のふちの色を、3つにまとめる
  const rim = [];
  for (let x = 0; x < W; x += 3) rim.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y += 3) rim.push(y * W, y * W + W - 1);
  // 明るさ・赤み・黄みに分ける。影は明るさだけが変わるので、色みの違いを重く見る
  const tone = new Float32Array(N * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { // まわりと平均して、ざらつきをならす
    let R = 0, G = 0, B = 0, n = 0;
    for (let Y = Math.max(0, y - 1); Y <= Math.min(H - 1, y + 1); Y++) for (let X = Math.max(0, x - 1); X <= Math.min(W - 1, x + 1); X++) { const j = (Y * W + X) * 4; R += p[j]; G += p[j + 1]; B += p[j + 2]; n++; }
    const i = (y * W + x) * 3; R /= n; G /= n; B /= n;
    tone[i] = (R + G + B) / 3 * .6; tone[i + 1] = (R - G) * 2; tone[i + 2] = (G - B) * 1.4;
  }
  const at = i => [tone[i * 3], tone[i * 3 + 1], tone[i * 3 + 2]], gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let tones = [at(rim[0]), at(rim[rim.length >> 1]), at(rim.at(-1))];
  for (let k = 0; k < 8; k++) {
    const sum = tones.map(() => [0, 0, 0, 0]);
    for (const i of rim) { const c = at(i), m = tones.map(t => gap(c, t)), j = m.indexOf(Math.min(...m)); for (let q = 0; q < 3; q++) sum[j][q] += c[q]; sum[j][3]++; }
    tones = tones.map((t, j) => sum[j][3] ? sum[j].slice(0, 3).map(v => v / sum[j][3]) : t);
    if (k === 7) tones = tones.filter((_, j) => sum[j][3] > rim.length * .06);
  }
  function find(power) { // power：0〜100
    auto.fill(0);
    if (ready) { for (let i = 0; i < N; i++) auto[i] = p[i * 4 + 3] < 128 ? 1 : 0; return; }
    const far = 6 + power * .9, step = 2 + power * .16, near = new Float32Array(N), queue = new Int32Array(N);
    for (let i = 0; i < N; i++) { const c = at(i); let m = 1e9; for (const t of tones) m = Math.min(m, gap(c, t)); near[i] = m; }
    let a = 0, b = 0;
    const add = i => { if (!auto[i]) { auto[i] = 1; queue[b++] = i; } };
    for (let x = 0; x < W; x++) for (const i of [x, (H - 1) * W + x]) if (near[i] < far) add(i);
    for (let y = 0; y < H; y++) for (const i of [y * W, y * W + W - 1]) if (near[i] < far) add(i);
    while (a < b) {
      const i = queue[a++], x = i % W, c = at(i);
      for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j < 0 || j >= N || auto[j]) continue;
        if (near[j] < far * .55 || near[j] < far * 1.4 && gap(c, at(j)) < step && gap(c, at(clamp(j * 3 - i * 2, 0, N - 1))) < step * 1.5) add(j); // ゆるやかな影は、背景として続ける
      }
    }
    for (let i = 0; i < N; i++) if (!auto[i] && near[i] < far * .3) auto[i] = 1; // 椅子の脚のあいだなど、囲まれた背景
  }
  // 0〜1。ふちは少しぼかす
  function mask() {
    const on = new Float32Array(N), out = new Float32Array(N);
    for (let i = 0; i < N; i++) on[i] = hand[i] === 1 ? 0 : hand[i] === 2 ? 1 : 1 - auto[i];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && X < W && Y >= 0 && Y < H) { v += on[Y * W + X]; n++; } }
      v /= n; out[y * W + x] = v < .34 ? 0 : Math.min(1, (v - .34) / .56); // 1点だけの残りかすは消し、ふちは少し内側へ
    }
    return out;
  }
  const view = el('canvas', { width: W, height: H, className: 'cutter' }), v = view.getContext('2d');
  let tool = 'erase', last = null, m;
  function show() {
    m = mask();
    const d = v.createImageData(W, H), ghost = tool === 'keep' ? .22 : 0; // 「戻す」のときは、消した所をうすく見せる
    for (let i = 0; i < N; i++) { const a = m[i] + (1 - m[i]) * ghost; for (let j = 0; j < 3; j++) d.data[i * 4 + j] = p[i * 4 + j] * a + 255 * (1 - a); d.data[i * 4 + 3] = 255; }
    v.putImageData(d, 0, 0);
  }
  let wait = 0;
  const soon = () => { wait ||= requestAnimationFrame(() => { wait = 0; show(); }); };
  function brush(x, y) {
    const R = Math.max(W, H) * .026, from = last || [x, y], n = Math.max(1, Math.ceil(Math.hypot(x - from[0], y - from[1]) / R * 2));
    for (let k = 0; k <= n; k++) {
      const X = from[0] + (x - from[0]) * k / n, Y = from[1] + (y - from[1]) * k / n;
      for (let j = Math.max(0, Math.floor(Y - R)); j <= Math.min(H - 1, Y + R); j++) for (let i = Math.max(0, Math.floor(X - R)); i <= Math.min(W - 1, X + R); i++) if (Math.hypot(i - X, j - Y) < R) hand[j * W + i] = tool === 'erase' ? 1 : 2;
    }
    last = [x, y]; soon();
  }
  const spot = e => { const b = view.getBoundingClientRect(); return [(e.clientX - b.left) * W / b.width, (e.clientY - b.top) * H / b.height]; };
  view.onpointerdown = e => { view.setPointerCapture(e.pointerId); last = null; brush(...spot(e)); };
  view.onpointermove = e => { if (last) brush(...spot(e)); };
  view.onpointerup = view.onpointercancel = () => { last = null; };
  // 強さを変えても残る形があまり変わらない所が、ちょうどよい強さ
  const tries = ready ? [] : [0, 5, 10, 16, 24, 34, 46, 60].map(x => { find(x); let n = 0; for (let i = 0; i < N; i++) n += 1 - auto[i]; return [x, n / N]; });
  let power = 30, calm = 1e9;
  for (let i = 1; i < tries.length - 1; i++) { const v = tries[i][1], d = (tries[i - 1][1] - tries[i + 1][1]) / v; if (v > .02 && v < .85 && d < calm - .02) { calm = d; power = tries[i][0]; } }
  find(power); show();
  const share = () => m.reduce((a, x) => a + x, 0) / N; // 残っている割合
  return {
    view, ready, share,
    get power() { return power; },
    set power(x) { power = x; find(x); soon(); },
    set tool(t) { tool = t; soon(); },
    undo() { hand.fill(0); soon(); },
    // 真っ白な正方形のまんなかに置いた JPEG
    result(type) {
      tool = 'erase'; show();
      let l = W, t = H, rr = 0, b = 0;
      for (let i = 0; i < N; i++) if (m[i] > .5) { const x = i % W, y = i / W | 0; if (x < l) l = x; if (x > rr) rr = x; if (y < t) t = y; if (y > b) b = y; }
      if (rr <= l || b <= t) return null;
      const w = rr - l + 1, h = b - t + 1, size = Math.max(w, h) * 1.08;
      let url = '';
      for (const most of [1000, 860, 720]) { // 上限の中で、いちばん細かく残せる大きさを選ぶ
      const n = Math.round(Math.min(most, Math.max(400, size))), k = n / size, c = el('canvas', { width: n, height: n }), q = c.getContext('2d'); q.imageSmoothingQuality = 'high';
      q.fillStyle = '#fff'; q.fillRect(0, 0, n, n);
      q.drawImage(view, l, t, w, h, (n - w * k) / 2, (n - h * k) / 2, w * k, h * k);
      url = c.toDataURL('image/jpeg', .88); if (url.length <= 249900) break; url = small(c);
      }
      return stamp(url, type);
    }
  };
}
// 預け先で決めた1枚の上限（25万文字）に収める
function small(c) {
  let url;
  for (const q of [.86, .74, .6, .42, .25]) { url = c.toDataURL('image/jpeg', q); if (url.length <= 249900) break; }
  return url;
}
