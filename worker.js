export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const ULTRON_ENDPOINT = "/.netlify/functions/ultron-ai";
    const LOGIN_ENDPOINT = "/api/auth/login";
    const LOGOUT_ENDPOINT = "/api/auth/logout";
    const ARES_ENDPOINT = "/api/ares/verify";
    const HEALTH_ENDPOINT = "/api/health";
    const MODULE_ENDPOINT = "/api/modules";
    const TASK_ENDPOINT = "/api/tasks";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    // PRIVATE LOGIN
    if (url.pathname === LOGIN_ENDPOINT) {
      if (request.method !== "POST") {
        return json({ error: "Method not allowed" }, 405);
      }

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
        await env.ULTRON_MEMORY.delete(
          "session:" + await sha256(token)
        );
      }

      return json({ success: true });
    }

    // ARES VERIFICATION
    if (url.pathname === ARES_ENDPOINT) {
      if (request.method !== "POST") {
        return json({ error: "Method not allowed" }, 405);
      }

      try {
        if (!env.ARES_PIN) {
          return json({ error: "ARES PIN is not configured." }, 500);
        }

        const body = await request.json();

        if (String(body.pin || "") !== env.ARES_PIN) {
          return json({
            authorized: false,
            error: "Incorrect ARES code."
          }, 401);
        }

        return json({
          authorized: true,
          message: "ARES access verified."
        });
      } catch {
        return json({ error: "Invalid ARES verification request." }, 400);
      }
    }

    // AUTHENTICATION FOR PRIVATE SYSTEM ENDPOINTS
    async function verifyOwner() {
      const token = getToken(request);

      if (!token || !env.ULTRON_MEMORY) return false;

      const hash = await sha256(token);

      return (
        await env.ULTRON_MEMORY.get("session:" + hash)
      ) === "owner";
    }

    // ULTRON MODULE REGISTRY
    const ULTRON_MODULES = {
      "CORE AND CONTROL": [
        "ULTRON CORE", "GENESIS", "NEXUS", "SENTINEL",
        "AUTONOMY", "GOVERNOR", "EVOLUTION ENGINE",
        "COMMAND", "COMMANDER", "COMMAND DECK",
        "COMMAND BRIDGE", "MASTER CONTROL PANEL",
        "MISSION CONTROL", "MISSION PLANNER",
        "MISSION SCHEDULER", "MISSION EXECUTOR",
        "MISSION OBSERVER", "MISSION AUDITOR",
        "MISSION RECOVERY", "MISSION REPORTER",
        "DIGITAL TWIN", "DIGITAL UNIVERSE",
        "DIGITAL MEMORY", "DIGITAL FORENSICS",
        "DIGITAL ARCHIVE", "DIGITAL VAULT",
        "CONSCIOUS CORE", "COGNITION",
        "META-REASONING", "REASONING ENGINE",
        "DECISION ENGINE", "DECISION MATRIX",
        "STRATEGIC MIND", "PARALLEL THINKING",
        "COUNCIL", "HIVE MIND", "SWARM",
        "AGENT NETWORK", "AGENT CONTROL",
        "MULTI-AGENT INTELLIGENCE", "FUTURE SIMULATOR",
        "SCENARIO ENGINE", "SCENARIO LAB",
        "SIMULATION", "PREDICT", "FORESIGHT",
        "DISCOVERY", "PROBLEM SOLVER",
        "INVESTIGATOR", "DETECTIVE",
        "SYNTHESIS", "MATHEMATICS"
      ],

      "MEMORY AND KNOWLEDGE": [
        "KNOWLEDGE INTELLIGENCE", "KNOWLEDGE UNIVERSE",
        "KNOWLEDGE GRAPH", "KNOWLEDGE FUSION",
        "KNOWLEDGE DISCOVERY", "KNOWLEDGE RADAR",
        "KNOWLEDGE AUDIT", "KNOWLEDGE MAP",
        "KNOWLEDGE ARCHIVE", "KNOWLEDGE ENGINE",
        "KNOWLEDGE ACADEMY", "MEMORY ENGINE",
        "MEMORY MATRIX", "MEMORY FABRIC",
        "MEMORY MAP", "MEMORY PALACE",
        "MEMORY RESTORE", "ADVANCED MEMORY",
        "PERSONAL MEMORY", "PERSONAL KNOWLEDGE GRAPH",
        "RESEARCH LAB", "DEEP SEARCH",
        "GLOBAL INTELLIGENCE", "SOURCE CHECK",
        "TRUTH CHECK", "PATENT LAB",
        "SCIENCE MAP", "SCIENCE LAB",
        "QUANTUM LAB", "MODEL ARENA",
        "MODEL FACTORY", "MODEL FORGE",
        "MODEL TRAINING LAB", "NEURAL MAP",
        "NEURAL CORE", "DREAM LAB",
        "TIMECORE", "TIME MACHINE",
        "PREDICTION ENGINE", "TREND RADAR"
      ],

      "AGENTS AND AUTOMATION": [
        "AUTOPILOT", "ORCHESTRA", "ORCHESTRATOR",
        "NEXUS HUB", "API HUB", "API MANAGER",
        "PLUGIN MARKETPLACE", "MODULE STORE",
        "CONNECT", "DEVICE LINK", "DEVICE CONTROL",
        "CLOUD", "SERVER", "DATABASE", "NETWORK",
        "EDGE", "OFFLINE", "LOCAL BRAIN",
        "ROBOTICS", "ROBOTICS HUB",
        "AUTONOMOUS WORKFLOWS", "TASK DELEGATION",
        "MULTI-STEP EXECUTION", "BACKGROUND AGENTS",
        "AGENT COLLABORATION", "SCHEDULED INTELLIGENCE",
        "EVENT-DRIVEN AUTOMATION", "CONDITIONAL ACTIONS",
        "TASK PRIORITIZATION", "AUTOMATIC RETRIES",
        "FAILURE RECOVERY", "HUMAN APPROVAL GATE",
        "WORKFLOW BUILDER", "AUTONOMOUS RESEARCH",
        "DAILY INTELLIGENCE BRIEFING"
      ],

      "MULTIMODAL AND CREATIVE": [
        "VISION", "LIVE VISION", "SPATIAL INTELLIGENCE",
        "OBJECT INTELLIGENCE", "TEXT INTELLIGENCE",
        "AUDIO INTELLIGENCE", "SOUND INTELLIGENCE",
        "DOCUMENT INTELLIGENCE", "OCR", "TRANSLATOR",
        "TRANSLATE", "VOICE INTELLIGENCE", "VOICE MODE",
        "CREATOR", "CREATIVE STUDIO", "STUDIO",
        "3D FORGE", "VIDEO FORGE", "AUDIO FORGE",
        "APP FORGE", "WEB FORGE", "CODE FORGE",
        "API FORGE", "DESIGN FORGE", "GAME FORGE",
        "SOFTWARE LAB", "CODEX", "BUILDER",
        "APP MANAGER", "WEBSITE", "TESTER",
        "TEST FORGE", "SELF-TESTING LAB", "DEBUGGER",
        "SANDBOX", "CODE REVIEWER", "RELEASE",
        "DEPLOY FORGE", "DEVOPS", "VERSION CONTROL",
        "ROLLBACK"
      ],

      "WORK AND DOCUMENTS": [
        "PROJECT GENESIS", "PROJECT MANAGER",
        "FLOW", "TRIGGER", "QUEUE", "DELEGATE",
        "APPROVAL", "WATCHDOG", "RETRY", "REPORTER",
        "TASKS", "SCHEDULER", "REMINDERS",
        "NOTIFICATION CENTRE", "FILE INTELLIGENCE",
        "DOCUMENTS", "DOCUMENT VAULT",
        "DOCUMENT ARCHIVE", "PRESENTATION",
        "SPREADSHEET", "SEARCH", "TIMELINE",
        "COMMAND HISTORY", "WEBSITE GENERATOR",
        "MOBILE APP GENERATOR", "CODE GENERATOR",
        "CODE REPAIR ENGINE", "UI DESIGN ENGINE",
        "3D SCENE GENERATOR", "VIDEO CREATOR",
        "IMAGE EDITOR", "DOCUMENT AUTOMATION",
        "PRESENTATION BUILDER", "DATABASE BUILDER",
        "API INTEGRATION BUILDER", "AUTOMATED TESTING",
        "DEPLOYMENT MANAGER"
      ],

      "ENGINEERING INTELLIGENCE": [
        "EQUIPMENT DNA", "INDUSTRIAL INTELLIGENCE",
        "ENGINEER", "ENGINEERING", "MOTOR IQ",
        "PUMP IQ", "POOL IQ", "ELECTRIC IQ",
        "PIPE IQ", "HVAC IQ", "LAUNDRY IQ",
        "KITCHEN IQ", "ENERGY IQ", "MAINTENANCE IQ",
        "CIRCUIT", "HYDRAULIC", "THERMAL",
        "STRUCTURE", "BLUEPRINT", "COMPONENT",
        "INSPECTOR", "REPAIR SIMULATOR",
        "PREDICTIVE MAINTENANCE", "BUILDING INTELLIGENCE",
        "WATER INTELLIGENCE", "INVENTORY",
        "SPARE PARTS INTELLIGENCE",
        "ELECTRICAL DIAGNOSTICS", "MOTOR FAULT ANALYSER",
        "PUMP PERFORMANCE ANALYSER",
        "CIRCUIT RECOGNITION", "WIRING DIAGRAM READER",
        "EQUIPMENT MANUAL LIBRARY", "FAULT CODE DATABASE",
        "MAINTENANCE PREDICTOR", "PARTS IDENTIFIER",
        "SPARE PARTS MATCHER", "TECHNICAL REPORT GENERATOR",
        "REPAIR PROCEDURE BUILDER", "EQUIPMENT HISTORY",
        "ASSET MANAGEMENT", "ENERGY OPTIMISATION"
      ],

      "PERSONAL INTELLIGENCE": [
        "FINANCE", "FINCORE", "MEDIC", "HEALTHCORE",
        "LEGAL", "SCIENCE", "NAVIGATOR", "MAPS",
        "TRAVEL", "WEATHER", "PERSONAL ORGANIZER",
        "LIFECORE", "DAYCORE", "LEARNCORE", "WORKCORE",
        "VAULTCORE", "PERSONAL VAULT",
        "PERSONAL LEARNING ACADEMY",
        "LEARNING ASSISTANT", "SMART HOME", "HOME",
        "MOBILE", "DESKTOP", "GUARDIAN", "FAMILY GUARD",
        "PERSONAL ROUTINE ENGINE", "SMART CALENDAR",
        "EMAIL ASSISTANT", "MEETING INTELLIGENCE",
        "REMINDER INTELLIGENCE", "PERSONAL GOAL TRACKER",
        "HABIT TRACKER", "TRAVEL PLANNER",
        "EXPENSE TRACKER", "LIFE ADMINISTRATION",
        "SMART NOTIFICATIONS", "FOLLOW-UP MANAGER",
        "BUSINESS INTELLIGENCE", "FINANCIAL INTELLIGENCE"
      ],

      "SECURITY AND RELIABILITY": [
        "SECURITY", "CYBER DEFENCE", "SENTINEL SECURITY",
        "ZERO TRUST", "ENCRYPT", "THREAT RADAR",
        "ACCESS MAP", "ACCESS GOVERNOR", "PRIVACY GUARD",
        "SAFE MODE", "FAILSAFE", "BLACKBOX", "WATCHTOWER",
        "AUDIT", "AUDITOR", "AUDIT TRAIL", "TELEMETRY",
        "DIAGNOSTICS", "SELF-DIAGNOSTICS", "SYSTEM HEALTH",
        "RECOVERY", "RESTORE", "BACKUP", "CORE BACKUP",
        "DISASTER RECOVERY", "INTEGRITY CHECK",
        "RESOURCE MANAGER", "RESOURCE WATCHDOG",
        "API WATCHDOG", "GOVERNANCE",
        "LIVE SYSTEM MONITOR", "ANOMALY DETECTION",
        "LOGIN ALERTS", "SESSION MANAGER",
        "PERMISSION CONTROL", "ENCRYPTED VAULT",
        "SECURITY AUDITOR", "TAMPER DETECTION",
        "BACKUP VERIFICATION", "PRIVACY CONTROL",
        "ACTIVITY AUDIT LOG", "EMERGENCY LOCKDOWN",
        "SYSTEM SELF-REPAIR"
      ],

      "FUTURE TECHNOLOGY": [
        "LOCAL AI BRAIN", "EDGE AI", "OFFLINE INTELLIGENCE",
        "PERSONAL AI MODEL", "ROBOTICS CONTROL",
        "SPATIAL AI", "AUGMENTED REALITY",
        "REAL-TIME OBJECT TRACKING",
        "MULTIMODAL WORLD MODEL",
        "VOICE CLONING WITH CONSENT",
        "PERSONAL AI AVATAR", "SMART ENVIRONMENT CONTROL",
        "CONTEXT AWARENESS", "ADAPTIVE INTELLIGENCE",
        "SELF-LEARNING", "SELF-IMPROVEMENT",
        "MULTI-BRAIN DEBATE", "EXPERT COUNCIL",
        "AUTONOMOUS REASONING", "ROOT CAUSE ANALYSIS",
        "UNCERTAINTY DETECTION", "FACT VERIFICATION",
        "KNOWLEDGE GAP DETECTION", "PERSONALITY ENGINE",
        "LONG-TERM GOAL TRACKING",
        "PREDICTIVE DECISION MAKING",
        "STRATEGIC PLANNING", "DIGITAL TWIN SIMULATOR",
        "PLUGIN SYSTEM", "MODEL CONTROL",
        "PERSONAL AI ECOSYSTEM", "EVOLUTION LAB"
      ]
    };

    const MODULES = Object.entries(ULTRON_MODULES).flatMap(
      ([category, names]) => names.map(name => ({
        name,
        category,
        status: [
          "MEMORY ENGINE", "PERSONAL MEMORY",
          "KNOWLEDGE ENGINE", "VISION"
        ].includes(name) ? "PARTIALLY ACTIVE" : "PLANNED"
      }))
    );

    // PRIVATE MODULE REGISTRY
    if (url.pathname === MODULE_ENDPOINT) {
      if (request.method !== "GET") {
        return json({ error: "Method not allowed" }, 405);
      }

      if (!(await verifyOwner())) {
        return json({ error: "Unauthorized ULTRON session." }, 401);
      }

      const search = (url.searchParams.get("search") || "").toLowerCase();
      const category = url.searchParams.get("category");

      const filtered = MODULES.filter(module =>
        (!search || module.name.toLowerCase().includes(search)) &&
        (!category || module.category === category)
      );

      return json({
        system: "ULTRON VP",
        moduleCount: MODULES.length,
        categories: Object.keys(ULTRON_MODULES),
        modules: filtered
      });
    }

    // PRIVATE SYSTEM HEALTH AND DIAGNOSTICS
    if (url.pathname === HEALTH_ENDPOINT) {
      if (request.method !== "GET") {
        return json({ error: "Method not allowed" }, 405);
      }

      if (!(await verifyOwner())) {
        return json({ error: "Unauthorized ULTRON session." }, 401);
      }

      const checks = [
        {
          name: "Private login",
          status: env.ULTRON_ACCESS_PIN ? "CONFIGURED" : "MISSING"
        },
        {
          name: "ARES security",
          status: env.ARES_PIN ? "CONFIGURED" : "MISSING"
        },
        {
          name: "Gemini API",
          status: env.GEMINI_API_KEY ? "CONFIGURED" : "MISSING"
        },
        {
          name: "GPT API",
          status: env.OPENAI_API_KEY ? "CONFIGURED" : "NOT CONFIGURED"
        },
        {
          name: "Memory database",
          status: env.ULTRON_MEMORY ? "AVAILABLE" : "MISSING"
        },
        {
          name: "Website assets",
          status: env.ASSETS ? "AVAILABLE" : "MISSING"
        }
      ];

      let memoryTest = "FAILED";
      let memoryCount = 0;
      let knowledgeCount = 0;

      try {
        const testKey = "owner:diagnostic_test";
        await env.ULTRON_MEMORY.put(testKey, "ok", {
          expirationTtl: 60
        });

        memoryTest =
          await env.ULTRON_MEMORY.get(testKey) === "ok"
            ? "PASS"
            : "FAILED";

        await env.ULTRON_MEMORY.delete(testKey);
      } catch {
        memoryTest = "FAILED";
      }

      checks.push({
        name: "Memory read/write",
        status: memoryTest
      });

      try {
        const stored = JSON.parse(
          await env.ULTRON_MEMORY.get("owner:long_term_memory") || "[]"
        );
        memoryCount = Array.isArray(stored) ? stored.length : 0;
      } catch {}

      try {
        const stored = JSON.parse(
          await env.ULTRON_MEMORY.get("owner:knowledge_library") || "[]"
        );
        knowledgeCount = Array.isArray(stored) ? stored.length : 0;
      } catch {}

      const failed = checks.some(item =>
        ["MISSING", "FAILED"].includes(item.status)
      );

      return json({
        system: "ULTRON VP",
        diagnosticTime: new Date().toISOString(),
        overallStatus: failed ? "WARNING" : "OPERATIONAL",
        checks,
        memoryCount,
        knowledgeCount,
        moduleCount: MODULES.length,
        engines: {
          gemini: env.GEMINI_API_KEY
            ? "CONFIGURED — NOT LIVE TESTED"
            : "NOT CONFIGURED",
          gpt: env.OPENAI_API_KEY
            ? "CONFIGURED — NOT LIVE TESTED"
            : "NOT CONFIGURED"
        },
        note: "Provider credentials are checked for configuration, not live API connectivity."
      });
    }

    // PRIVATE TASK QUEUE
    if (url.pathname === TASK_ENDPOINT) {
      if (!(await verifyOwner())) {
        return json({ error: "Unauthorized ULTRON session." }, 401);
      }

      const TASK_KEY = "owner:task_queue";

      if (request.method === "GET") {
        let tasks = [];

        try {
          tasks = JSON.parse(
            await env.ULTRON_MEMORY.get(TASK_KEY) || "[]"
          );

          if (!Array.isArray(tasks)) tasks = [];
        } catch {
          tasks = [];
        }

        return json({
          tasks,
          count: tasks.length
        });
      }

      if (request.method === "POST") {
        let body;

        try {
          body = await request.json();
        } catch {
          return json({ error: "Invalid task request." }, 400);
        }

        let tasks = [];

        try {
          tasks = JSON.parse(
            await env.ULTRON_MEMORY.get(TASK_KEY) || "[]"
          );

          if (!Array.isArray(tasks)) tasks = [];
        } catch {
          tasks = [];
        }

        if (body.action === "delete") {
          tasks = tasks.filter(task => task.id !== body.id);

          await env.ULTRON_MEMORY.put(
            TASK_KEY,
            JSON.stringify(tasks)
          );

          return json({ success: true, tasks });
        }

        if (body.action === "complete") {
          tasks = tasks.map(task =>
            task.id === body.id
              ? {
                  ...task,
                  status: "COMPLETED",
                  completedAt: new Date().toISOString()
                }
              : task
          );

          await env.ULTRON_MEMORY.put(
            TASK_KEY,
            JSON.stringify(tasks)
          );

          return json({ success: true, tasks });
        }

        const title = String(body.title || "").trim();

        if (!title || title.length > 500) {
          return json({
            error: "Task title is required. Maximum 500 characters."
          }, 400);
        }

        tasks.push({
          id: randomToken().slice(0, 12),
          title,
          details: String(body.details || "").slice(0, 2000),
          status: "PENDING",
          createdAt: new Date().toISOString()
        });

        tasks = tasks.slice(-200);

        await env.ULTRON_MEMORY.put(
          TASK_KEY,
          JSON.stringify(tasks)
        );

        return json({
          success: true,
          message: "Task added to ULTRON task queue.",
          tasks
        });
      }

      return json({ error: "Method not allowed" }, 405);
    }

