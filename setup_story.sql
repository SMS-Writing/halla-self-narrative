-- =====================================================================
-- 나를 쓰다, 그리다, 만나다 · AI와 함께하는 자기서사 글쓰기 프로그램 (한라대학교 비교과)
-- 한라대 Supabase 프로젝트 안에 〈사고와 표현〉과 '완전히 따로' 쓰는 표를 만듭니다.
--   · 분반 · 학생 명단 · 조 편성 · 교수자 코드 · 기록이 모두 자기서사 전용(sn_)입니다.
--   · 〈사고와 표현〉의 표와 데이터는 건드리지 않습니다.
--   · 공유하는 것은 로그인(이메일 · 비밀번호)뿐입니다. 한 학생이 두 수업 모두 같은 이메일로 각각 가입할 수 있습니다.
-- 사용법: 아래 [바꿀 곳] 한 군데를 고친 뒤, 이 파일 전체를 Supabase > SQL Editor > New query 에 붙여 넣고 Run.
-- Copyright © 2026 선민서
-- =====================================================================
set check_function_bodies = off;

-- 이전에 보낸 SQL(〈사고와 표현〉 표를 함께 쓰던 버전)을 실행한 적이 있으면, 그때 만든 빈 표를 지우고 새로 만듭니다.
-- (프로그램 시작 전이라 지워질 기록이 없습니다. 수업을 시작한 뒤에 다시 실행할 때는 아래 세 줄을 지우고 실행하세요)
drop table if exists public.sn_fb cascade;
drop table if exists public.sn_image cascade;
drop table if exists public.sn_work cascade;

-- [바꿀 곳] 자기서사 프로그램 교수자 코드 (학생에게 알려 주지 마세요 · 〈사고와 표현〉 교수자 코드와 따로)
create table if not exists public.sn_settings(key text primary key, value text not null);
insert into public.sn_settings(key,value) values ('teacher_code','교수자코드를-바꾸세요')
  on conflict (key) do update set value = excluded.value;

-- ---------------------------------------------------------------------
-- 이하 수정하지 마세요
-- ---------------------------------------------------------------------
-- ① 분반 · 프로필 (자기서사 전용)
create table if not exists public.sn_classes(
  code text primary key,
  name text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.sn_profiles(
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role text not null check (role in ('student','teacher')),
  class_code text references public.sn_classes(code),
  dept text not null default '',
  sid4 text not null default '',
  created_at timestamptz not null default now()
);
create or replace function public.sn_is_teacher() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.sn_profiles where id = auth.uid() and role = 'teacher');
$$;
create or replace function public.sn_my_class() returns text
language sql stable security definer set search_path = public as $$
  select class_code from public.sn_profiles where id = auth.uid();
$$;
create or replace function public.sn_join(p_name text, p_code text, p_teacher_code text default null, p_dept text default '', p_sid text default '')
returns text language plpgsql security definer set search_path = public as $$
declare r text := 'student'; s4 text := right(regexp_replace(coalesce(p_sid,''), '\D', '', 'g'), 4);
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if coalesce(trim(p_name),'') = '' then raise exception '이름을 입력하세요'; end if;
  if coalesce(p_teacher_code,'') <> '' then
    if p_teacher_code = (select value from public.sn_settings where key = 'teacher_code') then r := 'teacher';
    else raise exception '교수자 코드가 올바르지 않습니다'; end if;
  end if;
  if r = 'student' and not exists(select 1 from public.sn_classes where code = upper(trim(p_code))) then
    raise exception '프로그램 참여 코드가 올바르지 않습니다';
  end if;
  insert into public.sn_profiles(id, name, role, class_code, dept, sid4)
  values (auth.uid(), trim(p_name), r, case when r = 'student' then upper(trim(p_code)) else null end, trim(coalesce(p_dept,'')), s4)
  on conflict (id) do update set name = excluded.name, dept = excluded.dept, sid4 = excluded.sid4;
  return r;
end $$;
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.sn_classes, public.sn_profiles to authenticated;
revoke all on public.sn_settings from anon, authenticated;
alter table public.sn_settings enable row level security;
alter table public.sn_classes enable row level security;
alter table public.sn_profiles enable row level security;
drop policy if exists snc_sel on public.sn_classes;
create policy snc_sel on public.sn_classes for select to authenticated using (public.sn_is_teacher());
drop policy if exists snc_ins on public.sn_classes;
create policy snc_ins on public.sn_classes for insert to authenticated with check (public.sn_is_teacher());
drop policy if exists snp_sel on public.sn_profiles;
create policy snp_sel on public.sn_profiles for select to authenticated
  using (id = auth.uid() or public.sn_is_teacher() or role = 'teacher' or class_code = public.sn_my_class());

