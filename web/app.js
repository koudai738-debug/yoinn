'use strict';
let store = localStore;
const app = document.getElementById('app');
const KINDS = { chair: '座るもの', lamp: 'あかり', fabric: '布', record: '音' };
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
const show = (...kids) => app.replaceChildren(...kids.filter(Boolean));
// 細い線の絵。写真がないときにガラス玉の中へ入れる。
const LINES = {
  chair: 'M16 8h14l2 18H18zM18 26l-3 14M32 26l3 14M18 26l14 0 4 5H20z',
  lamp: 'M24 4v12M18 16h12l8 14H10zM20 34a4 4 0 0 0 8 0',
  fabric: 'M10 15c5-4 9 4 14 0s9 4 14 0v18c-5 4-9-4-14 0s-9-4-14 0zM10 24c5-4 9 4 14 0s9 4 14 0',
  record: 'M24 7a17 17 0 1 0 0 34 17 17 0 0 0 0-34zM24 13a11 11 0 0 1 11 11M24 35a11 11 0 0 1-11-11M24 20a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'
};
function line(kind) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', '0 0 48 48'); svg.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', LINES[kind] || LINES.lamp);
  svg.append(p);
  return svg;
}
const bubble = s => el('span', { className: 'bubble' + (s.got ? '' : ' warm') + (s.photo ? ' photo' : '') },
  s.photo ? el('img', { src: s.photo, alt: '' }) : line(s.kind));

function inviteBox(invite, lead) {
  const link = `${invite.url}/#join=${invite.key}`;
  return el('div', { className: 'invite' }, el('p', {}, lead + '招待したい人だけに、このリンクを送ってください。'),
    el('b', {}, link), el('button', { type: 'button', className: 'btn', onclick: async () => {
      try { await navigator.clipboard.writeText(link); toast('リンクをコピーしました。'); } catch { toast('コピーできませんでした。リンクを長押しして選んでください。'); }
    } }, 'リンクをコピー'));
}
let stopDrift = () => {};
async function home() {
  const { mine, got, unmet, people, invite } = await store.all();
  const left = FIRST - mine.length;
  // 交換した2つがとなり合う順に並べる
  const items = [];
  for (const g of got) {
    items.push(g);
    const m = mine.find(x => x.id === g.with);
    if (m) items.push(m);
  }
  items.push(...mine.filter(m => !items.includes(m)));
  const shown = items.slice(0, innerWidth > 700 ? 10 : 6);
  const links = shown.map(s => el('a', { href: '#suki=' + s.id, className: 'float' }, bubble(s), el('span', { className: 'name' }, s.name)));
  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const pause = el('button', { type: 'button', className: 'pause' });
  const stage = el('div', { className: 'stage' }, canvas, ...links, pause);
  show(el('div', { className: 'home' }, stage, el('div', { className: 'lead' },
    el('h1', {}, '「好き」を出すと、誰かの「好き」が返ってくる。'),
    el('div', {},
      el('p', {}, left > 0
        ? `はじめに、選び抜いた「好き」を${FIRST}つ出してください。あと${left}つです。`
        : '数は競いません。本当に好きなものに出会ったときに、出してください。'),
      store.shared && mine.length > got.length ? el('p', { className: 'sub' }, '相手が「好き」を出すと、あなたに返ってきます。') : null,
      store.shared && people < 2 && invite ? inviteBox(invite, 'まだあなただけです。') : null,
      el('div', { className: 'both' }, el('a', { className: 'btn main', href: '#dasu' }, '「好き」を出す'),
        items.length > 1 ? el('a', { className: 'btn', href: '#tsukuru' }, '空間をつくる') : null)))));
  stopDrift = startDrift({ stage, canvas, pause, unmet, nodes: shown.map((s, i) => ({ el: links[i], id: s.id, with: s.with })) });
}

