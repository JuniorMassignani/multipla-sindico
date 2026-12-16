// Múltipla Síndico: lê o número do medidor de gás ou água numa foto, usando o Claude.
// Segredo necessário no Supabase: ANTHROPIC_API_KEY
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    // só usuários aprovados da equipe
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, (Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY"))!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: ok } = await sb.rpc("aprovado");
    if (!ok) return json({ error: "sem acesso" }, 403);

    const { image, tipo, anterior } = await req.json();
    if (typeof image !== "string" || image.length > 4_000_000) return json({ error: "imagem inválida" }, 400);
    const nome = tipo === "agua" ? "água" : "gás";

    const client = new Anthropic(); // lê ANTHROPIC_API_KEY
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              leitura: { type: ["integer", "null"], description: "somente os dígitos pretos do contador, como inteiro, ou null se não der para ler" },
              confianca: { type: "string", enum: ["alta", "media", "baixa"] },
              obs: { type: "string", description: "frase curta em português se houver dúvida; vazio se não" },
            },
            required: ["leitura", "confianca", "obs"],
            additionalProperties: false,
          },
        },
      },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } },
          {
            type: "text",
            text: `Foto do medidor de ${nome} de um apartamento, tirada pelo síndico para a leitura mensal. ` +
              `REGRA: registre SOMENTE os dígitos PRETOS do contador (fundo preto ou número preto). ` +
              `Ignore todos os dígitos vermelhos e de qualquer outra cor, os ponteiros e os mostradores pequenos. ` +
              `Devolva os dígitos pretos como número inteiro, sem zeros à esquerda. ` +
              `Se um rolete estiver entre dois números, use o menor. ` +
              (anterior != null ? `A leitura do mês passado foi ${anterior}; a atual costuma ser igual ou um pouco maior, mas leia o que está na foto. ` : "") +
              `Se a foto não mostrar um medidor legível, devolva leitura null e explique em obs.`,
          },
        ],
      }],
    });

    if (response.stop_reason === "refusal") return json({ leitura: null, confianca: "baixa", obs: "Não foi possível ler." });
    const txt = response.content.find((b) => b.type === "text");
    if (!txt || txt.type !== "text") return json({ leitura: null, confianca: "baixa", obs: "Sem resposta." });
    return json(JSON.parse(txt.text));
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