-- 교수자가 학생 비밀번호를 임시 비밀번호로 초기화 (로그인 계정이 〈사고와 표현〉과 같아서 양쪽에 함께 적용됨)
create extension if not exists pgcrypto with schema extensions;
create or replace function public.sn_reset_password(p_uid uuid, p_pw text) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if not public.sn_is_teacher() then raise exception '교수자만 할 수 있습니다'; end if;
  if not exists(select 1 from public.sn_profiles where id = p_uid and role = 'student') then raise exception '학생 계정이 아닙니다'; end if;
  if length(coalesce(p_pw,'')) < 8 then raise exception '비밀번호는 8자 이상이어야 합니다'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_pw, extensions.gen_salt('bf')), updated_at = now() where id = p_uid;
end $$;

-- ② 조 편성 (자기서사 전용)
create table if not exists public.sn_roster(
  class_code text not null references public.sn_classes(code) on delete cascade,
  grp int not null,
  ord int not null,
  name text not null,
  dept text not null default '',
  sid4 text not null default '',
  student uuid references public.sn_profiles(id) on delete set null,
  absent boolean not null default false,
  primary key(class_code, grp, ord)
);
grant select, insert, update, delete on public.sn_roster to authenticated;
alter table public.sn_roster enable row level security;
drop policy if exists snr_all on public.sn_roster;
create policy snr_all on public.sn_roster for all to authenticated using (public.sn_is_teacher()) with check (public.sn_is_teacher());
-- 학생이 로그인하면 같은 분반 · 같은 이름(동명이인은 학번 끝 4자리)의 명단 칸에 연결
create or replace function public.sn_link_roster() returns void
language plpgsql security definer set search_path = public as $$
declare me public.sn_profiles%rowtype; k tid;
begin
  if exists(select 1 from public.sn_roster where student = auth.uid()) then return; end if;
  select * into me from public.sn_profiles where id = auth.uid() and role = 'student';
  if not found then return; end if;
  select r.ctid into k from public.sn_roster r
   where r.class_code = me.class_code and r.student is null
     and regexp_replace(r.name, '\s', '', 'g') = regexp_replace(me.name, '\s', '', 'g')
     and (r.sid4 = '' or me.sid4 = '' or r.sid4 = me.sid4)
     and (r.dept = '' or me.dept = '' or replace(r.dept,' ','') = replace(me.dept,' ',''))
   order by (r.sid4 <> '' and r.sid4 = me.sid4) desc, r.grp, r.ord limit 1;
  if k is not null then update public.sn_roster set student = auth.uid() where ctid = k; end if;
end $$;
create or replace function public.sn_my_group() returns table(grp int, ord int, name text, student uuid, absent boolean, dept text, sid4 text)
language sql stable security definer set search_path = public as $$
  select r2.grp, r2.ord, r2.name, r2.student, r2.absent, r2.dept, r2.sid4
    from public.sn_roster r1 join public.sn_roster r2 on r2.class_code = r1.class_code and r2.grp = r1.grp
   where r1.student = auth.uid() order by r2.ord;
$$;
create or replace function public.sn_class_roster() returns table(grp int, ord int, name text, dept text, absent boolean, sid4 text)
language sql stable security definer set search_path = public as $$
  select r.grp, r.ord, r.name, r.dept, r.absent, r.sid4 from public.sn_roster r
   where r.class_code = public.sn_my_class() order by r.grp, r.ord;
$$;
create or replace function public.sn_same_group(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.sn_roster a join public.sn_roster b on b.class_code = a.class_code and b.grp = a.grp
                 where a.student = auth.uid() and b.student = p);
