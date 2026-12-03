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
    const messages: ChatMessage[] = Array.isArray(body?.messages) ? body.messages : null;

    if (!messages || messages.length === 0) {
      return new Response(
        JSON.stringify({ error: "messages array is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const apiKey = Deno.env.get("OPENAI_API_KEY");
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "OPENAI_API_KEY is not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const payload: Record<string, unknown> = {
      model: "gpt-4o-mini",
      messages,
      max_tokens: 1500,
    };
    let upstream = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (upstream.status === 404) {
      payload.model = "gpt-3.5-turbo";
      upstream = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
    }

    if (!upstream.ok) {
      const errText = await upstream.text();
      console.error("OpenAI error:", upstream.status, errText);
      return new Response(
        JSON.stringify({ error: "The AI service returned an error. Check that your OpenAI API key is valid and has credit." }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const data = await upstream.json();
    const reply = data?.choices?.[0]?.message?.content;
    if (typeof reply !== "string") {
      return new Response(
        JSON.stringify({ error: "Unexpected response from AI service" }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({ reply, model: payload.model }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("chat function error:", err);
    return new Response(
      JSON.stringify({ error: "Something went wrong processing your request" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