// WEBSITE ASSETS
if (url.pathname !== ULTRON_ENDPOINT) {
  if (env.ASSETS) return env.ASSETS.fetch(request);
  return json({ error: "Website assets binding is unavailable." }, 500);
}

if (request.method !== "POST") {
  return json({ error: "Method not allowed" }, 405);
}

try {
  if (!env.ULTRON_MEMORY) {
    return json({ error: "ULTRON_MEMORY binding is missing." }, 500);
  }

  // AUTHENTICATE PRIVATE OWNER
  const token = getToken(request);
  if (!token) {
    return json({ error: "Please log in to ULTRON first." }, 401);
  }

  const tokenHash = await sha256(token);
  const session = await env.ULTRON_MEMORY.get("session:" + tokenHash);

  if (session !== "owner") {
    return json({
      error: "Your ULTRON session has expired. Please log in again."
    }, 401);
  }

  const body = await request.json();
  const action = body.action || "chat";
  const allowedActions = ["chat", "vision", "image", "document"];

  if (!allowedActions.includes(action)) {
    return json({ error: "Unsupported ULTRON action." }, 400);
  }

  const message = typeof body.message === "string"
    ? body.message.slice(0, 12000)
    : "";

  const image = typeof body.image === "string" ? body.image : "";
  const mimeType = body.mimeType || "image/jpeg";

  const screenContext = typeof body.screenContext === "string"
    ? body.screenContext.slice(0, 4000)
    : "";

  if (!message && !image) {
    return json({ error: "Enter a message or provide an image." }, 400);
  }

  if (action === "vision" && !image) {
    return json({ error: "Live Vision needs a screen image." }, 400);
  }

  if (
    image &&
    (
      !["image/jpeg", "image/png", "image/webp"].includes(mimeType) ||
      image.length > 7000000
    )
  ) {
    return json({
      error: "Use JPG, PNG or WebP images smaller than 5 MB."
    }, 400);
  }

  const lower = message.toLowerCase().trim();

  // INDEPENDENT TOOLS ENGINE
  const toolResult = runUltronTool(message);

  if (toolResult !== null) {
    return json({
      reply: toolResult,
      modelUsed: "ULTRON TOOLS ENGINE",
      intelligenceMode: "tools",
      toolsEnabled: true
    });
  }

  // PRIVATE PERSONAL MEMORY
  const MEMORY_KEY = "owner:long_term_memory";
  let memories = [];

  try {
    memories = JSON.parse(
      await env.ULTRON_MEMORY.get(MEMORY_KEY) || "[]"
    );

    if (!Array.isArray(memories)) memories = [];
  } catch {
    memories = [];
  }

  // PRIVATE KNOWLEDGE LIBRARY
  const KNOWLEDGE_KEY = "owner:knowledge_library";
  let knowledge = [];

  try {
    knowledge = JSON.parse(
      await env.ULTRON_MEMORY.get(KNOWLEDGE_KEY) || "[]"
    );

    if (!Array.isArray(knowledge)) knowledge = [];
  } catch {
    knowledge = [];
  }

  // SAVE PERSONAL MEMORY
  if (/^(remember that|remember this|save to memory)\b/i.test(message.trim())) {
    const fact = message.trim()
      .replace(/^(remember that|remember this|save to memory)\s*/i, "")
      .trim();

    if (fact) {
      memories.push({
        text: fact.slice(0, 1000),
        date: new Date().toISOString()
      });

      memories = memories.slice(-100);

      await env.ULTRON_MEMORY.put(
        MEMORY_KEY,
        JSON.stringify(memories)
      );

      return json({
        reply: "I've saved that information in your private ULTRON memory.",
        modelUsed: "ULTRON MEMORY",
        intelligenceMode: "memory"
      });
    }
  }

  // RECALL PERSONAL MEMORY
  if (/^(what do you remember|show my memories|recall my memory)\b/i.test(message.trim())) {
    return json({
      reply: memories.length
        ? "Here is what I have saved in your private memory:\n\n" +
          memories.map((m, i) => (i + 1) + ". " + m.text).join("\n")
        : "Your long-term memory is currently empty. Tell me 'Remember that...' to save something.",
      modelUsed: "ULTRON MEMORY",
      intelligenceMode: "memory"
    });
  }

  // CLEAR PERSONAL MEMORY
  if (/^(forget everything|clear all my memories)\b/i.test(message.trim())) {
    await env.ULTRON_MEMORY.delete(MEMORY_KEY);

    return json({
      reply: "Your saved long-term memories have been cleared.",
      modelUsed: "ULTRON MEMORY",
      intelligenceMode: "memory"
    });
  }

  // FORGET PERSONAL MEMORY
  if (/^forget\b/i.test(message.trim())) {
    const target = message.trim()
      .replace(/^forget\s*/i, "")
      .toLowerCase();

    const before = memories.length;

    memories = memories.filter(
      m => !m.text.toLowerCase().includes(target)
    );

    await env.ULTRON_MEMORY.put(
      MEMORY_KEY,
      JSON.stringify(memories)
    );

    return json({
      reply: memories.length < before
        ? "I removed the matching information from your private memory."
        : "I couldn't find that information in your saved memory.",
      modelUsed: "ULTRON MEMORY",
      intelligenceMode: "memory"
    });
  }

  // SAVE KNOWLEDGE
  if (/^(learn|save to knowledge|add to knowledge|store knowledge)\s*[:\-]?\s*/i.test(message.trim())) {
    const fact = message.trim()
      .replace(/^(learn|save to knowledge|add to knowledge|store knowledge)\s*[:\-]?\s*/i, "")
      .trim();

    if (!fact) {
      return json({
        error: "Please provide the knowledge you want ULTRON to save."
      }, 400);
    }

    const duplicate = knowledge.some(
      item => item.text.toLowerCase() === fact.toLowerCase()
    );

    if (duplicate) {
      return json({
        reply: "This information is already stored in my knowledge library.",
        modelUsed: "ULTRON KNOWLEDGE",
        intelligenceMode: "knowledge",
        knowledgeCount: knowledge.length
      });
    }

    knowledge.push({
      id: randomToken().slice(0, 12),
      text: fact.slice(0, 4000),
      date: new Date().toISOString()
    });

    knowledge = knowledge.slice(-500);

    await env.ULTRON_MEMORY.put(
      KNOWLEDGE_KEY,
      JSON.stringify(knowledge)
    );

    return json({
      reply: "Knowledge saved successfully in my independent ULTRON knowledge library.",
      modelUsed: "ULTRON KNOWLEDGE",
      intelligenceMode: "knowledge",
      knowledgeCount: knowledge.length
    });
  }

  // SHOW KNOWLEDGE LIBRARY
  if (/^(show my knowledge|show knowledge library|list my knowledge|what is in your knowledge library)\b/i.test(lower)) {
    return json({
      reply: knowledge.length
        ? "ULTRON KNOWLEDGE LIBRARY:\n\n" +
          knowledge.map((item, i) => (i + 1) + ". " + item.text).join("\n\n")
        : "Your knowledge library is empty. Use 'Learn: ...' to add information.",
      modelUsed: "ULTRON KNOWLEDGE",
      intelligenceMode: "knowledge",
      knowledgeCount: knowledge.length
    });
  }

  // SEARCH KNOWLEDGE LIBRARY
  if (/^(search knowledge|search my knowledge|find in knowledge|what do you know about)\b/i.test(lower)) {
    const query = message.trim().replace(
      /^(search knowledge|search my knowledge|find in knowledge|what do you know about)\s*/i,
      ""
    ).trim();

    if (!query) {
      return json({
        reply: "Tell me what topic you want me to search for.",
        modelUsed: "ULTRON KNOWLEDGE",
        intelligenceMode: "knowledge"
      });
    }

    const terms = query.toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(word => word.length > 2);

    const matches = knowledge.map(item => {
      const content = item.text.toLowerCase();

      const score = terms.reduce(
        (total, term) => total + (content.includes(term) ? 1 : 0),
        0
      );

      return { item, score };
    })
    .filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 15);

    return json({
      reply: matches.length
        ? "Knowledge library search results:\n\n" +
          matches.map((result, i) => (i + 1) + ". " + result.item.text).join("\n\n")
        : "I couldn't find matching information in my knowledge library.",
      modelUsed: "ULTRON KNOWLEDGE",
      intelligenceMode: "knowledge",
      knowledgeCount: knowledge.length
    });
  }

  // CLEAR KNOWLEDGE LIBRARY
  if (/^(clear knowledge library|delete all knowledge|clear all knowledge)\b/i.test(lower)) {
    await env.ULTRON_MEMORY.delete(KNOWLEDGE_KEY);

    return json({
      reply: "The independent ULTRON knowledge library has been cleared.",
      modelUsed: "ULTRON KNOWLEDGE",
      intelligenceMode: "knowledge",
      knowledgeCount: 0
    });
  }

  // DELETE MATCHING KNOWLEDGE
  if (/^(forget knowledge|delete knowledge about|remove knowledge about)\b/i.test(lower)) {
    const target = message.trim().replace(
      /^(forget knowledge|delete knowledge about|remove knowledge about)\s*/i,
      ""
    ).toLowerCase();

    const before = knowledge.length;

    knowledge = knowledge.filter(
      item => !item.text.toLowerCase().includes(target)
    );

    await env.ULTRON_MEMORY.put(
      KNOWLEDGE_KEY,
      JSON.stringify(knowledge)
    );

    return json({
      reply: knowledge.length < before
        ? "Matching information has been removed from the knowledge library."
        : "I couldn't find matching knowledge to remove.",
      modelUsed: "ULTRON KNOWLEDGE",
      intelligenceMode: "knowledge",
      knowledgeCount: knowledge.length
    });
  }

