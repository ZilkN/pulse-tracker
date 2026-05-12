# Edge Function: analyze-workouts

Esta función vive en Supabase y se encarga de llamar a Claude API con tu API key **escondida como secret**, NUNCA expuesta al cliente.

## Deploy (primera vez, ~10 min)

### 1) Instalar Supabase CLI

**macOS:**
```bash
brew install supabase/tap/supabase
```

**Windows:**
```bash
scoop install supabase
# o con: npm install -g supabase
```

**Linux:**
```bash
curl -fsSL https://supabase.com/install.sh | sh
```

Verifica: `supabase --version`

### 2) Login y link al proyecto

```bash
# Abre navegador para autorizar
supabase login

# En la carpeta del repo (donde está la carpeta supabase/)
cd pulse-tracker
supabase link --project-ref TU_PROJECT_REF
```

> ¿Dónde encuentras `TU_PROJECT_REF`? En Supabase Dashboard → Settings → General → "Reference ID". Es un string como `xyzabc123456`.

### 3) Obtener tu API key de Claude

1. Ve a https://console.anthropic.com
2. Crea cuenta (recibes ~$5 USD de crédito de bienvenida)
3. Settings → API Keys → **Create Key**
4. Cópiala (empieza con `sk-ant-...`). **GUÁRDALA bien, no se vuelve a mostrar.**

### 4) Configurar la API key como secret

```bash
supabase secrets set ANTHROPIC_API_KEY=sk-ant-tu-key-aqui
```

Verificar que se guardó:
```bash
supabase secrets list
```

> Las secrets viven encriptadas en Supabase. Solo tu Edge Function puede leerlas. Nunca aparecen en logs ni respuestas.

### 5) Deploy de la función

```bash
supabase functions deploy analyze-workouts
```

Espera ~30 segundos. Cuando termine te muestra la URL pública de la función, algo así:
```
https://TU_PROJECT_REF.supabase.co/functions/v1/analyze-workouts
```

Esa URL es pública pero la función requiere auth (JWT de Supabase), entonces sin login no se puede usar.

### 6) Probar que funciona

Desde la app web: ve al tab "💡 IA Coach" y dale al botón. Si te da error, revisa logs:

```bash
supabase functions logs analyze-workouts --tail
```

## Costos esperados

- Sonnet 4.5: $3 input / $15 output por millón de tokens
- Cada análisis usa ~3K input + ~600 output tokens
- Costo por análisis: ~$0.018 USD (1.8 centavos)
- **Con $5 de bienvenida: ~280 análisis gratis** (más de 5 años usando 1 vez por semana)

## Troubleshooting

**`Error: Missing Authorization header`** → la app no te logueó bien. Cierra sesión y vuelve a entrar.

**`Claude API error: 401`** → tu API key está mal o no se guardó. Vuelve a correr `supabase secrets set ANTHROPIC_API_KEY=sk-ant-xxx`.

**`Claude API error: 429`** → rate limit. Espera 1 minuto.

**`Claude API error: 400`** → revisa logs con `supabase functions logs analyze-workouts --tail` para ver el detalle.

**Quiero ver cuánto he gastado** → Console de Anthropic → Usage.

## Editar el system prompt (la "personalidad" del coach)

Si quieres que Claude responda diferente (más serio, más bromista, en otro idioma, otro enfoque), edita `index.ts` línea ~21 (`SYSTEM_PROMPT`) y re-deploya:

```bash
supabase functions deploy analyze-workouts
```
