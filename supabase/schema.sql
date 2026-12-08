-- SEOpardy · Inbound Marketing y SEO (UNIR)
-- Idempotente: puede ejecutarse en un proyecto nuevo o re-ejecutarse sin errores.

create table if not exists teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  score int not null default 0,
  group_num int not null default 1 check (group_num in (1, 2)),
  is_finalist boolean not null default false,
  created_at timestamptz not null default now()
);

alter table teams add column if not exists group_num int not null default 1;
alter table teams add column if not exists is_finalist boolean not null default false;

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references teams(id) on delete cascade,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (team_id, name)
);

alter table members add column if not exists is_active boolean not null default true;

create table if not exists game_state (
  id int primary key default 1 check (id = 1),
  round int not null default 1 check (round in (1, 2, 3)),
  phase text not null default 'lobby',
  buzzer_mode text not null default 'rotation' check (buzzer_mode in ('rotation', 'free')),
  current_question_id text,
  buzzed_team_id uuid,
  buzzed_member_name text,
  locked_out jsonb not null default '[]',
  used jsonb not null default '[]',
  daily_doubles jsonb not null default '[]',
  dd_wager int,
  dd_team_id uuid,
  question_counter int not null default 0,
  last_result text,
  revealed_answer text,
  revealed_explanation text,
  final_ready jsonb not null default '{"wagers":[],"answers":[]}',
  final_results jsonb,
  updated_at timestamptz not null default now()
);

alter table game_state add column if not exists buzzer_mode text not null default 'rotation';
alter table game_state add column if not exists revealed_explanation text;
alter table game_state add column if not exists final_ready jsonb not null default '{"wagers":[],"answers":[]}';
alter table game_state add column if not exists final_results jsonb;

-- Apuestas y respuestas secretas de la Apuesta Final (solo servidor).
create table if not exists final_submissions (
  team_id uuid primary key references teams(id) on delete cascade,
  wager int,
  answer text,
  updated_at timestamptz not null default now()
);

insert into game_state (id) values (1) on conflict do nothing;

-- Seguridad: lectura pública (anon) en tablas de estado/equipos; escritura solo con service role.
-- final_submissions NO tiene política de lectura pública para mantener secretas apuestas y respuestas.
alter table teams enable row level security;
alter table members enable row level security;
alter table game_state enable row level security;
alter table final_submissions enable row level security;

drop policy if exists "lectura publica teams" on teams;
create policy "lectura publica teams" on teams for select using (true);

drop policy if exists "lectura publica members" on members;
create policy "lectura publica members" on members for select using (true);

drop policy if exists "lectura publica game_state" on game_state;
create policy "lectura publica game_state" on game_state for select using (true);

-- Tiempo real: publicar cambios de las tres tablas públicas (seguro si ya existían).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'teams'
  ) then
    alter publication supabase_realtime add table teams;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'members'
  ) then
    alter publication supabase_realtime add table members;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_state'
  ) then
    alter publication supabase_realtime add table game_state;
  end if;
end $$;

-- Permisos explícitos de tabla en PostgreSQL (evita error 42501 permission denied en proyectos nuevos).
grant usage on schema public to anon, authenticated, service_role;
grant select on table public.teams, public.members, public.game_state to anon, authenticated;
grant all privileges on table public.teams, public.members, public.game_state, public.final_submissions to service_role;

-- Función atómica de buzzer: valida y asigna el turno en un solo viaje a la BD.
create or replace function public.try_buzz(
  p_team_id uuid,
  p_member_id uuid,
  p_relay boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  st public.game_state%rowtype;
  tm public.teams%rowtype;
  caller public.members%rowtype;
  active_member public.members%rowtype;
  active_count int;
  idx int;
begin
  select * into st from public.game_state where id = 1 for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;

  select * into tm from public.teams where id = p_team_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_in_round');
  end if;

  if (st.round = 1 and tm.group_num <> 1)
     or (st.round = 2 and tm.group_num <> 2)
     or (st.round = 3 and not tm.is_finalist) then
    return jsonb_build_object('ok', false, 'reason', 'not_in_round');
  end if;

  if st.phase <> 'buzzer_open' then
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;

  if coalesce(st.locked_out, '[]'::jsonb) ? p_team_id::text then
    return jsonb_build_object('ok', false, 'reason', 'locked');
  end if;

  select * into caller
  from public.members
  where id = p_member_id and team_id = p_team_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_members');
  end if;

  if coalesce(st.buzzer_mode, 'rotation') = 'rotation' and not coalesce(p_relay, false) then
    select count(*) into active_count
    from public.members
    where team_id = p_team_id and is_active = true;

    if active_count > 0 then
      idx := mod(greatest(st.question_counter, 0), active_count);
      select * into active_member
      from public.members
      where team_id = p_team_id and is_active = true
      order by created_at asc, id asc
      offset idx limit 1;
    else
      select count(*) into active_count
      from public.members
      where team_id = p_team_id;

      if active_count = 0 then
        return jsonb_build_object('ok', false, 'reason', 'no_members');
      end if;

      idx := mod(greatest(st.question_counter, 0), active_count);
      select * into active_member
      from public.members
      where team_id = p_team_id
      order by created_at asc, id asc
      offset idx limit 1;
    end if;

    if active_member.id <> p_member_id then
      return jsonb_build_object(
        'ok', false,
        'reason', 'not_your_turn',
        'activeName', active_member.name
      );
    end if;
  end if;

  update public.game_state
  set phase = 'answering',
      buzzed_team_id = p_team_id,
      buzzed_member_name = caller.name,
      updated_at = now()
  where id = 1
    and phase = 'buzzer_open'
    and buzzed_team_id is null;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'too_late');
  end if;

  return jsonb_build_object('ok', true, 'memberName', caller.name);
end;
$$;

revoke all on function public.try_buzz(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.try_buzz(uuid, uuid, boolean) to service_role;
