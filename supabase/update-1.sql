-- 変更 1：合言葉なしで、誰でも入れるようにする。
-- すでに動いている Supabase の SQL Editor で、1回だけ実行する（新しく作るときは setup.sql だけでよい）。
-- 参加している人、「好き」、空間は変わらない。

begin;

alter table yoinn.room add column open boolean not null default true;

create or replace function public.yoinn_join(p_name text, p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_name text := btrim(coalesce(p_name, '')); v_token text; v_invited boolean;
begin
  perform yoinn.touch();
  v_invited := exists (select 1 from yoinn.room where invite = lower(btrim(p_key)));
  if not v_invited and not exists (select 1 from yoinn.room where open) then
    raise exception 'いまは、招待された人だけが入れます。合言葉を入れてください。';
  end if;
  -- いたずらで一気に埋められないように、招待のない人は1時間に30人まで
  if not v_invited and (select count(*) from yoinn.users where at > now() - interval '1 hour') >= 30 then
    raise exception 'いま混み合っています。少し時間をおいて、もう一度試してください。';
  end if;
  if char_length(v_name) not between 1 and 20 then
    raise exception '呼び名は20文字までで入れてください。';
  end if;
  if exists (select 1 from yoinn.users where name = v_name) then
    raise exception 'その名前は、もう使われています。';
  end if;
  if (select count(*) from yoinn.users) >= 300 then
    raise exception '定員になりました。';
  end if;
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into yoinn.users (name, token_hash, admin)
    values (v_name, sha256(convert_to(v_token, 'UTF8')), not exists (select 1 from yoinn.users));
  return jsonb_build_object('token', v_token);
end $$;

create or replace function public.yoinn_all(p_token text, p_rev bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := yoinn.me(p_token); v_room yoinn.room;
begin
  -- 最後に使った時刻。書きこみを減らすため、5分に1回だけ残す
  update yoinn.users set seen = now() where id = v_me and seen < now() - interval '5 minutes';
  select * into v_room from yoinn.room;
  if v_room.rev = p_rev then
    return jsonb_build_object('same', true);
  end if;
  return jsonb_build_object(
    'rev', v_room.rev,
    'me', (select name from yoinn.users where id = v_me),
    'people', (select count(*) from yoinn.users),
    'unmet', (select count(*) from yoinn.suki k where k.author <> v_me
              and not exists (select 1 from yoinn.got g where g.owner = v_me and g.suki = k.id)),
    'admin', (select admin from yoinn.users where id = v_me),
    -- 招待できるのは、運営の人だけ
    'invite', (select jsonb_build_object('key', v_room.invite, 'open', v_room.open) from yoinn.users where id = v_me and admin),
    'mine', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', k.id, 'name', k.name, 'why', k.why, 'memory', k.memory, 'place', k.place, 'kind', k.kind, 'hasPhoto', k.photo <> '',
        'heard', (select coalesce(jsonb_agg(u.name order by g.seq), '[]') from yoinn.got g join yoinn.users u on u.id = g.owner where g.suki = k.id and g.hibiita)
      ) order by k.seq desc), '[]') from yoinn.suki k where k.author = v_me),
    'got', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', k.id, 'name', k.name, 'why', k.why, 'memory', k.memory, 'place', k.place, 'kind', k.kind, 'hasPhoto', k.photo <> '',
        'from', u.name, 'with', g.paid, 'hibiita', g.hibiita, 'got', true
      ) order by g.seq desc), '[]') from yoinn.got g join yoinn.suki k on k.id = g.suki join yoinn.users u on u.id = k.author where g.owner = v_me),
    'spaces', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'title', s.title, 'story', s.story, 'by', u.name, 'own', s.author = v_me,
        'voted', exists (select 1 from yoinn.vote v where v.space = s.id and v.owner = v_me),
        'voters', (select coalesce(jsonb_agg(w.name order by w.seq), '[]') from yoinn.vote v join yoinn.users w on w.id = v.owner where v.space = s.id),
        'items', (select coalesce(jsonb_agg(jsonb_build_object(
            'id', k.id, 'name', k.name, 'why', k.why, 'kind', k.kind, 'hasPhoto', k.photo <> '', 'from', m.name, 'got', k.author <> v_me
          ) order by ss.pos), '[]') from yoinn.space_suki ss join yoinn.suki k on k.id = ss.suki join yoinn.users m on m.id = k.author where ss.space = s.id)
      ) order by s.seq desc), '[]') from yoinn.space s join yoinn.users u on u.id = s.author)
  );
end $$;

-- 入口を「誰でも入れる」か「招待だけ」に切り替える
create function public.yoinn_door(p_token text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := yoinn.me(p_token);
begin
  perform yoinn.touch();
  if not exists (select 1 from yoinn.users where id = v_me and admin) then
    raise exception '運営の人だけができる操作です。';
  end if;
  update yoinn.room set open = coalesce(p_on, false) where only_one;
end $$;

-- 困った人を退会させる。その人のものはすべて消える。運営の人は、先に運営からはずす。
create function public.yoinn_expel(p_token text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := yoinn.me(p_token);
begin
  perform yoinn.touch();
  if not exists (select 1 from yoinn.users where id = v_me and admin) then
    raise exception '運営の人だけができる操作です。';
  end if;
  delete from yoinn.users where name = p_name and not admin;
  perform yoinn.settle();
end $$;

revoke all on function public.yoinn_door(text,boolean), public.yoinn_expel(text,text) from public, authenticated;
grant execute on function public.yoinn_door(text,boolean), public.yoinn_expel(text,text) to anon;

-- 開いたままの画面にも変化を知らせる
update yoinn.room set rev = rev + 1 where only_one;

commit;

select open as "誰でも入れる", (select count(*) from yoinn.users) as "人数", (select count(*) from yoinn.suki) as "好き" from yoinn.room;