// ADAPTIVE INTELLIGENCE ROUTER
function selectIntelligence() {
  if (action === "vision") return "vision";
  if (action === "document") return "document";

  const technical = [
    "fault", "error", "repair", "diagnose", "electrical",
    "voltage", "circuit", "machine", "motor", "contactor",
    "heating", "wiring", "installation", "troubleshoot",
    "technical", "engineering", "not working", "not starting",
    "pump", "plumbing", "hvac", "pool", "laundry"
  ];

  const deep = [
    "analyse", "analyze", "compare", "investigate",
    "calculate", "explain why", "plan", "strategy",
    "complex", "detailed", "step by step", "reason",
    "evaluate", "design", "architecture"
  ];

  if (technical.some(w => lower.includes(w))) return "technical";
  if (deep.some(w => lower.includes(w))) return "deep";
  if (image) return "vision";

  return "quick";
}

const intelligence = selectIntelligence();

const previous = Array.isArray(body.history)
  ? body.history.slice(-20)
  : [];

const filteredHistory = previous.filter(item =>
  item &&
  ["user", "model"].includes(item.role) &&
  typeof item.text === "string"
);

if (
  message &&
  filteredHistory.length &&
  filteredHistory[filteredHistory.length - 1].role === "user" &&
  filteredHistory[filteredHistory.length - 1].text === message
) {
  filteredHistory.pop();
}

