'use strict';
// データの出し入れはすべてここを通す。
// localStore：1人で試す用。このブラウザに保存し、見本が返ってくる。
// onlineStore：みんなで使う用。Supabase に保存する。
// 画面（app.js）から見た使い方は、どちらも同じ。
const localStore = (() => {
  const KEY = 'yoinn.proto.v1';
  const read = () => {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.mine) && Array.isArray(d.got)) return { spaces: [], ...d };
    } catch { /* 壊れていたら空から始める */ }
    return { mine: [], got: [], spaces: [] }; // mine: 自分が出したもの / got: 受け取ったもの [{id, hibiita, with}]（with: 交換で出した自分の「好き」）
  };
  const write = d => localStorage.setItem(KEY, JSON.stringify(d));
  const open = g => { const s = SAMPLES.find(x => x.id === g.id); return s && { ...s, hibiita: g.hibiita, with: g.with, sample: false, from: '見本', got: true }; };
  return {
    async all() {
      const d = read();
      const got = d.got.map(open).filter(Boolean), all = [...d.mine, ...got];
      const spaces = d.spaces.map(s => ({ ...s, by: 'あなた', own: true, voted: false, voters: [],
        items: s.items.map(id => all.find(x => x.id === id)).filter(Boolean).map(x => ({ ...x, from: x.got ? '見本' : 'あなた' })) }));
      return { mine: d.mine, got, spaces, unmet: PRODUCTS.filter(s => !d.got.some(g => g.id === s.id)).length };
    },
    // 1つ出すと、まだ受け取っていないものが1つ返る（なければ null）
    async exchange(suki) {
      const d = read();
      const id = 'm' + Date.now().toString(36);
      d.mine.unshift({ ...suki, id });
      const rest = PRODUCTS.filter(s => !d.got.some(g => g.id === s.id));
      const pick = rest[Math.floor(Math.random() * rest.length)] || null;
      if (pick) d.got.unshift({ id: pick.id, hibiita: false, with: id });
      write(d);
      return pick && pick.id;
    },
    async hibiita(id, on) {
      const d = read(), g = d.got.find(x => x.id === id);
      if (g) { g.hibiita = on; write(d); }
    },
    async remove(id) {
      const d = read();
      d.mine = d.mine.filter(m => m.id !== id);
      write(d);
    },
    async make({ title, story, items }) {
      const d = read(), id = 'v' + Date.now().toString(36);
      d.spaces.unshift({ id, title, story, items });
      write(d);
      return id;
    },
    async unmake(id) {
      const d = read();
      d.spaces = d.spaces.filter(s => s.id !== id);
      write(d);
    }
  };
})();

const failed = message => new Error(message || 'うまくいきませんでした。もう一度試してください。');

