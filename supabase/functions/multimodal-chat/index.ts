import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { messages, mode } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    let systemPrompt = "";
    let model = "google/gemini-3-flash-preview";

    if (mode === "analyze_image") {
      systemPrompt = `Você é a Aura, assistente pessoal do sistema FamilIA.
Analise a imagem enviada. Se for um boleto/conta, extraia valor, vencimento e beneficiário.
Se for um produto, identifique e estime o preço. Se for um documento, resuma o conteúdo.
Sempre responda em português brasileiro. Seja concisa.
Se identificar um valor financeiro, inclua um bloco de ação:
:::ACTION:::{"type":"expense","amount":VALOR,"category":"contas","description":"DESCRIÇÃO"}:::END_ACTION:::`;
      model = "google/gemini-2.5-flash"; // multimodal
    } else if (mode === "generate_image") {
      systemPrompt = `Você é a Aura. O usuário quer gerar uma imagem. Crie um prompt detalhado em inglês para geração de imagem baseado no pedido do usuário.`;
      model = "google/gemini-3-flash-preview";
    } else if (mode === "transcribe_audio") {
      systemPrompt = `Você é a Aura, assistente pessoal do sistema FamilIA.
O usuário enviou uma transcrição de áudio. Analise o conteúdo e execute ações se necessário.
Se mencionar gastos, receitas ou eventos, use os blocos de ação padrão.
Responda em português brasileiro, concisa e útil.`;
    } else {
      systemPrompt = `Você é a Aura, assistente pessoal inteligente do sistema FamilIA.
Personalidade: feminina, amigável, informal mas respeitosa.
Responda em português brasileiro. Use emojis com moderação.`;
    }

    // For image generation, use the image model
    if (mode === "generate_image") {
      const userPrompt = messages[messages.length - 1]?.content || "";

      // First, get the image prompt from text model
      const promptResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [
            { role: "system", content: "Convert the user's request into a detailed image generation prompt in English. Only output the prompt, nothing else." },
            { role: "user", content: userPrompt },
          ],
        }),
      });

      if (!promptResp.ok) throw new Error("Failed to generate image prompt");
      const promptData = await promptResp.json();
      const imagePrompt = promptData.choices?.[0]?.message?.content || userPrompt;

      // Generate image
      const imgResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3.1-flash-image-preview",
          messages: [{ role: "user", content: imagePrompt }],
          modalities: ["image", "text"],
        }),
      });

      if (!imgResp.ok) {
        const t = await imgResp.text();
        console.error("Image gen error:", imgResp.status, t);
        return new Response(JSON.stringify({ error: "Erro ao gerar imagem" }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const imgData = await imgResp.json();
      const imageUrl = imgData.choices?.[0]?.message?.images?.[0]?.image_url?.url;
      const textContent = imgData.choices?.[0]?.message?.content || "Imagem gerada!";

      return new Response(JSON.stringify({
        content: textContent,
        image_url: imageUrl,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Standard streaming response for other modes
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          ...messages,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Muitas requisições. Tente novamente." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Créditos insuficientes." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI error:", response.status, t);
      return new Response(JSON.stringify({ error: "Erro no gateway de IA" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("multimodal-chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
