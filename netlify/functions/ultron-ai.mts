
export default async (req: Request) => {
  if (req.method !== "POST") {
    return Response.json(
      { error: "Method not allowed" },
      { status: 405 }
    );
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return Response.json(
        { error: "Gemini API key is missing." },
        { status: 500 }
      );
    }

    const body = await req.json();
    const message = body.message;

    if (!message || typeof message !== "string") {
      return Response.json(
        { error: "Message is required." },
        { status: 400 }
      );
    }

    const previous = Array.isArray(body.history)
      ? body.history.slice(-20)
      : [];

    const contents = previous
      .filter((item: any) =>
        (item.role === "user" || item.role === "model") &&
        typeof item.text === "string"
      )
      .map((item: any) => ({
        role: item.role,
        parts: [{ text: item.text.slice(0, 10000) }]
      }));

    contents.push({
      role: "user",
      parts: [{ text: message.slice(0, 10000) }]
    });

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
              text: "You are ULTRON VP, an intelligent personal AI assistant created by Vinant. Remember the conversation context provided. Give accurate, helpful answers. Never claim to perform actions you cannot perform."
            }]
          },
          contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048
          }
        })
      }
    );

    const data = await result.json();

    if (!result.ok) {
      return Response.json(
        { error: data.error?.message || "Gemini request failed." },
        { status: result.status }
      );
    }

    const reply = data.candidates?.[0]?.content?.parts
      ?.map((part: any) => part.text || "")
      .join("") || "I could not generate a response.";

    return Response.json({ reply });

  } catch (error) {
    console.error("ULTRON AI error:", error);

    return Response.json(
      { error: "ULTRON service is temporarily unavailable." },
      { status: 500 }
    );
  }
};
