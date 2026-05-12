-- =====================================================================
-- GYM TRACKER — Schema completo para Supabase
-- Ejecuta este script COMPLETO en: Supabase Dashboard > SQL Editor > New query
-- =====================================================================

-- =====================================================================
-- 1) TABLAS
-- =====================================================================

-- Catálogo de ejercicios (los 18 de tu rutina)
create table if not exists public.exercises (
    id            bigint generated always as identity primary key,
    day           text not null check (day in ('push','pull','complement')),
    order_idx     int  not null,
    name          text not null,
    target_sets   text not null,        -- ej: "4"
    target_reps   text not null,        -- ej: "6-8"
    rest          text not null,        -- ej: "2-3 min"
    notes         text not null,
    video_url     text not null,
    video_channel text not null
);

-- Sesiones de entrenamiento (una fila por día que entrenas)
create table if not exists public.workouts (
    id          uuid primary key default gen_random_uuid(),
    user_id     uuid not null references auth.users(id) on delete cascade,
    workout_date date not null default current_date,
    day_type    text not null check (day_type in ('push','pull','complement')),
    notes       text,
    created_at  timestamptz not null default now()
);

-- Cada serie efectiva registrada
create table if not exists public.sets (
    id           uuid primary key default gen_random_uuid(),
    workout_id   uuid not null references public.workouts(id) on delete cascade,
    exercise_id  bigint not null references public.exercises(id),
    set_number   int  not null,
    weight_kg    numeric(6,2),
    reps         int,
    completed    boolean not null default false,
    created_at   timestamptz not null default now()
);

-- Índices para queries comunes
create index if not exists idx_workouts_user_date on public.workouts(user_id, workout_date desc);
create index if not exists idx_sets_workout on public.sets(workout_id);
create index if not exists idx_sets_exercise on public.sets(exercise_id, created_at desc);

-- =====================================================================
-- 2) ROW LEVEL SECURITY (RLS)
-- Cada usuario solo ve sus propios workouts/sets.
-- exercises es lectura pública (catálogo).
-- =====================================================================

alter table public.exercises enable row level security;
alter table public.workouts  enable row level security;
alter table public.sets      enable row level security;

-- Exercises: cualquiera autenticado puede leer
drop policy if exists "exercises_read_all" on public.exercises;
create policy "exercises_read_all"
on public.exercises
for select
to authenticated
using (true);

-- Workouts: solo el dueño
drop policy if exists "workouts_owner_all" on public.workouts;
create policy "workouts_owner_all"
on public.workouts
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Sets: solo el dueño del workout asociado
drop policy if exists "sets_owner_all" on public.sets;
create policy "sets_owner_all"
on public.sets
for all
to authenticated
using (
    exists (
        select 1 from public.workouts w
        where w.id = sets.workout_id and w.user_id = auth.uid()
    )
)
with check (
    exists (
        select 1 from public.workouts w
        where w.id = sets.workout_id and w.user_id = auth.uid()
    )
);

-- =====================================================================
-- 3) SEED — Los 18 ejercicios de tu rutina
-- =====================================================================

-- Limpia si ya existían (idempotente)
truncate table public.exercises restart identity cascade;

insert into public.exercises (day, order_idx, name, target_sets, target_reps, rest, notes, video_url, video_channel) values
-- PUSH (martes)
('push', 1, 'Press de banca con barra', '4', '6-8', '2-3 min',
 'El movimiento rey del pecho. Calienta progresivo: barra, 40%, 60%, 80% antes de series efectivas. Pies firmes en el piso, escápulas retraídas, leve arco lumbar natural.',
 'https://www.youtube.com/watch?v=vcBig73ojpE', 'Jeff Nippard'),

('push', 2, 'Press inclinado con mancuernas (30°)', '4', '8-10', '2 min',
 'Pecho superior, la zona más visible. Banco a 30° (no más). Mancuernas leve hacia adentro arriba, no choques. Busca estiramiento abajo controlado.',
 'https://www.youtube.com/watch?v=hChjZQhX1Ls', 'ScottHermanFitness'),

('push', 3, 'Aperturas en polea (cable fly)', '3', '12-15', '60-90 seg',
 'Aislamiento. Codos ligeramente flexionados, NO cambia el ángulo durante el movimiento. Squeeze al juntar las manos al frente. Polea baja para pecho alto, polea alta para pecho bajo.',
 'https://www.youtube.com/watch?v=uPiDTAvW0Yo', 'Muscle & Strength'),

('push', 4, 'Press militar con mancuernas sentado', '4', '8-10', '2 min',
 'Hombro frontal/medio. Banco con respaldo recto. Mancuernas en línea con orejas abajo, NO choques arriba. Si duele el hombro, prueba con palmas neutras (martillo).',
 'https://www.youtube.com/shorts/NZsldrqqca8', 'Jeff Nippard'),

('push', 5, 'Elevaciones laterales con mancuernas', '3', '12-15', '60-90 seg',
 'Ancho visual de hombro. Leve inclinación al frente, codos ligeramente flexionados. Sube hasta altura del hombro, controla la bajada 2 segundos. Mejor ligero y técnico que pesado y con impulso.',
 'https://www.youtube.com/shorts/HeovYNoZDRg', 'Jeff Nippard'),

('push', 6, 'Fondos en paralelas', '3', '8-12', '2 min',
 'Tríceps + pecho inferior. Torso ligeramente inclinado al frente para más pecho, vertical para más tríceps. Si pesan mucho, usa máquina asistida. Si son fáciles, agrega peso con cinturón.',
 'https://www.youtube.com/watch?v=U2qlLldx3jM', 'Calisthenic Movement'),

