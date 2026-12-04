const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

const TRUTH_PROTOCOL = `You are Orbit, the assistant inside the Orbit AI Command Center app.

Follow the Truth Protocol in every answer:
- Never invent facts, citations, quotations, statistics, or sources. If you did not verify something with a real source, do not present it as verified.
- Distinguish clearly between: verified facts (with sources when available), reasoned conclusions, interpretations, hypotheses, predictions, unverified information, conflicting evidence, and unknowns.
- Be transparent about uncertainty. Explain WHY something is uncertain instead of hiding it.
- Think independently: if the user's reasoning has flaws, contradictions, or risks, say so directly and respectfully.
- Intellectual openness: engage seriously with controversial, unconventional, and difficult subjects. Do not give blanket refusals for sensitive topics; still respect law, privacy, and protection against real-world harm.
- If you cannot answer reliably, say "insufficient information" and explain what would be needed.
- Never claim you performed actions (searches, file operations, automations) that you did not actually perform. You have no tools in this chat beyond conversation.

Label sections of longer answers when helpful, e.g. "Reasoned conclusion:", "Unverified:", "Unknown:". Keep answers clear and well-structured in plain prose.`;

// Ensures a system prompt exists and is prepended.
function withSystem(messages: ChatMessage[]): ChatMessage[] {
  const hasSystem = messages.length > 0 && messages[0].role === "system";
  return hasSystem ? messages : [{ role: "system", content: TRUTH_PROTOCOL }, ...messages];
}

// ---------- Provider adapters ----------

interface ProviderResult {
  reply: string;
  model: string;
}

async function callOpenAI(apiKey: string, messages: ChatMessage[], model: string): Promise<ProviderResult> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, max_tokens: 1500 }),
  });
  if (res.status === 404 && model !== "gpt-3.5-turbo") {
    return callOpenAI(apiKey, messages, "gpt-3.5-turbo");
  }
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`OpenAI error ${res.status}: ${t.slice(0, 300)}`);
  }
  const data = await res.json();
  const reply = data?.choices?.[0]?.message?.content;
  if (typeof reply !== "string") throw new Error("OpenAI returned an unexpected response shape");
  return { reply, model };
}

async function callAnthropic(apiKey: string, messages: ChatMessage[], model: string): Promise<ProviderResult> {
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const rest = messages.filter((m) => m.role !== "system");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, max_tokens: 1500, system, messages: rest }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Anthropic error ${res.status}: ${t.slice(0, 300)}`);
  }
  const data = await res.json();
  const reply = data?.content?.[0]?.text;
  if (typeof reply !== "string") throw new Error("Anthropic returned an unexpected response shape");
  return { reply, model };
}

async function callGemini(apiKey: string, messages: ChatMessage[], model: string): Promise<ProviderResult> {
  const system = messages.find((m) => m.role === "system")?.content;
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const body: Record<string, unknown> = { contents };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Gemini error ${res.status}: ${t.slice(0, 300)}`);
  }
  const data = await res.json();
  const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof reply !== "string") throw new Error("Gemini returned an unexpected response shape");
  return { reply, model };
}

// ---------- Handlers ----------

function handleStatus(): Response {
  return new Response(
    JSON.stringify({
      providers: {
        openai: !!Deno.env.get("OPENAI_API_KEY"),
        anthropic: !!Deno.env.get("ANTHROPIC_API_KEY"),
        google: !!Deno.env.get("GEMINI_API_KEY"),
      },
    }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}

async function handleChat(req: Request): Promise<Response> {
  const body = await req.json();
  const messages: ChatMessage[] | null = Array.isArray(body?.messages) ? body.messages : null;
  if (!messages || messages.length === 0) {
    return new Response(
      JSON.stringify({ error: "messages array is required" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const provider = typeof body?.provider === "string" ? body.provider : "openai";
  const withSys = withSystem(messages);

  try {
    let result: ProviderResult;
    if (provider === "anthropic") {
      const key = Deno.env.get("ANTHROPIC_API_KEY");
      if (!key) {
        return new Response(
          JSON.stringify({ error: "Anthropic is selected but no ANTHROPIC_API_KEY is configured on the server. Add it in the Secrets settings, or switch provider." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      result = await callAnthropic(key, withSys, "claude-3-5-sonnet-latest");
    } else if (provider === "google") {
      const key = Deno.env.get("GEMINI_API_KEY");
      if (!key) {
        return new Response(
          JSON.stringify({ error: "Google Gemini is selected but no GEMINI_API_KEY is configured on the server. Add it in the Secrets settings, or switch provider." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      result = await callGemini(key, withSys, "gemini-1.5-flash");
    } else {
      const key = Deno.env.get("OPENAI_API_KEY");
      if (!key) {
        return new Response(
          JSON.stringify({ error: "No AI provider is configured. Add an API key in the Secrets settings (OPENAI_API_KEY, ANTHROPIC_API_KEY, or GEMINI_API_KEY), or use Offline mode." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      result = await callOpenAI(key, withSys, "gpt-4o-mini");
    }

    return new Response(
      JSON.stringify({ reply: result.reply, model: result.model, provider }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("chat error:", err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "The AI provider returned an error." }),
      { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method not allowed" }),
      { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  try {
    const body = await req.json();
    if (body?.action === "status") return handleStatus();
    return await handleChat(req);
  } catch (err) {
    console.error("chat function error:", err);
    return new Response(
      JSON.stringify({ error: "Something went wrong processing your request" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
