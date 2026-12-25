const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Content-Type": "application/json; charset=utf-8"
};

const MODULES = [
  ["CORE SYSTEM","ULTRON CORE","ACTIVE"],
  ["CORE SYSTEM","Command Interface","ACTIVE"],
  ["CORE SYSTEM","Mission Control","PARTIALLY ACTIVE"],
  ["CORE SYSTEM","Digital World Interface","PLANNED"],

  ["INTELLIGENCE","Adaptive Intelligence","ACTIVE"],
  ["INTELLIGENCE","Multi-Agent Orchestration","PLANNED"],
  ["INTELLIGENCE","Deep Reasoning","PARTIALLY ACTIVE"],
  ["INTELLIGENCE","Simulation Engine","PLANNED"],
  ["INTELLIGENCE","Decision Support","PARTIALLY ACTIVE"],

  ["MEMORY & KNOWLEDGE","Memory Engine","ACTIVE"],
  ["MEMORY & KNOWLEDGE","Personal Memory","ACTIVE"],
  ["MEMORY & KNOWLEDGE","Knowledge Engine","ACTIVE"],
  ["MEMORY & KNOWLEDGE","Knowledge Search","ACTIVE"],
  ["MEMORY & KNOWLEDGE","Research Engine","PLANNED"],
  ["MEMORY & KNOWLEDGE","Scientific Intelligence","PLANNED"],
  ["MEMORY & KNOWLEDGE","Model Training","REQUIRES EXTERNAL INFRASTRUCTURE"],

  ["CONNECTIVITY","API Gateway","PARTIALLY ACTIVE"],
  ["CONNECTIVITY","Cloud Connectivity","ACTIVE"],
  ["CONNECTIVITY","External App Connectors","REQUIRES INTEGRATION"],
  ["CONNECTIVITY","Device Control","REQUIRES DEVICE INTEGRATION"],

  ["MULTIMODAL","Vision Analysis","ACTIVE"],
  ["MULTIMODAL","Image Generation","REQUIRES IMAGE MODEL SUPPORT"],
  ["MULTIMODAL","Document Analysis","ACTIVE"],
  ["MULTIMODAL","Voice Input","ACTIVE"],
  ["MULTIMODAL","Voice Output","ACTIVE"],
  ["MULTIMODAL","Video Understanding","PLANNED"],

  ["CREATION & DEVELOPMENT","Code Assistant","ACTIVE"],
  ["CREATION & DEVELOPMENT","Website Builder","PARTIALLY ACTIVE"],
  ["CREATION & DEVELOPMENT","Document Creator","PARTIALLY ACTIVE"],
  ["CREATION & DEVELOPMENT","Creative Studio","PLANNED"],

  ["AUTOMATION","Task Manager","ACTIVE"],
  ["AUTOMATION","Workflow Automation","PLANNED"],
  ["AUTOMATION","Scheduled Execution","REQUIRES CRON TRIGGER"],
  ["AUTOMATION","File Intelligence","PARTIALLY ACTIVE"],
  ["AUTOMATION","Engineering Assistant","PARTIALLY ACTIVE"],

  ["PERSONAL ASSISTANT","Personal Assistant","ACTIVE"],
  ["PERSONAL ASSISTANT","Finance Assistant","INFORMATION ONLY"],
  ["PERSONAL ASSISTANT","Health Assistant","INFORMATION ONLY"],
  ["PERSONAL ASSISTANT","Legal Assistant","INFORMATION ONLY"],
  ["PERSONAL ASSISTANT","Lifestyle Assistant","PARTIALLY ACTIVE"],
  ["PERSONAL ASSISTANT","Smart Home","REQUIRES DEVICE INTEGRATION"],

  ["SECURITY & RELIABILITY","ARES Security","ACTIVE"],
  ["SECURITY & RELIABILITY","Self Diagnostics","ACTIVE"],
  ["SECURITY & RELIABILITY","Audit Logging","PARTIALLY ACTIVE"],
  ["SECURITY & RELIABILITY","Threat Detection","PLANNED"],
  ["SECURITY & RELIABILITY","Backup & Recovery","PLANNED"],
  ["SECURITY & RELIABILITY","Governance Controls","PARTIALLY ACTIVE"],

  ["ADVANCED SYSTEMS","Autonomous Operations","PLANNED"],
  ["ADVANCED SYSTEMS","Robotics Interface","REQUIRES HARDWARE"],
  ["ADVANCED SYSTEMS","Augmented Reality","REQUIRES DEVICE SUPPORT"],
  ["ADVANCED SYSTEMS","Real-time Object Tracking","REQUIRES VISION PIPELINE"],
  ["ADVANCED SYSTEMS","Independent AI Model","REQUIRES MODEL TRAINING INFRASTRUCTURE"]
];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }

    try {

      // LOGIN
      if (path === "/api/auth/login" && request.method === "POST") {
        const body = await request.json();

        if (!env.ULTRON_ACCESS_PIN ||
            String(body.pin || "") !== String(env.ULTRON_ACCESS_PIN)) {
          return json({ error: "Invalid access PIN" }, 401);
        }

        const token = randomToken();

        await env.ULTRON_MEMORY.put(
          "session:" + await sha256(token),
          "owner",
          { expirationTtl: 43200 }
        );

        return json({ token, expiresIn: 43200 });
      }

      // LOGOUT
      if (path === "/api/auth/logout" && request.method === "POST") {
        const token = getToken(request);

        if (token && env.ULTRON_MEMORY) {
          await env.ULTRON_MEMORY.delete(
            "session:" + await sha256(token)
          );
        }

        return json({ ok: true });
      }

      // ARES SECURITY
      if (path === "/api/ares/verify" && request.method === "POST") {
        if (!await verifyOwner(request, env)) {
          return json({ error: "Unauthorized" }, 401);
        }

        const body = await request.json();

        if (!env.ARES_PIN ||
            String(body.pin || "") !== String(env.ARES_PIN)) {
          return json({ ok: false, error: "Invalid ARES PIN" }, 403);
        }

        return json({
          ok: true,
          message: "ARES security verification successful."
        });
      }

      // SYSTEM HEALTH
      if (path === "/api/health" && request.method === "GET") {
        if (!await verifyOwner(request, env)) {
          return json({ error: "Unauthorized" }, 401);
        }

        const checks = [
          {
            name: "Owner access PIN",
            status: env.ULTRON_ACCESS_PIN ? "READY" : "MISSING"
          },
          {
            name: "ARES PIN",
            status: env.ARES_PIN ? "READY" : "MISSING"
          },
          {
            name: "Gemini API key",
            status: env.GEMINI_API_KEY ? "CONFIGURED" : "MISSING"
          },
          {
            name: "OpenAI API key",
            status: env.OPENAI_API_KEY ? "CONFIGURED" : "NOT CONFIGURED"
          },
          {
            name: "Cloudflare KV",
            status: env.ULTRON_MEMORY ? "READY" : "MISSING"
          },
          {
            name: "Static assets",
            status: env.ASSETS ? "READY" : "MISSING"
          }
        ];

        let kvStatus = "FAILED";

        try {
          const key = "health:" + Date.now();

          await env.ULTRON_MEMORY.put(key, "ok", {
            expirationTtl: 60
          });

          kvStatus =
            (await env.ULTRON_MEMORY.get(key)) === "ok"
              ? "PASS"
              : "FAILED";

          await env.ULTRON_MEMORY.delete(key);
        } catch {}

        checks.push({
          name: "KV read/write test",
          status: kvStatus
        });

        let geminiStatus = "NOT TESTED";

        if (env.GEMINI_API_KEY) {
          try {
            const model = env.GEMINI_MODEL || "gemini-2.5-flash";

            const r = await fetch(
              "https://generativelanguage.googleapis.com/v1beta/models/" +
              encodeURIComponent(model) +
              ":generateContent?key=" +
              encodeURIComponent(env.GEMINI_API_KEY),
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  contents: [{
                    parts: [{ text: "Reply with OK" }]
                  }],
                  generationConfig: { maxOutputTokens: 8 }
                })
              }
            );

            geminiStatus = r.ok ? "LIVE" : "ERROR " + r.status;
          } catch {
            geminiStatus = "CONNECTION ERROR";
          }
        }

        checks.push({
          name: "Gemini live connection",
          status: geminiStatus
        });

        const failed = checks.some(x =>
          ["MISSING", "FAILED"].includes(x.status) ||
          x.status.startsWith("ERROR") ||
          x.status === "CONNECTION ERROR"
        );

        return json({
          overallStatus: failed ? "WARNING" : "OPERATIONAL",
          checkedAt: new Date().toISOString(),
          checks,
          notes: [
            "Gemini connection is tested with a minimal request.",
            "OpenAI is shown as configured only; it is not live-tested here.",
            "Background task execution requires a Cloudflare Cron Trigger or Queue."
          ]
        });
      }

      // MODULE EXPLORER
      if (path === "/api/modules" && request.method === "GET") {
        if (!await verifyOwner(request, env)) {
          return json({ error: "Unauthorized" }, 401);
        }

        const q = (url.searchParams.get("q") || "").toLowerCase();
        const category = (url.searchParams.get("category") || "").toLowerCase();

        const modules = MODULES.filter(m =>
          (!q ||
            m[1].toLowerCase().includes(q) ||
            m[0].toLowerCase().includes(q)) &&
          (!category || m[0].toLowerCase() === category)
        );

        return json({
          modules: modules.map(m => ({
            category: m[0],
            name: m[1],
            status: m[2]
          })),
          total: modules.length
        });
      }

      // TASK MANAGER - GET
      if (path === "/api/tasks" && request.method === "GET") {
        if (!await verifyOwner(request, env)) {
          return json({ error: "Unauthorized" }, 401);
        }

        return json({ tasks: await getTasks(env) });
      }

      // TASK MANAGER - POST
      if (path === "/api/tasks" && request.method === "POST") {
        if (!await verifyOwner(request, env)) {
          return json({ error: "Unauthorized" }, 401);
        }

        const body = await request.json();
        const tasks = await getTasks(env);

        if (body.action === "add") {
          const title = String(body.title || "").trim().slice(0, 300);

          if (!title) {
            return json({ error: "Task title required" }, 400);
          }

          tasks.unshift({
            id: randomToken().slice(0, 12),
            title,
            notes: String(body.notes || "").slice(0, 1000),
            done: false,
            createdAt: new Date().toISOString()
          });

        } else if (
          body.action === "complete" ||
          body.action === "delete"
        ) {
          const i = tasks.findIndex(t => t.id === body.id);

          if (i < 0) {
            return json({ error: "Task not found" }, 404);
          }

          if (body.action === "delete") {
            tasks.splice(i, 1);
          } else {
            tasks[i].done = !tasks[i].done;
          }

        } else {
          return json({ error: "Unknown task action" }, 400);
        }

        await env.ULTRON_MEMORY.put(
          "owner:task_queue",
          JSON.stringify(tasks.slice(0, 200))
        );

        return json({ tasks });
      }

      // ULTRON AI ENDPOINT
      if (path === "/.netlify/functions/ultron-ai" &&
          request.method === "POST") {

        if (!await verifyOwner(request, env)) {
          return json({ error: "Unauthorized" }, 401);
        }

        const body = await request.json();
        const action = String(body.action || "chat");

        if (action === "image") {
          return await generateImage(body, env);
        }

        if (action === "vision") {
          return await vision(body, env);
        }

        if (action === "document") {
          return await documentAction(body, env);
        }

        if (!["chat", "ask"].includes(action)) {
          return json({ error: "Unsupported action" }, 400);
        }

        return await chat(body, env);
      }

      // WEBSITE ASSETS
      if (env.ASSETS) {
        return await env.ASSETS.fetch(request);
      }

      return json({ error: "Not found" }, 404);

    } catch (e) {
      return json({
        error: "ULTRON server error",
        detail: String(e?.message || e)
      }, 500);
    }
  }
};


