// ULTRON VP - UPDATED WORKER
// Preserves existing endpoints, ARES, modules and static assets.
// Patched timeout budget, finishReason diagnostics, safe image 504 handling,
// and OpenAI GPT-6 fallback / second-pass verification.

const ULTRON_MODULE_DOMAINS = {
  core_command: {
    label: "Core, Command & Evolution",
    defaultAction: "chat",
    instruction: "Operate as ULTRON VP executive command layer. Be structured, decisive, and explicit about assumptions."
  },
  digital_twin_memory: {
    label: "Digital Twin, Knowledge & Memory",
    defaultAction: "chat",
    instruction: "Map entities, relationships, timelines, and verifiable memory records. Flag unconfirmed claims."
  },
  reasoning_sim: {
    label: "Reasoning, Council & Simulation",
    defaultAction: "chat",
    instruction: "Run multi-angle analysis, trade-offs, failure modes, and scenario branches before recommending action."
  },
  forge_builders: {
    label: "Code, App, UI, Media & Doc Forges",
    defaultAction: "document",
    instruction: "Produce clean, copy-ready specifications, code, schemas, or structured deliverables with clear placeholders."
  },
  security_reliability: {
    label: "Security, Audit & Recovery",
    defaultAction: "chat",
    instruction: "Prioritize least privilege, auditability, rollback safety, and hazard warnings. Never invent telemetry."
  },
  autonomy_ops: {
    label: "Autonomy, Workflows & Orchestration",
    defaultAction: "chat",
    instruction: "Break work into deterministic steps, dependencies, retries, approval gates, and verification checks."
  },
  personal_life: {
    label: "Personal Assistant & Life OS",
    defaultAction: "chat",
    instruction: "Organize schedules, habits, budgets, travel, and follow-ups concisely with actionable next steps."
  },
  engineering_iq: {
    label: "Industrial & Engineering IQ",
    defaultAction: "chat",
    instruction: "Separate confirmed observations from hypotheses, list safe de-energized checks, and highlight hazards."
  }
};

const SESSION_TTL_SECONDS = 60 * 60 * 24;
const PAIRING_CODE_TTL_SECONDS = 60 * 10;
const MAX_ALERTS_STORED = 200;
const MAX_USAGE_REPORTS_PER_DEVICE = 100;

function normalizeModuleKey(rawName) {
  return String(rawName || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function resolveUltronModule(rawName) {
  const key = normalizeModuleKey(rawName);
  if (!key) return null;

  if (/MOTOR|PUMP|POOL|ELECTRIC|PIPE|HVAC|LAUNDRY|KITCHEN|ENERGY|MAINTENANCE|CIRCUIT|HYDRAULIC|THERMAL|STRUCTURE|BLUEPRINT|COMPONENT|INSPECTOR|REPAIR_SIM|PREDICTIVE|BUILDING|WATER|INVENTORY|SPARE_PARTS|EQUIPMENT|WIRING|MANUAL|FAULT_CODE|PARTS_ID/.test(key)) {
    return { key, ...ULTRON_MODULE_DOMAINS.engineering_iq };
  }
  if (/SECURITY|SENTINEL|GUARD|ZERO_TRUST|ENCRYPT|THREAT|ACCESS|PRIVACY|SAFE_MODE|FAILSAFE|BLACKBOX|WATCHTOWER|AUDIT|TAMPER|BACKUP|DISASTER|LOCKDOWN|SELF_REPAIR|LOGIN_ALERT|SESSION_MAN|PERMISSION|VAULT/.test(key)) {
    return { key, ...ULTRON_MODULE_DOMAINS.security_reliability };
  }
  if (/FORGE|GENERATOR|STUDIO|CODEX|BUILDER|WEBSITE|MOBILE_APP|CODE_|UI_DESIGN|3D_|VIDEO_|IMAGE_EDIT|DOCUMENT_|PRESENTATION|DATABASE_BUILD|API_INTEGRAT|TESTER|DEBUGGER|SANDBOX|REVIEW|RELEASE|DEPLOY|DEVOPS|VERSION_|OCR|TRANSLAT/.test(key)) {
    return { key, ...ULTRON_MODULE_DOMAINS.forge_builders };
  }
  if (/TWIN|UNIVERSE|WORLD|MEMORY|FORENSICS|KNOWLEDGE|RESEARCH|PATENT|SCIENCE|QUANTUM|MODEL_|NEURAL|DREAM|ARCHIVE|VAULT/.test(key)) {
    return { key, ...ULTRON_MODULE_DOMAINS.digital_twin_memory };
  }
  if (/REASONING|COGNITION|DECISION|STRATEGY|COUNCIL|HIVE|SWARM|SIMULATOR|SCENARIO|PREDICT|FORESIGHT|DISCOVERY|DETECTIVE|SYNTHESIS|MATHEMATICS|DEBATE|UNCERTAINTY|FACT_VERIF|ROOT_CAUSE/.test(key)) {
    return { key, ...ULTRON_MODULE_DOMAINS.reasoning_sim };
  }
  if (/FLOW|TRIGGER|QUEUE|DELEGATE|APPROVAL|WATCHDOG|RETRY|SCHEDULER|WORKFLOW|AGENT|AUTOPILOT|ORCHESTRA|BACKGROUND|EVENT_DRIVEN|CONDITIONAL|PRIORIT|BRIEFING/.test(key)) {
    return { key, ...ULTRON_MODULE_DOMAINS.autonomy_ops };
  }
  if (/FINANCE|FINCORE|MEDIC|HEALTH|LEGAL|NAVIGATOR|MAPS|TRAVEL|WEATHER|ORGANIZER|LIFECORE|DAYCORE|LEARNCORE|WORKCORE|ACADEMY|ROUTINE|CALENDAR|EMAIL|MEETING|REMINDER|GOAL|HABIT|EXPENSE|ADMIN|FOLLOW_UP|NOTIFICATION/.test(key)) {
    return { key, ...ULTRON_MODULE_DOMAINS.personal_life };
  }
  return { key, ...ULTRON_MODULE_DOMAINS.core_command };
}

function generateSecureToken(bytes = 32) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, b => b.toString(16).padStart(2, "0")).join("");
}

