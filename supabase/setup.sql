-- YOINN ネット版のデータ置き場。
-- Supabase の SQL Editor に全部貼り付けて、1回だけ実行する。
-- 最後に、最初の合言葉が表示される。
--
-- 守り方：
--   ・表は外から見えない場所（yoinn スキーマ）に置き、直接は読み書きできない。
--   ・外から使えるのは下の yoinn_ で始まる関数だけ。どれも本人の鍵（トークン）を確かめる。
--   ・運営の人（最初に入った人と、その人が選んだ人）には、利用の様子も見える（「好き」の中身は出さない）。
--     Supabase の管理画面に入れる人は、すべてのデータを見られる。
--   ・見える「好き」は、自分が出したもの、交換で届いたもの、公開された空間に入っているものだけ。

begin;

create schema yoinn;
revoke all on schema yoinn from public;

create table yoinn.room (
  only_one boolean primary key default true check (only_one),
  invite   text not null,
  open     boolean not null default true, -- true：誰でも入れる / false：合言葉を知っている人だけ
  rev      bigint not null default 1
);
create table yoinn.users (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (char_length(name) between 1 and 20),
  token_hash bytea not null unique,
  admin      boolean not null default false,
  at         timestamptz not null default now(),
  seen       timestamptz not null default now(),
  seq        bigint generated always as identity
);
create table yoinn.suki (
  id     uuid primary key default gen_random_uuid(),
  author     uuid not null references yoinn.users on delete cascade,
  name   text not null check (char_length(name) between 1 and 40),
  why    text not null check (char_length(why) between 1 and 400),
  memory text not null check (char_length(memory) <= 400),
  place  text not null check (char_length(place) <= 400),
  kind   text not null check (kind in ('chair', 'lamp', 'fabric', 'record')),
  photo  text not null check (char_length(photo) <= 250000),
  at     timestamptz not null default now(),
  seq    bigint generated always as identity
);
create index on yoinn.suki (author);
-- 交換の記録。1つ出した分（paid）につき、1つ届く（suki）。
create table yoinn.got (
  owner   uuid not null references yoinn.users on delete cascade,
  suki    uuid not null references yoinn.suki on delete cascade,
  paid    uuid unique,
  hibiita boolean not null default false,
  seq     bigint generated always as identity,
  primary key (owner, suki)
);
create index on yoinn.got (suki);
-- 銀河空間。「好き」を組み合わせた空間の案と、「泊まってみたい」の印。
create table yoinn.space (
  id    uuid primary key default gen_random_uuid(),
  author    uuid not null references yoinn.users on delete cascade,
  title text not null check (char_length(title) between 1 and 40),
  story text not null check (char_length(story) between 1 and 400),
  at    timestamptz not null default now(),
  seq   bigint generated always as identity
);
create table yoinn.space_suki (
  space uuid not null references yoinn.space on delete cascade,
  suki  uuid not null references yoinn.suki on delete cascade,
  pos   int not null,
  primary key (space, suki)
);
create index on yoinn.space_suki (suki);
create table yoinn.vote (
  space uuid not null references yoinn.space on delete cascade,
  owner uuid not null references yoinn.users on delete cascade,
  at    timestamptz not null default now(),
  primary key (space, owner)
);

alter table yoinn.room  enable row level security;
alter table yoinn.users enable row level security;
alter table yoinn.suki  enable row level security;
alter table yoinn.got   enable row level security;
alter table yoinn.space enable row level security;
alter table yoinn.space_suki enable row level security;
alter table yoinn.vote  enable row level security;

