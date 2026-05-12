# 💪 Pulse Tracker

Anotador personal de entrenamiento con análisis IA. Web app simple, instalable como PWA en tu celular, con datos en Supabase y feedback inteligente generado por Claude API.

**Stack**: HTML + CSS + JS vanilla (1 archivo) + Chart.js + Supabase + Edge Function en TypeScript.

## Features

- ✅ **Anotador en tiempo real**: peso × reps por serie, auto-save
- ✅ **Video tutorial por ejercicio**: link directo a YouTube
- ✅ **Última sesión visible**: "última vez 60kg × 7 reps hace 4 días"
- ✅ **Gráficas de progresión**: volumen semanal + peso máximo por ejercicio (Chart.js)
- ✅ **Coach IA de fuerza**: análisis personalizado de tus últimas sesiones
- ✅ **🏃 Tracker de corridas**: wizard rápido de 5 pasos, IA infiere intervalos
- ✅ **Coach IA de running**: feedback de ritmos, progresión, recomendaciones
- ✅ **PWA instalable**: como app nativa en cel
- ✅ **Auth seguro**: magic link, sin passwords

---

## 🚀 Setup completo

El setup tiene 3 partes:
- **Parte A** (obligatoria, 15 min): App básica de fuerza
- **Parte B** (opcional, 10 min): Coach IA con Claude API
- **Parte C** (opcional, 10 min): Tracker de corridas + Coach IA de running

### Parte A — App básica (sigue el setup original)

### Paso 1 — Crear proyecto en Supabase (5 min)

1. Ve a https://supabase.com y crea cuenta (gratis, sin tarjeta).
2. New Project → ponle nombre `pulse-tracker` o lo que quieras.
3. Elige password de la DB (guárdalo, aunque para esta app no lo necesitas).
4. Elige región más cercana (US East funciona para México).
5. Espera ~2 min a que provisione.

### Paso 2 — Correr el schema SQL (1 min)

1. En tu proyecto Supabase: ve a **SQL Editor** (ícono de terminal en sidebar izquierda).
2. Click en "New query".
3. Copia TODO el contenido de `supabase_setup.sql` y pégalo.
4. Click en "Run" (o Ctrl/Cmd + Enter).
5. Verifica que diga "Success. No rows returned". Las tablas y los 18 ejercicios quedaron creados.

Para confirmar, corre:
```sql
select count(*) from public.exercises;
```
Debe devolver `18`.

### Paso 3 — Configurar Auth para magic link (2 min)

1. En Supabase: **Authentication** → **Providers** → asegúrate de que **Email** esté habilitado (viene por default).
2. **Authentication** → **URL Configuration**:
   - **Site URL**: `https://TU-USUARIO.github.io/pulse-tracker/` (cámbialo a tu username y nombre de repo)
   - **Redirect URLs**: agrega la misma URL en la whitelist
   - Si estás probando local también agrega `http://localhost:8000/`

### Paso 4 — Obtener tus credenciales (1 min)

1. **Settings** → **API**.
2. Copia y guarda en un bloc:
   - **Project URL** (algo como `https://xxxxxxxx.supabase.co`)
   - **anon public key** (empieza con `eyJ...`, es la KEY pública, segura para frontend)

⚠️ **NO uses la `service_role` key** — esa es secreta. Solo `anon public`.

### Paso 5 — Subir a GitHub Pages (5 min)

```bash
# En tu máquina
cd ruta/donde/quieras/el/repo
git init pulse-tracker
cd pulse-tracker

# Copia aquí los 4 archivos:
# - index.html
# - manifest.json
# - sw.js
# - supabase_setup.sql (opcional, solo referencia)

git add .
git commit -m "Initial pulse tracker"

# Crea el repo en github.com/new (público), llámalo pulse-tracker
git remote add origin https://github.com/TU-USUARIO/pulse-tracker.git
git branch -M main
git push -u origin main
```

Luego en GitHub:
1. Repo → **Settings** → **Pages** (sidebar izquierda).
2. **Source**: Deploy from a branch.
3. **Branch**: `main`, folder: `/ (root)`. Save.
4. Espera ~1 min. Tu URL será: `https://TU-USUARIO.github.io/pulse-tracker/`

### Paso 6 — Primer uso (1 min)

1. Abre `https://TU-USUARIO.github.io/pulse-tracker/` en el cel.
2. Te va a pedir la **URL de Supabase** y la **anon key** (las del paso 4). Pégalas y guarda. Esto se queda en localStorage de tu navegador, NO se sube a ningún lado.
3. Ahora te pide email para el magic link. Pon tu email, click "Enviar".
4. Revisa tu inbox, abre el email de Supabase, click en el link.
5. Te lleva de vuelta a la app, ya autenticado. **Listo.**

### Paso 7 — Instalar como app en tu cel

**Android (Chrome):**
- Menú ⋮ → "Agregar a pantalla de inicio" / "Install app".
- Aparece el ícono 💪 en tu home como app nativa.

**iOS (Safari):**
- Botón compartir (cuadrado con flecha) → "Add to Home Screen".

Una vez instalada, abre sin barra de URL, full screen, como app real.

---

## 🎯 Cómo se usa

- **Tab "Hoy"**: el día se selecciona automático según día de la semana (martes = Push, jueves = Pull, sábado = Complemento). Puedes cambiar manualmente si entrenaste otro día.
- **Tap en el ejercicio**: expande la card. Ves:
  - Link al video de YouTube
  - Notas técnicas
  - "Última vez: 60 kg × 7 reps (hace 4 días)" — para saber qué peso usar hoy
  - Filas para cada serie: pones peso, reps, y tocas el ✓ verde cuando completaste