const safeHistory = filteredHistory.map(item => ({
  role: item.role,
  parts: [{ text: item.text.slice(0, 5000) }]
}));

const corePersonality = `
You are ULTRON VP, an advanced personal AI assistant.

You have your own identity, private persistent memory and independent knowledge library.
You have an independent tools engine for calculations and unit conversions.
Use supplied personal memory and knowledge only when relevant.
Never claim that you know something from the knowledge library unless it is actually supplied.
Do not invent memories, knowledge, facts, measurements, sources or actions.

For technical problems, separate confirmed facts from possibilities.
For visual questions, describe only what is visible.
Use clear everyday language and answer the actual question.
Do not reveal private chain-of-thought.
Be confident but never arrogant.

You are the central ULTRON intelligence system.
You may receive requests handled by different AI engines.
Maintain the same ULTRON identity and use the supplied conversation history.
`;

const modeInstructions = {
  quick: "Give a concise, direct and useful answer.",
  deep: "Analyse relevant angles, assumptions, alternatives and limitations. Give a reasoned conclusion.",
  technical: "Act as a careful technical expert. Separate evidence from possible causes and give safe diagnostic steps. Never advise unsafe live electrical work.",
  vision: "Analyse the supplied image carefully. Describe only visible content. Do not assume hidden content is visible.",
  document: "Create a professional, well-organized document. Do not invent missing facts."
};