$$;
-- 어떤 학생의 지정 동료 대상 (같은 조에서 화살표 방향 다음 사람, 결석자는 건너뜀)
create or replace function public.sn_target_for(p uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare me public.sn_roster%rowtype; t uuid;
begin
  select * into me from public.sn_roster where student = p limit 1;
  if not found then return null; end if;
  select student into t from public.sn_roster
   where class_code = me.class_code and grp = me.grp and student is not null and not absent and student <> me.student
   order by (ord <= me.ord), ord limit 1;
  return t;
end $$;

-- ③ 학생 작업 기록 (본인과 교수자만 직접 봄)
create table if not exists public.sn_work(
  owner uuid primary key references public.sn_profiles(id) on delete cascade,
  class_code text,
  share text not null default 'group' check (share in ('group','peer','teacher')),
  mind jsonb not null default '{}',
  manda jsonb not null default '{}',
  imagine jsonb not null default '{}',
  design jsonb not null default '{}',
  essay jsonb not null default '{}',
  plot jsonb not null default '{}',
  essay2 jsonb not null default '{}',
  toon jsonb not null default '{}',
  interview jsonb not null default '{}',
  video jsonb not null default '{}',
  ai jsonb not null default '{}',
  peer jsonb not null default '{}',
  final jsonb not null default '{}',
  tnotes jsonb not null default '{}',
  note text not null default '',
  note_at timestamptz,
  status text not null default '진행 중',
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.sn_work to authenticated;
alter table public.sn_work enable row level security;
drop policy if exists snw_sel on public.sn_work;
create policy snw_sel on public.sn_work for select to authenticated using (owner = auth.uid() or public.sn_is_teacher());
drop policy if exists snw_ins on public.sn_work;
create policy snw_ins on public.sn_work for insert to authenticated with check (owner = auth.uid() and class_code = public.sn_my_class());
drop policy if exists snw_upd on public.sn_work;
create policy snw_upd on public.sn_work for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid() and class_code = public.sn_my_class());
drop policy if exists snw_del on public.sn_work;
create policy snw_del on public.sn_work for delete to authenticated using (owner = auth.uid());

-- ④ 내가 이 학생의 작품을 볼 수 있는지 (공개 범위: 조원 모두 / 지정 동료만 / 교수자만)
create or replace function public.sn_can_see(p uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare s text;
begin
  if p = auth.uid() or public.sn_is_teacher() then return true; end if;
  if not public.sn_same_group(p) then return false; end if;
  select share into s from public.sn_work where owner = p;
  s := coalesce(s, 'group');
  if s = 'group' then return true; end if;
  if s = 'peer' then return public.sn_target_for(auth.uid()) = p; end if;
  return false;
end $$;
drop function if exists public.sn_group_works();
create or replace function public.sn_group_works() returns table(owner uuid, share text, design jsonb, essay jsonb, essay2 jsonb, toon jsonb, interview jsonb, video jsonb, final jsonb)
language sql stable security definer set search_path = public as $$
  select w.owner, w.share, w.design, w.essay, w.essay2, w.toon, w.interview, w.video, w.final
    from public.sn_work w
   where w.owner <> auth.uid() and public.sn_same_group(w.owner) and public.sn_can_see(w.owner);
$$;
create or replace function public.sn_group_shares() returns table(owner uuid, share text)
language sql stable security definer set search_path = public as $$
  select w.owner, w.share from public.sn_work w where w.owner <> auth.uid() and public.sn_same_group(w.owner);
$$;

-- ⑤ 그림 (상상 이미지 · 웹툰 · 다른 사람 그림 · 새 웹툰)
create table if not exists public.sn_image(
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.sn_profiles(id) on delete cascade,
  class_code text,
  kind text not null check (kind in ('imagine','toon','avatar','final')),
  ord int not null default 0,
  data text not null,
  w int, h int,
  created_at timestamptz not null default now()
);
create index if not exists sn_image_owner_idx on public.sn_image(owner, kind, ord);
grant select, insert, update, delete on public.sn_image to authenticated;
alter table public.sn_image enable row level security;
drop policy if exists sni_sel on public.sn_image;
create policy sni_sel on public.sn_image for select to authenticated
  using (owner = auth.uid() or public.sn_is_teacher() or (kind <> 'imagine' and public.sn_can_see(owner)));
drop policy if exists sni_ins on public.sn_image;
create policy sni_ins on public.sn_image for insert to authenticated with check (owner = auth.uid() and class_code = public.sn_my_class() and length(data) < 1500000);
drop policy if exists sni_del on public.sn_image;
create policy sni_del on public.sn_image for delete to authenticated using (owner = auth.uid());

-- ⑥ 동료 피드백 (쓴 사람 · 받은 사람 · 교수자만 봄)
create table if not exists public.sn_fb(
  writer uuid not null references public.sn_profiles(id) on delete cascade,
  author uuid not null references public.sn_profiles(id) on delete cascade,
  kind text not null check (kind in ('text','toon','video','link')),
  body text not null default '',
  designated boolean not null default false,
  class_code text,
  updated_at timestamptz not null default now(),
  primary key(writer, author, kind)
);
grant select, insert, update, delete on public.sn_fb to authenticated;
alter table public.sn_fb enable row level security;
drop policy if exists snf_sel on public.sn_fb;
create policy snf_sel on public.sn_fb for select to authenticated using (writer = auth.uid() or author = auth.uid() or public.sn_is_teacher());
drop policy if exists snf_ins on public.sn_fb;
create policy snf_ins on public.sn_fb for insert to authenticated
  with check (writer = auth.uid() and author <> auth.uid() and class_code = public.sn_my_class() and public.sn_same_group(author));
drop policy if exists snf_upd on public.sn_fb;
create policy snf_upd on public.sn_fb for update to authenticated using (writer = auth.uid()) with check (writer = auth.uid() and public.sn_same_group(author));
drop policy if exists snf_del on public.sn_fb;
create policy snf_del on public.sn_fb for delete to authenticated using (writer = auth.uid());

-- 함수 권한
revoke all on function public.sn_join(text, text, text, text, text), public.sn_reset_password(uuid, text), public.sn_link_roster(), public.sn_my_group(), public.sn_class_roster(),
  public.sn_same_group(uuid), public.sn_target_for(uuid), public.sn_can_see(uuid), public.sn_group_works(), public.sn_group_shares(), public.sn_is_teacher(), public.sn_my_class() from public, anon;
grant execute on function public.sn_join(text, text, text, text, text), public.sn_reset_password(uuid, text), public.sn_link_roster(), public.sn_my_group(), public.sn_class_roster(),
  public.sn_same_group(uuid), public.sn_target_for(uuid), public.sn_can_see(uuid), public.sn_group_works(), public.sn_group_shares(), public.sn_is_teacher(), public.sn_my_class() to authenticated;


notify pgrst, 'reload schema';