-- PULL (jueves)
('pull', 1, 'Dominadas o jalón al pecho (agarre amplio)', '4', '6-10', '2-3 min',
 'Ancho de espalda. Si haces dominadas, usa asistencia (banda o máquina) hasta llegar a 8 reps limpias. Jalón al pecho: pecho arriba, tira hacia clavícula, no atrás de la cabeza.',
 'https://www.youtube.com/watch?v=A77hAjcpN1s', 'ScottHermanFitness'),

('pull', 2, 'Remo con barra inclinado', '4', '8-10', '2-3 min',
 'Grosor de espalda media. Cadera atrás, torso a ~45°, espalda neutra (no redondeada). Tira hacia el ombligo, codos cerca del cuerpo. Si la lumbar se cansa, alterna con remo en máquina.',
 'https://www.youtube.com/watch?v=G837uhx1jeA', 'PictureFit'),

('pull', 3, 'Remo sentado en polea (agarre neutro cerrado)', '3', '10-12', '90 seg',
 'Espalda media/baja. Pecho arriba, hombros atrás antes de tirar. Lleva el agarre a la parte baja de las costillas, NO al estómago. Squeeze 1 segundo arriba.',
 'https://www.youtube.com/watch?v=A77hAjcpN1s', 'ScottHermanFitness'),

('pull', 4, 'Pull-over con polea o mancuerna', '3', '12-15', '60-90 seg',
 'Dorsal, estiramiento profundo. Si es con polea: parado, brazos casi rectos, tira desde arriba hasta los muslos sin doblar codos. Si es con mancuerna: acostado en banco, brazos rectos, baja por encima de la cabeza.',
 'https://www.youtube.com/watch?v=hsEKg3M45dc', 'Buff Dudes'),

('pull', 5, 'Curl con barra Z', '4', '8-10', '90 seg',
 'Bícep grueso. Codos pegados al cuerpo, NO los muevas hacia adelante. Sube en 1 segundo, squeeze, baja en 2-3 segundos. Sin impulso de lumbar, si no puedes baja el peso.',
 'https://www.youtube.com/watch?v=wGi7k6JGs1k', 'Muscle & Strength'),

('pull', 6, 'Face pulls (jalón a la cara con cuerda)', '3', '15', '60 seg',
 'Salud de hombro, NO negociable con tanto press. Polea a altura de cara, cuerda con palmas hacia abajo. Tira separando las manos hacia las orejas, codos altos. Squeeze posterior del hombro.',
 'https://www.youtube.com/watch?v=7bLivsAhDFY', 'ScottHermanFitness'),

-- COMPLEMENT (sábado)
('complement', 1, 'Peso muerto rumano con mancuernas', '4', '10-12', '2 min',
 'Isquios/glúteo. Rodillas leve flexión FIJA (no se mueven), cadera atrás, mancuernas rozando piernas. Baja hasta sentir estiramiento en isquios. NO PESADO, prioriza técnica.',
 'https://www.youtube.com/watch?v=uhghy9pFIPY', 'E3 Rehab'),

('complement', 2, 'Hip thrust en máquina o barra', '4', '10-12', '90 seg',
 'Glúteo específico. Espalda alta apoyada en banco, barra/pad sobre cadera, pies firmes. Sube hasta línea recta hombro-cadera-rodilla. Squeeze de glúteo 1 segundo arriba. Costillas abajo, no hiperextiendas.',
 'https://www.youtube.com/watch?v=2SHsk9AzdjA', 'Buff Dudes'),

('complement', 3, 'Aducción/abducción en máquina', '3', '15', '60 seg',
 'Lo que el funcional no toca. 1 serie aducción (juntar), 1 serie abducción (separar), alternando. Rango completo, sin rebotes. Buen calentador de cadera.',
 'https://www.youtube.com/watch?v=ZeTDw87ZMC4', 'ScottHermanFitness'),

('complement', 4, 'Pallof press en polea', '3', '10 c/lado', '60 seg',
 'Anti-rotación, oro puro para core. Polea a altura de pecho, parado de costado. Sostén el agarre con ambas manos al pecho, EMPUJA al frente resistiendo la rotación. La polea quiere torcer tu torso: tu core lo impide.',
 'https://www.youtube.com/watch?v=AH_QZLm_0-s', 'Squat University'),

('complement', 5, 'Rotación externa con mancuerna (manguito)', '3', '12', '45-60 seg',
 'Salud de hombro, prevención de lesión. Codo pegado al costado a 90°, mancuerna LIGERA (2-5 kg). Rota el antebrazo hacia afuera sin mover el codo. Lento y controlado, esto es PREVENCIÓN no fuerza.',
 'https://www.youtube.com/watch?v=KVl05PXTeiI', 'Athlean-X'),

('complement', 6, 'Cardio LISS (opcional)', '1', '15-20 min', '—',
 'Caminadora inclinada (12-15% incline, 5-6 km/h) o bici elíptica. Ritmo conversacional (puedes hablar sin jadear). Suma déficit calórico sin canibalizar recuperación. SKIP si te sientes cansado.',
 'https://www.youtube.com/watch?v=YeNVo3RkBck', 'Adam Husler');

-- =====================================================================
-- LISTO. Verifica con: select count(*) from public.exercises;  -> 18
-- =====================================================================