// CHAT ENGINE
async function chat(body, env) {
  const message = String(body.message || "").trim().slice(0, 12000);

  if (!message) {
    return json({ error: "Message is empty" }, 400);
  }

  const mem = await readJSON(
    env,
    "owner:long_term_memory",
    []
  );

  const knowledge = await readJSON(
    env,
    "owner:knowledge_library",
    []
  );

  // SAVE MEMORY
  if (/^(remember that|remember this|save to memory)\b/i.test(message)) {
    const value = message.replace(
      /^(remember that|remember this|save to memory)\b[:\s-]*/i,
      ""
    ).trim();

    if (!value) {
      return json({ reply: "Tell me what you want me to remember." });
    }

    mem.unshift({
      id: Date.now(),
      text: value,
      createdAt: new Date().toISOString()
    });

    await env.ULTRON_MEMORY.put(
      "owner:long_term_memory",
      JSON.stringify(mem.slice(0, 500))
    );

    return json({
      reply: "Saved to your private ULTRON memory.",
      intelligenceMode: "memory"
    });
  }

  // RECALL MEMORY
  if (/^(show my memories|what do you remember|recall my memory)\b/i.test(message)) {
    return json({
      reply: mem.length
        ? mem.slice(0, 40).map((x, i) => (i + 1) + ". " + x.text).join("\n")
        : "Your ULTRON memory is empty.",
      intelligenceMode: "memory"
    });
  }

  // CLEAR MEMORY
  if (/^(forget everything|clear all my memories)\b/i.test(message)) {
    await env.ULTRON_MEMORY.put("owner:long_term_memory", "[]");

    return json({
      reply: "Your stored ULTRON memories have been cleared.",
      intelligenceMode: "memory"
    });
  }

  // FORGET MATCHING MEMORY
  if (/^forget\b/i.test(message)) {
    const term = message.replace(/^forget\s*/i, "").toLowerCase();

    const next = mem.filter(x =>
      !x.text.toLowerCase().includes(term)
    );

    await env.ULTRON_MEMORY.put(
      "owner:long_term_memory",
      JSON.stringify(next)
    );

    return json({
      reply: "Removed " + (mem.length - next.length) + " matching memory item(s).",
      intelligenceMode: "memory"
    });
  }

  // SAVE KNOWLEDGE
  if (/^(learn:|save to knowledge:|add to knowledge:|store knowledge:)/i.test(message)) {
    const value = message.replace(
      /^(learn:|save to knowledge:|add to knowledge:|store knowledge:)/i,
      ""
    ).trim();

    if (!value) {
      return json({ reply: "Add the knowledge after the command." });
    }

    knowledge.unshift({
      id: Date.now(),
      text: value,
      createdAt: new Date().toISOString()
    });

    await env.ULTRON_MEMORY.put(
      "owner:knowledge_library",
      JSON.stringify(knowledge.slice(0, 1000))
    );

    return json({
      reply: "Added to your ULTRON knowledge library.",
      intelligenceMode: "knowledge"
    });
  }

  // SHOW KNOWLEDGE
  if (/^(show my knowledge|show knowledge library|list my knowledge)\b/i.test(message)) {
    return json({
      reply: knowledge.length
        ? knowledge.slice(0, 40).map((x, i) => (i + 1) + ". " + x.text).join("\n")
        : "Your knowledge library is empty.",
      intelligenceMode: "knowledge"
    });
  }

  // CLEAR KNOWLEDGE
  if (/^(clear knowledge library|delete all knowledge)\b/i.test(message)) {
    await env.ULTRON_MEMORY.put("owner:knowledge_library", "[]");

    return json({
      reply: "Knowledge library cleared.",
      intelligenceMode: "knowledge"
    });
  }

  // SEARCH KNOWLEDGE
  if (/^(search knowledge|search my knowledge|find in knowledge)\b/i.test(message)) {
    const term = message.replace(
      /^(search knowledge|search my knowledge|find in knowledge)\s*/i,
      ""
    ).toLowerCase();

    const found = knowledge.filter(x =>
      x.text.toLowerCase().includes(term)
    ).slice(0, 20);

    return json({
      reply: found.length
        ? found.map(x => "• " + x.text).join("\n")
        : "No matching knowledge found.",
      intelligenceMode: "knowledge"
    });
  }

  // CONVERSATION HISTORY: accept both old and new formats
  const history = Array.isArray(body.history)
    ? body.history.slice(-20)
    : [];

  const contents = history.map(x => {
    const role = ["assistant", "ai", "model"].includes(
      String(x.role).toLowerCase()
    ) ? "model" : "user";

    const text = String(x.text ?? x.content ?? "").slice(0, 5000);

    return text
      ? { role, parts: [{ text }] }
      : null;
  }).filter(Boolean);

  contents.push({
    role: "user",
    parts: [{ text: message }]
  });

  const memoryText = mem.slice(0, 35)
    .map(x => x.text).join("\n");

  const knowledgeText = knowledge.slice(0, 25)
    .map(x => x.text).join("\n");

  const system = `
You are ULTRON VP, a capable personal AI assistant.

Be accurate, direct, intelligent and useful.
Never claim an action, connection or capability you have not performed.
Distinguish facts from uncertainty.

Use the owner's saved memory and knowledge below only when relevant.

SAVED MEMORY:
${memoryText || "(none)"}

KNOWLEDGE LIBRARY:
${knowledgeText || "(none)"}

Gemini is the configured AI engine.
OpenAI is available only if its separate API key is configured.
Do not claim to be a separately trained independent model.
`;

  const primary = env.GEMINI_MODEL || "gemini-2.5-flash";

  let result = await callGemini(
    env,
    primary,
    contents,
    system
  );

  let selected = primary;

  if (!result.ok && env.GEMINI_BACKUP_MODEL) {
    result = await callGemini(
      env,
      env.GEMINI_BACKUP_MODEL,
      contents,
      system
    );

    selected = env.GEMINI_BACKUP_MODEL;
  }

  if (!result.ok) {
    return json({
      error: "Gemini request failed",
      detail: result.error
    }, 502);
  }

  return json({
    reply: result.text || "I could not generate a response.",
    modelUsed: selected,
    selectedEngine: "Gemini",
    intelligenceMode: message.length > 700 ? "deep" : "adaptive"
  });
}


