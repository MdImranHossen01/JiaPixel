import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import GlobalSettings from "@/models/GlobalSettings";
import { decrypt } from "@/lib/encryption";

function safeDecryptKey(val?: string): string {
  if (!val || typeof val !== "string") return "";
  try {
    return (decrypt(val) || "").trim();
  } catch {
    return val.trim();
  }
}

function buildCorsHeaders(req: NextRequest): HeadersInit {
  const origin = req.headers.get("origin") || "";
  const isAllowedOrigin =
    origin === "https://web.whatsapp.com" ||
    origin.startsWith("chrome-extension://") ||
    origin === "https://www.jiapixel.com" ||
    origin === "https://jiapixel.com" ||
    origin === "http://localhost:3000";

  return {
    "Access-Control-Allow-Origin": isAllowedOrigin ? origin : "https://web.whatsapp.com",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, x-sync-secret",
    "Access-Control-Allow-Credentials": "true",
  };
}

async function isAuthorized(req: NextRequest): Promise<boolean> {
  const configuredSecret = process.env.WHATSAPP_SYNC_SECRET?.trim();
  const headerSecret = req.headers.get("x-sync-secret")?.trim();
  if (configuredSecret && headerSecret === configuredSecret) return true;

  try {
    const token = await getToken({ req });
    if (token && token.role === "admin") return true;
  } catch {
    // ignore
  }
  return false;
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

/**
 * POST /api/whatsapp-sync/ai-reply
 * Generates a short, polite Bengali/Banglish WhatsApp sales reply for JIA Pixel using OpenRouter free models (or Gemini fallback).
 */
export async function POST(req: NextRequest) {
  const corsHeaders = buildCorsHeaders(req);

  if (!(await isAuthorized(req))) {
    return NextResponse.json(
      { ok: false, message: "Unauthorized" },
      { status: 401, headers: corsHeaders }
    );
  }

  try {
    const body = await req.json();
    const recentMessages: Array<{ sender: string; text: string }> = Array.isArray(body?.messages)
      ? body.messages.slice(-8)
      : [];
    const leadInfo = body?.lead || null;
    const customApiKey = typeof body?.openRouterApiKey === "string" ? body.openRouterApiKey.trim() : "";

    let dbOpenRouterKey = "";
    if (!customApiKey) {
      try {
        await dbConnect();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
        dbOpenRouterKey = safeDecryptKey(settings?.aiConfig?.openRouterApiKey);
      } catch {}
    }

    const openRouterKey = customApiKey || dbOpenRouterKey || "";

    if (!openRouterKey) {
      return NextResponse.json(
        {
          ok: false,
          message: "OpenRouter API Key not configured. Add it in the Extension Popup or Database GlobalSettings.",
        },
        { status: 400, headers: corsHeaders }
      );
    }

    const conversationText = recentMessages
      .map((m) => `${m.sender === "me" ? "JIA Pixel" : "Customer"}: ${m.text}`)
      .join("\n");

    const leadSummary = leadInfo
      ? `Customer Name: ${leadInfo.name || "Unknown"}, Status: ${leadInfo.status || "requested"}, Package Price: ৳${leadInfo.price || 3500}${leadInfo.quickNote ? `, Note: ${leadInfo.quickNote}` : ""}`
      : "New WhatsApp prospect interested in JIA Pixel e-commerce website package (৳3,500).";

    const systemPrompt = `You are Md Imran Hossen's sales assistant at JIA Pixel (https://www.jiapixel.com), a web development agency in Bangladesh offering complete E-Commerce websites starting at ৳3,500 (demo: https://www.janopriyo.shop).
Write ONE short, warm, polite, natural WhatsApp reply in Bengali (or Banglish/English matching the customer's language) to continue the conversation and guide them toward confirming their website order.
Rules:
- Keep it concise (1 to 3 short sentences, natural WhatsApp style).
- Do NOT repeat "Assalamu Alaikum" if JIA Pixel already greeted in the recent messages.
- Output ONLY the reply text, no quotes or explanations.`;

    const userPrompt = `Lead Info: ${leadSummary}\n\nRecent WhatsApp Chat:\n${conversationText || "(No prior messages — write a friendly opening follow-up)"}\n\nWrite the best next WhatsApp reply:`;

    const candidateModels = [
      "openrouter/free",
      "nvidia/nemotron-3.5-lightning:free",
      "google/gemini-2.0-flash-001",
    ];

    for (const model of candidateModels) {
      try {
        const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${openRouterKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://www.jiapixel.com",
            "X-Title": "JIA Pixel WhatsApp CRM",
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt },
            ],
            max_tokens: 260,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          const reply = data?.choices?.[0]?.message?.content?.trim();
          if (reply) {
            return NextResponse.json({ ok: true, reply, model }, { headers: corsHeaders });
          }
        }
      } catch {
        // try next model
      }
    }

    return NextResponse.json(
      { ok: false, message: "AI models are busy right now. Please try again in a moment." },
      { status: 503, headers: corsHeaders }
    );
  } catch (error: any) {
    return NextResponse.json(
      { ok: false, message: error?.message || "Failed to generate AI reply" },
      { status: 500, headers: corsHeaders }
    );
  }
}