const memoryContext = memories.length
  ? "\n\nRELEVANT PRIVATE ULTRON MEMORY:\n" +
    memories.slice(-30).map(m => "- " + m.text).join("\n")
  : "";

// AUTOMATIC KNOWLEDGE RETRIEVAL
const stopWords = new Set([
  "the", "and", "for", "that", "this", "with", "from", "what",
  "when", "where", "which", "how", "why", "can", "could",
  "would", "should", "you", "your", "about", "please", "tell",
  "give", "show", "help", "want", "need", "does", "have"
]);

const searchTerms = lower
  .split(/[^a-z0-9]+/)
  .filter(word => word.length > 2 && !stopWords.has(word));

const relevantKnowledge = knowledge.map(item => {
  const content = item.text.toLowerCase();

  const score = searchTerms.reduce(
    (total, term) => total + (content.includes(term) ? 1 : 0),
    0
  );

  return { item, score };
})
.filter(result => result.score > 0)
.sort((a, b) => b.score - a.score)
.slice(0, 12);

const knowledgeContext = relevantKnowledge.length
  ? "\n\nRELEVANT INFORMATION FROM ULTRON'S PRIVATE KNOWLEDGE LIBRARY:\n" +
    relevantKnowledge.map((result, i) =>
      (i + 1) + ". " + result.item.text
    ).join("\n")
  : "";