// IMAGE ANALYSIS
async function vision(body, env) {
  const image = String(body.image || "");
  const mime = String(body.mimeType || "image/jpeg");

  if (!image ||
      !["image/jpeg", "image/png", "image/webp"].includes(mime)) {
    return json({
      error: "Upload a JPG, PNG or WebP image."
    }, 400);
  }

  if (image.length > 9500000) {
    return json({ error: "Image is too large." }, 413);
  }

  const prompt = String(
    body.message ||
    "Analyze this image carefully. Describe what is visible and state uncertainty."
  ).slice(0, 4000);

  const model = env.GEMINI_MODEL || "gemini-2.5-flash";

  const result = await callGemini(
    env,
    model,
    [{
      role: "user",
      parts: [
        { text: prompt },
        {
          inline_data: {
            mime_type: mime,
            data: image
          }
        }
      ]
    }],
    "You are ULTRON VP visual analysis. Describe only what is visible."
  );

  return result.ok
    ? json({
        reply: result.text,
        modelUsed: model,
        selectedEngine: "Gemini",
        intelligenceMode: "vision"
      })
    : json({ error: result.error }, 502);
}


// DOCUMENT ANALYSIS
async function documentAction(body, env) {
  const text = String(
    body.documentText || body.message || ""
  ).slice(0, 18000);

  if (!text) {
    return json({ error: "No document text received." }, 400);
  }

  const model = env.GEMINI_MODEL || "gemini-2.5-flash";

  const result = await callGemini(
    env,
    model,
    [{
      role: "user",
      parts: [{
        text:
          "Analyze this supplied document. Summarize it, extract important facts and action items, and flag unclear points.\n\n" +
          text
      }]
    }],
    "You are ULTRON VP document intelligence. Do not invent missing information."
  );

  return result.ok
    ? json({
        reply: result.text,
        modelUsed: model,
        selectedEngine: "Gemini",
        intelligenceMode: "document"
      })
    : json({ error: result.error }, 502);
}


