
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const endpoint = "/.netlify/functions/ultron-ai";

    if (url.pathname !== endpoint) {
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
        return json({ error: "GEMINI_API_KEY is missing in Cloudflare secrets." }, 500);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON request." }, 400);
      }

      const action = typeof body.action === "string" ? body.action : "chat";
      const message = typeof body.message === "string" ? body.message.slice(0, 12000) : "";
      const image = typeof body.image === "string" ? body.image : "";
      const mimeType = typeof body.mimeType === "string" ? body.mimeType : "image/jpeg";

      if (!message && !image) {
        return json({ error: "Please enter a message or upload a photo." }, 400);
      }

      if (image && (
        !["image/jpeg", "image/png", "image/webp"].includes(mimeType) ||
        image.length > 7000000
      )) {
        return json({ error: "Use a JPG, PNG or WebP photo smaller than 5 MB." }, 400);
      }

      const previous = Array.isArray(body.history) ? body.history.slice(-16) : [];

      const safeHistory = previous
        .filter(item =>
          item &&
          (item.role === "user" || item.role === "model") &&
          typeof item.text === "string"
        )
        .map(item => ({
          role: item.role,
          parts: [{ text: item.text.slice(0, 5000) }]
        }));

      // IMAGE RECREATION
      if (action === "image") {
        if (!image) {
          return json({ error: "Please upload a photo first." }, 400);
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
                      "Edit or recreate this uploaded image according to the instruction. " +
                      "Keep the main subject recognizable unless requested otherwise. " +
                      "Return the generated image. Instruction: " + message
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
            })
          }
        );

        const data = await result.json();

        if (!result.ok) {
          return json({
            error: data.error?.message || "Image generation failed. Check Google API access and billing."
          }, result.status);
        }

        const output = data.candidates?.[0]?.content?.parts || [];
        const imagePart = output.find(part => part.inlineData?.data);
        const reply = output.map(part => part.text || "").filter(Boolean).join("\n");

        if (!imagePart) {
          return json({
            error: reply || "The image model did not return an image."
          }, 502);
        }

        return json({
          reply: reply || "Your recreated image is ready.",
          image: "data:" +
            (imagePart.inlineData.mimeType || "image/png") +
            ";base64," + imagePart.inlineData.data
        });
      }

      // CHAT, PHOTO ANALYSIS AND DOCUMENT CREATION
      const userParts = [];

      if (image) {
        userParts.push({
          inlineData: {
            mimeType,
            data: image
          }
        });
      }

      let instruction = "";

      if (action === "document") {
        instruction =
          "Create a professional, well-organized document based on the user's request and uploaded photo. " +
          "Include a suitable title, headings and clear details. Do not invent facts. " +
          "Mark unknown information as not provided. Make it easy to read and print.\n\n";
      } else {
        instruction =
          "You are ULTRON VP, an intelligent personal AI assistant created by VVP. " +
          "Answer clearly and accurately. When a photo is attached, inspect it carefully, " +
          "identify visible objects, read legible text and answer questions about it. " +
          "For equipment faults, distinguish possible causes from confirmed faults. " +
          "Include electrical and mechanical safety warnings where appropriate. " +
          "Never claim to perform actions you cannot perform.\n\n";
      }

      userParts.push({ text: instruction + message });

      const result = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{
                text:
                  "You are ULTRON VP, an intelligent and helpful personal AI assistant. " +
                  "Remember the conversation context supplied with each request. " +
                  "Be practical, honest and accurate."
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
              temperature: 0.7,
              maxOutputTokens: 4096
            }
          })
        }
      );

      const data = await result.json();

      if (!result.ok) {
        return json({
          error: data.error?.message || "Gemini request failed."
        }, result.status);
      }

      const reply = data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("") || "I could not generate a response.";

      return json({ reply });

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
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json"
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders()
  });
}
