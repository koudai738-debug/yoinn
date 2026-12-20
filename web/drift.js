'use strict';
// 漂流空間の動き。ガラス玉をゆっくり漂わせ、交換した2つを光の糸で結ぶ。
// unmet は、まだ出会っていない「好き」の数。遠くの小さな玉として描く。
let driftPaused = false;
function startDrift({ stage, canvas, pause, nodes, unmet }) {
  const g = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const total = nodes.length + unmet;
  const all = Array.from({ length: total }, (_, i) => {
    const a = i * 2.39996 - 2.5, r = Math.sqrt((i + .5) / total);
    return { ...nodes[i], known: i < nodes.length, ux: Math.cos(a) * r, uy: Math.sin(a) * r, seed: i * 1.7, size: 7 + (i * 5) % 9 };
  });
  const stars = Array.from({ length: 90 }, (_, i) => [(i * .61803) % 1, (i * .7548777) % 1, i % 7 ? .5 : 1]);
  let half = 0, w = 0, h = 0, raf = 0, clock = 0, last = 0;

  // 置き場所を決める。横長の画面では交換1組ごとに縦の列、縦長では1組ごとに横の行を割り当てる。
  function settle() {
    half = nodes.length ? nodes[0].el.offsetWidth / 2 : 0;
    for (const n of all) { n.hx = w / 2 + n.ux * (w / 2 - half - 8); n.hy = h / 2 + n.uy * (h / 2 - half - 16); }
    const units = [];
    for (const n of all.filter(n => n.known)) {
      const mate = units.find(u => u.length === 1 && u[0].with === n.id);
      if (mate) mate.push(n); else units.push([n]);
    }
    const wide = w > 700;
    units.forEach((u, i) => {
      const at = (i + .5) / units.length, side = i % 2 ? 1 : -1;
      u.forEach((n, j) => {
        const off = u.length === 1 ? 0 : j ? 1 : -1;
        n.hx = wide ? w * at + off * side * half * .55 : w / 2 + off * w * .24 + side * 10;
        n.hy = wide ? h * .46 + off * h * .23 + side * 14 : h * at - 14 + off * side * 12;
      });
    });
    const gapX = half * 2 + 34, gapY = half * 2 + 44; // 縦は名前の分だけ広く取る
    for (let k = 0; k < 60; k++) {
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j], s = a.known && b.known ? 1 : a.known || b.known ? .75 : .4;
        const dx = (b.hx - a.hx) / gapX, dy = (b.hy - a.hy) / gapY, d = Math.hypot(dx, dy) || .01;
        if (d < s) { const f = (s - d) / d * .5; a.hx -= dx * f * gapX; b.hx += dx * f * gapX; a.hy -= dy * f * gapY; b.hy += dy * f * gapY; }
      }
      for (const n of all) {
        n.hx = Math.max(half + 14, Math.min(w - half - 14, n.hx));
        n.hy = Math.max(half + 10, Math.min(h - half - 48, n.hy));
      }
    }
  }
  function draw() {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#dfe7f7';
    for (const [x, y, r] of stars) { g.globalAlpha = r * .35; g.beginPath(); g.arc(x * w, y * h, r, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    for (const n of all) {
      n.x = n.hx + Math.sin(clock / 3100 + n.seed) * 5;
      n.y = n.hy + Math.cos(clock / 3700 + n.seed * 1.3) * 6;
      if (n.known) n.el.style.transform = `translate(${n.x - half}px,${n.y - half}px)`;
      else {
        const s = g.createRadialGradient(n.x, n.y + n.size * .5, 0, n.x, n.y, n.size);
        s.addColorStop(0, 'rgba(174,203,236,.05)'); s.addColorStop(1, 'rgba(174,203,236,.32)');
        g.fillStyle = s; g.beginPath(); g.arc(n.x, n.y, n.size, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(n.x - n.size * .35, n.y - n.size * .4, n.size * .13, 0, 7); g.fill();
      }
    }
    for (const b of all) {
      const a = b.with && all.find(n => n.id === b.with);
      if (!a) continue;
      const grad = g.createLinearGradient(a.x, a.y, b.x, b.y);
      grad.addColorStop(0, 'rgba(227,173,128,.95)'); grad.addColorStop(1, 'rgba(174,203,236,.95)');
      g.strokeStyle = grad;
      // 糸は玉のふちから出す
      const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1, dx = (b.x - a.x) / dist * half, dy = (b.y - a.y) / dist * half;
      for (const [width, alpha, sag] of [[5, .1, 26], [1.1, .9, 26], [.6, .4, 38]]) {
        g.lineWidth = width; g.globalAlpha = alpha;
        g.beginPath(); g.moveTo(a.x + dx, a.y + dy); g.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + sag * Math.min(1, dist / 400), b.x - dx, b.y - dy); g.stroke();
      }
      g.globalAlpha = 1;
    }
  }
  function tick(t) {
    clock += Math.min(50, t - last); last = t;
    draw();
    raf = requestAnimationFrame(tick);
  }
  function play() {
    cancelAnimationFrame(raf);
    pause.textContent = driftPaused ? '揺れを動かす' : '揺れを止める';
    if (calm || driftPaused) draw();
    else { last = performance.now(); raf = requestAnimationFrame(tick); }
  }
  pause.hidden = calm;
  pause.onclick = () => { driftPaused = !driftPaused; play(); };
  const ro = new ResizeObserver(() => {
    w = stage.clientWidth; h = stage.clientHeight;
    const d = Math.min(2, devicePixelRatio || 1);
    canvas.width = w * d; canvas.height = h * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    settle();
    draw();
  });
  ro.observe(stage); // 最初の1回もここから呼ばれ、置き場所が決まる
  w = stage.clientWidth; h = stage.clientHeight; settle();
  play();
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}
