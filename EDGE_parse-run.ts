// Supabase Edge Function: parse-run
// Recibe el resumen del wizard de corrida y usa Claude API para:
// 1. Validar los datos
// 2. Inferir intervalos detallados si solo se dio el resumen
// 3. Calcular ritmos faltantes
// 4. Devolver estructura lista para insertar en `runs` + `run_intervals`
//
// Deploy:
//   supabase functions deploy parse-run

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-sonnet-4-5-20250929";
const MAX_TOKENS = 1200;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SYSTEM_PROMPT = `Eres un asistente que convierte resúmenes de corridas en datos estructurados.

Recibes un resumen del usuario (tipo de corrida, distancia total, tiempo total, intervalos aproximados, sensación) y debes devolver un JSON con la estructura exacta:

{
  "total_distance_km": number,
  "total_duration_sec": number,
  "avg_pace_sec_per_km": number,
  "intervals": [
    {
      "interval_num": 1,
      "interval_type": "warmup" | "run" | "walk" | "cooldown",
      "distance_km": number,
      "duration_sec": number,
      "pace_sec_per_km": number,
      "inferred": true
    }
  ],
  "notes_added": "string opcional con observaciones del parser"
}

REGLAS:
- "inferred": true SIEMPRE en intervalos generados por ti
- Si el tipo es "intervals" y el usuario dijo "4 bloques de 3 min con descanso", genera: warmup + (run/walk × 4) + cooldown
- Si el tipo es "continuous", genera UN solo intervalo "run" con todos los datos
- Si el tipo es "easy", lo mismo que continuous pero más lento
- Calcula paces de forma realista (un bloque de 3 min cubriendo ~350m = 8:34/km)
- Las recuperaciones (walk) son típicamente 60-90 segundos cubriendo 60-100m
- Warmup y cooldown típicamente 5 min cada uno a 13-14 min/km
- Si los números no cuadran (ej: dijo 5km en 10 min), agrega nota en "notes_added"
- avg_pace_sec_per_km = total_duration_sec / total_distance_km
- Convierte mm:ss a segundos cuando recibas tiempos: "8:30" = 510 segundos
- IMPORTANTE: responde SOLO con el JSON, sin markdown, sin explicación, sin \`\`\`json fences.`;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // 1) Auth
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return jsonError("Missing Authorization header", 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: userErr } = await supabase.auth.getUser();
    if (userErr || !user) return jsonError("Unauthorized", 401);

    // 2) Lee el body
    const body = await req.json();
    /*
      Body esperado:
      {
        workout_type: "continuous" | "intervals" | "easy" | "other",
        total_distance_km: number,
        total_duration_sec: number,
        feeling: "great" | "good" | "normal" | "tough",
        intervals_summary: { num_blocks?: number, block_duration_sec?: number } | null,
        notes?: string
      }
    */

    if (!body.workout_type || !body.total_distance_km || !body.total_duration_sec) {
      return jsonError("Faltan datos requeridos", 400);
    }

    // 3) Construye prompt para Claude
    const userMessage = `Aquí está el resumen de la corrida de Ramon:

Tipo: ${body.workout_type}
Distancia total: ${body.total_distance_km} km
Duración total: ${body.total_duration_sec} segundos (${formatDuration(body.total_duration_sec)})
Sensación: ${body.feeling || "no especificada"}
${body.intervals_summary ? `Intervalos: ${body.intervals_summary.num_blocks} bloques de ~${body.intervals_summary.block_duration_sec} segundos cada uno` : "Sin detalle de intervalos"}
${body.notes ? `Notas: ${body.notes}` : ""}

Devuelve el JSON estructurado.`;

    // 4) Llama a Claude API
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
    let analysisText = claudeData.content
      ?.filter((c: any) => c.type === "text")
      .map((c: any) => c.text)
      .join("\n") || "{}";

    // 5) Limpia y parsea el JSON (por si Claude pone fences)
    analysisText = analysisText.trim();
    if (analysisText.startsWith("```")) {
      analysisText = analysisText.replace(/^```json?\n?/, "").replace(/\n?```$/, "");
    }

    let parsed;
    try {
      parsed = JSON.parse(analysisText);
    } catch (parseErr) {
      return jsonError(`No pude parsear respuesta de IA: ${analysisText}`, 500);
    }

    // 6) Devuelve para que el frontend lo guarde
    return new Response(JSON.stringify({
      parsed,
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

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