function form() {
  let photo = '', reading = null;
  const err = el('p', { className: 'err', role: 'alert', hidden: true });
  const fail = t => { err.textContent = t; err.hidden = false; };
  const preview = el('div', { className: 'preview', 'aria-hidden': 'true' });
  let kind = 'chair';
  const paint = () => preview.replaceChildren(bubble({ photo, kind }));
  paint();
  const text = (tag, id, max, required) => el(tag, { id, maxLength: max, required, ...(tag === 'input' ? { type: 'text' } : {}) });
  const name = text('input', 'name', 40, true), why = text('textarea', 'why', 400, true);
  const memory = text('textarea', 'memory', 400, false), place = text('textarea', 'place', 400, false);
  const file = el('input', { type: 'file', id: 'photo', accept: 'image/*', onchange: () => {
    photo = ''; paint(); err.hidden = true;
    const f = file.files[0];
    if (!f) { reading = null; return; }
    const job = reading = shrink(f).then(url => {
      if (reading !== job) return;
      photo = url; paint();
    }).catch(() => { if (reading === job) { file.value = ''; fail('この写真は読み込めませんでした。JPEGかPNGの写真を選んでください。'); } });
  } });
  const send = el('button', { className: 'btn main' }, '出して、受け取る');
  show(el('form', { className: 'give', onsubmit: async e => {
    e.preventDefault();
    err.hidden = true;
    const v = x => x.value.trim();
    if (!v(name) || !v(why)) return fail('名前と、惹かれた理由を書いてください。');
    send.disabled = true;
    await reading;
    if (!err.hidden) { send.disabled = false; return; }
    try {
      const id = await store.exchange({ name: v(name), why: v(why), memory: v(memory), place: v(place), photo, kind });
      if (id) known.add(id);
      else if (store.shared) toast('流しました。相手が「好き」を出すと、返ってきます。');
      location.hash = id ? 'todoku=' + id : store.shared ? '' : 'kiroku';
    } catch (e2) {
      send.disabled = false;
      fail(store.shared ? e2.message : '保存できませんでした。ブラウザの空き容量が足りない可能性があります。写真を外すと保存できることがあります。');
    }
  } },
    preview, el('div', { className: 'fields' },
    el('h1', {}, 'あなたの「好き」'),
    el('label', { htmlFor: 'name' }, 'それは何ですか'), el('small', {}, 'もの、音、光、ふるまいでもかまいません。'), name,
    el('label', { htmlFor: 'why' }, 'どこに惹かれましたか'), el('small', {}, '素材、形、光、色など。理由が、受け取る人に届きます。'), why,
    el('label', { htmlFor: 'memory' }, 'どこで出会いましたか（任意）'), el('small', {}, 'そのときの記憶があれば。'), memory,
    el('label', { htmlFor: 'place' }, 'どんな空間に置きたいですか（任意）'), place,
    el('label', { htmlFor: 'photo' }, '写真（任意）'), file,
    el('fieldset', {}, el('legend', {}, 'いちばん近いもの'), el('small', {}, '写真がないときは、この絵が入ります。'),
      el('div', { className: 'kinds' }, ...Object.entries(KINDS).map(([k, t], i) =>
        el('label', {}, el('input', { type: 'radio', name: 'kind', value: k, checked: i === 0, onchange: () => { kind = k; paint(); } }), el('span', { className: 'pick' }, line(k)), t)))),
    err, el('div', { className: 'row' }, send, el('a', { className: 'btn text', href: '#' }, 'やめる')))));
}
// 写真を小さくして保存する。描き直すので、撮影場所などの情報も消える。
async function shrink(f) {
  const bmp = await createImageBitmap(f);
  const r = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
  const c = el('canvas', { width: Math.max(1, Math.round(bmp.width * r)), height: Math.max(1, Math.round(bmp.height * r)) });
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  let url;
  for (const q of [.78, .6, .42, .25]) {
    url = c.toDataURL('image/jpeg', q);
    if (url.length <= 250000) break; // 預け先で決めた1枚の上限
  }
  return url;
}