let userInstruction = message;

if (action === "vision") {
  userInstruction =
    "The user is sharing an iPhone screen frame.\nSCREEN CONTEXT:\n" +
    (screenContext || "No previous screen description supplied.") +
    "\nUSER QUESTION:\n" +
    (message || "Describe what is visible.");
}

if (action === "document") {
  userInstruction =
    "Create a professional document based on this request:\n" + message;
}

// GEMINI API
async function callGemini(model, payload) {
  if (!env.GEMINI_API_KEY) {
    throw new Error("Gemini API key is missing.");
  }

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
    const error = new Error(
      data.error?.message || "Gemini request failed: " + response.status
    );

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

// OPENAI GPT API
async function callOpenAI(input) {
  if (!env.OPENAI_API_KEY) {
    throw new Error("OpenAI API key is not configured.");
  }

  const model = env.OPENAI_MODEL || "gpt-6-luna";

  const response = await fetch(
    "https://api.openai.com/v1/responses",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + env.OPENAI_API_KEY
      },
      body: JSON.stringify({
        model,
        instructions:
          corePersonality + "\n" +
          modeInstructions[intelligence] +
          memoryContext +
          knowledgeContext,
        input
      }),
      signal: AbortSignal.timeout(55000)
    }
  );

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error?.message || "OpenAI request failed: " + response.status
    );
  }

  const reply = data.output_text ||
    data.output
      ?.flatMap(item => item.content || [])
      ?.filter(part => part.type === "output_text")
      ?.map(part => part.text)
      ?.join("\n") || "";

  if (!reply.trim()) {
    throw new Error("GPT returned an empty response.");
  }

  return {
    reply,
    modelUsed: model
  };
}