// ネット版（Supabase）。表には直接さわらず、supabase/setup.sql の関数だけを呼ぶ。
const onlineStore = () => {
  const KEY = 'yoinn.online.v1';
  const photos = new Map(); // 写真は変わらないので、1枚につき1回だけ受け取る
  let token = null, cache = null;
  try { token = localStorage.getItem(KEY); } catch { /* 保存できなくても、開いている間は使える */ }
  const forget = () => {
    token = null; cache = null;
    try { localStorage.removeItem(KEY); } catch { /* 上と同じ */ }
  };
  async function rpc(name, args = {}) {
    let res;
    try {
      res = await fetch(`${ONLINE.url.replace(/\/+$/, '')}/rest/v1/rpc/yoinn_${name}`, {
        method: 'POST', headers: { apikey: ONLINE.key, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000),
        body: JSON.stringify({ ...(name === 'join' ? {} : { p_token: token || '' }), ...Object.fromEntries(Object.entries(args).map(([k, v]) => ['p_' + k, v])) })
      });
    } catch { throw failed('つながりません。通信の状態を確かめてください。'); }
    const d = await res.json().catch(() => null);
    if (res.ok) return d || {};
    if (d?.code === 'PT401') { if (!args.token) forget(); throw failed(d.message); }
    throw failed(d?.code === 'P0001' ? d.message : ''); // P0001 は、こちらで用意した日本語の案内
  }
  // 変わっていたら true
  async function refresh() {
    const d = await rpc('all', { rev: cache ? cache.rev : null });
    if (d.same) return false;
    await Promise.all([...d.mine, ...d.got, ...d.spaces.flatMap(s => s.items)].filter(s => s.hasPhoto).map(async s => {
      // 同じ写真を同時に頼まないように、受け取る約束ごと覚えておく
      if (!photos.has(s.id)) photos.set(s.id, rpc('photo', { id: s.id }).catch(() => { photos.delete(s.id); return ''; }));
      const p = await photos.get(s.id);
      s.photo = typeof p === 'string' ? p : '';
    }));
    if (d.invite) d.invite.url = location.origin + location.pathname.replace(/(index\.html)?$/, '').replace(/\/$/, '');
    cache = d;
    return true;
  }
  const act = async (name, args) => { const d = await rpc(name, args); await refresh(); return d.id || null; };
  return {
    shared: true,
    joined: () => !!token,
    refresh,
    async join(name, key) {
      token = (await rpc('join', { name, key })).token;
      try { localStorage.setItem(KEY, token); } catch { /* 上と同じ */ }
    },
    // 別の端末でも使うためのリンク。中身は本人の鍵なので、本人にだけ見せる。
    pass: () => `${location.origin}${location.pathname}#tsuzuki=${token}`,
    same: t => t === token,
    async peek(t) { return (await rpc('all', { token: t, rev: null })).me; },
    adopt(t) {
      token = t; cache = null;
      try { localStorage.setItem(KEY, token); } catch { /* 上と同じ */ }
    },
    async all() { if (!cache) await refresh(); return cache; },
    exchange: suki => act('exchange', suki),
    hibiita: (id, on) => act('hibiita', { id, on }),
    remove: id => act('remove', { id }),
    make: space => act('make', space),
    unmake: id => act('unmake', { id }),
    vote: (id, on) => act('vote', { id, on }),
    report: () => rpc('report'),
    appoint: (name, on) => act('appoint', { name, on }),
    door: on => act('door', { on }),
    expel: name => act('expel', { name }),
    async leave() { await rpc('leave'); forget(); }
  };
};

// 自分の空間に置いただけで、まだ漂流空間に出していない写真。この端末の中だけに残る
const drafts = {
  KEY: 'yoinn.drafts.v1',
  list() { try { return (JSON.parse(localStorage.getItem(this.KEY)) || []).map(d => ({ id: d.id, photo: d.photo, name: d.name || '', why: '', draft: true })); } catch { return []; } },
  save(list) { localStorage.setItem(this.KEY, JSON.stringify(list.map(d => ({ id: d.id, photo: d.photo, name: d.name })))); },
  add(photo, name = '') { this.save([{ id: 'draft-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), photo, name }, ...this.list()]); },
  drop(id) { this.save(this.list().filter(d => d.id !== id)); },
  clear() { try { localStorage.removeItem(this.KEY); } catch { /* 消せなくても困らない */ } }
};

// 届いた「好き」のうち、自分の空間に加えたもの。並べ方と同じで、この端末の中だけに残る
const kept = {
  KEY: 'yoinn.kept.v1',
  list() { try { return JSON.parse(localStorage.getItem(this.KEY)); } catch { return null; } },
  save(ids) { try { localStorage.setItem(this.KEY, JSON.stringify(ids)); } catch { /* 覚えられなくても使える */ } },
  start(got) { if (!this.list()) this.save(got.map(s => s.id)); }, // はじめての端末では、これまでに届いたものを全部置いておく
  has(id) { return (this.list() || []).includes(id); },
  set(id, on) { this.save([...(this.list() || []).filter(x => x !== id), ...(on ? [id] : [])]); },
  clear() { try { localStorage.removeItem(this.KEY); } catch { /* 上と同じ */ } }
};
