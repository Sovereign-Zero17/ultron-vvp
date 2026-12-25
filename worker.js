export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const ULTRON_ENDPOINT = "/.netlify/functions/ultron-ai";
    const ARES_VERIFY_ENDPOINT = "/api/ares/verify";

    // ARES: SERVER-SIDE PIN VERIFICATION
    if (url.pathname === ARES_VERIFY_ENDPOINT) {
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
            error: "ARES PIN is not configured in Cloudflare."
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

    // EXISTING ULTRON VP ENDPOINT
    if (url.pathname !== ULTRON_ENDPOINT) {
      return env.ASSETS.fetch(request);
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
        return json({ error: "Invalid request." }, 400);
      }

      const action = body.action || "chat";

      const message = typeof body.message === "string"
        ? body.message.slice(0, 12000)
        : "";

      const image = typeof body.image === "string"
        ? body.image
        : "";

      const mimeType = body.mimeType || "image/jpeg";

      if (!message && !image) {
        return json({
          error: "Please enter a message or upload a photo."
        }, 400);
      }

      if (image && (
        !["image/jpeg", "image/png", "image/webp"].includes(mimeType) ||
        image.length > 7000000
      )) {
        return json({
          error: "Use a JPG, PNG or WebP photo smaller than 5 MB."
        }, 400);
      }

      // PREVENT DUPLICATE CURRENT MESSAGE
      const previous = Array.isArray(body.history)
        ? body.history.slice(-16)
        : [];

      const filteredHistory = previous.filter(item =>
        item &&
        (item.role === "user" || item.role === "model") &&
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

      // IMAGE RECREATION
      if (action === "image") {
        if (!image) {
          return json({
            error: "Please upload a photo first."
          }, 400);
        }

        const result = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey
            },
            body: JSON.stringify({
              contents: [{
                role: "user",
                parts: [
                  {
                    text:
                      "Recreate or edit this image according to the instruction. " +
                      "Keep the main subject recognizable. Instruction: " +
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
            }),
            signal: AbortSignal.timeout(55000)
          }
        );

        const data = await result.json();

        if (!result.ok) {
          return json({
            error: data.error?.message || "Image generation failed."
          }, result.status);
        }

        const output =
          data.candidates?.[0]?.content?.parts || [];

        const imagePart = output.find(
          part => part.inlineData?.data
        );

        const reply = output
          .map(part => part.text || "")
          .filter(Boolean)
          .join("\n");

        if (!imagePart) {
          return json({
            error: reply || "No generated image was returned."
          }, 502);
        }

        return json({
          reply: reply || "Your image is ready.",
          image:
            "data:" +
            (imagePart.inlineData.mimeType || "image/png") +
            ";base64," +
            imagePart.inlineData.data
        });
      }

      // CHAT / PHOTO ANALYSIS / DOCUMENT CREATION
      const userParts = [];

      if (image) {
        userParts.push({
          inlineData: {
            mimeType,
            data: image
          }
        });
      }

      let instruction;

      if (action === "document") {
        instruction =
          "You are ULTRON VP. Create a professional document. " +
          "Use headings and clear details. Do not invent missing facts.\n\n";
      } else {
        instruction =
          "You are ULTRON VP, an intelligent personal AI assistant created by VVP. " +
          "Answer clearly, accurately and practically. " +
          "Inspect uploaded photos carefully. For equipment faults, distinguish " +
          "possible causes from confirmed faults. Include safety warnings where needed. " +
          "Never claim to perform actions you cannot perform.\n\n";
      }

      userParts.push({
        text: instruction + message
      });

      const requestBody = {
        systemInstruction: {
          parts: [{
            text:
              "You are ULTRON VP, an intelligent and helpful personal AI assistant. " +
              "Use supplied conversation history for context. Be practical, honest and accurate."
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
          maxOutputTokens: 2048
        }
      };

      // PRIMARY MODEL + BACKUP MODEL
      const models = [
        "gemini-3.8-flash",
        "gemini-3.5-flash-lite"
      ];

      let lastError =
        "AI service is temporarily unavailable.";

      for (const model of models) {
        try {
          const result = await fetch(
            "https://generativelanguage.googleapis.com/v1beta/models/" +
            model +
            ":generateContent",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey
              },
              body: JSON.stringify(requestBody),
              signal: AbortSignal.timeout(55000)
            }
          );

          const data = await result.json();

          if (!result.ok) {
            lastError =
              data.error?.message || "Gemini request failed.";

            if ([429, 500, 502, 503, 504].includes(result.status)) {
              continue;
            }

            return json({ error: lastError }, result.status);
          }

          const reply =
            data.candidates?.[0]?.content?.parts
              ?.map(part => part.text || "")
              .join("") || "";

          if (!reply) {
            lastError = "The AI returned an empty response.";
            continue;
          }

          return json({
            reply,
            modelUsed: model
          });

        } catch (error) {
          lastError =
            error.message || "AI connection timed out.";
        }
      }

      return json({
        error:
          "Both AI models are temporarily unavailable. " +
          lastError
      }, 503);

    } catch (error) {
      return json({
        error: error instanceof Error
          ? error.message
          : "Unexpected ULTRON server error."
      }, 500);
    }
  }
};

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Content-Type": "application/json"
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders()
  });
}