insert into yoinn.room (invite) values (substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

-- ここから内側の関数（外からは呼べない）

create function yoinn.me(p_token text) returns uuid
language plpgsql stable set search_path = '' as $$
declare v uuid;
begin
  select id into v from yoinn.users where token_hash = sha256(convert_to(coalesce(p_token, ''), 'UTF8'));
  if v is null then
    raise sqlstate 'PT401' using message = '入り直してください。';
  end if;
  return v;
end $$;

-- 書きこみは1人ずつ順番に行う（同時に出しても、交換が二重にならない）
create function yoinn.touch() returns void
language sql set search_path = '' as $$ update yoinn.room set rev = rev + 1 where only_one $$;

-- まだ返ってきていない人へ、出した順に1つずつ届ける
create function yoinn.settle() returns void
language plpgsql set search_path = '' as $$
declare s record; pick uuid;
begin
  for s in select k.id, k.author from yoinn.suki k
           where not exists (select 1 from yoinn.got g where g.paid = k.id) order by k.seq loop
    select k.id into pick from yoinn.suki k
      where k.author <> s.author and not exists (select 1 from yoinn.got g where g.owner = s.author and g.suki = k.id)
      order by random() limit 1;
    if pick is not null then
      insert into yoinn.got (owner, suki, paid) values (s.author, pick, s.id);
    end if;
  end loop;
end $$;

-- ここから外側の関数（アプリが呼ぶ）

create function public.yoinn_join(p_name text, p_key text) returns jsonb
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

create function public.yoinn_all(p_token text, p_rev bigint default null) returns jsonb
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

create function public.yoinn_photo(p_token text, p_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := yoinn.me(p_token);
begin
  return (select k.photo from yoinn.suki k where k.id = p_id
          and (k.author = v_me or exists (select 1 from yoinn.got g where g.owner = v_me and g.suki = k.id)
               or exists (select 1 from yoinn.space_suki ss where ss.suki = k.id)));
end $$;

create function public.yoinn_exchange(p_token text, p_name text, p_why text, p_memory text, p_place text, p_kind text, p_photo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := yoinn.me(p_token); v_id uuid;
begin
  perform yoinn.touch();
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 40 or char_length(btrim(coalesce(p_why, ''))) not between 1 and 400
     or char_length(coalesce(p_memory, '')) > 400 or char_length(coalesce(p_place, '')) > 400
     or coalesce(p_kind, '') not in ('chair', 'lamp', 'fabric', 'record') then
    raise exception '入力を確かめてください。';
  end if;
  if coalesce(p_photo, '') <> '' and (char_length(p_photo) > 250000 or p_photo !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$') then
    raise exception '写真を読み込めませんでした。';
  end if;
  -- 無料枠（データ500MB）を超えないための上限
  if (select count(*) from yoinn.suki) >= 1500 or (select count(*) from yoinn.suki where author = v_me) >= 100 then
    raise exception '預かれる数の上限になりました。前に出したものを取り下げると、また出せます。';
  end if;
  insert into yoinn.suki (author, name, why, memory, place, kind, photo)
    values (v_me, btrim(p_name), btrim(p_why), btrim(coalesce(p_memory, '')), btrim(coalesce(p_place, '')), p_kind, coalesce(p_photo, ''))
    returning id into v_id;
  perform yoinn.settle();
  return jsonb_build_object('id', (select suki from yoinn.got where paid = v_id));
end $$;

create function public.yoinn_hibiita(p_token text, p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := yoinn.me(p_token);
begin
  perform yoinn.touch();
  update yoinn.got set hibiita = coalesce(p_on, false) where owner = v_me and suki = p_id;
end $$;

create function public.yoinn_remove(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := yoinn.me(p_token);
begin
  perform yoinn.touch();
  delete from yoinn.suki where id = p_id and author = v_me;
  perform yoinn.settle();
end $$;

-- 空間の案を公開する。使えるのは、自分が出したものと、交換で届いたものだけ。
create function public.yoinn_make(p_token text, p_title text, p_story text, p_items uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := yoinn.me(p_token); v_id uuid; v_n int := coalesce(cardinality(p_items), 0);
begin
  perform yoinn.touch();
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 40 or char_length(btrim(coalesce(p_story, ''))) not between 1 and 400 then
    raise exception '入力を確かめてください。';
  end if;
  if v_n not between 2 and 6 or v_n <> (
      select count(*) from yoinn.suki k where k.id = any (p_items)
      and (k.author = v_me or exists (select 1 from yoinn.got g where g.owner = v_me and g.suki = k.id))) then
    raise exception '「好き」を2つから6つまで選んでください。';
  end if;
  if (select count(*) from yoinn.space where author = v_me) >= 30 then
    raise exception '公開できる空間は30までです。前のものを取り下げると、また公開できます。';
  end if;
  insert into yoinn.space (author, title, story) values (v_me, btrim(p_title), btrim(p_story)) returning id into v_id;
  insert into yoinn.space_suki (space, suki, pos) select v_id, i.id, i.n from unnest(p_items) with ordinality as i(id, n);
  return jsonb_build_object('id', v_id);
end $$;

-- 「泊まってみたい」。自分の空間には付けられない。
create function public.yoinn_vote(p_token text, p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := yoinn.me(p_token);
begin
  perform yoinn.touch();
  if p_on then
    insert into yoinn.vote (space, owner) select id, v_me from yoinn.space where id = p_id and author <> v_me on conflict do nothing;
  else
    delete from yoinn.vote where space = p_id and owner = v_me;
  end if;
end $$;

create function public.yoinn_unmake(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := yoinn.me(p_token);
begin
  perform yoinn.touch();
  delete from yoinn.space where id = p_id and author = v_me;
end $$;

-- 退会。その人の呼び名、出したもの、届いたもの、空間をすべて消す。
create function public.yoinn_leave(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := yoinn.me(p_token);
begin
  perform yoinn.touch();
  delete from yoinn.users where id = v_me;
  -- 運営の人がいなくなったら、いちばん前からいる人が引き継ぐ
  if not exists (select 1 from yoinn.users where admin) then
    update yoinn.users set admin = true where id = (select id from yoinn.users order by seq limit 1);
  end if;
  perform yoinn.settle();
end $$;

-- 運営ページ。誰が何をしたかだけを返し、「好き」の名前や中身は返さない。
create function public.yoinn_report(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := yoinn.me(p_token);
begin
  if not exists (select 1 from yoinn.users where id = v_me and admin) then
    raise exception '運営の人だけが見られるページです。';
  end if;
  return jsonb_build_object(
    'members', (select jsonb_agg(jsonb_build_object(
        'name', u.name, 'admin', u.admin, 'self', u.id = v_me, 'at', u.at, 'seen', u.seen,
        'gave', (select count(*) from yoinn.suki k where k.author = u.id),
        'spaces', (select count(*) from yoinn.space s where s.author = u.id)) order by u.seq) from yoinn.users u),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('at', e.at, 'name', e.name, 'what', e.what, 'title', e.title) order by e.at desc), '[]') from (
        select * from (
          select at, name, 'join' as what, null as title from yoinn.users
          union all select k.at, u.name, 'give', null from yoinn.suki k join yoinn.users u on u.id = k.author
          union all select s.at, u.name, 'make', s.title from yoinn.space s join yoinn.users u on u.id = s.author
          union all select v.at, u.name, 'vote', s.title from yoinn.vote v join yoinn.users u on u.id = v.owner join yoinn.space s on s.id = v.space
        ) a order by a.at desc limit 100) e));
end $$;

-- 運営の人をふやす、はずす。自分自身ははずせない（だれもいなくならないように）。
create function public.yoinn_appoint(p_token text, p_name text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := yoinn.me(p_token);
begin
  perform yoinn.touch();
  if not exists (select 1 from yoinn.users where id = v_me and admin) then
    raise exception '運営の人だけができる操作です。';
  end if;
  update yoinn.users set admin = coalesce(p_on, false) where name = p_name and id <> v_me;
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

-- 呼んでよい関数を、アプリが使う14個だけにする
revoke all on all functions in schema yoinn from public;
do $$
declare f text;
begin
  foreach f in array array[
    'yoinn_join(text,text)', 'yoinn_all(text,bigint)', 'yoinn_photo(text,uuid)', 'yoinn_exchange(text,text,text,text,text,text,text)',
    'yoinn_hibiita(text,uuid,boolean)', 'yoinn_remove(text,uuid)', 'yoinn_leave(text)',
    'yoinn_make(text,text,text,uuid[])', 'yoinn_vote(text,uuid,boolean)', 'yoinn_unmake(text,uuid)',
    'yoinn_report(text)', 'yoinn_appoint(text,text,boolean)',
    'yoinn_door(text,boolean)', 'yoinn_expel(text,text)'] loop
    execute format('revoke all on function public.%s from public, authenticated', f);
    execute format('grant execute on function public.%s to anon', f);
  end loop;
end $$;

commit;

select invite as "合言葉" from yoinn.room;