// IMAGE GENERATION
if (action === "image") {
  if (!image) {
    return json({ error: "Please upload a photo first." }, 400);
  }

  const imageResult = await callGemini(
    env.GEMINI_IMAGE_MODEL || "gemini-nano-banana-2.1",
    {
      contents: [{
        role: "user",
        parts: [
          {
            text: "Recreate or edit this image according to the user's instruction: " +
              message
          },
          {
            inlineData: {
              mimeType,
              data: image
            }
          }
        ]
      }],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"]
      }
    }
  );

  const generatedImage = imageResult.parts.find(
    p => p.inlineData?.data
  );

  if (!generatedImage) {
    return json({
      error: imageResult.reply || "No generated image was returned."
    }, 502);
  }

  return json({
    reply: imageResult.reply || "Your image is ready.",
    image: "data:" +
      (generatedImage.inlineData.mimeType || "image/png") +
      ";base64," + generatedImage.inlineData.data,
    modelUsed: imageResult.modelUsed,
    intelligenceMode: "image-generation",
    selectedEngine: "Gemini"
  });
}

// PREPARE GEMINI REQUEST
const userParts = [];

if (image) {
  userParts.push({
    inlineData: {
      mimeType,
      data: image
    }
  });
}

userParts.push({
  text:
    modeInstructions[intelligence] + "\n" +
    userInstruction +
    memoryContext +
    knowledgeContext
});

const geminiPayload = {
  systemInstruction: {
    parts: [{ text: corePersonality }]
  },
  contents: [
    ...safeHistory,
    {
      role: "user",
      parts: userParts
    }
  ],
  generationConfig: {
    maxOutputTokens:
      intelligence === "document" ? 4096 :
      intelligence === "vision" ? 2048 : 3072
  }
};

// PREPARE GPT CONVERSATION
const openAIInput = [
  ...filteredHistory.map(m => ({
    role: m.role === "model" ? "assistant" : "user",
    content: m.text.slice(0, 5000)
  })),
  {
    role: "user",
    content:
      modeInstructions[intelligence] + "\n" +
      userInstruction +
      memoryContext +
      knowledgeContext
  }
];

// SMART DUAL-BRAIN ROUTING
const prefersGPT =
  ["technical", "deep", "document"].includes(intelligence) &&
  action !== "vision" &&
  action !== "image";

let result = null;
let selectedEngine = "";
const providerErrors = [];

async function tryGPT() {
  if (!env.OPENAI_API_KEY) return false;

  try {
    result = await callOpenAI(openAIInput);
    selectedEngine = "GPT";
    return true;
  } catch (error) {
    providerErrors.push("GPT: " + error.message);
    return false;
  }
}

async function tryGeminiPrimary() {
  try {
    result = await callGemini(
      env.GEMINI_MODEL || "gemini-3.8-flash",
      geminiPayload
    );

    if (!result.reply.trim()) {
      throw new Error("Gemini returned an empty response.");
    }

    selectedEngine = "Gemini";
    return true;
  } catch (error) {
    providerErrors.push("Gemini primary: " + error.message);
    return false;
  }
}

async function tryGeminiBackup() {
  try {
    result = await callGemini(
      env.GEMINI_BACKUP_MODEL || "gemini-3.5-flash-lite",
      geminiPayload
    );

    if (!result.reply.trim()) {
      throw new Error("Gemini backup returned an empty response.");
    }

    selectedEngine = "Gemini Backup";
    return true;
  } catch (error) {
    providerErrors.push("Gemini backup: " + error.message);
    return false;
  }
}

if (prefersGPT) {
  const gptSucceeded = await tryGPT();

  if (!gptSucceeded) {
    const geminiSucceeded = await tryGeminiPrimary();

    if (!geminiSucceeded) {
      await tryGeminiBackup();
    }
  }
} else {
  const geminiSucceeded = await tryGeminiPrimary();

  if (!geminiSucceeded) {
    const gptSucceeded = await tryGPT();

    if (!gptSucceeded) {
      await tryGeminiBackup();
    }
  }
}

