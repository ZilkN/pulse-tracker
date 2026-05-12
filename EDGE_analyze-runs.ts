// Supabase Edge Function: analyze-runs
// Coach IA para corridas. Analiza las últimas N corridas y da feedback.
//
// Deploy:
//   supabase functions deploy analyze-runs

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-sonnet-4-5-20250929";
const MAX_TOKENS = 1500;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SYSTEM_PROMPT = `Eres un coach de running experto, hablando directamente con Ramon en español mexicano casual y directo. Tu trabajo es analizar sus corridas recientes y darle feedback breve, útil y honesto.

CONTEXTO SOBRE RAMON:
- 36 años, post-bariátrico (manga gástrica, 3 años estable)
- Está en plan "Primera 5K" de Runna (apenas armando base aeróbica)
- Corre L-M-V, generalmente intervalos en esta fase
- También entrena funcional Pulse + gym tradicional, por lo que el cuerpo está bajo carga
- Meta inmediata: completar primer 5K continuo
- Meta de peso: bajar 1.5kg/mes
- Aprecia comunicación directa, sin floritura
- NO le des consejos genéricos tipo "hidrátate" o "estira"

ESTRUCTURA DE TU RESPUESTA (markdown, máximo 400 palabras):

## 🏃 Lo bueno
2-3 puntos específicos con números. Ej: "Tu ritmo en bloques de correr bajó de 9:00 a 8:00/km en 3 sesiones — eso es 11% más rápido".

## 🎯 Lo que vale la pena revisar
1-2 observaciones. Patrones de:
- Caída de ritmo entre bloques (¿sale muy fuerte?)
- Recuperaciones inconsistentes
- Sensación reportada vs rendimiento real
- Si se reportan días muy duros consecutivos sin descanso

## 🚀 Para la próxima sesión
UNA recomendación concreta. Ej: "El bloque 1 no salgas a 7:50/km — empieza a 8:30 y deja la velocidad para el bloque 4-5".

REGLAS:
- USA los números reales, NO inventes
- Si hay menos de 2 corridas, pide más data
- No hables de fuerza ni gym aquí (eso es otro análisis)
- Si ves señales preocupantes (dolor, sensación "tough" 3+ veces seguidas, ritmo cayendo en lugar de subir), señálalo claramente
- NO uses asteriscos para "negritas" en exceso
- Tono: como un coach que conoce al atleta, no como un nutricionista corporativo`;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return jsonError("Missing Authorization header", 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: userErr } = await supabase.auth.getUser();
    if (userErr || !user) return jsonError("Unauthorized", 401);

    // Carga las últimas 10 corridas con sus intervalos
    const { data: runs, error: rErr } = await supabase
      .from("runs")
      .select(`
        run_date, workout_type, total_distance_km, total_duration_sec,
        avg_pace_sec_per_km, feeling, notes,
        run_intervals ( interval_num, interval_type, distance_km, duration_sec, pace_sec_per_km )
      `)
      .eq("user_id", user.id)
      .order("run_date", { ascending: false })
      .limit(10);

    if (rErr) return jsonError("DB error: " + rErr.message, 500);

    if (!runs || runs.length === 0) {
      return new Response(JSON.stringify({
        analysis: "## 🤷 Sin corridas\n\nAún no has registrado ninguna corrida. Registra al menos 2-3 y vuelve para feedback útil."
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Limpia datos para que Claude vea solo lo relevante
    const cleanRuns = runs.map((r: any) => ({
      date: r.run_date,
      type: r.workout_type,
      total_km: r.total_distance_km,
      total_min: Math.round((r.total_duration_sec || 0) / 60 * 10) / 10,
      avg_pace: r.avg_pace_sec_per_km ? formatPace(r.avg_pace_sec_per_km) : null,
      feeling: r.feeling,
      notes: r.notes,
      intervals: (r.run_intervals || [])
        .sort((a: any, b: any) => a.interval_num - b.interval_num)
        .map((i: any) => ({
          n: i.interval_num,
          type: i.interval_type,
          km: i.distance_km,
          duration: i.duration_sec,
          pace: i.pace_sec_per_km ? formatPace(i.pace_sec_per_km) : null,
        })),
    })).reverse(); // cronológico ascendente

    const userMessage = `Aquí están las ${cleanRuns.length} corridas más recientes de Ramon (orden cronológico, más viejas primero):

${JSON.stringify(cleanRuns, null, 2)}

Dame el análisis siguiendo la estructura que te indiqué.`;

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

    return new Response(JSON.stringify({
      analysis: analysisText,
      runs_analyzed: cleanRuns.length,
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

function formatPace(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}/km`;
}
