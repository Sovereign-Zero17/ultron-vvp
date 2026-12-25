export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Handle chat API requests from the UI
    if (request.method === "POST" && url.pathname === "/api/chat") {
      try {
        const { message, moduleName = "Default Core", lang = "en-US" } = await request.json();

        const systemInstruction = [
          `Active module: ${moduleName}.`, "Always detect whether the user is speaking English, Hindi, or Marathi and reply strictly in that same language and script.", "Keep replies clear, natural, and concise for voice playback." ].join(" ");  const res = await fetch( `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemInstruction }] },
              contents: [{ role: "user", parts: [{ text: message }] }],
              generationConfig: {
                thinkingConfig: { thinkingBudget: 0 }
              }
            })
          }
        );

        const data = await res.json();
        if (!res.ok) {
          return new Response(
            JSON.stringify({ error: data?.error?.message || "Gemini request failed" }),
            { status: res.status, headers: { "Content-Type": "application/json" } }
          );
        }

        const candidate = data?.candidates?.[0];
        const parts = candidate?.content?.parts || [];
        const reply = parts
          .filter((p) => p && typeof p.text === "string" && !p.thought)
          .map((p) => p.text)
          .join("")
          .trim();

        const finalReply =
          reply ||
          (candidate?.finishReason
            ? `No text returned (finishReason: ${candidate.finishReason}).`
            : "No text returned from Gemini.");

        return new Response(JSON.stringify({ reply: finalReply, lang }), {
          headers: { "Content-Type": "application/json" }
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: { "Content-Type": "application/json" }
        });
      }
    }

    // Serve all-in-one UI
    return new Response(HTML_PAGE, {
      headers: { "Content-Type": "text/html; charset=UTF-8" }
    });
  }
};

const HTML_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ULTRON</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, sans-serif;
      background: #060d1a;
      color: #e6f1ff;
      display: flex;
      justify-content: center;
      min-height: 100vh;
      padding: 16px;
    }
    .app {
      width: 100%;
      max-width: 480px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .header {
      text-align: center;
      letter-spacing: 2px;
      font-size: 13px;
      color: #7dd3fc;
      padding: 6px 0;
    }
    .chat {
      flex: 1;