async function one(id, arrived) {
  const { mine, got, spaces } = await store.all();
  const s = [...got, ...mine].find(x => x.id === id);
  if (!s) { location.replace('#'); return; }
  const part = (t, v) => v ? [el('dt', {}, t), el('dd', {}, v)] : [];
  const mark = b => { b.setAttribute('aria-pressed', s.hibiita); b.textContent = s.hibiita ? '響いた ✓' : '理由が響いた'; };
  const heart = s.got ? el('button', { className: 'btn', type: 'button', onclick: async e => {
    const b = e.currentTarget;
    const on = !s.hibiita;
    try { await store.hibiita(s.id, on); s.hibiita = on; mark(b); } catch (e2) { toast(e2.message); }
  } }) : null;
  if (heart) mark(heart);
  show(el('div', { className: 'one' + (arrived ? ' arrive' : '') }, bubble(s), el('div', {},
    el('p', { className: 'sub' }, s.got ? (s.from ? `${s.from}さんの「好き」` : '「好き」の見本') + (arrived ? 'が返ってきました' : '') : s.heard?.length ? `あなたの「好き」　${s.heard.join('さん、')}さんに響きました` : 'あなたが出した「好き」'),
    el('h1', {}, s.name),
    el('dl', {}, ...part('惹かれたところ', s.why), ...part('出会った場所', s.memory), ...part('置きたい空間', s.place)),
    ...spaces.filter(v => v.items.some(x => x.id === id)).map(v => el('p', { className: 'used' }, el('a', { href: '#kukan=' + v.id }, `${v.own ? 'あなた' : v.by + 'さん'}の空間「${v.title}」に使われています`))),
    el('div', { className: 'row' }, heart,
      s.got ? null : el('button', { className: 'btn', type: 'button', onclick: async () => {
        if (!confirm(`「${s.name}」を取り下げますか？ 元に戻せません。`)) return;
        try { await store.remove(s.id); location.hash = 'kiroku'; } catch (e2) { toast(e2.message); }
      } }, '取り下げる'),
      el('a', { className: 'btn' + (arrived ? ' main' : ' text'), href: arrived ? '#' : '#kiroku' }, arrived ? '漂流空間へ' : '記録へ')))));
}

async function record() {
  const { mine, got, me, invite } = await store.all();
  const cell = s => s
    ? el('a', { href: '#suki=' + s.id, className: 'cell' }, bubble(s), el('b', {}, s.name), s.hibiita || s.heard?.length ? el('small', {}, '響いた') : null, s.from ? el('small', { className: 'sub' }, s.from + 'さん') : null)
    : el('span', { className: 'cell' });
  // 1行が1回の交換。左が出したもの、右が返ってきたもの。
  const rows = got.map(g => [mine.find(m => m.id === g.with), g]);
  const alone = mine.filter(m => !got.some(g => g.with === m.id)).map(m => [m, null]);
  const all = [...alone, ...rows];
  show(el('h1', {}, '記録'),
    ...(all.length ? [
      el('div', { className: 'pair heads', 'aria-hidden': 'true' }, el('span', {}, '出した「好き」'), el('i'), el('span', {}, '返ってきた「好き」')),
      el('ul', { className: 'pairs' }, ...all.map(([m, g]) => el('li', { className: 'pair' }, cell(m), el('i', { className: m && g ? 'thread' : '' }), cell(g))))
    ] : [el('p', { className: 'sub' }, 'まだ交換がありません。1つ出すと、1つ返ってきます。')]),
    el('div', { className: 'row' }, el('a', { className: 'btn main', href: '#dasu' }, '「好き」を出す')),
    store.shared ? el('section', { className: 'account' }, invite ? inviteBox(invite, '') : null,
      el('p', { className: 'sub' }, `${me}さんとして入っています。この端末とブラウザでだけ、続きから使えます。`),
      el('button', { type: 'button', className: 'btn text', onclick: async () => {
        if (!confirm('退会しますか？ 呼び名、出した「好き」、届いた「好き」、つくった空間がすべて消え、元に戻せません。')) return;
        try { await store.leave(); known.clear(); location.hash = ''; await safeRoute(); toast('退会しました。データを消しました。'); } catch (e2) { toast(e2.message); }
      } }, '退会して、データを消す')) : null);
}