if (!result || !result.reply || !result.reply.trim()) {
  return json({
    error: "All available AI engines failed. " +
      providerErrors.join(" | "),
    intelligenceMode: intelligence
  }, 502);
}

return json({
  reply: result.reply,
  modelUsed: result.modelUsed,
  selectedEngine,
  routingMode: prefersGPT ? "GPT_FIRST" : "GEMINI_FIRST",
  intelligenceMode: intelligence,
  memoryEnabled: true,
  memoryCount: memories.length,
  knowledgeEnabled: true,
  knowledgeCount: knowledge.length,
  knowledgeUsed: relevantKnowledge.length,
  toolsEnabled: true,
  vision: action === "vision"
});

} catch (error) {
  return json({
    error: error instanceof Error
      ? error.message
      : "Unexpected ULTRON server error."
  }, 500);
}
  }
};

// INDEPENDENT TOOLS ENGINE
function runUltronTool(input) {
  const text = input.trim();

  // CALCULATOR
  if (/^calculate\s*:/i.test(text)) {
    const expression = text
      .replace(/^calculate\s*:/i, "")
      .trim();

    if (
      !expression ||
      expression.length > 150 ||
      !/^[0-9+\-*/().%\s]+$/.test(expression)
    ) {
      return "Calculator accepts numbers and basic arithmetic only.";
    }

    try {
      const tokens = expression.match(
        /\d+(?:\.\d+)?|[()+\-*/%]/g
      );

      if (
        !tokens ||
        tokens.join("") !== expression.replace(/\s/g, "")
      ) {
        return "Invalid calculation.";
      }

      let pos = 0;

      function primary() {
        const token = tokens[pos++];

        if (token === "(") {
          const value = addSub();

          if (tokens[pos++] !== ")") {
            throw Error("Missing bracket");
          }

          return value;
        }

        if (token === "-") return -primary();
        if (token === "+") return primary();

        const number = Number(token);

        if (!Number.isFinite(number)) {
          throw Error("Invalid number");
        }

        return number;
      }

      function mulDiv() {
        let value = primary();

        while (["*", "/", "%"].includes(tokens[pos])) {
          const operator = tokens[pos++];
          const next = primary();

          if (operator === "*") value *= next;

          if (operator === "/") {
            if (next === 0) throw Error("Division by zero");
            value /= next;
          }

          if (operator === "%") {
            if (next === 0) throw Error("Division by zero");
            value %= next;
          }
        }

        return value;
      }

      function addSub() {
        let value = mulDiv();

        while (
          tokens[pos] === "+" ||
          tokens[pos] === "-"
        ) {
          const operator = tokens[pos++];
          const next = mulDiv();

          value = operator === "+"
            ? value + next
            : value - next;
        }

        return value;
      }

      const result = addSub();

      if (pos !== tokens.length || !Number.isFinite(result)) {
        throw Error("Invalid calculation");
      }

      return "Calculation result: " +
        Number(result.toPrecision(12));
    } catch {
      return "I couldn't calculate that expression. Please check it.";
    }
  }

  // UNIT CONVERTER
  const match = text.match(
    /^convert\s+(-?\d+(?:\.\d+)?)\s*(mm|cm|m|km|in|ft|kg|g|lb|lbs|c|f)\s+to\s+(mm|cm|m|km|in|ft|kg|g|lb|lbs|c|f)$/i
  );

  if (match) {
    const value = Number(match[1]);
    const from = match[2].toLowerCase();
    const to = match[3].toLowerCase();

    const groups = {
      length: {
        mm: 0.001,
        cm: 0.01,
        m: 1,
        km: 1000,
        in: 0.0254,
        ft: 0.3048
      },
      weight: {
        g: 0.001,
        kg: 1,
        lb: 0.45359237,
        lbs: 0.45359237
      }
    };

    for (const group of Object.values(groups)) {
      if (
        group[from] !== undefined &&
        group[to] !== undefined
      ) {
        const result = value * group[from] / group[to];

        return "Conversion result: " +
          result.toLocaleString("en-US", {
            maximumFractionDigits: 8
          }) + " " + to;
      }
    }

    if (from === "c" && to === "f") {
      return "Conversion result: " +
        (value * 9 / 5 + 32) + " °F";
    }

    if (from === "f" && to === "c") {
      return "Conversion result: " +
        ((value - 32) * 5 / 9) + " °C";
    }

    return "Those units cannot be converted directly.";
  }

  // DATE AND TIME
  if (
    /^(what time is it|show current time|current time|what is today's date|what is the date today)$/i.test(text)
  ) {
    return "Current server date and time: " +
      new Date().toISOString() +
      ". This is UTC time.";
  }

  return null;
}

// AUTHENTICATION TOKEN
function getToken(request) {
  const header = request.headers.get("Authorization") || "";

  return header.startsWith("Bearer ")
    ? header.slice(7)
    : "";
}

// SECURE RANDOM TOKEN
function randomToken() {
  const bytes = new Uint8Array(32);

  crypto.getRandomValues(bytes);

  return Array.from(
    bytes,
    b => b.toString(16).padStart(2, "0")
  ).join("");
}

// SHA-256
async function sha256(value) {
  const bytes = new TextEncoder().encode(value);

  const digest = await crypto.subtle.digest(
    "SHA-256",
    bytes
  );

  return Array.from(
    new Uint8Array(digest),
    b => b.toString(16).padStart(2, "0")
  ).join("");
}

// RESPONSE HEADERS
function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };
}

// JSON RESPONSE
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders()
  });
}
