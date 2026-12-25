export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Handle chat API requests from the UI
    if (request.method === "POST" && url.pathname === "/api/chat") {
      try {
        const { message, moduleName = "Default Core", lang = "en-US" } = await request.json();

        const systemInstruction = [
          `Active module: ${moduleName}.`,
          "Always detect whether the user is speaking English, Hindi, or Marathi and reply strictly in that same language and script.",
          "Keep replies clear, natural, and concise for voice playback."
        ].join(" ");

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${env.GEMINI_API_KEY}`,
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
      min-height: 320px;
      max-height: 58vh;
      overflow-y: auto;
      border: 1px solid #1e3a5f;
      border-radius: 14px;
      padding: 12px;
      background: #0b172a;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .msg {
      padding: 10px 12px;
      border-radius: 12px;
      max-width: 85%;
      white-space: pre-wrap;
      line-height: 1.4;
    }
    .user { align-self: flex-end; background: #1d4ed8; }
    .bot { align-self: flex-start; background: #132642; border: 1px solid #264875; }
    .controls, .composer {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    select, button, textarea {
      border-radius: 10px;
      border: 1px solid #2a4f7a;
      background: #0f2038;
      color: #e6f1ff;
      padding: 10px 12px;
      font-size: 14px;
    }
    select { flex: 1; min-width: 140px; }
    textarea {
      width: 100%;
      min-height: 70px;
      resize: vertical;
    }
    button { cursor: pointer; font-weight: 600; flex: 1; }
    .primary { background: #2563eb; border-color: #3b82f6; }
  </style>
</head>
<body>
  <div class="app">
    <div class="header">ULTRON • SYSTEM READY</div>

    <div class="controls">
      <select id="module-select" aria-label="Module">
        <option value="Default Core">Default Core (No module override)</option>
        <option value="ULTRON CORE">ULTRON CORE</option>
        <option value="ULTRON GENESIS">ULTRON GENESIS</option>
        <option value="ULTRON NEXUS">ULTRON NEXUS</option>
        <option value="ULTRON SENTINEL">ULTRON SENTINEL</option>
        <option value="ULTRON AUTONOMY">ULTRON AUTONOMY</option>
        <option value="ULTRON GOVERNOR">ULTRON GOVERNOR</option>
        <option value="ULTRON EVOLUTION">ULTRON EVOLUTION</option>
        <option value="ULTRON COMMAND">ULTRON COMMAND</option>
        <option value="ULTRON COMMANDER">ULTRON COMMANDER</option>
      </select>
      <select id="voice-lang" aria-label="Language">
        <option value="en-US">English</option>
        <option value="hi-IN">हिन्दी (Hindi)</option>
        <option value="mr-IN">मराठी (Marathi)</option>
      </select>
    </div>

    <div id="chat" class="chat">
      <div class="msg bot">Hello. How can I help you today?</div>
    </div>

    <textarea id="prompt-input" placeholder="Ask ULTRON anything..."></textarea>

    <div class="composer">
      <button id="speak-btn" type="button">Speak</button>
      <button id="voice-toggle-btn" type="button">Voice: ON</button>
      <button id="send-btn" class="primary" type="button">SEND</button>
    </div>
  </div>

  <script>
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const chatEl = document.getElementById("chat");
    const inputEl = document.getElementById("prompt-input");
    const speakBtn = document.getElementById("speak-btn");
    const sendBtn = document.getElementById("send-btn");
    const voiceToggleBtn = document.getElementById("voice-toggle-btn");
    const langSelect = document.getElementById("voice-lang");
    const moduleSelect = document.getElementById("module-select");

    let voiceEnabled = true;
    let recognition = null;
    let isListening = false;
    let silenceTimer = null;
    let isSending = false;

    function appendMessage(role, text) {
      const div = document.createElement("div");
      div.className = "msg " + role;
      div.textContent = text;
      chatEl.appendChild(div);
      chatEl.scrollTop = chatEl.scrollHeight;
    }

    function speakReply(text, langCode) {
      if (!voiceEnabled || !window.speechSynthesis || !text) return;
      window.speechSynthesis.cancel();

      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = langCode || langSelect.value || "en-US";

      const voices = window.speechSynthesis.getVoices();
      const base = utter.lang.split("-")[0];
      const match =
        voices.find((v) => v.lang === utter.lang) ||
        voices.find((v) => v.lang.startsWith(base));
      if (match) utter.voice = match;

      utter.rate = 0.96;
      window.speechSynthesis.speak(utter);
    }

    async function sendMessage() {
      const text = inputEl.value.trim();
      if (!text || isSending) return;

      isSending = true;
      inputEl.value = "";
      appendMessage("user", text);

      const lang = langSelect.value || "en-US";
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            moduleName: moduleSelect.value,
            lang
          })
        });
        const data = await res.json();
        const reply = data.reply || data.error || "No reply.";
        appendMessage("bot", reply);
        speakReply(reply, lang);
      } catch (err) {
        appendMessage("bot", "Connection error: " + err.message);
      } finally {
        isSending = false;
      }
    }

    function resetMic() {
      clearTimeout(silenceTimer);
      if (recognition) {
        try { recognition.stop(); } catch (_) {}
        recognition = null;
      }
      isListening = false;
      speakBtn.textContent = "Speak";
    }

    function toggleSpeak() {
      if (!SpeechRecognition) {
        alert("Speech recognition is not supported in this browser.");
        return;
      }

      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }

      if (isListening) {
        resetMic();
        sendMessage();
        return;
      }

      recognition = new SpeechRecognition();
      recognition.lang = langSelect.value || "en-US";
      recognition.continuous = false;
      recognition.interimResults = true;

      recognition.onstart = () => {
        isListening = true;
        speakBtn.textContent = "Listening...";
      };

      recognition.onresult = (event) => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        inputEl.value = transcript.trim();

        clearTimeout(silenceTimer);
        silenceTimer = setTimeout(() => {
          const hasText = Boolean(inputEl.value.trim());
          resetMic();
          if (hasText) sendMessage();
        }, 1200);
      };

      recognition.onerror = () => resetMic();

      recognition.onend = () => {
        const hasText = Boolean(inputEl.value.trim());
        resetMic();
        if (hasText) sendMessage();
      };

      try {
        recognition.start();
      } catch (_) {
        resetMic();
      }
    }

    voiceToggleBtn.addEventListener("click", () => {
      voiceEnabled = !voiceEnabled;
      voiceToggleBtn.textContent = voiceEnabled ? "Voice: ON" : "Voice: OFF";
      if (!voiceEnabled && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    });

    speakBtn.addEventListener("click", toggleSpeak);
    sendBtn.addEventListener("click", sendMessage);
  </script>
</body>
</html>`;