// 銀河空間：「好き」を星座のように結んで、ひとつの空間の案にする
const STARS = {
  1: [[50, 46]], 2: [[30, 38], [70, 58]], 3: [[22, 34], [52, 64], [80, 32]], 4: [[16, 36], [40, 66], [62, 30], [84, 60]],
  5: [[14, 32], [32, 68], [52, 34], [70, 70], [87, 36]], 6: [[13, 36], [30, 72], [42, 28], [61, 66], [73, 26], [88, 62]]
};
function constellation(items) {
  const at = STARS[items.length] || [];
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', at.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(''));
  svg.append(p);
  return el('span', { className: 'sky' }, svg, ...items.map((s, i) => el('span', { className: 'star', style: `left:${at[i][0]}%;top:${at[i][1]}%` }, bubble(s))));
}
const wish = s => s.voters.length ? `${s.voters.join('さん、')}さんが、泊まってみたい` : '';

async function galaxy() {
  const { mine, got, spaces } = await store.all();
  const ready = mine.length + got.length > 1;
  show(el('h1', {}, '「好き」を結んで、ひとつの空間に。'),
    el('p', { className: 'sub' }, '集まった「好き」を組み合わせた空間の案です。泊まってみたいものに、印を付けてください。'),
    el('div', { className: 'row start' }, ready ? el('a', { className: 'btn main', href: '#tsukuru' }, '空間をつくる')
      : el('a', { className: 'btn main', href: '#dasu' }, 'まず「好き」を出す')),
    spaces.length ? el('ul', { className: 'spaces' }, ...spaces.map(s => el('li', {}, el('a', { href: '#kukan=' + s.id }, constellation(s.items),
      el('b', {}, s.title), el('small', {}, s.own ? 'あなたの空間' : s.by + 'さんの空間'), wish(s) ? el('small', { className: 'warmtext' }, wish(s)) : null))))
      : el('p', { className: 'sub empty' }, 'まだ空間がありません。最初のひとつをつくってみてください。'));
}

async function maker() {
  const { mine, got } = await store.all();
  const all = [...got, ...mine], picked = [];
  if (all.length < 2) { location.replace('#ginga'); return; }
  const sky = el('div', { 'aria-hidden': 'true' }), count = el('small', { role: 'status' });
  const err = el('p', { className: 'err', role: 'alert', hidden: true });
  const title = el('input', { type: 'text', id: 'title', maxLength: 40, required: true });
  const story = el('textarea', { id: 'story', maxLength: 400, required: true });
  const go = el('button', { className: 'btn main' }, '空間を公開する');
  const boxes = all.map(s => el('input', { type: 'checkbox', onchange: e => {
    if (e.target.checked) picked.push(s); else picked.splice(picked.indexOf(s), 1);
    paint();
  } }));
  function paint() {
    sky.replaceChildren(constellation(picked));
    count.textContent = `2つから6つまで。選んだ順に結ばれます（いま${picked.length}つ）。`;
    boxes.forEach(b => { b.disabled = picked.length >= 6 && !b.checked; });
  }
  paint();
  show(el('form', { className: 'make', onsubmit: async e => {
    e.preventDefault();
    const fail = t => { err.textContent = t; err.hidden = false; go.disabled = false; };
    err.hidden = true;
    if (picked.length < 2) return fail('「好き」を2つ以上選んでください。');
    if (!title.value.trim() || !story.value.trim()) return fail('名前と、過ごし方を書いてください。');
    go.disabled = true;
    try {
      const id = await store.make({ title: title.value.trim(), story: story.value.trim(), items: picked.map(s => s.id) });
      known.add(id); location.hash = 'kukan=' + id;
    } catch (e2) { fail(e2.message); }
  } }, sky, el('div', { className: 'fields' }, el('h1', {}, '空間をつくる'),
    el('fieldset', {}, el('legend', {}, 'どの「好き」を結びますか'), count,
      el('div', { className: 'choose' }, ...all.map((s, i) => el('label', {}, boxes[i], bubble(s), el('span', {}, s.name))))),
    el('label', { htmlFor: 'story' }, 'ここで、どんな時間が生まれますか'), el('small', {}, '組み合わせた理由や、泊まる人の過ごし方。'), story,
    el('label', { htmlFor: 'title' }, '空間の名前'), title,
    err, el('div', { className: 'row' }, go, el('a', { className: 'btn text', href: '#ginga' }, 'やめる')))));
}

