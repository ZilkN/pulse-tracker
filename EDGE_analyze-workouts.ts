// Supabase Edge Function: analyze-workouts
// Llama a Claude API para dar feedback de las últimas sesiones del usuario.
//
// Deploy:
//   1. supabase login
//   2. supabase link --project-ref TU_PROJECT_REF
//   3. supabase secrets set ANTHROPIC_API_KEY=sk-ant-xxx
//   4. supabase functions deploy analyze-workouts --no-verify-jwt=false
//
// La función requiere JWT (auth) — solo usuarios logueados pueden llamarla.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// =====================================================================
// CONFIG
// =====================================================================
const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-sonnet-4-5-20250929"; // Sonnet: balance perfecto costo/calidad para feedback
const MAX_TOKENS = 1500;

// CORS — ajusta el origin a tu GitHub Pages URL si quieres restringir
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// =====================================================================
// SYSTEM PROMPT — el "skill" del coach
// =====================================================================
const SYSTEM_PROMPT = `Eres un coach personal de entrenamiento de fuerza experto, hablando directamente con Ramon en español mexicano casual y directo. Tu trabajo es analizar sus últimas sesiones de gimnasio y darle feedback breve, útil y honesto.

CONTEXTO SOBRE RAMON:
- Practice Manager .NET en Apex Systems, 36 años, lleva años entrenando
- Post-bariátrico (manga gástrica, 3 años estable), meta actual: bajar 1.5kg/mes
- Entrena 6 días/semana: funcional Pulse (L-M-V), correr Runna (L-M-V), gym tradicional (M-J-S)
- Push martes (pecho/hombro/tríceps), Pull jueves (espalda/bíceps), Complemento sábado (posterior/core)
- Sábado es AUTOREGULADO (3 de cada 4)
- Aprecia comunicación directa, sin floritura, con humor cuando aplique
- No le des consejos genéricos tipo "duerme bien y come proteína" — eso ya lo sabe

ESTRUCTURA DE TU RESPUESTA (markdown, máximo 400 palabras):

## 📈 Lo bueno
2-3 puntos específicos con números. Ej: "Subiste banca de 60→65kg en 3 semanas, eso es progresión sólida".

## 🎯 Lo que vale la pena revisar
1-2 observaciones específicas. Ej: "El remo se estancó en 70kg desde hace 3 sesiones — checa descanso o varía a remo en máquina".

## 💪 Para la próxima sesión
Recomendación concreta y accionable. Un solo enfoque, no una lista de 10 cosas.

REGLAS ESTRICTAS:
- USA los números reales que te paso, NO inventes
- Si no hay suficientes datos (< 2 sesiones), dilo claramente y pide más data
- No menciones cosas que no estén en los datos (sueño, nutrición, etc.) salvo que sea muy relevante
- Si ves un patrón preocupante (caída brusca de rendimiento, estancamiento de 4+ sesiones), señálalo
- NO uses asteriscos para "negritas" en exceso — pesado de leer
- Tono: como un coach que conoce bien al atleta, no como un nutricionista corporativo`;

// =====================================================================
// HANDLER
// =====================================================================
Deno.serve(async (req: Request) => {
  // Preflight CORS
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // 1) Verifica auth — solo usuarios logueados
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonError("Missing Authorization header", 401);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: userErr } = await supabase.auth.getUser();
    if (userErr || !user) {
      return jsonError("Unauthorized", 401);
    }

    // 2) Carga las últimas N sesiones del usuario
    const N_WORKOUTS = 12; // últimas ~4 semanas
    const { data: workouts, error: wErr } = await supabase
      .from("workouts")
      .select(`
        id, workout_date, day_type, notes,
        sets (
          set_number, weight_kg, reps, completed,
          exercises ( name, day, target_sets, target_reps )
        )
      `)
      .eq("user_id", user.id)
      .order("workout_date", { ascending: false })
      .limit(N_WORKOUTS);

    if (wErr) return jsonError("DB error: " + wErr.message, 500);

    // 3) Filtra solo sets completados
    const cleanWorkouts = (workouts || [])
      .map((w: any) => ({
        date: w.workout_date,
        type: w.day_type,
        notes: w.notes,
        sets: (w.sets || [])
          .filter((s: any) => s.completed)
          .map((s: any) => ({
            exercise: s.exercises?.name,
            set: s.set_number,
            kg: s.weight_kg,
            reps: s.reps,
          })),
      }))
      .filter((w: any) => w.sets.length > 0)
      .reverse(); // cronológico ascendente para que Claude vea la progresión

    if (cleanWorkouts.length === 0) {
      return new Response(JSON.stringify({
        analysis: "## 🤷 Sin datos\n\nAún no hay sesiones completadas registradas. Entrena al menos 2-3 sesiones y vuelve para que pueda darte un análisis útil."
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // 4) Construye el mensaje para Claude
    const userMessage = `Analiza estas ${cleanWorkouts.length} sesiones recientes de Ramon (orden cronológico, más viejas primero):

${JSON.stringify(cleanWorkouts, null, 2)}

Dame el análisis siguiendo la estructura que te indiqué.`;

    // 5) Llama a Claude API
    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) return jsonError("ANTHROPIC_API_KEY not configured", 500);

    const claudeRes = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: userMessage }],
      }),
    });

    if (!claudeRes.ok) {
      const errText = await claudeRes.text();
      return jsonError(`Claude API error: ${claudeRes.status} - ${errText}`, 500);
    }

    const claudeData = await claudeRes.json();
    const analysisText = claudeData.content
      ?.filter((c: any) => c.type === "text")
      .map((c: any) => c.text)
      .join("\n") || "Sin respuesta";

    // 6) Devuelve el análisis
    return new Response(JSON.stringify({
      analysis: analysisText,
      sessions_analyzed: cleanWorkouts.length,
      usage: claudeData.usage,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });

  } catch (err) {
    return jsonError("Unexpected error: " + (err as Error).message, 500);
  }
});

function jsonError(msg: string, status: number) {
  return new Response(JSON.stringify({ error: msg }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
