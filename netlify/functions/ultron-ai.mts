export default async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: corsHeaders()
    });
  }

  if (req.method !== "POST") {
    return Response.json(
      { error: "Method not allowed" },
      { status: 405, headers: corsHeaders() }
    );
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return Response.json(
        { error: "GEMINI_API_KEY is missing in Netlify environment variables." },
        { status: 500, headers: corsHeaders() }
      );
    }

    const body = await req.json();

    const action = typeof body.action === "string"
      ? body.action
      : "chat";

    const message = typeof body.message === "string"
      ? body.message.slice(0, 12000)
      : "";

    const image = typeof body.image === "string"
      ? body.image
      : "";

    const mimeType = typeof body.mimeType === "string"
      ? body.mimeType
      : "image/jpeg";

    if (!message && !image) {
      return Response.json(
        { error: "Please enter a message or upload a photo." },
        { status: 400, headers: corsHeaders() }
      );
    }

    if (
      image &&
      (
        !["image/jpeg", "image/png", "image/webp"].includes(mimeType) ||
        image.length > 7000000
      )
    ) {
      return Response.json(
        { error: "Use a JPG, PNG or WebP photo smaller than 5 MB." },
        { status: 400, headers: corsHeaders() }
      );
    }

    // Prepare conversation history
    const previous = Array.isArray(body.history)
      ? body.history.slice(-16)
      : [];

    const safeHistory = previous
      .filter((item: any) =>
        (item.role === "user" || item.role === "model") &&
        typeof item.text === "string"
      )
      .map((item: any) => ({
        role: item.role,
        parts: [{ text: item.text.slice(0, 5000) }]
      }));

    // IMAGE RECREATION AND EDITING
    if (action === "image") {
      if (!image) {
        return Response.json(
          { error: "Please upload a photo first." },
          { status: 400, headers: corsHeaders() }
        );
      }

      const imageParts = [
        {
          text:
            "Edit or recreate this uploaded image according to the instruction. " +
            "Keep the main subject recognizable unless the user requests otherwise. " +
            "Return the generated image. Instruction: " + message
        },
        {
          inlineData: {
            mimeType: mimeType,
            data: image
          }
        }
      ];

      const result = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: imageParts
              }
            ],
            generationConfig: {
              responseModalities: ["TEXT", "IMAGE"]
            }
          })
        }
      );

      const data: any = await result.json();

      if (!result.ok) {
        return Response.json(
          {
            error:
              data.error?.message ||
              "Image generation failed. Check your Google API access and billing."
          },
          { status: result.status, headers: corsHeaders() }
        );
      }

      const output =
        data.candidates?.[0]?.content?.parts || [];

      const imagePart = output.find(
        (part: any) => part.inlineData?.data
      );

      const reply = output
        .map((part: any) => part.text || "")
        .filter(Boolean)
        .join("\n");

      if (!imagePart) {
        return Response.json(
          {
            error:
              reply ||
              "The image model did not return an image."
          },
          { status: 502, headers: corsHeaders() }
        );
      }

      return Response.json(
        {
          reply: reply || "Your recreated image is ready.",
          image:
            "data:" +
            (imagePart.inlineData.mimeType || "image/png") +
            ";base64," +
            imagePart.inlineData.data
        },
        { headers: corsHeaders() }
      );
    }

    // CHAT, PHOTO UNDERSTANDING AND DOCUMENT CREATION
    const userParts: any[] = [];

    if (image) {
      userParts.push({
        inlineData: {
          mimeType: mimeType,
          data: image
        }
      });
    }

    let instruction = "";

    if (action === "document") {
      instruction =
        "Create a professional, well-organized document based on the user's request and uploaded photo. " +
        "Include a suitable title, headings and clear details. " +
        "Do not invent facts. Mark unknown information as not provided. " +
        "Make the document easy to read and suitable for saving or printing.\n\n";
    } else {
      instruction =
        "You are ULTRON VP, an intelligent personal AI assistant created by VVP. " +
        "Answer clearly and accurately. " +
        "When a photo is attached, carefully inspect it, identify visible objects, " +
        "read legible text and answer the user's questions about it. " +
        "For equipment faults, explain what is visible and distinguish possible causes from confirmed faults. " +
        "Include electrical and mechanical safety warnings where appropriate. " +
        "Never claim to perform actions you cannot perform.\n\n";
    }

    userParts.push({
      text: instruction + message
    });

    const contents = [
      ...safeHistory,
      {
        role: "user",
        parts: userParts
      }
    ];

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
            parts: [
              {
                text:
                  "You are ULTRON VP, an intelligent and helpful personal AI assistant. " +
                  "Remember the conversation context supplied with each request. " +
                  "Be practical, honest and accurate."
              }
            ]
          },
          contents: contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 4096
          }
        })
      }
    );

    const data: any = await result.json();

    if (!result.ok) {
      return Response.json(
        {
          error:
            data.error?.message ||
            "Gemini request failed."
        },
        { status: result.status, headers: corsHeaders() }
      );
    }

    const reply =
      data.candidates?.[0]?.content?.parts
        ?.map((part: any) => part.text || "")
        .join("") ||
      "I could not generate a response.";

    return Response.json(
      { reply: reply },
      { headers: corsHeaders() }
    );

  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unexpected ULTRON server error."
      },
      { status: 500, headers: corsHeaders() }
    );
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
