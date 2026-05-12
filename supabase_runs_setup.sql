-- =====================================================================
-- PULSE TRACKER — Schema de corridas (Fase 2)
-- Ejecuta este script DESPUÉS del supabase_setup.sql original
-- =====================================================================

-- =====================================================================
-- 1) TABLAS
-- =====================================================================

-- Una sesión de corrida (continua, intervalos, trote, etc.)
create table if not exists public.runs (
    id                  uuid primary key default gen_random_uuid(),
    user_id             uuid not null references auth.users(id) on delete cascade,
    run_date            date not null default current_date,
    workout_type        text not null check (workout_type in ('continuous','intervals','easy','other')),
    total_distance_km   numeric(6,2),       -- ej: 3.50
    total_duration_sec  int,                -- ej: 1800 (30 min)
    avg_pace_sec_per_km int,                -- ej: 514 (8:34/km)
    feeling             text check (feeling in ('great','good','normal','tough')),
    notes               text,
    raw_input           jsonb,              -- lo que el usuario respondió en el wizard (para audit)
    created_at          timestamptz not null default now()
);

-- Cada vuelta/intervalo (opcional; puede que el usuario no detalle)
create table if not exists public.run_intervals (
    id              uuid primary key default gen_random_uuid(),
    run_id          uuid not null references public.runs(id) on delete cascade,
    interval_num    int not null,
    interval_type   text not null check (interval_type in ('run','walk','warmup','cooldown')),
    distance_km     numeric(5,3),
    duration_sec    int,
    pace_sec_per_km int,
    inferred        boolean not null default false,   -- true = lo calculó la IA, false = manual
    created_at      timestamptz not null default now()
);

-- Índices
create index if not exists idx_runs_user_date on public.runs(user_id, run_date desc);
create index if not exists idx_intervals_run on public.run_intervals(run_id, interval_num);

-- =====================================================================
-- 2) ROW LEVEL SECURITY
-- =====================================================================

alter table public.runs           enable row level security;
alter table public.run_intervals  enable row level security;

drop policy if exists "runs_owner_all" on public.runs;
create policy "runs_owner_all"
on public.runs
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "intervals_owner_all" on public.run_intervals;
create policy "intervals_owner_all"
on public.run_intervals
for all
to authenticated
using (
    exists (select 1 from public.runs r where r.id = run_intervals.run_id and r.user_id = auth.uid())
)
with check (
    exists (select 1 from public.runs r where r.id = run_intervals.run_id and r.user_id = auth.uid())
);

-- =====================================================================
-- LISTO. Verifica:
--   select count(*) from public.runs;            -> 0 (todavía sin data)
--   select count(*) from public.run_intervals;   -> 0
-- =====================================================================
