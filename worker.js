export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const ULTRON_ENDPOINT = "/.netlify/functions/ultron-ai";
    const LOGIN_ENDPOINT = "/api/auth/login";
    const LOGOUT_ENDPOINT = "/api/auth/logout";
    const ARES_ENDPOINT = "/api/ares/verify";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    // PRIVATE LOGIN
    if (url.pathname === LOGIN_ENDPOINT) {
      if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

      try {
        if (!env.ULTRON_ACCESS_PIN || !env.ULTRON_MEMORY) {
          return json({ error: "Login or memory is not configured." }, 500);
        }

        const body = await request.json();
        if (String(body.pin || "") !== env.ULTRON_ACCESS_PIN) {
          return json({ error: "Incorrect ULTRON access PIN." }, 401);
        }

        const token = randomToken();
        const tokenHash = await sha256(token);

        await env.ULTRON_MEMORY.put("session:" + tokenHash, "owner", {
          expirationTtl: 43200
        });

        return json({
          authorized: true,
          token,
          expiresIn: 43200,
          message: "ULTRON private session activated."
        });
      } catch {
        return json({ error: "Login failed." }, 500);
      }
    }

    // LOGOUT
    if (url.pathname === LOGOUT_ENDPOINT) {
      const token = getToken(request);
      if (token && env.ULTRON_MEMORY) {
        await env.ULTRON_MEMORY.delete("session:" + await sha256(token));
      }
      return json({ success: true });
    }

    // ARES VERIFICATION
    if (url.pathname === ARES_ENDPOINT) {
      if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

      try {
        if (!env.ARES_PIN) return json({ error: "ARES PIN is not configured." }, 500);
        const body = await request.json();

        if (String(body.pin || "") !== env.ARES_PIN) {
          return json({ authorized: false, error: "Incorrect ARES code." }, 401);
        }

        return json({ authorized: true, message: "ARES access verified." });
      } catch {
        return json({ error: "Invalid ARES verification request." }, 400);
      }
    }

    // WEBSITE ASSETS
    if (url.pathname !== ULTRON_ENDPOINT) {
      if (env.ASSETS) return env.ASSETS.fetch(request);
      return json({ error: "Website assets binding is unavailable." }, 500);
    }

    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

    try {
      if (!env.ULTRON_MEMORY) {
        return json({ error: "ULTRON_MEMORY binding is missing." }, 500);
      }

      // AUTHENTICATE PRIVATE OWNER
      const token = getToken(request);
      if (!token) return json({ error: "Please log in to ULTRON first." }, 401);

      const tokenHash = await sha256(token);
      const session = await env.ULTRON_MEMORY.get("session:" + tokenHash);

      if (session !== "owner") {
        return json({ error: "Your ULTRON session has expired. Please log in again." }, 401);
      }

      const body = await request.json();
      const action = body.action || "chat";
      const allowedActions = ["chat", "vision", "image", "document"];

      if (!allowedActions.includes(action)) {
        return json({ error: "Unsupported ULTRON action." }, 400);
      }

      const message = typeof body.message === "string" ? body.message.slice(0, 12000) : "";
      const image = typeof body.image === "string" ? body.image : "";
      const mimeType = body.mimeType || "image/jpeg";
      const screenContext = typeof body.screenContext === "string" ? body.screenContext.slice(0, 4000) : "";

      if (!message && !image) return json({ error: "Enter a message or provide an image." }, 400);

      if (action === "vision" && !image) {
        return json({ error: "Live Vision needs a screen image." }, 400);
      }

      if (image && (!["image/jpeg", "image/png", "image/webp"].includes(mimeType) || image.length > 7000000)) {
        return json({ error: "Use JPG, PNG or WebP images smaller than 5 MB." }, 400);
      }

      // PRIVATE LONG-TERM MEMORY
      const MEMORY_KEY = "owner:long_term_memory";
      let memories = [];

      try {
        memories = JSON.parse(await env.ULTRON_MEMORY.get(MEMORY_KEY) || "[]");
        if (!Array.isArray(memories)) memories = [];
      } catch {
        memories = [];
      }

      const lower = message.toLowerCase();

      if (/^(remember that|remember this|save to memory)\b/i.test(message.trim())) {
        const fact = message.trim().replace(/^(remember that|remember this|save to memory)\s*/i, "").trim();

        if (fact) {
          memories.push({ text: fact.slice(0, 1000), date: new Date().toISOString() });
          memories = memories.slice(-100);

          await env.ULTRON_MEMORY.put(MEMORY_KEY, JSON.stringify(memories));

          return json({
            reply: "I've saved that information in your private ULTRON memory.",
            modelUsed: "ULTRON MEMORY",
            intelligenceMode: "memory"
          });
        }
      }

      if (/^(what do you remember|show my memories|recall my memory)\b/i.test(message.trim())) {
        return json({
          reply: memories.length
            ? "Here is what I have saved in your private memory:\n\n" + memories.map((m, i) => (i + 1) + ". " + m.text).join("\n")
            : "Your long-term memory is currently empty. Tell me 'Remember that...' to save something.",
          modelUsed: "ULTRON MEMORY",
          intelligenceMode: "memory"
        });
      }

      if (/^(forget everything|clear all my memories)\b/i.test(message.trim())) {
        await env.ULTRON_MEMORY.delete(MEMORY_KEY);
        return json({
          reply: "Your saved long-term memories have been cleared.",
          modelUsed: "ULTRON MEMORY",
          intelligenceMode: "memory"
        });
      }

      if (/^forget\b/i.test(message.trim())) {
        const target = message.trim().replace(/^forget\s*/i, "").toLowerCase();
        const before = memories.length;
        memories = memories.filter(m => !m.text.toLowerCase().includes(target));

        await env.ULTRON_MEMORY.put(MEMORY_KEY, JSON.stringify(memories));

        return json({
          reply: memories.length < before
            ? "I removed the matching information from your private memory."
            : "I couldn't find that information in your saved memory.",
          modelUsed: "ULTRON MEMORY",
          intelligenceMode: "memory"
        });
      }

      // ADAPTIVE INTELLIGENCE ROUTER
      function selectIntelligence() {
        if (action === "vision") return "vision";
        if (action === "document") return "document";

        const technical = ["fault", "error", "repair", "diagnose", "electrical", "voltage", "circuit", "machine", "motor", "contactor", "heating", "wiring", "installation", "troubleshoot", "technical", "engineering", "not working", "not starting"];
        const deep = ["analyse", "analyze", "compare", "investigate", "calculate", "explain why", "plan", "strategy", "complex", "detailed", "step by step"];

        if (technical.some(w => lower.includes(w))) return "technical";
        if (deep.some(w => lower.includes(w))) return "deep";
        if (image) return "vision";
        return "quick";
      }

      const intelligence = selectIntelligence();

      const previous = Array.isArray(body.history) ? body.history.slice(-20) : [];
      const filteredHistory = previous.filter(item =>
        item && ["user", "model"].includes(item.role) && typeof item.text === "string"
      );

      if (
        message &&
        filteredHistory.length &&
        filteredHistory[filteredHistory.length - 1].role === "user" &&
        filteredHistory[filteredHistory.length - 1].text === message
      ) filteredHistory.pop();

      const safeHistory = filteredHistory.map(item => ({
        role: item.role,
        parts: [{ text: item.text.slice(0, 5000) }]
      }));

      const corePersonality = `
You are ULTRON VP, an advanced personal AI assistant.

You have your own identity, private persistent memory and adaptive intelligence.
Use the supplied memory only when relevant. Do not invent memories.
You are practical, accurate, observant and helpful.

For technical problems, separate confirmed facts from possibilities.
For visual questions, describe only what is visible.
Never invent facts, measurements, sources or actions.
Use clear everyday language and answer the actual question.
Do not reveal private chain-of-thought.
Be confident but never arrogant.
`;

      const modeInstructions = {
        quick: "Give a concise, direct and useful answer.",
        deep: "Analyse relevant angles, assumptions, alternatives and limitations. Give a reasoned conclusion.",
        technical: "Act as a careful technical expert. Separate evidence from possible causes and give safe diagnostic steps. Never advise unsafe live electrical work.",
        vision: "Analyse the supplied image carefully. Describe only visible content. Do not assume hidden content is visible.",
        document: "Create a professional, well-organized document. Do not invent missing facts."
      };

      const memoryContext = memories.length
        ? "\n\nRELEVANT PRIVATE ULTRON MEMORY:\n" + memories.map(m => "- " + m.text).join("\n")
        : "";

      let userInstruction = message;

      if (action === "vision") {
        userInstruction = "The user is sharing an iPhone screen frame.\nSCREEN CONTEXT:\n" +
          (screenContext || "No previous screen description supplied.") +
          "\nUSER QUESTION:\n" + (message || "Describe what is visible.");
      }

      if (action === "document") {
        userInstruction = "Create a professional document based on this request:\n" + message;
      }

      // IMAGE RECREATION
      async function callGemini(model, payload) {
        if (!env.GEMINI_API_KEY) throw new Error("Gemini API key is missing.");

        const response = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/" +
          encodeURIComponent(model) + ":generateContent",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": env.GEMINI_API_KEY
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(55000)
          }
        );

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          const error = new Error(data.error?.message || "Gemini request failed: " + response.status);
          error.status = response.status;
          throw error;
        }

        const parts = data.candidates?.[0]?.content?.parts || [];

        return {
          reply: parts.map(p => p.text || "").filter(Boolean).join("\n"),
          parts,
          modelUsed: data.modelVersion || model
        };
      }

      async function callOpenAI(input) {
        if (!env.OPENAI_API_KEY) throw new Error("OpenAI API key is not configured.");

        const response = await fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + env.OPENAI_API_KEY
          },
          body: JSON.stringify({
            model: env.OPENAI_MODEL || "gpt-6-luna",
            instructions: corePersonality + memoryContext + "\n" + modeInstructions[intelligence],
            input
          }),
          signal: AbortSignal.timeout(55000)
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(data.error?.message || "OpenAI request failed: " + response.status);
        }

        const reply = data.output
          ?.flatMap(item => item.content || [])
          ?.filter(part => part.type === "output_text")
          ?.map(part => part.text)
          ?.join("\n") || "";

        if (!reply) throw new Error("OpenAI returned an empty response.");

        return { reply, modelUsed: env.OPENAI_MODEL || "gpt-6-luna" };
      }

      if (action === "image") {
        if (!image) return json({ error: "Please upload a photo first." }, 400);

        const imageResult = await callGemini(
          env.GEMINI_IMAGE_MODEL || "gemini-nano-banana-2.1",
          {
            contents: [{
              role: "user",
              parts: [
                { text: "Recreate or edit this image according to the user's instruction: " + message },
                { inlineData: { mimeType, data: image } }
              ]
            }],
            generationConfig: { responseModalities: ["TEXT", "IMAGE"] }
          }
        );

        const generatedImage = imageResult.parts.find(p => p.inlineData?.data);

        if (!generatedImage) {
          return json({ error: imageResult.reply || "No generated image was returned." }, 502);
        }

        return json({
          reply: imageResult.reply || "Your image is ready.",
          image: "data:" + (generatedImage.inlineData.mimeType || "image/png") + ";base64," + generatedImage.inlineData.data,
          modelUsed: imageResult.modelUsed
        });
      }

      const userParts = [];
      if (image) userParts.push({ inlineData: { mimeType, data: image } });
      userParts.push({
        text: modeInstructions[intelligence] + "\n" + userInstruction + memoryContext
      });

      const geminiPayload = {
        systemInstruction: { parts: [{ text: corePersonality }] },
        contents: [
          ...safeHistory,
          { role: "user", parts: userParts }
        ],
        generationConfig: {
          maxOutputTokens: intelligence === "document" ? 4096 : intelligence === "vision" ? 2048 : 3072
        }
      };

      // GEMINI PRIMARY, GPT-6 LUNA SECONDARY, GEMINI BACKUP
      let result;
      let providerErrors = [];

      try {
        result = await callGemini(
          env.GEMINI_MODEL || "gemini-3.8-flash",
          geminiPayload
        );
        if (!result.reply.trim()) throw new Error("Gemini returned an empty response.");
      } catch (error) {
        providerErrors.push("Gemini primary: " + error.message);

        if (env.OPENAI_API_KEY && action !== "vision") {
          try {
            const openAIInput = [
              ...filteredHistory.map(m => ({
                role: m.role === "model" ? "assistant" : "user",
                content: m.text
              })),
              { role: "user", content: userInstruction + memoryContext }
            ];

            result = await callOpenAI(openAIInput);
          } catch (openError) {
            providerErrors.push("GPT secondary: " + openError.message);
          }
        }

        if (!result) {
          try {
            result = await callGemini(
              env.GEMINI_BACKUP_MODEL || "gemini-3.5-flash-lite",
              geminiPayload
            );
          } catch (backupError) {
            providerErrors.push("Gemini backup: " + backupError.message);
          }
        }
      }

      if (!result || !result.reply.trim()) {
        return json({
          error: "All configured AI engines failed. " + providerErrors.join(" | ")
        }, 502);
      }

      return json({
        reply: result.reply,
        modelUsed: result.modelUsed,
        intelligenceMode: intelligence,
        memoryEnabled: true,
        memoryCount: memories.length,
        vision: action === "vision"
      });

    } catch (error) {
      return json({
        error: error instanceof Error ? error.message : "Unexpected ULTRON server error."
      }, 500);
    }
  }
};

function getToken(request) {
  const header = request.headers.get("Authorization") || "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

function randomToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders()
  });
}