async function space(id) {
  const s = (await store.all()).spaces.find(x => x.id === id);
  if (!s) { location.replace('#ginga'); return; }
  const vote = s.own ? null : el('button', { className: 'btn', type: 'button', 'aria-pressed': String(s.voted), onclick: async e => {
    e.currentTarget.disabled = true;
    try { await store.vote(s.id, !s.voted); } catch (e2) { toast(e2.message); }
    await safeRoute();
  } }, s.voted ? '泊まってみたい ✓' : '泊まってみたい');
  show(constellation(s.items), el('div', { className: 'about' },
    el('p', { className: 'sub' }, s.own ? 'あなたの空間' : s.by + 'さんの空間'), el('h1', {}, s.title), el('p', { className: 'story' }, s.story),
    wish(s) ? el('p', { className: 'warmtext' }, wish(s)) : null,
    el('div', { className: 'row' }, vote,
      s.own ? el('button', { className: 'btn', type: 'button', onclick: async () => {
        if (!confirm(`空間「${s.title}」を取り下げますか？ 元に戻せません。`)) return;
        try { await store.unmake(s.id); location.hash = 'ginga'; } catch (e2) { toast(e2.message); }
      } }, '取り下げる') : null,
      el('a', { className: 'btn text', href: '#ginga' }, '銀河空間へ')),
    el('h2', {}, '結ばれている「好き」'),
    el('ul', { className: 'parts' }, ...s.items.map(x => el('li', {}, bubble(x), el('div', {}, el('b', {}, x.name), el('p', {}, x.why), el('small', { className: 'sub' }, x.from + (x.from === 'あなた' || x.from === '見本' ? '' : 'さん')))))))); 
}

// 運営ページ：利用の様子を見る
const when = t => new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const DID = { join: () => 'さんが入りました', give: () => 'さんが「好き」を出しました', make: t => `さんが空間「${t}」を公開しました`, vote: t => `さんが「${t}」に、泊まってみたいと付けました` };
async function office() {
  const { invite } = await store.all(), { members, events } = await store.report();
  show(el('h1', {}, '運営'),
    el('p', { className: 'sub' }, '利用の様子です。このページに、「好き」の中身は出ません。'),
    el('div', { className: 'office' },
      el('section', {}, el('h2', {}, `参加している人（${members.length}人）`),
        el('ul', { className: 'lines' }, ...members.map(m => el('li', {},
          el('b', {}, m.name + (m.admin ? '（運営）' : '')),
          el('small', {}, `最後に使った日時　${when(m.seen)}`), el('small', {}, `出した「好き」 ${m.gave}　つくった空間 ${m.spaces}`),
          m.self ? null : el('button', { type: 'button', className: 'btn small', onclick: async () => {
            if (!confirm(m.admin ? `${m.name}さんを運営からはずしますか？` : `${m.name}さんを運営にしますか？ このページと招待リンクが見えるようになります。`)) return;
            try { await store.appoint(m.name, !m.admin); } catch (e) { toast(e.message); }
            await safeRoute();
          } }, m.admin ? '運営からはずす' : '運営にする')))),
        invite ? inviteBox(invite, '') : null),
      el('section', {}, el('h2', {}, '最近の動き'),
        el('ul', { className: 'lines' }, ...events.map(e => el('li', {}, el('span', {}, e.name + DID[e.what](e.title)), el('small', {}, when(e.at))))))));
}

