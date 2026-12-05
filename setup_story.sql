-- =====================================================================
-- 나를 쓰다, 그리다, 만나다 · AI와 함께하는 자기서사 글쓰기 프로그램 (한라대학교 비교과)
-- 추가 설정: 한라대 〈사고와 표현〉 홈페이지와 같은 Supabase 프로젝트에 표만 더 만듭니다.
--   (가입·로그인·분반·조 편성 기능은 그 프로젝트에 이미 있는 것을 함께 씁니다)
-- 사용법: 이 파일 전체를 Supabase > SQL Editor > New query 에 붙여 넣고 Run.
--         여러 번 실행해도 안전합니다. 고칠 곳은 없습니다.
-- Copyright © 2026 선민서
-- =====================================================================
set check_function_bodies = off;

-- ① 학생 작업 기록 (본인과 교수자만 직접 봄. 조원에게는 아래 함수로 공개 범위에 맞는 부분만 보임)
create table if not exists public.sn_work(
  owner uuid primary key references public.profiles(id) on delete cascade,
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
alter table public.sn_work add column if not exists plot jsonb not null default '{}';
alter table public.sn_work add column if not exists essay2 jsonb not null default '{}';
alter table public.sn_work add column if not exists tnotes jsonb not null default '{}';
grant select, insert, update, delete on public.sn_work to authenticated;
alter table public.sn_work enable row level security;
drop policy if exists snw_sel on public.sn_work;
create policy snw_sel on public.sn_work for select to authenticated using (owner = auth.uid() or public.is_teacher());
drop policy if exists snw_ins on public.sn_work;
create policy snw_ins on public.sn_work for insert to authenticated with check (owner = auth.uid() and class_code = public.my_class());
drop policy if exists snw_upd on public.sn_work;
create policy snw_upd on public.sn_work for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid() and class_code = public.my_class());
drop policy if exists snw_del on public.sn_work;
create policy snw_del on public.sn_work for delete to authenticated using (owner = auth.uid());

-- ② 같은 조인지
create or replace function public.sn_same_group(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.roster a join public.roster b
                  on b.class_code = a.class_code and b.grp = a.grp
                 where a.student = auth.uid() and b.student = p);
$$;
-- ③ 어떤 학생의 지정 동료 대상 (같은 조에서 화살표 방향 다음 사람, 결석자는 건너뜀)
create or replace function public.sn_target_for(p uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare me public.roster%rowtype; t uuid;
begin
  select * into me from public.roster where student = p limit 1;
  if not found then return null; end if;
  select student into t from public.roster
   where class_code = me.class_code and grp = me.grp and student is not null and not absent and student <> me.student
   order by (ord <= me.ord), ord limit 1;
  return t;
end $$;
-- ④ 내가 이 학생의 작품을 볼 수 있는지 (공개 범위: 조원 모두 / 지정 동료만 / 교수자만)
create or replace function public.sn_can_see(p uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare s text;
begin
  if p = auth.uid() or public.is_teacher() then return true; end if;
  if not public.sn_same_group(p) then return false; end if;
  select share into s from public.sn_work where owner = p;
  s := coalesce(s, 'group');
  if s = 'group' then return true; end if;
  if s = 'peer' then return public.sn_target_for(auth.uid()) = p; end if;
  return false;
end $$;
-- ⑤ 우리 조 작품 모음 (보이는 사람 것만, 공유용 칸만. 마인드맵·만다라트·AI 판단·교수자에게 한 말은 주지 않음)
drop function if exists public.sn_group_works();
create or replace function public.sn_group_works() returns table(owner uuid, share text, design jsonb, essay jsonb, essay2 jsonb, toon jsonb, interview jsonb, video jsonb, final jsonb)
language sql stable security definer set search_path = public as $$
  select w.owner, w.share, w.design, w.essay, w.essay2, w.toon, w.interview, w.video, w.final
    from public.sn_work w
   where w.owner <> auth.uid() and public.sn_same_group(w.owner) and public.sn_can_see(w.owner);
$$;
-- 공개 범위만 (보이지 않는 조원을 '공개 안 함'으로 표시하는 데 씀)
create or replace function public.sn_group_shares() returns table(owner uuid, share text)
language sql stable security definer set search_path = public as $$
  select w.owner, w.share from public.sn_work w where w.owner <> auth.uid() and public.sn_same_group(w.owner);
$$;
revoke all on function public.sn_same_group(uuid), public.sn_target_for(uuid), public.sn_can_see(uuid), public.sn_group_works(), public.sn_group_shares() from public, anon;
grant execute on function public.sn_same_group(uuid), public.sn_target_for(uuid), public.sn_can_see(uuid), public.sn_group_works(), public.sn_group_shares() to authenticated;

-- ⑥ 그림 (상상 이미지 · 웹툰 · 미래의 나 캐릭터 · 최종 웹툰). 휴대폰에서 줄인 그림을 글자 형태로 저장
create table if not exists public.sn_image(
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.profiles(id) on delete cascade,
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
  using (owner = auth.uid() or public.is_teacher() or (kind <> 'imagine' and public.sn_can_see(owner)));
drop policy if exists sni_ins on public.sn_image;
create policy sni_ins on public.sn_image for insert to authenticated with check (owner = auth.uid() and class_code = public.my_class() and length(data) < 1500000);
drop policy if exists sni_upd on public.sn_image;
create policy sni_upd on public.sn_image for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists sni_del on public.sn_image;
create policy sni_del on public.sn_image for delete to authenticated using (owner = auth.uid());

-- ⑦ 동료 피드백 (쓴 사람 · 받은 사람 · 교수자만 봄)
create table if not exists public.sn_fb(
  writer uuid not null references public.profiles(id) on delete cascade,
  author uuid not null references public.profiles(id) on delete cascade,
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
create policy snf_sel on public.sn_fb for select to authenticated using (writer = auth.uid() or author = auth.uid() or public.is_teacher());
drop policy if exists snf_ins on public.sn_fb;
create policy snf_ins on public.sn_fb for insert to authenticated
  with check (writer = auth.uid() and author <> auth.uid() and class_code = public.my_class() and public.sn_same_group(author));
drop policy if exists snf_upd on public.sn_fb;
create policy snf_upd on public.sn_fb for update to authenticated using (writer = auth.uid()) with check (writer = auth.uid() and public.sn_same_group(author));
drop policy if exists snf_del on public.sn_fb;
create policy snf_del on public.sn_fb for delete to authenticated using (writer = auth.uid());

notify pgrst, 'reload schema';