// IMAGE RECREATION
async function generateImage(body, env) {
  const image = String(body.image || "");

  if (!image) {
    return json({
      error: "Upload a source image first. Image recreation requires an image input."
    }, 400);
  }

  const mime = String(body.mimeType || "image/jpeg");

  const model =
    env.GEMINI_IMAGE_MODEL ||
    "gemini-2.0-flash-preview-image-generation";

  const prompt = String(
    body.message ||
    "Recreate and improve this image while preserving its main subject."
  ).slice(0, 3000);

  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/" +
    encodeURIComponent(model) +
    ":generateContent?key=" +
    encodeURIComponent(env.GEMINI_API_KEY || "");

  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{
        parts: [
          { text: prompt },
          {
            inline_data: {
              mime_type: mime,
              data: image
            }
          }
        ]
      }],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"]
      }
    })
  });

  const data = await r.json();

  if (!r.ok) {
    return json({
      error: data?.error?.message ||
        "Image model request failed. Check your configured image model."
    }, 502);
  }

  const parts =
    data?.candidates?.[0]?.content?.parts || [];

  const img = parts.find(p => p.inlineData || p.inline_data);
  const inline = img?.inlineData || img?.inline_data;

  const text = parts
    .filter(p => p.text)
    .map(p => p.text)
    .join("\n");

  if (!inline?.data) {
    return json({
      error: text || "The configured model did not return an image."
    }, 502);
  }

  const imageUrl =
    "data:" +
    (inline.mimeType || inline.mime_type || "image/png") +
    ";base64," +
    inline.data;

  return json({
    reply: text || "Your recreated image is ready.",
    image: imageUrl,
    imageUrl,
    modelUsed: model,
    selectedEngine: "Gemini",
    intelligenceMode: "image-generation"
  });
}