async function route() {
  const [k, v] = location.hash.slice(1).split('=');
  stopDrift(); stopDrift = () => {};
  document.querySelectorAll('nav a').forEach(a => {
    if (a.getAttribute('href') === '#' + k) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const desk = document.querySelector('nav a[href="#unei"]');
  desk.hidden = true;
  if (store.shared && !store.joined()) return join(k === 'join' ? v : '');
  desk.hidden = !(await store.all()).admin;
  await (k === 'dasu' ? form() : k === 'kiroku' ? record() : k === 'unei' && !desk.hidden ? office() : k === 'ginga' ? galaxy() : k === 'tsukuru' ? maker() : k === 'kukan' ? space(v) : k === 'suki' ? one(v) : k === 'todoku' ? one(v, true) : home());
}


// ここから、みんなで使うとき
const known = new Set(); // もう知らせた「好き」
const tip = el('a', { className: 'toast', role: 'status', hidden: true });
document.body.append(tip);
let tipTimer;
function toast(text, href) {
  clearTimeout(tipTimer);
  tip.textContent = text;
  if (href) tip.setAttribute('href', href); else tip.removeAttribute('href');
  tip.hidden = false;
  tipTimer = setTimeout(() => { tip.hidden = true; }, href ? 15000 : 6000);
}
tip.addEventListener('click', () => { tip.hidden = true; });

function join(key) {
  const name = el('input', { type: 'text', id: 'who', maxLength: 20, required: true, autocomplete: 'nickname' });
  const word = el('input', { type: 'text', id: 'word', maxLength: 20, required: true, value: key || '', autocapitalize: 'off', autocomplete: 'off', spellcheck: false });
  const err = el('p', { className: 'err', role: 'alert', hidden: true });
  const go = el('button', { className: 'btn main' }, '入る');
  show(el('form', { className: 'fields door', onsubmit: async e => {
    e.preventDefault(); err.hidden = true; go.disabled = true;
    try { await store.join(name.value.trim(), word.value.trim()); await begin(); location.hash = ''; }
    catch (e2) { err.textContent = e2.message; err.hidden = false; go.disabled = false; }
  } }, el('h1', {}, '「好き」を、交換しにいく。'),
    el('label', { htmlFor: 'who' }, 'あなたの呼び名'), el('small', {}, '出した「好き」に添えて、相手に見えます。'), name,
    el('label', { htmlFor: 'word' }, '合言葉'), word,
    el('p', { className: 'sub note' }, `呼び名、書いた内容、写真は、YOINN の試験のためにネット上の保存先（Supabase）に保存され、交換した相手と、空間の案を見る人に見えます。住所や連絡先など、知られて困ることは書かないでください。運営の人には、使った日時、出した数、つくった空間、「泊まってみたい」を付けた記録も見えます。保存先の管理者は、書いた内容と写真も見ることができます。退会すると、すべて消えます。`),
    err, el('div', { className: 'row' }, go)));
}
async function begin() {
  const d = await store.all();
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
        if (fresh.length) toast(`${fresh[0].from}さんの「好き」が返ってきました。見る`, '#todoku=' + fresh[0].id);
        else if (built.length) toast(`${built[0].by}さんが空間「${built[0].title}」を公開しました。見る`, '#kukan=' + built[0].id);
        // 書いている途中や読んでいる途中の画面は、描き直さない
        if (['', '#', '#ginga', '#kiroku', '#unei'].includes(location.hash)) await route();
      }
    } catch (e) {
      if (!store.joined()) route();
      else if (!lost) { lost = true; toast(e.message); }
    }
  }
  setTimeout(watch, 5000);
}

async function start() {
  if (ONLINE.url && ONLINE.key) store = onlineStore();
  if (store.shared) {
    document.querySelector('footer').textContent = '試作版です。招待された人だけが使えます。';
    if (store.joined()) await begin().catch(e => { if (store.joined()) toast(e.message); });
  }
  addEventListener('hashchange', async () => { await safeRoute(); scrollTo(0, 0); app.focus({ preventScroll: true }); });
  await safeRoute();
  if (store.shared) watch();
}
async function safeRoute() {
  try { await route(); }
  catch (e) {
    if (store.shared && !store.joined()) return join('');
    show(el('h1', {}, 'つながりません'), el('p', { className: 'sub' }, e.message), el('div', { className: 'row' }, el('button', { className: 'btn', onclick: () => location.reload() }, 'もう一度')));
  }
}
start();