- **Auto-save**: cualquier cambio se guarda en Supabase al momento. Si pierdes conexión a media sesión, los datos quedan en el campo y se sincronizan al recuperar.
- **Tab "Historial"**: las últimas 30 sesiones con resumen (series · reps · volumen total en kg).

---

## 🔧 Probar local antes de subir

```bash
cd pulse-tracker
python3 -m http.server 8000
# Abre http://localhost:8000
```

(Service worker no funciona en `file://`, necesitas un servidor.)

---

## 🐛 Troubleshooting

**"Error: Invalid API key"** → revisa que copiaste la `anon public`, no la `service_role`.

**Magic link no llega** → revisa spam, y asegúrate de que en Supabase Auth → URL Config tengas tu URL de GitHub Pages whitelisted.

**Datos no guardan** → abre DevTools (F12 en desktop) → Console. Si ves error de RLS, revisa que las policies del SQL se hayan creado bien. Vuelve a correr `supabase_setup.sql` si dudas (es idempotente para el schema, pero `truncate` borra los ejercicios y los recrea).

**Quiero cambiar mis credenciales de Supabase** → DevTools → Application → Local Storage → borra `pulse_tracker_config`. Recarga.

---

## 🤖 Parte B — Setup del Coach IA (opcional)

Si quieres que la app te dé análisis personalizados de tus sesiones (la pestaña 💡), sigue las instrucciones detalladas en:

📄 **`supabase/functions/analyze-workouts/README.md`**

Resumen ultra-rápido:
1. Instala Supabase CLI: `brew install supabase/tap/supabase` (o equivalente)
2. `supabase login` y `supabase link --project-ref TU_REF`
3. Crea cuenta en https://console.anthropic.com → API Keys → copia la key
4. `supabase secrets set ANTHROPIC_API_KEY=sk-ant-tu-key`
5. `supabase functions deploy analyze-workouts`

**Costo**: ~$0.018 USD por análisis. Con los $5 USD de bienvenida que da Anthropic = ~280 análisis (años de uso).

**¿Por qué Edge Function en vez de llamar directo a Claude desde el HTML?** Porque el repo es público en GitHub — si la API key estuviera en el JavaScript del navegador, cualquier persona podría leerla y gastarte los créditos. La Edge Function mantiene la key escondida como secret en Supabase.

---

## 🏃 Parte C — Tracker de corridas (opcional)

### 1) Correr el SQL adicional

En el SQL Editor de Supabase, ejecuta el contenido de `supabase_runs_setup.sql`. Crea las tablas `runs` y `run_intervals` con sus policies de RLS.

Verifica con:
```sql
select count(*) from public.runs;            -- 0
select count(*) from public.run_intervals;   -- 0
```

### 2) Deploy de las 2 Edge Functions nuevas

```bash
# Asumiendo que ya tienes supabase CLI y secrets configurados de la Parte B
supabase functions deploy parse-run
supabase functions deploy analyze-runs
```

### 3) Listo

Abre el tab **🏃** en la app. Botón "Empezar" → wizard de 5 pasos:

1. **Tipo de sesión**: Continua, Intervalos, Trote suave, Otra
2. **Stats**: distancia (km) + duración (mm:ss)
3. **Sensación**: 😄 / 👍 / 😐 / 😩
4. **Intervalos** (solo si elegiste "Intervalos"): número de bloques + duración aprox
5. **Notas** (opcional): clima, dolor, lo que sea

Al guardar, la IA infiere los intervalos detallados (warmup, bloques de correr/caminar, cooldown) y los guarda en la DB. Después puedes usar el botón "Analizar mis corridas" para obtener feedback IA específico para running.

**Costos:** mismo orden de magnitud que el coach de fuerza — ~$0.01-0.02 por análisis. Los $5 USD iniciales rinden mucho.

---

## 📁 Estructura del repo

```
pulse-tracker/
├── index.html                       ← Toda la app (HTML + CSS + JS)
├── manifest.json                    ← PWA manifest
├── sw.js                            ← Service worker
├── supabase_setup.sql               ← Schema fuerza (correr 1 vez)
├── supabase_runs_setup.sql          ← Schema corridas (correr 1 vez si quieres Parte C)
├── README.md                        ← Este archivo
└── supabase/
    └── functions/
        ├── analyze-workouts/
        │   ├── index.ts             ← Coach IA de fuerza
        │   └── README.md            ← Setup detallado
        ├── analyze-runs/
        │   └── index.ts             ← Coach IA de running
        └── parse-run/
            └── index.ts             ← Parsea wizard de corrida → estructura DB
```

---

## 🛠 Roadmap (ideas para después)

- [x] Gráfica de progresión por ejercicio (peso vs tiempo) ✓
- [x] Volumen semanal ✓
- [x] Análisis IA de las últimas sesiones ✓
- [ ] Cronómetro de descanso integrado (basado en el campo `rest` de cada ejercicio)
- [ ] Notas libres por sesión ("hoy me sentí pesado del lunes")
- [ ] Export a CSV / backup local
- [ ] Selector de fecha en historial (no solo últimas 30)
- [ ] PWA con sync offline real (Background Sync API)

---

Hecho para Ramón. 💪
