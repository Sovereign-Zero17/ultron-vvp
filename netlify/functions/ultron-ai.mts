export default async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", {
      status: 405
    });
  }

  try {
    const apiKey = Netlify.env.get("GEMINI_API_KEY");

    if (!apiKey) {
      return Response.json(
        { error: "Gemini API key is not configured." },
        { status: 500 }
      );
    }

    const body = await req.json();
    const message = body.message;

    if (!message || typeof message !== "string") {
      return Response.json(
        { error: "Please provide a message." },
        { status: 400 }
      );
    }

    const result = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: "You are ULTRON VP, an intelligent, helpful personal AI assistant created by Vinant. Give accurate, clear and useful answers. Never pretend to have performed actions you cannot perform."
            }]
          },
          contents: [{
            role: "user",
            parts: [{ text: message }]
          }]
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

    const reply =
      data.candidates?.[0]?.content?.parts
        ?.map((part: { text?: string }) => part.text || "")
        .join("") || "I could not generate a response.";

    return Response.json({ reply });

  } catch (error) {
    console.error("ULTRON AI error:", error);

    return Response.json(
      { error: "ULTRON AI service is temporarily unavailable." },
      { status: 500 }
    );
  }
};
