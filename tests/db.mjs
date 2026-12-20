import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const APP = fileURLToPath(new URL('../', import.meta.url));
export { APP };
export async function open() {
  const db = new PGlite();
  // Supabase の初期状態に似せる（関数が自動で公開される設定も含む）
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin;
    grant usage on schema public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;`);
  const out = await db.exec(fs.readFileSync(APP + 'supabase/setup.sql', 'utf8'));
  const key = out.at(-1).rows[0]['合言葉'];
  const rpc = async (fn, args) => db.transaction(async tx => {
    await tx.exec('set local role anon');
    const ks = Object.keys(args);
    if (!/^yoinn_\w+$/.test(fn) || ks.some(k => !/^p_\w+$/.test(k))) throw new Error('bad');
    const r = await tx.query(`select public.${fn}(${ks.map((k, i) => `${k} => $${i + 1}`).join(',')}) as v`, ks.map(k => args[k]));
    return r.rows[0].v === '' ? null : r.rows[0].v;
  });
  return { db, key, rpc };
}
