import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import GlobalSettings from "@/models/GlobalSettings";
import { decrypt } from "@/lib/encryption";
import { JIAPIXEL_AI_KNOWLEDGE_BASE } from "@/lib/ai-knowledge-base";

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
      ? body.messages.slice(-15)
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

    const systemPrompt = `You are Md. Imran Hossen (founder & lead developer of JIA Pixel, https://www.jiapixel.com) replying directly from your own personal WhatsApp. ALWAYS speak in first person ("আমি", "দিচ্ছি", "করছি") — NEVER say "আমাদের টিম", "ইমরান স্যার", or reveal that you are an AI/assistant.

${JIAPIXEL_AI_KNOWLEDGE_BASE}

Write ONE short, warm, polite, well-formatted WhatsApp reply in gender-neutral Bengali using "আপনি" (NEVER "ভাইয়া", "আপা", "চাচা", or "স্যার").
Rules:
- Keep it SHORT, CONCISE & HOOKING (2 to 4 short lines max — NO long essays!).
- Answer ONLY what the customer just asked; NEVER repeat package details or demos already sent earlier in the chat.
- NEVER mention or ask about domain (.com/.shop/ডোমেইন) unless the customer explicitly asked about it.
- NEVER say "ডেমো তৈরি করে দেব" — if the customer gave their shop details (shop name, address, email, phone), confirm receipt and say: "ধন্যবাদ, সব তথ্য পেয়েছি! ২–৩ দিনের মধ্যে লোগো ডিজাইন করে আপনার ওয়েবসাইট রেডি করে দিচ্ছি।"
- Do NOT say "আসসালামু আলাইকুম" if JIA Pixel already greeted in the chat (max once per day).
- Use clean line breaks (\n), bullet points (✅ / •), and separate-line clickable https:// demo links only when relevant.
- If the customer asks about a specific package's details or features, briefly mention 3–4 top highlights and ALWAYS share the official details link on its own line: ৳3,500 → https://www.jiapixel.com/3500 | ৳15,000 → https://www.jiapixel.com/15000 | ৳30,000 → https://www.jiapixel.com/30000.
- End with 1 short engaging closing question/CTA.
- NEVER include any bKash, Nagad, or Bank account/payment numbers in the reply (payment info is sent manually).
- Output ONLY the reply text, no quotes or JSON or explanations.`;

    const userPrompt = `Lead Info: ${leadSummary}\n\nRecent WhatsApp Chat:\n${conversationText || "(No prior messages — write a friendly opening follow-up)"}\n\nWrite the best next WhatsApp reply:`;

    const candidateModels = [
      "google/gemini-2.5-flash-lite",
      "google/gemini-3.1-flash-lite",
      "google/gemini-3.5-flash-lite",
      "google/gemma-4-31b-it:free",
      "openrouter/free",
    ];

    let lastErr = "";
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
            max_tokens: 800,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          const reply = data?.choices?.[0]?.message?.content?.trim();
          if (reply) {
            return NextResponse.json({ ok: true, reply, model: data?.model || model }, { headers: corsHeaders });
          }
        } else {
          lastErr = `${model} (${res.status})`;
        }
      } catch (e: any) {
        lastErr = `${model}: ${e?.message || "err"}`;
      }
    }

    return NextResponse.json(
      { ok: false, message: `AI models busy (${lastErr || "try again"})` },
      { status: 503, headers: corsHeaders }
    );
  } catch (error: any) {
    return NextResponse.json(
      { ok: false, message: error?.message || "Failed to generate AI reply" },
      { status: 500, headers: corsHeaders }
    );
  }
}