function generatePairingCode() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String((arr[0] % 900000) + 100000);
}

async function sha256Hex(input) {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer), b => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function getBearerToken(request) {
  const auth = request.headers.get("Authorization") || "";
  if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
  return "";
}

async function kvGetJson(env, key, fallback = null) {
  if (!env.ULTRON_MEMORY) return fallback;
  const raw = await env.ULTRON_MEMORY.get(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function kvPutJson(env, key, value, options = undefined) {
  if (!env.ULTRON_MEMORY) {
    throw new Error("KV binding ULTRON_MEMORY is not configured.");
  }
  await env.ULTRON_MEMORY.put(key, JSON.stringify(value), options);
}

function getAdminPin(env) {
  return env.ARES_ADMIN_PIN || env.ARES_PIN || "";
}

function sanitizeDevice(device) {
  const { tokenHash, ...safe } = device;
  return safe;
}

async function verifyAdminSession(request, env) {
  const token = getBearerToken(request);
  if (!token || !env.ULTRON_MEMORY) return null;
  const tokenHash = await sha256Hex(token);
  const session = await kvGetJson(env, `ares:session:${tokenHash}`);
  if (!session) return null;

  if (Date.now() > session.expiresAt) {
    await env.ULTRON_MEMORY.delete(`ares:session:${tokenHash}`);
    return null;
  }
  return { ...session, tokenHash };
}

async function verifyDeviceToken(request, env) {
  const token = request.headers.get("X-ARES-Device-Token") || getBearerToken(request);
  if (!token || !env.ULTRON_MEMORY) return null;

  const tokenHash = await sha256Hex(token);
  const mapping = await kvGetJson(env, `ares:device_token:${tokenHash}`);
  if (!mapping || !mapping.deviceId) return null;

  const devices = (await kvGetJson(env, "ares:devices", [])) || [];
  const device = devices.find(d => d.id === mapping.deviceId);

  if (!device || device.status === "revoked") return null;
  return device;
}

async function appendAlert(env, alert) {
  const alerts = (await kvGetJson(env, "ares:alerts", [])) || [];

  const entry = {
    id: `alt_${Date.now()}_${generateSecureToken(4)}`,
    timestamp: new Date().toISOString(),
    severity: ["info", "warning", "critical"].includes(alert.severity)
      ? alert.severity : "info",
    type: String(alert.type || "system").slice(0, 40),
    deviceId: alert.deviceId || null,
    deviceName: String(alert.deviceName || "System").slice(0, 80),
    title: String(alert.title || "ARES Event").slice(0, 120),
    message: String(alert.message || "").slice(0, 500),
    acknowledged: false
  };

  alerts.unshift(entry);
  if (alerts.length > MAX_ALERTS_STORED) alerts.length = MAX_ALERTS_STORED;

  await kvPutJson(env, "ares:alerts", alerts);
  return entry;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    const ULTRON_ENDPOINT = "/.netlify/functions/ultron-ai";
    const ARES_VERIFY_ENDPOINT = "/api/ares/verify";
    const MODULES_ENDPOINT = "/api/ultron/modules";

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders()
      });
    }

    // Legacy ARES PIN verification
    if (pathname === ARES_VERIFY_ENDPOINT) {
      if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

      const adminPin = getAdminPin(env);
      if (!adminPin) return json({ error: "ARES PIN is not configured." }, 500);

      try {
        const body = await request.json();
        const enteredPin = String(body.pin || "").trim();

        const ok = timingSafeEqual(
          await sha256Hex(enteredPin),
          await sha256Hex(String(adminPin).trim())
        );

        if (!ok) return json({ authorized: false, error: "Incorrect ARES code." }, 401);

        let token = null;
        let expiresAt = null;

        if (env.ULTRON_MEMORY) {
          token = generateSecureToken(32);
          const tokenHash = await sha256Hex(token);
          expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000;

          await kvPutJson(
            env,
            `ares:session:${tokenHash}`,
            {
              role: "admin",
              createdAt: new Date().toISOString(),
              expiresAt
            },
            { expirationTtl: SESSION_TTL_SECONDS }
          );
        }

        return json({
          authorized: true,
          ok: true,
          message: "ARES access verified.",
          token,
          expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null
        });
      } catch {
        return json({ error: "Invalid ARES verification request." }, 400);
      }
    }

    // ARES login
    if (pathname === "/api/ares/auth/login" && request.method === "POST") {
      const adminPin = getAdminPin(env);

      if (!adminPin) {
        return json({ ok: false, error: "ARES_ADMIN_PIN / ARES_PIN not configured." }, 500);
      }
      if (!env.ULTRON_MEMORY) {
        return json({ ok: false, error: "ULTRON_MEMORY KV binding missing." }, 500);
      }

      try {
        const body = await request.json();
        const pin = String(body.pin || "").trim();
        const ip = request.headers.get("CF-Connecting-IP") || "unknown";
        const rateKey = `ares:ratelimit:login:${await sha256Hex(ip)}`;

        const rate = (await kvGetJson(env, rateKey, {
          count: 0,
          resetAt: Date.now() + 60000
        })) || {
          count: 0,
          resetAt: Date.now() + 60000
        };

        if (Date.now() < rate.resetAt && rate.count >= 5) {
          return json({
            ok: false,
            error: "Too many failed attempts. Try again shortly."
          }, 429);
        }

        const ok = timingSafeEqual(
          await sha256Hex(pin),
          await sha256Hex(String(adminPin).trim())
        );

        if (!ok) {
          const count = Date.now() < rate.resetAt ? rate.count + 1 : 1;
          await kvPutJson(
            env,
            rateKey,
            { count, resetAt: Date.now() + 60000 },
            { expirationTtl: 120 }
          );
          return json({ ok: false, error: "Invalid PIN." }, 401);
        }

        await env.ULTRON_MEMORY.delete(rateKey);

        const rawToken = generateSecureToken(32);
        const tokenHash = await sha256Hex(rawToken);
        const expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000;

        await kvPutJson(
          env,
          `ares:session:${tokenHash}`,
          {
            role: "admin",
            createdAt: new Date().toISOString(),
            expiresAt
          },
          { expirationTtl: SESSION_TTL_SECONDS }
        );

        return json({
          ok: true,
          token: rawToken,
          expiresAt: new Date(expiresAt).toISOString()
        });
      } catch {
        return json({ ok: false, error: "Invalid login payload." }, 400);
      }
    }

    if (pathname === "/api/ares/auth/session" && request.method === "GET") {
      const session = await verifyAdminSession(request, env);
      if (!session) return json({ ok: false, error: "Session expired." }, 401);

      return json({
        ok: true,
        authenticated: true,
        expiresAt: new Date(session.expiresAt).toISOString()
      });
    }

    if (pathname === "/api/ares/auth/logout" && request.method === "POST") {
      const session = await verifyAdminSession(request, env);

      if (session && env.ULTRON_MEMORY) {
        await env.ULTRON_MEMORY.delete(`ares:session:${session.tokenHash}`);
      }
      return json({ ok: true });
    }

    // ARES overview
    if (pathname === "/api/ares/overview" && request.method === "GET") {
      const session = await verifyAdminSession(request, env);
      if (!session) return json({ ok: false, error: "Unauthorized." }, 401);

      const devices = (await kvGetJson(env, "ares:devices", [])) || [];
      const alerts = (await kvGetJson(env, "ares:alerts", [])) || [];

      return json({
        ok: true,
        stats: {
          totalDevices: devices.length,
          activeDevices: devices.filter(d => d.status === "active").length,
          revokedDevices: devices.filter(d => d.status === "revoked").length,
          totalAlerts: alerts.length,
          unacknowledgedAlerts: alerts.filter(a => !a.acknowledged).length
        },
        devices: devices.map(sanitizeDevice),
        recentAlerts: alerts.slice(0, 20)
      });
    }

    // ARES pairing creation
    if (pathname === "/api/ares/pairing/create" && request.method === "POST") {
      const session = await verifyAdminSession(request, env);
      if (!session) return json({ ok: false, error: "Unauthorized." }, 401);

      const body = await request.json().catch(() => ({}));
      const label = String(body.label || "Android Device").trim().slice(0, 60);
      const code = generatePairingCode();
      const expiresAt = Date.now() + PAIRING_CODE_TTL_SECONDS * 1000;

      await kvPutJson(
        env,
        `ares:pair:${code}`,
        {
          code,
          label,
          createdAt: new Date().toISOString(),
          expiresAt,
          used: false
        },
        { expirationTtl: PAIRING_CODE_TTL_SECONDS }
      );

      return json({
        ok: true,
        code,
        label,
        expiresAt: new Date(expiresAt).toISOString()
      });
    }

    // ARES pairing completion
    if (pathname === "/api/ares/pairing/complete" && request.method === "POST") {
      if (!env.ULTRON_MEMORY) {
        return json({ ok: false, error: "ULTRON_MEMORY KV missing." }, 500);
      }

      const body = await request.json().catch(() => null);
      const code = String(body?.code || "").trim();

      if (!code) return json({ ok: false, error: "Pairing code required." }, 400);

      const pairKey = `ares:pair:${code}`;
      const pairing = await kvGetJson(env, pairKey);

      if (!pairing || pairing.used || Date.now() > pairing.expiresAt) {
        return json({ ok: false, error: "Invalid or expired pairing code." }, 400);
      }

      await env.ULTRON_MEMORY.delete(pairKey);

      const deviceId = `dev_${Date.now()}_${generateSecureToken(4)}`;
      const rawDeviceToken = generateSecureToken(32);
      const deviceTokenHash = await sha256Hex(rawDeviceToken);

      const device = {
        id: deviceId,
        name: String(body.deviceName || pairing.label || "Paired Android Device").slice(0, 80),
        model: String(body.model || "Android").slice(0, 80),
        osVersion: String(body.osVersion || "Unknown").slice(0, 40),
        permissions: Array.isArray(body.permissions)
          ? body.permissions.slice(0, 20).map(p => String(p).slice(0, 50))
          : ["usage_stats_consent"],
        status: "active",
        pairedAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
        tokenHash: deviceTokenHash,
        totalScreenTimeMinutesToday: 0,
        topApps: []
      };

      const devices = (await kvGetJson(env, "ares:devices", [])) || [];
      devices.unshift(device);

      await kvPutJson(env, "ares:devices", devices);
      await kvPutJson(env, `ares:device_token:${deviceTokenHash}`, {
        deviceId,
        createdAt: device.pairedAt
      });

      await appendAlert(env, {
        severity: "info",
        type: "pairing",
        deviceId,
        deviceName: device.name,
        title: "Device Paired",
        message: `${device.name} completed transparent one-time code pairing.`
      });

      return json({
        ok: true,
        deviceId,
        deviceToken: rawDeviceToken,
        device: sanitizeDevice(device)
      });
    }

    // ARES devices
    if (pathname === "/api/ares/devices" && request.method === "GET") {
      const session = await verifyAdminSession(request, env);
      if (!session) return json({ ok: false, error: "Unauthorized." }, 401);

      const devices = (await kvGetJson(env, "ares:devices", [])) || [];
      return json({ ok: true, devices: devices.map(sanitizeDevice) });
    }

    const revokeMatch = pathname.match(/^\/api\/ares\/devices\/([^/]+)\/revoke$/);

    if (revokeMatch && request.method === "POST") {
      const session = await verifyAdminSession(request, env);
      if (!session) return json({ ok: false, error: "Unauthorized." }, 401);

      const deviceId = decodeURIComponent(revokeMatch[1]);
      const devices = (await kvGetJson(env, "ares:devices", [])) || [];
      const idx = devices.findIndex(d => d.id === deviceId);

      if (idx === -1) return json({ ok: false, error: "Device not found." }, 404);

      const device = devices[idx];
      device.status = "revoked";
      device.revokedAt = new Date().toISOString();

      if (device.tokenHash && env.ULTRON_MEMORY) {
        await env.ULTRON_MEMORY.delete(`ares:device_token:${device.tokenHash}`);
        delete device.tokenHash;
      }

      await kvPutJson(env, "ares:devices", devices);

      await appendAlert(env, {
        severity: "warning",
        type: "revocation",
        deviceId: device.id,
        deviceName: device.name,
        title: "Device Revoked",
        message: `Access revoked for ${device.name}.`
      });

      return json({ ok: true, device: sanitizeDevice(device) });
    }

    const deviceMatch = pathname.match(/^\/api\/ares\/devices\/([^/]+)$/);

    if (deviceMatch && request.method === "DELETE") {
      const session = await verifyAdminSession(request, env);
      if (!session) return json({ ok: false, error: "Unauthorized." }, 401);

      const deviceId = decodeURIComponent(deviceMatch[1]);
      const devices = (await kvGetJson(env, "ares:devices", [])) || [];
      const target = devices.find(d => d.id === deviceId);

      if (!target) return json({ ok: false, error: "Device not found." }, 404);

      if (target.tokenHash && env.ULTRON_MEMORY) {
        await env.ULTRON_MEMORY.delete(`ares:device_token:${target.tokenHash}`);
      }

      await kvPutJson(env, "ares:devices", devices.filter(d => d.id !== deviceId));

      if (env.ULTRON_MEMORY) {
        await env.ULTRON_MEMORY.delete(`ares:usage:${deviceId}`);
      }

      return json({ ok: true, deleted: deviceId });
    }

    // ARES usage reports
    if (pathname === "/api/ares/usage/report" && request.method === "POST") {
      const device = await verifyDeviceToken(request, env);

      if (!device) {
        return json({ ok: false, error: "Invalid or revoked device token." }, 401);
      }

      const body = await request.json().catch(() => null);
      if (!body) return json({ ok: false, error: "Invalid JSON body." }, 400);

      const apps = (Array.isArray(body.apps) ? body.apps : [])
        .slice(0, 50)
        .map(a => ({
          appName: String(a.appName || a.packageName || "Unknown App").slice(0, 80),
          packageName: String(a.packageName || "").slice(0, 100),
          minutes: Math.max(0, Math.min(1440, Number(a.minutes) || 0))
        }));

      const totalMinutes = body.totalScreenTimeMinutes !== undefined
        ? Math.max(0, Math.min(1440, Number(body.totalScreenTimeMinutes) || 0))
        : apps.reduce((sum, a) => sum + a.minutes, 0);

      const report = {
        id: `rpt_${Date.now()}`,
        deviceId: device.id,
        deviceName: device.name,
        reportedAt: new Date().toISOString(),
        totalScreenTimeMinutes: totalMinutes,
        apps,
        consentConfirmed: Boolean(body.consentConfirmed !== false)
      };

      const history = (await kvGetJson(env, `ares:usage:${device.id}`, [])) || [];
      history.unshift(report);

      if (history.length > MAX_USAGE_REPORTS_PER_DEVICE) {
        history.length = MAX_USAGE_REPORTS_PER_DEVICE;
      }

      await kvPutJson(env, `ares:usage:${device.id}`, history);

      const devices = (await kvGetJson(env, "ares:devices", [])) || [];
      const idx = devices.findIndex(d => d.id === device.id);

      if (idx !== -1) {
        devices[idx].lastSeenAt = report.reportedAt;
        devices[idx].totalScreenTimeMinutesToday = totalMinutes;
        devices[idx].topApps = [...apps].sort((a, b) => b.minutes - a.minutes).slice(0, 5);
        await kvPutJson(env, "ares:devices", devices);
      }

      return json({ ok: true, report });
    }

    if (pathname === "/api/ares/usage" && request.method === "GET") {
      const session = await verifyAdminSession(request, env);
      if (!session) return json({ ok: false, error: "Unauthorized." }, 401);

      const devices = (await kvGetJson(env, "ares:devices", [])) || [];
      const summaries = [];

      for (const d of devices) {
        const reports = (await kvGetJson(env, `ares:usage:${d.id}`, [])) || [];
        if (reports.length) {
          summaries.push({
            deviceId: d.id,
            deviceName: d.name,
            latest: reports[0]
          });
        }
      }

      return json({ ok: true, summaries });
    }

    // ARES safety alerts
    if (pathname === "/api/ares/alerts" && request.method === "GET") {
      const session = await verifyAdminSession(request, env);
      if (!session) return json({ ok: false, error: "Unauthorized." }, 401);

      const alerts = (await kvGetJson(env, "ares:alerts", [])) || [];
      return json({ ok: true, alerts });
    }

    if (pathname === "/api/ares/alerts" && request.method === "POST") {
      const device = await verifyDeviceToken(request, env);
      const session = device ? null : await verifyAdminSession(request, env);

      if (!device && !session) {
        return json({ ok: false, error: "Unauthorized." }, 401);
      }

      const body = await request.json().catch(() => null);
      if (!body || !body.title) {
        return json({ ok: false, error: "Alert title required." }, 400);
      }

      const alert = await appendAlert(env, {
        severity: body.severity,
        type: body.type || "safety",
        deviceId: device ? device.id : body.deviceId || null,
        deviceName: device ? device.name : body.deviceName || "Admin",
        title: body.title,
        message: body.message || ""
      });

      return json({ ok: true, alert });
    }

    const ackMatch = pathname.match(/^\/api\/ares\/alerts\/([^/]+)\/ack$/);

    if (ackMatch && request.method === "POST") {
      const session = await verifyAdminSession(request, env);
      if (!session) return json({ ok: false, error: "Unauthorized." }, 401);

      const alertId = decodeURIComponent(ackMatch[1]);
      const alerts = (await kvGetJson(env, "ares:alerts", [])) || [];
      const target = alerts.find(a => a.id === alertId);

      if (!target) return json({ ok: false, error: "Alert not found." }, 404);

      target.acknowledged = true;
      target.acknowledgedAt = new Date().toISOString();

      await kvPutJson(env, "ares:alerts", alerts);
      return json({ ok: true, alert: target });
    }

    // ULTRON module catalog
    if (pathname === MODULES_ENDPOINT) {
      if (request.method !== "GET") {
        return json({ error: "Method not allowed" }, 405);
      }

      return json({
        domains: ULTRON_MODULE_DOMAINS,
        totalDomains: Object.keys(ULTRON_MODULE_DOMAINS).length,
        endpoint: ULTRON_ENDPOINT
      });
    }

    // Website assets
    if (pathname !== ULTRON_ENDPOINT) {
      if (env.ASSETS) return env.ASSETS.fetch(request);
      return json({ error: "Website assets binding is unavailable." }, 500);
    }

    if (request.method !== "POST") {
      return json({ error: "Method not allowed" }, 405);
    }

    try {
      const geminiApiKey = env.GEMINI_API_KEY;
      const openaiApiKey = env.OPENAI_API_KEY;

      if (!geminiApiKey && !openaiApiKey) {
        return json({ error: "No AI API key configured in Cloudflare." }, 500);
      }

      let body;

      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON request." }, 400);
      }

      const action = body.action || "chat";
      const allowedActions = ["chat", "vision", "image", "document"];

      if (!allowedActions.includes(action)) {
        return json({ error: "Unsupported ULTRON action." }, 400);
      }

      const message = typeof body.message === "string"
        ? body.message.slice(0, 12000) : "";

      const image = typeof body.image === "string" ? body.image : "";
      const mimeType = body.mimeType || "image/jpeg";

      const screenContext = typeof body.screenContext === "string"
        ? body.screenContext.slice(0, 4000) : "";

      const requestedModule = typeof body.module === "string"
        ? body.module.slice(0, 120) : "";

      const activeModule = resolveUltronModule(requestedModule);

      if (!message && !image) {
        return json({ error: "Please enter a message or provide an image." }, 400);
      }

      if (action === "vision" && !image) {
        return json({ error: "Live Vision needs a screen image." }, 400);
      }

      if (
        image &&
        (!["image/jpeg", "image/png", "image/webp"].includes(mimeType) ||
          image.length > 7000000)
      ) {
        return json({
          error: "Use JPG, PNG or WebP images smaller than 5 MB."
        }, 400);
      }

      function selectIntelligence() {
        if (action === "vision") return "vision";
        if (action === "document") return "document";

        const text = message.toLowerCase();

        const technicalWords = [
          "fault", "error", "repair", "diagnose", "electrical", "voltage",
          "circuit", "machine", "motor", "contactor", "heating", "wiring",
          "installation", "troubleshoot", "technical", "engineering",
          "why is", "not working", "not starting"
        ];

        const deepWords = [
          "analyse", "analyze", "compare", "investigate", "calculate",
          "explain why", "plan", "strategy", "complex", "detailed",
          "step by step"
        ];

        if (technicalWords.some(w => text.includes(w))) return "technical";
        if (deepWords.some(w => text.includes(w))) return "deep";
        if (image) return "vision";

        return "quick";
      }

      const intelligence = selectIntelligence();
      const previous = Array.isArray(body.history)
        ? body.history.slice(-20) : [];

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
IDENTITY: Intelligent, practical, observant, accurate and helpful.
ADAPTIVE INTELLIGENCE: Adapt depth to difficulty. Separate confirmed facts from hypotheses. Never invent telemetry or private data.
REASONING PRIVACY: Do not reveal private chain-of-thought.
`;

      let modeInstruction = "";

      switch (intelligence) {
        case "quick":
          modeInstruction = "ADAPTIVE MODE: QUICK. Direct, concise answer.";
          break;
        case "deep":
          modeInstruction = "ADAPTIVE MODE: DEEP REASONING. Analyze assumptions, trade-offs, and next steps.";
          break;
        case "technical":
          modeInstruction = "ADAPTIVE MODE: TECHNICAL EXPERT. Separate observations from causes, highlight hazards, never advise unsafe live electrical work.";
          break;
        case "vision":
          modeInstruction = "ADAPTIVE MODE: LIVE VISION. Describe only what is visible in the supplied frame.";
          break;
        case "document":
          modeInstruction = "ADAPTIVE MODE: DOCUMENT CREATION. Produce a clean, well-structured document with placeholders for missing facts.";
          break;
      }

      if (activeModule) {
        modeInstruction +=
          `\nACTIVE MODULE: ${activeModule.key}\n${activeModule.instruction}\n`;
      }

      const userParts = [];

      if (image) {
        userParts.push({
          inlineData: { mimeType, data: image }
        });
      }

      let userInstruction = message;

      if (action === "vision") {
        userInstruction =
          `SCREEN CONTEXT:\n${screenContext || "None"}\n\nUSER QUESTION:\n${message || "Describe what is visible."}`;
      } else if (action === "document") {
        userInstruction =
          `Create a professional document based on this request:\n\n${message}`;
      }

      userParts.push({
        text: modeInstruction + "\n" + userInstruction
      });

      const maxOutputTokens =
        intelligence === "quick" ? 1024 :
        intelligence === "vision" ? 2048 :
        intelligence === "document" ? 4096 : 3072;

      const geminiRequestBody = {
        systemInstruction: {
          parts: [{ text: corePersonality }]
        },
        contents: [
          ...safeHistory,
          { role: "user", parts: userParts }
        ],
        generationConfig: {
          maxOutputTokens
        }
      };

      const primaryGeminiModel = env.GEMINI_MODEL || "gemini-3.8-flash";
      const backupGeminiModel = env.GEMINI_BACKUP_MODEL || "gemini-3.5-flash-lite";
      const gpt6Model = env.OPENAI_GPT6_MODEL || env.OPENAI_MODEL || "gpt-6.3-astra";
      const gpt6VerifierModel = env.OPENAI_VERIFY_MODEL || env.OPENAI_GPT6_MODEL || "gpt-6.2-sol";

      // Gemini request with timeout, finishReason inspection, and diagnostic logging.
      async function callGemini(model, payload, timeoutMs = 26000) {
        const startedAt = Date.now();

        try {
          const response = await fetch(
            "https://generativelanguage.googleapis.com/v1beta/models/" +
              encodeURIComponent(model) +
              ":generateContent",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": geminiApiKey
              },
              body: JSON.stringify(payload),
              signal: AbortSignal.timeout(timeoutMs)
            }
          );

          const raw = await response.text();
          let data = {};

          try {
            data = JSON.parse(raw);
          } catch {
            // Keep data empty if provider returns non-JSON.
          }

          const candidate = data.candidates?.[0];
          const finishReason = candidate?.finishReason || null;
          const blockReason = data.promptFeedback?.blockReason || null;

          console.log("ULTRON GEMINI RESPONSE", {
            model,
            status: response.status,
            durationMs: Date.now() - startedAt,
            success: response.ok,
            finishReason,
            blockReason
          });

          if (!response.ok) {
            const err = new Error(
              data.error?.message ||
              "Gemini request failed with status " + response.status
            );

            err.status = response.status;
            throw err;
          }

          const parts = candidate?.content?.parts || [];
          const reply = parts
            .map(part => part.text || "")
            .filter(Boolean)
            .join("\n");
          const hasInlineImage = parts.some(part => part.inlineData?.data);

          if (!reply.trim() && !hasInlineImage) {
            const reasonDetail = blockReason
              ? `blocked (${blockReason})`
              : finishReason
                ? `finishReason=${finishReason}`
                : "empty content";
            const err = new Error(`Gemini returned no output (${reasonDetail}).`);
            if (blockReason || finishReason === "SAFETY") {
              err.status = 422;
            }
            throw err;
          }

          return {
            provider: "gemini",
            reply,
            parts,
            finishReason,
            modelUsed: data.modelVersion || model
          };
        } catch (err) {
          console.error("ULTRON GEMINI ERROR", {
            model,
            durationMs: Date.now() - startedAt,
            errorName: err?.name || "Error",
            status: err?.status || null,
            message: err?.message || "Gemini request failed"
          });

          throw err;
        }
      }

      // OpenAI GPT-6 request via Responses API with diagnostic logging.
      async function callOpenAIGpt6({
        model,
        instructions,
        history,
        promptText,
        imageData,
        imageMime,
        maxTokens,
        timeoutMs = 20000
      }) {
        if (!openaiApiKey) {
          const err = new Error("OPENAI_API_KEY is not configured.");
          err.status = 503;
          throw err;
        }

        const startedAt = Date.now();
        const input = [];

        for (const turn of history) {
          const role = turn.role === "model" ? "assistant" : "user";
          const contentType = role === "assistant" ? "output_text" : "input_text";
          input.push({
            role,
            content: [{ type: contentType, text: turn.parts?.[0]?.text || "" }]
          });
        }

        const userContent = [{ type: "input_text", text: promptText }];
        if (imageData) {
          userContent.push({
            type: "input_image",
            image_url: `data:${imageMime};base64,${imageData}`
          });
        }
        input.push({ role: "user", content: userContent });

        try {
          const response = await fetch("https://api.openai.com/v1/responses", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${openaiApiKey}`
            },
            body: JSON.stringify({
              model,
              instructions,
              input,
              max_output_tokens: maxTokens
            }),
            signal: AbortSignal.timeout(timeoutMs)
          });

          const raw = await response.text();
          let data = {};

          try {
            data = JSON.parse(raw);
          } catch {
            // Keep data empty if provider returns non-JSON.
          }

          const statusDetail = data.status || null;
          const incompleteReason = data.incomplete_details?.reason || null;

          console.log("ULTRON OPENAI GPT6 RESPONSE", {
            model,
            status: response.status,
            durationMs: Date.now() - startedAt,
            success: response.ok,
            responseStatus: statusDetail,
            incompleteReason
          });

          if (!response.ok) {
            const err = new Error(
              data.error?.message ||
              "OpenAI GPT-6 request failed with status " + response.status
            );
            err.status = response.status;
            throw err;
          }

          let reply = typeof data.output_text === "string" ? data.output_text : "";
          if (!reply && Array.isArray(data.output)) {
            const chunks = [];
            for (const item of data.output) {
              if (!Array.isArray(item?.content)) continue;
              for (const part of item.content) {
                if (typeof part?.text === "string") chunks.push(part.text);
              }
            }
            reply = chunks.join("\n");
          }

          if (!reply.trim()) {
            const err = new Error(
              `OpenAI GPT-6 returned no output (${incompleteReason || statusDetail || "empty"}).`
            );
            throw err;
          }

          return {
            provider: "openai",
            reply,
            parts: [],
            finishReason: incompleteReason || statusDetail || "completed",
            modelUsed: data.model || model
          };
        } catch (err) {
          console.error("ULTRON OPENAI GPT6 ERROR", {
            model,
            durationMs: Date.now() - startedAt,
            errorName: err?.name || "Error",
            status: err?.status || null,
            message: err?.message || "OpenAI GPT-6 request failed"
          });

          throw err;
        }
      }

      // Gemini primary/backup followed by GPT-6 fallback when configured.
      async function generateWithFallback(payload, primaryTimeoutMs, backupTimeoutMs, gpt6TimeoutMs) {
        let lastError;

        if (geminiApiKey) {
          const geminiAttempts = [
            { model: primaryGeminiModel, timeoutMs: primaryTimeoutMs },
            { model: backupGeminiModel, timeoutMs: backupTimeoutMs }
          ];

          for (const attempt of geminiAttempts) {
            try {
              const result = await callGemini(attempt.model, payload, attempt.timeoutMs);
              if (!result.reply.trim()) throw new Error("Empty AI response.");
              return result;
            } catch (err) {
              lastError = err;
              console.warn("ULTRON GEMINI MODEL ATTEMPT FAILED", {
                model: attempt.model,
                status: err?.status || null,
                message: err?.message || "Unknown error"
              });

              if (err.status && [400, 401, 403, 422].includes(err.status)) {
                break;
              }
            }
          }
        }

        if (openaiApiKey) {
          try {
            return await callOpenAIGpt6({
              model: gpt6Model,
              instructions: corePersonality,
              history: safeHistory,
              promptText: modeInstruction + "\n" + userInstruction,
              imageData: image || "",
              imageMime: mimeType,
              maxTokens: maxOutputTokens,
              timeoutMs: gpt6TimeoutMs
            });
          } catch (err) {
            lastError = err;
            console.warn("ULTRON GPT6 FALLBACK FAILED", {
              model: gpt6Model,
              status: err?.status || null,
              message: err?.message || "Unknown error"
            });
          }
        }

        throw lastError || new Error("All configured AI models are unavailable. Please try again.");
      }

      // Image generation (Gemini image path)
      if (action === "image") {
        if (!image) {
          return json({ error: "Please upload a photo first." }, 400);
        }
        if (!geminiApiKey) {
          return json({ error: "GEMINI_API_KEY is required for image editing." }, 500);
        }

        const imageModel = env.GEMINI_IMAGE_MODEL || "gemini-nano-banana-2.1";

        const imageResult = await callGemini(
          imageModel,
          {
            contents: [{
              role: "user",
              parts: [
                { text: "Recreate or edit this image: " + message },
                { inlineData: { mimeType, data: image } }
              ]
            }],
            generationConfig: {
              responseModalities: ["TEXT", "IMAGE"]
            }
          },
          45000
        );

        const generatedImage = imageResult.parts.find(p => p.inlineData?.data);

        if (!generatedImage) {
          return json({
            error: imageResult.reply || "No generated image returned."
          }, 502);
        }

        return json({
          reply: imageResult.reply || "Your image is ready.",
          image:
            "data:" +
            (generatedImage.inlineData.mimeType || "image/png") +
            ";base64," +
            generatedImage.inlineData.data,
          provider: imageResult.provider,
          modelUsed: imageResult.modelUsed,
          module: activeModule ? activeModule.key : null
        });
      }

      // Standard chat, vision and document generation
      const primaryTimeoutMs =
        intelligence === "document" ? 24000 :
        intelligence === "vision" ? 22000 : 18000;
      const backupTimeoutMs =
        intelligence === "document" ? 12000 : 10000;
      const gpt6TimeoutMs =
        intelligence === "document" ? 22000 : 18000;

      const result = await generateWithFallback(
        geminiRequestBody,
        primaryTimeoutMs,
        backupTimeoutMs,
        gpt6TimeoutMs
      );

      let finalReply = result.reply;
      let verification = "self-check";

      // Optional second-pass verification (prefers GPT-6 if OPENAI_API_KEY is set).
      if (env.ULTRON_VERIFY === "true" && action !== "document") {
        const verifyPrompt =
          `Review this answer for factual errors and contradictions.\n` +
          `QUESTION:\n${message}\n\nANSWER:\n${finalReply}`;

        try {
          if (openaiApiKey) {
            const vRes = await callOpenAIGpt6({
              model: gpt6VerifierModel,
              instructions: "Verify accuracy concisely without inventing facts.",
              history: [],
              promptText: verifyPrompt,
              imageData: image || "",
              imageMime: mimeType,
              maxTokens: 2048,
              timeoutMs: 12000
            });
            if (vRes.reply.trim()) {
              finalReply = vRes.reply;
              verification = "second-pass-gpt6";
            }
          } else if (geminiApiKey) {
            const verificationParts = [];
            if (image) {
              verificationParts.push({ inlineData: { mimeType, data: image } });
            }
            verificationParts.push({ text: verifyPrompt });

            const vRes = await callGemini(
              backupGeminiModel,
              {
                systemInstruction: {
                  parts: [{ text: "Verify accuracy concisely without inventing facts." }]
                },
                contents: [{ role: "user", parts: verificationParts }],
                generationConfig: { maxOutputTokens: 3072 }
              },
              10000
            );
            if (vRes.reply.trim()) {
              finalReply = vRes.reply;
              verification = "second-pass-gemini";
            }
          }
        } catch (err) {
          console.warn("ULTRON VERIFICATION SKIPPED", {
            message: err?.message || "Verification failed"
          });
          verification = "self-check-fallback";
        }
      }

      return json({
        reply: finalReply,
        provider: result.provider,
        modelUsed: result.modelUsed,
        finishReason: result.finishReason,
        intelligenceMode: intelligence,
        verification,
        vision: action === "vision",
        module: activeModule ? activeModule.key : null
      });
    } catch (error) {
      const timedOut =
        error &&
        (error.name === "TimeoutError" || error.name === "AbortError");

      console.error("ULTRON REQUEST ERROR", {
        name: error?.name || "Error",
        status: error?.status || null,
        message: error?.message || "Unexpected error"
      });

      return json(
        {
          error: timedOut
            ? "AI provider took too long to respond. Please try again."
            : error instanceof Error
              ? error.message
              : "Unexpected ULTRON server error."
        },
        timedOut ? 504 : (error?.status === 422 ? 422 : 500)
      );
    }
  }
};

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, X-ARES-Device-Token",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };
}

function json(data, status = 200) {
  return new Response(
    JSON.stringify(data),
    {
      status,
      headers: corsHeaders()
    }
  );
}
