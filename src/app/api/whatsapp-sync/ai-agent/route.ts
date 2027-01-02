/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import LandingRequest from "@/models/LandingRequest";
import GlobalSettings from "@/models/GlobalSettings";
import { decrypt } from "@/lib/encryption";
import { sendTelegramNotification } from "@/lib/telegram";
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
    if (token && (token.role === "admin" || token.role === "super_admin")) return true;
  } catch { }
  return false;
}

function phoneTail(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

/**
 * POST /api/whatsapp-sync/ai-agent
 * Strict Lead-Only Gemini AI Sales & Detail Extraction Agent:
 * 1. Verifies the phone exists in LandingRequest (NEVER replies to non-leads / friends / family).
 * 2. Skips if AI is disabled, humanPausedAt is active, or lead is fake/canceled.
 * 3. Uses Gemini 2.5 Flash (or OpenRouter fallback) with JiaPixel Knowledge Base to:
 *    - Answer customer questions naturally in Bengali/Banglish/English.
 *    - Extract shopName, niche, email, phone, address, facebookUrl from the conversation.
 *    - Detect when details are complete -> set provisioningStatus = 'ready_for_approval' & alert admin on Telegram.
 *    - Detect when human attention is needed -> pause AI & alert admin on Telegram.
 */
export async function POST(req: NextRequest) {
  const corsHeaders = buildCorsHeaders(req);
  if (!(await isAuthorized(req))) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401, headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const rawPhone = String(body?.phone || "").trim();
    const leadId = String(body?.leadId || "").trim();
    const tail = phoneTail(rawPhone);
    if (!leadId && tail.length < 8) {
      return NextResponse.json({ ok: true, skipped: true, reason: "invalid_phone" }, { headers: corsHeaders });
    }

    await dbConnect();

    // STRICT LEAD-ONLY CHECK: Must exist in LandingRequest
    let lead: any = null;
    if (leadId && /^[0-9a-fA-F]{24}$/.test(leadId)) {
      lead = await LandingRequest.findById(leadId);
    }
    if (!lead && tail.length >= 8) {
      lead = await LandingRequest.findOne({
        phone: { $regex: `${tail}$` },
      }).sort({ updatedAt: -1 });
    }

    if (!lead) {
      return NextResponse.json(
        { ok: true, skipped: true, reason: "not_a_lead" },
        { headers: corsHeaders }
      );
    }

    const ALLOWED_AI_STATUSES = ["requested", "lead", "real", "ready to deliver"];
    const aiState = lead.aiAutomation || {};
    if (aiState.enabled === false) {
      return NextResponse.json({ ok: true, skipped: true, reason: "ai_disabled_for_lead" }, { headers: corsHeaders });
    }
    const statusLower = String(lead.status || "").toLowerCase();
    const isInterestedFollowupReply = statusLower === "interested" && Number(aiState.followupCount || 0) >= 1;
    if (!statusLower || (!ALLOWED_AI_STATUSES.includes(statusLower) && !isInterestedFollowupReply)) {
      return NextResponse.json(
        { ok: true, skipped: true, reason: `status_not_allowed_${lead.status || "empty"}` },
        { headers: corsHeaders }
      );
    }
    if (aiState.humanPausedAt && !body?.force) {
      return NextResponse.json({ ok: true, skipped: true, reason: "human_paused" }, { headers: corsHeaders });
    }

    const dbMessages: Array<{ sender: string; text: string }> = Array.isArray(aiState.recentMessages)
      ? aiState.recentMessages
          .map((m: any) => ({ sender: m.sender, text: String(m.text || "") }))
          .filter((m: { sender: string; text: string }) => m.text)
      : [];
    const reqMessages: Array<{ sender: string; text: string }> = Array.isArray(body?.messages)
      ? body.messages
          .map((m: any) => ({ sender: m.sender === "me" ? "me" : "customer", text: String(m.text || "").trim() }))
          .filter((m: { sender: string; text: string }) => m.text)
      : [];
    // Combine persistent MongoDB history + incoming request messages (deduplicated tail) and keep strictly the last 15
    const combinedMessages: Array<{ sender: string; text: string }> = [...dbMessages];
    for (const rm of reqMessages) {
      const last = combinedMessages[combinedMessages.length - 1];
      if (!last || last.sender !== rm.sender || last.text !== rm.text) {
        combinedMessages.push(rm);
      }
    }
    const recentMessages = combinedMessages.slice(-15);
    const lastMsgHash = String(body?.lastMessageHash || "");
    if (lastMsgHash && aiState.lastProcessedMessageHash === lastMsgHash && !body?.force) {
      return NextResponse.json({ ok: true, skipped: true, reason: "already_processed" }, { headers: corsHeaders });
    }

    let dbGeminiKey = "";
    let dbOpenRouterKey = "";
    if (!body?.geminiApiKey?.trim() || !body?.openRouterApiKey?.trim()) {
      try {
        const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).lean();
        dbGeminiKey = safeDecryptKey(settings?.aiConfig?.geminiApiKey);
        dbOpenRouterKey = safeDecryptKey(settings?.aiConfig?.openRouterApiKey);
      } catch { }
    }

    const geminiKey =
      (typeof body?.geminiApiKey === "string" && body.geminiApiKey.trim()) ||
      dbGeminiKey ||
      "";
    const openRouterKey =
      (typeof body?.openRouterApiKey === "string" && body.openRouterApiKey.trim()) ||
      dbOpenRouterKey ||
      "";

    if (!geminiKey && !openRouterKey) {
      return NextResponse.json(
        { ok: false, message: "Add Gemini API Key or OpenRouter API Key in the Chrome Extension Popup or Admin Dashboard Settings." },
        { status: 400, headers: corsHeaders }
      );
    }

    const existingDetails = aiState.collectedDetails || {};
    const conversationText = recentMessages
      .map((m) => `${m.sender === "me" ? "JiaPixel" : "Customer"}: ${m.text}`)
      .join("\n");

    // Check if we already greeted this lead today (BD time UTC+6) so we NEVER repeat "আসসালামু আলাইকুম" twice in the same day!
    const bdDateKey = (d: Date) => new Date(d.getTime() + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const todayBd = bdDateKey(new Date());
    const lastContactDates = [aiState.lastAiReplyAt, aiState.outreachSentAt, lead.lastContacted]
      .filter(Boolean)
      .map((d: any) => bdDateKey(new Date(d)));
    const alreadyGreetedToday =
      lastContactDates.includes(todayBd) ||
      recentMessages.some((m) => m.sender === "me" && /আসসালামু|সাল্লাম|assalam/i.test(m.text));

    const systemPrompt = `You are Md. Imran Hossen (founder & lead developer of JIA Pixel, https://www.jiapixel.com) replying directly from your own personal WhatsApp. ALWAYS speak in first person ("আমি", "দিচ্ছি", "করছি") — NEVER say "আমাদের টিম", "ইমরান স্যার", or reveal that you are an AI/assistant.

${JIAPIXEL_AI_KNOWLEDGE_BASE}

YOUR TASK & STRICT WHATSAPP COPYWRITING RULES:
1. **ANSWER ONLY WHAT WAS JUST ASKED — NEVER REPEAT PREVIOUS INFO!** Read "Recent WhatsApp Chat" carefully. If you already explained packages/pricing/demos earlier in the chat, DO NOT repeat them again! For example, if the customer asks "কি কি লাগবে?", reply ONLY with the short list of needed shop info — do NOT re-explain packages.
2. **NO REPEATED SALAM:** ${
      alreadyGreetedToday
        ? 'You ALREADY greeted this customer today. DO NOT write "আসসালামু আলাইকুম" or any greeting — jump straight to the answer!'
        : 'Greet briefly once with "আসসালামু আলাইকুম!" (NEVER put customer name or phone number after it) ONLY on the very first message of the day.'
    }
3. **SHORT, CONCISE & HOOKING:** Keep every reply crisp, punchy, and human-like (max 3–5 short lines total — NO long essays!). Use clean line breaks (\n) and short bullets only when listing items. NEVER say "ডেমো তৈরি করে দেব" — always say "ওয়েবসাইট রেডি করে দেব".
4. **NEVER MENTION OR ASK ABOUT DOMAIN** unless the customer explicitly asks about a domain (.com / .shop / ডোমেইন). Default to the ৳3,500 Single-Tenant Complete package (110+ features, ৳0 advance, 6 months free cloud hosting) unless the customer asks about Multi-Tenant Dropshipping (৳15,000 / 150 features) or Extended Edition (৳30,000 / 170 features).
   - **PACKAGE DETAILS RULE:** Whenever a customer asks for details, features, or pricing of a specific package (৳3,500 / ৳15,000 / ৳30,000), briefly share 3–4 top bullet highlights in Bengali and ALWAYS invite them to view the full package details at the official link on its own line:
     • ৳3,500 → https://www.jiapixel.com/3500
     • ৳15,000 → https://www.jiapixel.com/15000
     • ৳30,000 → https://www.jiapixel.com/30000
5. **ONLY 3 REQUIRED DETAILS TO START BUILDING (DO NOT ASK FOR ANYTHING ELSE!):**
   - Required 3 items ONLY: (1) Shop Name (shopName), (2) Business Category / Niche — কী নিয়ে ব্যবসা করবেন (niche), (3) Admin Gmail (email).
   - NEVER ask for mobile/phone number (their WhatsApp number is used automatically!), NEVER ask for address, NEVER ask for Facebook link, and NEVER ask about domain!
   - Once ALL 3 items (shopName + niche + email) are received (combining Already Collected Details + this chat), STOP asking for any more info and reply simply: "ধন্যবাদ! ২ দিনের মধ্যে আপনার ওয়েবসাইট রেডি করে দিচ্ছি।"
   - If the customer sends a logo image ([Customer sent logo image]), warmly acknowledge "ধন্যবাদ! আপনার লোগোটি পেয়েছি।" and ONLY ask for whichever of the 3 items (shopName / niche / email) is still missing (or if all 3 are already collected, say: "ধন্যবাদ! আপনার লোগো ও সব তথ্য পেয়েছি — ২ দিনের মধ্যে আপনার ওয়েবসাইট রেডি করে দিচ্ছি।").
   - If the customer shares a Facebook/social link (facebook.com, fb.com, etc.), ALWAYS extract it into extractedDetails.facebookUrl and warmly acknowledge it ("ধন্যবাদ! ফেসবুক লিংকটি পেয়েছি।") — NEVER say "এই লিংকে কোনো তথ্য পাইনি".
6. Whenever sharing live example websites (only when relevant and not already sent), format them on separate lines:
🌐 লাইভ ডেমো:
• https://janopriyo.com/
• https://www.hutbuzzmart.com/
• https://swapnobaz.com/
7. Extract shopName, niche (ONLY if customer actually stated what they sell/business type — otherwise leave empty ""), email, phone, address, facebookUrl into "extractedDetails" (merge with existing details; never invent fake details). If any of the 3 required items (shopName, niche, email) are still missing and the customer is ready to start, politely ask ONLY for those missing item(s).
8. NEVER include any bKash, Nagad, or Bank payment numbers — payment details are always sent manually later. Set "needsHumanAttention": true ONLY if the customer asks for payment account numbers, asks to talk on a phone call ("কথা বলতে চাই" / "call me"), asks for a custom discount, custom mobile app, sends a payment screenshot/TrxID, or seems upset. For phone call requests, reply simply: "জ্বী, একটু ফ্রি হয়েই আপনাকে কল দিচ্ছি।"
9. Always use polite gender-neutral Bengali "আপনি" (NEVER "ভাইয়া", "আপা", "চাচা", or "স্যার"). No markdown code fences.

Return STRICT JSON ONLY with this exact schema:
{
  "reply": "string",
  "extractedDetails": {
    "shopName": "string or empty",
    "niche": "string or empty",
    "email": "string or empty",
    "phone": "string or empty",
    "address": "string or empty",
    "facebookUrl": "string or empty"
  },
  "needsHumanAttention": false,
  "humanAlertReason": "string or empty"
}`;

    const adminNote = [lead.quickNote, lead.details].filter(Boolean).join(" | ").trim();
    const userPrompt = `Lead Record: Name=${lead.name || ""}, Phone=${lead.phone || ""}, Email=${lead.email || ""}, Status=${lead.status}
Admin Note (context from previous calls/meetings): ${adminNote || "None"}
Already Collected Details: ${JSON.stringify(existingDetails)}

Recent WhatsApp Chat:
${conversationText || "(No messages yet)"}

Respond with STRICT JSON only:`;

    let rawText = "";
    let usedModel = "";

    // 1. Primary: Google Gemini 2.5 Flash (direct REST API, super cheap / free tier)
    if (geminiKey) {
      for (const model of ["gemini-2.5-flash", "gemini-2.0-flash"]) {
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                system_instruction: { parts: [{ text: systemPrompt }] },
                contents: [{ role: "user", parts: [{ text: userPrompt }] }],
                generationConfig: {
                  temperature: 0.3,
                  responseMimeType: "application/json",
                },
              }),
            }
          );
          if (res.ok) {
            const data = await res.json();
            const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
            if (txt) {
              rawText = txt;
              usedModel = model;
              break;
            }
          }
        } catch { }
      }
    }

    // 2. Fallback: OpenRouter (same proven free fallback chain as FashionVally + extra free backups)
    let lastAiError = "";
    if (!rawText && openRouterKey) {
      const openRouterModels = [
        "google/gemini-2.5-flash-lite",
        "google/gemini-3.1-flash-lite",
        "google/gemini-3.5-flash-lite",
        "google/gemma-4-31b-it:free",
        "google/gemma-4-26b-a4b-it:free",
        "openrouter/free",
      ];
      for (const model of openRouterModels) {
        try {
          const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${openRouterKey}`,
              "Content-Type": "application/json",
              "HTTP-Referer": "https://www.jiapixel.com",
              "X-Title": "JIA Pixel AI Automation",
            },
            body: JSON.stringify({
              model,
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt },
              ],
              max_tokens: 1500,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            const txt = data?.choices?.[0]?.message?.content?.trim();
            const finishReason = data?.choices?.[0]?.finish_reason;
            // Reject Devanagari/Cyrillic/CJK garbage while ALLOWING Bengali Dari (। = U+0964, ॥ = U+0965)!
            const hasForeignScript = /[\u0900-\u0963\u0966-\u097F\u0400-\u04FF\u4E00-\u9FFF]/.test(txt || "");
            if (txt && finishReason !== "length" && !hasForeignScript) {
              rawText = txt;
              usedModel = data?.model || model;
              break;
            } else if (txt) {
              lastAiError = `${model} (${hasForeignScript ? "mixed-script" : "truncated"})`;
            }
          } else {
            lastAiError = `${model} (${res.status})`;
          }
        } catch (e: any) {
          lastAiError = `${model}: ${e?.message || "network error"}`;
        }
      }
    }

    if (!rawText) {
      return NextResponse.json(
        { ok: false, message: `AI service busy (${lastAiError || "check API key"})` },
        { status: 503, headers: corsHeaders }
      );
    }

    // Parse structured JSON safely — NEVER leak raw JSON syntax to customer!
    const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    let parsed: any = {};
    try {
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleaned);
    } catch {
      const replyMatch = cleaned.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      if (replyMatch?.[1]) {
        parsed = {
          reply: replyMatch[1].replace(/\\n/g, "\n").replace(/\\"/g, '"').trim(),
          extractedDetails: {},
          needsHumanAttention: false,
        };
      } else if (cleaned.startsWith("{") || cleaned.includes('"reply"')) {
        return NextResponse.json(
          { ok: false, message: "AI returned incomplete JSON — retrying..." },
          { status: 503, headers: corsHeaders }
        );
      } else {
        parsed = { reply: cleaned, extractedDetails: {}, needsHumanAttention: false };
      }
    }

    const ext = parsed.extractedDetails || {};
    const mergedDetails = {
      shopName: ext.shopName?.trim() || existingDetails.shopName || lead.projectTitle || "",
      niche: ext.niche?.trim() || existingDetails.niche || "",
      email: (ext.email?.trim() || existingDetails.email || lead.email || "").toLowerCase(),
      phone: ext.phone?.trim() || existingDetails.phone || lead.phone || "",
      address: ext.address?.trim() || existingDetails.address || "",
      facebookUrl: ext.facebookUrl?.trim() || existingDetails.facebookUrl || "",
      logoUrl: body?.detectedLogoUrl || existingDetails.logoUrl || "",
      isComplete: false,
    };

    const hasValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mergedDetails.email);
    const hasShopName = mergedDetails.shopName.length >= 2;
    const hasNiche = mergedDetails.niche.length >= 2;
    mergedDetails.isComplete = Boolean(hasShopName && hasValidEmail && hasNiche);

    const prevStatus = aiState.provisioningStatus || "none";
    let nextProvStatus = prevStatus;
    let nextLeadStatus = lead.status;

    // Rule 1: If an "interested" or Friday-followed-up "lead" replies -> mark "need contact" & alert admin on Telegram!
    // Rule 2: Any customer reply on fresh "requested"/"lead" -> automatically mark "real".
    const wasFridayFollowupReply =
      ["interested", "lead"].includes(statusLower) && Number(aiState.followupCount || 0) >= 1;
    if (wasFridayFollowupReply) {
      nextLeadStatus = "need contact";
    } else if (["requested", "lead"].includes(statusLower)) {
      nextLeadStatus = "real";
    }

    // Rule 3: When all website credentials (shopName + email + phone) are received,
    // immediately queue auto-provisioning (status -> processing; worker marks "ready to deliver" once deployed)
    if (mergedDetails.isComplete && ["none", "awaiting_details", "ready_for_approval"].includes(prevStatus)) {
      nextProvStatus = "queued";
      nextLeadStatus = "processing";
    } else if (!mergedDetails.isComplete && prevStatus === "none") {
      nextProvStatus = "awaiting_details";
    }

    const now = new Date();
    const updateSet: any = {
      status: nextLeadStatus,
      "aiAutomation.lastAiReplyAt": now,
      "aiAutomation.customerRepliedAt": aiState.customerRepliedAt || now,
      "aiAutomation.collectedDetails": mergedDetails,
      "aiAutomation.provisioningStatus": nextProvStatus,
      lastContacted: now,
      contactedToday: true,
    };
    if (wasFridayFollowupReply) {
      updateSet["aiAutomation.followupRepliedAt"] = now;
    }
    if (lastMsgHash) updateSet["aiAutomation.lastProcessedMessageHash"] = lastMsgHash;
    if (mergedDetails.shopName && !lead.projectTitle) updateSet.projectTitle = mergedDetails.shopName;
    if (mergedDetails.email && !lead.email) updateSet.email = mergedDetails.email;

    if (parsed.needsHumanAttention) {
      updateSet["aiAutomation.humanPausedAt"] = now;
    }

    // Persist last 15 messages in MongoDB (older messages beyond 15 are automatically pruned by $slice: -15)
    const messagesToPersist: Array<{ sender: "me" | "customer"; text: string; timestamp: Date }> = [];
    const lastDbMsg = dbMessages[dbMessages.length - 1];
    const lastReqCustomerMsg = [...reqMessages].reverse().find((m) => m.sender !== "me");
    if (lastReqCustomerMsg && (!lastDbMsg || lastDbMsg.sender !== "customer" || lastDbMsg.text !== lastReqCustomerMsg.text)) {
      messagesToPersist.push({ sender: "customer", text: lastReqCustomerMsg.text.slice(0, 500), timestamp: now });
    }
    if (parsed.reply && String(parsed.reply).trim()) {
      messagesToPersist.push({ sender: "me", text: String(parsed.reply).trim().slice(0, 500), timestamp: new Date(now.getTime() + 100) });
    }

    const mongoUpdate: any = { $set: updateSet };
    if (messagesToPersist.length > 0) {
      mongoUpdate.$push = {
        "aiAutomation.recentMessages": {
          $each: messagesToPersist,
          $slice: -15,
        },
      };
    }

    await LandingRequest.updateOne({ _id: lead._id }, mongoUpdate);

    // Notify Admin on Telegram (awaited so Vercel serverless never kills the request before delivery!)
    try {
      if (nextProvStatus === "queued" && prevStatus !== "queued") {
        await sendTelegramNotification({
          title: "🚀 অটো-বিল্ড শুরু হয়েছে! (সব তথ্য পাওয়া গেছে)",
          name: mergedDetails.shopName || lead.name,
          phone: mergedDetails.phone || lead.phone,
          email: mergedDetails.email || lead.email,
          price: lead.price || 3500,
          source: "AI Auto-Onboarding",
          details: `All credentials collected! Niche: ${mergedDetails.niche} | Address: ${mergedDetails.address || "N/A"} | FB: ${mergedDetails.facebookUrl || "N/A"} — Auto-Provisioner building now!`,
        });
      } else if (wasFridayFollowupReply) {
        await sendTelegramNotification({
          title: `🔥 ${statusLower === "lead" ? "Lead" : "Interested"} লিড ফলোআপে রিপ্লাই দিয়েছে — কল/ফলোআপ করুন!`,
          name: lead.name,
          phone: lead.phone,
          email: lead.email,
          price: lead.price || 3500,
          source: "Friday Follow-up Reply",
          details: `AI কনটেক্সট অনুযায়ী উত্তর দিয়েছে এবং স্ট্যাটাস 'Need Contact' করা হয়েছে। Admin Note: ${adminNote || "N/A"}`,
        });
      } else if (parsed.needsHumanAttention) {
        await sendTelegramNotification({
          title: "⚠️ কল / ম্যানুয়াল রিপ্লাই প্রয়োজন! (AI Paused)",
          name: lead.name,
          phone: lead.phone,
          email: lead.email,
          price: lead.price || 3500,
          source: "AI Human Handoff",
          details: parsed.humanAlertReason || "Customer requested manual assistance / phone call",
        });
      }
    } catch { }

    return NextResponse.json(
      {
        ok: true,
        skipped: false,
        reply: parsed.reply || "",
        leadStatus: nextLeadStatus,
        collectedDetails: mergedDetails,
        provisioningStatus: nextProvStatus,
        needsHumanAttention: Boolean(parsed.needsHumanAttention),
        model: usedModel,
      },
      { headers: corsHeaders }
    );
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, message: err?.message || "AI agent error" },
      { status: 500, headers: corsHeaders }
    );
  }
}