// GEMINI CONNECTION
async function callGemini(env, model, contents, system) {
  if (!env.GEMINI_API_KEY) {
    return {
      ok: false,
      error: "GEMINI_API_KEY is not configured in Cloudflare Worker secrets."
    };
  }

  try {
    const url =
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) +
      ":generateContent?key=" +
      encodeURIComponent(env.GEMINI_API_KEY);

    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: system }]
        },
        contents,
        generationConfig: {
          temperature: 0.65,
          maxOutputTokens: 2048
        }
      })
    });

    const data = await r.json();

    if (!r.ok) {
      return {
        ok: false,
        error: data?.error?.message || ("Gemini HTTP " + r.status)
      };
    }

    return {
      ok: true,
      text: (data?.candidates?.[0]?.content?.parts || [])
        .map(p => p.text || "")
        .join("\n")
        .trim()
    };

  } catch (e) {
    return {
      ok: false,
      error: String(e?.message || e)
    };
  }
}


// TASK STORAGE
async function getTasks(env) {
  return await readJSON(env, "owner:task_queue", []);
}


// JSON STORAGE
async function readJSON(env, key, fallback) {
  try {
    return JSON.parse(await env.ULTRON_MEMORY.get(key)) || fallback;
  } catch {
    return fallback;
  }
}


// OWNER AUTHENTICATION
async function verifyOwner(request, env) {
  const token = getToken(request);

  if (!token || !env.ULTRON_MEMORY) {
    return false;
  }

  return (
    await env.ULTRON_MEMORY.get(
      "session:" + await sha256(token)
    )
  ) === "owner";
}


function getToken(request) {
  return (
    request.headers.get("Authorization") || ""
  ).replace(/^Bearer\s+/i, "").trim();
}


function randomToken() {
  const a = new Uint8Array(32);
  crypto.getRandomValues(a);

  return Array.from(a, x =>
    x.toString(16).padStart(2, "0")
  ).join("");
}


async function sha256(s) {
  const b = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(s)
  );

  return Array.from(new Uint8Array(b), x =>
    x.toString(16).padStart(2, "0")
  ).join("");
}


function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: CORS
  });
}
