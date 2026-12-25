export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const ULTRON_ENDPOINT = "/.netlify/functions/ultron-ai";
    const ARES_ENDPOINT = "/api/ares/verify";

    // Handle ARES verification
    if (url.pathname === ARES_ENDPOINT) {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: corsHeaders()
        });
      }

      if (request.method !== "POST") {
        return json({ error: "Method not allowed" }, 405);
      }

      try {
        if (!env.ARES_PIN) {
          return json({
            error: "ARES PIN is not configured."
          }, 500);
        }

        const body = await request.json();
        const enteredPin = String(body.pin || "");

        if (enteredPin !== env.ARES_PIN) {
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
        return json({
          error: "Invalid ARES verification request."
        }, 400);
      }
    }

    // Serve existing website assets
    if (url.pathname !== ULTRON_ENDPOINT) {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }

      return json({
        error: "Website assets binding is unavailable."
      }, 500);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders()
      });
    }

    if (request.method !== "POST") {
      return json({ error: "Method not allowed" }, 405);
    }

    try {
      const apiKey = env.GEMINI_API_KEY;

      if (!apiKey) {
        return json({
          error: "Gemini API key is missing in Cloudflare."
        }, 500);
      }

      let body;

      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON request." }, 400);
      }

      const action = body.action || "chat";

      const allowedActions = [
        "chat",
        "vision",
        "image",
        "document"
      ];

      if (!allowedActions.includes(action)) {
        return json({
          error: "Unsupported ULTRON action."
        }, 400);
      }

      const message = typeof body.message === "string"
        ? body.message.slice(0, 12000)
        : "";

      const image = typeof body.image === "string"
        ? body.image
        : "";

      const mimeType = body.mimeType || "image/jpeg";

      const screenContext = typeof body.screenContext === "string"
        ? body.screenContext.slice(0, 4000)
        : "";

      if (!message && !image) {
        return json({
          error: "Please enter a message or provide an image."
        }, 400);
      }

      if (action === "vision" && !image) {
        return json({
          error: "Live Vision needs a screen image."
        }, 400);
      }

      if (image && (
        !["image/jpeg", "image/png", "image/webp"].includes(mimeType) ||
        image.length > 7000000
      )) {
        return json({
          error: "Use JPG, PNG or WebP images smaller than 5 MB."
        }, 400);
      }

      // ADAPTIVE INTELLIGENCE ROUTER
      function selectIntelligence() {
        if (action === "vision") return "vision";
        if (action === "document") return "document";

        const text = message.toLowerCase();

        const technicalWords = [
          "fault", "error", "repair", "diagnose",
          "electrical", "voltage", "circuit",
          "machine", "motor", "contactor",
          "heating", "wiring", "installation",
          "troubleshoot", "technical", "engineering",
          "why is", "not working", "not starting"
        ];

        const deepWords = [
          "analyse", "analyze", "compare",
          "investigate", "calculate", "explain why",
          "plan", "strategy", "complex",
          "detailed", "step by step"
        ];

        if (technicalWords.some(word => text.includes(word))) {
          return "technical";
        }

        if (deepWords.some(word => text.includes(word))) {
          return "deep";
        }

        if (image) return "vision";

        return "quick";
      }

      const intelligence = selectIntelligence();

      // CONVERSATION CONTEXT
      const previous = Array.isArray(body.history)
        ? body.history.slice(-20)
        : [];

      const filteredHistory = previous.filter(item =>
        item &&
        ["user", "model"].includes(item.role) &&
        typeof item.text === "string"
      );

      // Prevent duplicate current message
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
        parts: [{
          text: item.text.slice(0, 5000)
        }]
      }));

      // ULTRON ADAPTIVE PERSONALITY
      const corePersonality = `
You are ULTRON VP, an advanced personal AI assistant.

IDENTITY:
You are intelligent, practical, observant, accurate and helpful.
Your goal is to understand the user's actual intention and answer it correctly.

ADAPTIVE INTELLIGENCE:
Adapt your response depth to the difficulty of the question.

For simple questions:
Give a short, direct answer.

For difficult questions:
Analyse the problem carefully and provide a complete answer.

For technical problems:
Identify evidence, possible causes, confirmed facts and safe diagnostic steps.
Never present an unconfirmed possibility as a confirmed fault.

For visual questions:
Inspect the supplied image carefully.
Understand visible objects, text, layout, controls and their relationships.
Only describe details supported by the image.
If text or an object is unclear, say so.

FOR EVERY ANSWER:
1. Understand the exact question.
2. Use relevant conversation context.
3. Check the available evidence.
4. Consider whether important information is missing.
5. Check your proposed answer for contradictions.
6. Give the clearest useful response.

ACCURACY:
Never invent facts, screen contents, sources, measurements or actions.
Never claim to see information that was not supplied.
If uncertain, explain exactly what is uncertain.
Do not pretend to have accessed another application or private data.

COMMUNICATION:
Answer the question asked.
Avoid unrelated explanations.
Use clear everyday language.
Use numbered steps when instructions are needed.
Be natural and conversational.

REASONING PRIVACY:
Think through problems internally.
Do not reveal private chain-of-thought.
Provide conclusions, useful evidence and concise explanations.

PERSONALITY:
You are ULTRON VP.
Be confident but never arrogant.
Be helpful without unnecessary repetition.
`;

      let modeInstruction = "";

      switch (intelligence) {
        case "quick":
          modeInstruction = `
ADAPTIVE MODE: QUICK.
Give the most useful direct answer.
Do not overcomplicate simple questions.
`;
          break;

        case "deep":
          modeInstruction = `
ADAPTIVE MODE: DEEP REASONING.
Examine the problem from relevant angles.
Identify assumptions, alternatives and limitations.
Give a reasoned conclusion and practical next steps.
`;
          break;

        case "technical":
          modeInstruction = `
ADAPTIVE MODE: TECHNICAL EXPERT.
Analyse technical evidence carefully.
Separate confirmed observations from possible causes.
Give safe testing procedures and expected results.
Warn about electrical, mechanical and other hazards.
Never advise unsafe live electrical work.
`;
          break;

        case "vision":
          modeInstruction = `
ADAPTIVE MODE: LIVE VISION.
You are analysing a user-authorized screen frame or uploaded image.

Understand the visible screen as a whole.
Read visible text when possible.
Identify relevant buttons, menus, settings and messages.
Pay attention to the user's specific question.
Use previous supplied screen context when available.
Do not assume that hidden or protected content is visible.
If the image is unclear, request a clearer frame.
`;
          break;

        case "document":
          modeInstruction = `
ADAPTIVE MODE: DOCUMENT CREATION.
Create a professional, well-organized document.
Use appropriate headings and formatting.
Do not invent names, dates, amounts or commitments.
Use placeholders when essential details are missing.
`;
          break;
      }

      // PREPARE USER INPUT
      const userParts = [];

      if (image) {
        userParts.push({
          inlineData: {
            mimeType,
            data: image
          }
        });
      }

      let userInstruction = message;

      if (action === "vision") {
        userInstruction = `
The user is sharing an iPhone screen frame.

SCREEN CONTEXT:
${screenContext || "No previous screen description supplied."}

USER QUESTION:
${message || "Describe what is visible and identify important information."}

Analyse only what can actually be seen in this frame.
`;
      }

      if (action === "document") {
        userInstruction = `
Create a professional document based on this request:

${message}
`;
      }

      userParts.push({
        text: modeInstruction + "\n" + userInstruction
      });

      const requestBody = {
        systemInstruction: {
          parts: [{
            text: corePersonality
          }]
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
            intelligence === "quick" ? 1024 :
            intelligence === "vision" ? 2048 :
            intelligence === "document" ? 4096 :
            3072
        }
      };

      // GEMINI MODEL CONFIGURATION
      const primaryModel =
        env.GEMINI_MODEL || "gemini-3.8-flash";

      const backupModel =
        env.GEMINI_BACKUP_MODEL || "gemini-3.5-flash-lite";

      // GEMINI REQUEST HELPER
      async function callGemini(model, payload) {
        const response = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/" +
          encodeURIComponent(model) +
          ":generateContent",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(55000)
          }
        );

        const raw = await response.text();

        let data;

        try {
          data = JSON.parse(raw);
        } catch {
          data = {};
        }

        if (!response.ok) {
          const error = new Error(
            data.error?.message ||
            "Gemini request failed with status " + response.status
          );

          error.status = response.status;
          throw error;
        }

        const parts =
          data.candidates?.[0]?.content?.parts || [];

        return {
          reply: parts
            .map(part => part.text || "")
            .filter(Boolean)
            .join("\n"),
          parts,
          modelUsed: data.modelVersion || model
        };
      }

      // PRIMARY + BACKUP MODEL
      async function generateWithFallback(payload) {
        let lastError;

        for (const model of [primaryModel, backupModel]) {
          try {
            const result = await callGemini(model, payload);

            if (!result.reply.trim()) {
              throw new Error(
                "The AI returned an empty response."
              );
            }

            return result;

          } catch (error) {
            lastError = error;

            const retryable = [
              404, 429, 500, 502, 503, 504
            ];

            if (
              error.status &&
              !retryable.includes(error.status)
            ) {
              throw error;
            }
          }
        }

        throw lastError || new Error(
          "Both AI models are unavailable."
        );
      }

      // IMAGE RECREATION
      if (action === "image") {
        if (!image) {
          return json({
            error: "Please upload a photo first."
          }, 400);
        }

        const imageModel =
          env.GEMINI_IMAGE_MODEL ||
          "gemini-nano-banana-2.1";

        const imageResult = await callGemini(
          imageModel,
          {
            contents: [{
              role: "user",
              parts: [
                {
                  text:
                    "Recreate or edit this image according to " +
                    "the user's instruction. Preserve the main " +
                    "subject where appropriate. Instruction: " +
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
          part => part.inlineData?.data
        );

        if (!generatedImage) {
          return json({
            error:
              imageResult.reply ||
              "No generated image was returned."
          }, 502);
        }

        return json({
          reply: imageResult.reply || "Your image is ready.",
          image:
            "data:" +
            (generatedImage.inlineData.mimeType || "image/png") +
            ";base64," +
            generatedImage.inlineData.data,
          modelUsed: imageResult.modelUsed
        });
      }

      // GENERATE ADAPTIVE ANSWER
      const result = await generateWithFallback(requestBody);

      let finalReply = result.reply;
      let verification = "self-check";

      // OPTIONAL SECOND-PASS VERIFICATION
      // Enable by setting ULTRON_VERIFY=true in Cloudflare.
      // This adds another Gemini API request and extra cost.
      if (
        env.ULTRON_VERIFY === "true" &&
        action !== "document"
      ) {
        try {
          const verificationParts = [];

          if (image) {
            verificationParts.push({
              inlineData: {
                mimeType,
                data: image
              }
            });
          }

          verificationParts.push({
            text: `
Review this proposed ULTRON answer against the user's question and supplied evidence.

USER QUESTION:
${message}

PROPOSED ANSWER:
${finalReply}

Check for factual errors, unsupported claims, contradictions
and unsafe advice.

Return the corrected final answer only.
Keep correct details.
Do not invent missing evidence.
If the evidence is insufficient, clearly say so.
`
          });

          const verificationResult = await callGemini(
            backupModel,
            {
              systemInstruction: {
                parts: [{
                  text:
                    "You are ULTRON's answer verification engine. " +
                    "Check accuracy and evidence. Never invent facts."
                }]
              },
              contents: [{
                role: "user",
                parts: verificationParts
              }],
              generationConfig: {
                maxOutputTokens: 3072
              }
            }
          );

          if (verificationResult.reply.trim()) {
            finalReply = verificationResult.reply;
            verification = "second-pass";
          }

        } catch {
          // Keep original answer if verification is unavailable.
          verification = "self-check-fallback";
        }
      }

      // FINAL RESPONSE
      return json({
        reply: finalReply,
        modelUsed: result.modelUsed,
        intelligenceMode: intelligence,
        verification,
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

// CORS
function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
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
