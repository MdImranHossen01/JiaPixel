/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import dbConnect from "@/lib/db";
import LandingRequest from "@/models/LandingRequest";
import GlobalSettings from "@/models/GlobalSettings";
import { decrypt } from "@/lib/encryption";
import { sendTelegramNotification } from "@/lib/telegram";

function hasValidEncryptedKey(val?: string): boolean {
  if (!val || typeof val !== "string") return false;
  try {
    return Boolean((decrypt(val) || "").trim());
  } catch {
    return Boolean(val.trim());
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
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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
  } catch {}
  return false;
}

function phoneTail(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function appendQuickNote(existing: string | undefined | null, note: string): string {
  const current = String(existing || "").trim();
  const cleanNote = String(note || "").trim();
  if (!cleanNote) return current;
  if (current.includes(cleanNote)) return current;
  return current ? `${current}\n${cleanNote}` : cleanNote;
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

/**
 * GET /api/whatsapp-sync/automation-queue
 * - mode=provision: returns leads with aiAutomation.provisioningStatus === 'queued' for local Auto-Provisioner worker.
 * - default (extension): returns activeLeadPhones (Strict Lead-Only whitelist), pendingOutreach (new orders), and pendingDelivery (deployed sites).
 */
export async function GET(req: NextRequest) {
  const corsHeaders = buildCorsHeaders(req);
  if (!(await isAuthorized(req))) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401, headers: corsHeaders });
  }

  try {
    await dbConnect();
    const { searchParams } = new URL(req.url);
    const mode = searchParams.get("mode") || "extension";

    if (mode === "provision") {
      const queued = await LandingRequest.find({
        "aiAutomation.provisioningStatus": "queued",
      })
        .sort({ updatedAt: 1 })
        .limit(5)
        .lean();
      return NextResponse.json({ ok: true, queued }, { headers: corsHeaders });
    }

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const since60d = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
    const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000);

    // Auto-Sweep Rule: If AI sent outreach > 30 minutes ago and customer has NOT replied yet,
    // automatically update status to "need contact" (which also stops AI from replying further)
    // AND notify admin on Telegram so they can call the customer!
    const timedOutLeads: any[] = await LandingRequest.find({
      status: { $in: ["requested", "lead"] },
      "aiAutomation.outreachSentAt": { $ne: null, $lte: thirtyMinAgo },
      "aiAutomation.customerRepliedAt": null,
    })
      .select("_id name phone email price quickNote")
      .limit(10)
      .lean();

    if (timedOutLeads.length > 0) {
      const noReplyNote = "WhatsApp-এ মেসেজ পাঠানোর ৩০ মিনিট পরও কোনো রিপ্লাই দেয়নি — কল করতে হবে।";
      for (const l of timedOutLeads) {
        await LandingRequest.findByIdAndUpdate(l._id, {
          $set: {
            status: "need contact",
            quickNote: appendQuickNote(l.quickNote, noReplyNote),
          },
        });
        try {
          await sendTelegramNotification({
            title: "📞 রিপ্লাই নেই — কল দিতে হবে! (Need Contact)",
            name: l.name || "Customer",
            phone: l.phone || "",
            email: l.email || "",
            price: l.price || 3500,
            source: "30-Min No-Reply Auto-Sweep",
            details: "WhatsApp-এ মেসেজ পাঠানোর ৩০ মিনিট পার হলেও কাস্টমার রিপ্লাই দেয়নি। স্ট্যাটাস 'Need Contact' ও Admin Note আপডেট করা হয়েছে — অনুগ্রহ করে কল করুন।",
          });
        } catch {}
      }
    }

    // Auto-Sweep Rule 2 (3-Week Friday Follow-up -> Auto-Fake):
    // If an "interested" or "lead" customer received all 3 Friday follow-ups and 7+ days have passed since the 3rd with NO reply,
    // automatically update status to "fake".
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    await LandingRequest.updateMany(
      {
        status: { $in: ["interested", "lead"] },
        "aiAutomation.followupCount": { $gte: 3 },
        "aiAutomation.followupRepliedAt": null,
        "aiAutomation.lastFollowupSentAt": { $ne: null, $lte: sevenDaysAgo },
      },
      {
        $set: { status: "fake" },
      }
    );

    // Friday BD Time Check (UTC+6): Friday (day === 5), 9:00 AM - 9:00 PM BD Time
    // Strictly pace 1 follow-up message every 5 minutes (safe anti-ban spacing!)
    const bdNow = new Date(Date.now() + 6 * 60 * 60 * 1000);
    const isFridayWindow =
      (bdNow.getUTCDay() === 5 && bdNow.getUTCHours() >= 9 && bdNow.getUTCHours() < 21) ||
      searchParams.get("forceFollowup") === "1";
    const sixDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);

    const recentFollowupSent = isFridayWindow
      ? await LandingRequest.exists({ "aiAutomation.lastFollowupSentAt": { $gt: fiveMinAgo } })
      : true;

    const [activeLeads, pendingOutreach, pendingDelivery, pendingFollowups, globalSettings] = await Promise.all([
      LandingRequest.find({
        createdAt: { $gte: since60d },
        "aiAutomation.enabled": { $ne: false },
        $or: [
          { status: { $in: ["requested", "lead", "real", "ready to deliver"] } },
          { status: "interested", "aiAutomation.followupCount": { $gte: 1 } },
        ],
      })
        .select("_id name phone status aiAutomation.enabled aiAutomation.humanPausedAt aiAutomation.provisioningStatus aiAutomation.followupCount")
        .lean(),
      LandingRequest.find({
        status: "requested",
        source: { $not: /^whatsapp$/i },
        createdAt: { $gte: since24h },
        "aiAutomation.enabled": { $ne: false },
        "aiAutomation.outreachSentAt": null,
      })
        .sort({ createdAt: 1 })
        .limit(5)
        .select("_id name phone email price")
        .lean(),
      LandingRequest.find({
        "aiAutomation.provisioningStatus": "deployed",
        "aiAutomation.deliverySentAt": null,
        "aiAutomation.provisionedUrl": { $exists: true, $ne: "" },
      })
        .sort({ updatedAt: 1 })
        .limit(5)
        .select("_id name phone email projectTitle aiAutomation")
        .lean(),
      isFridayWindow && !recentFollowupSent
        ? LandingRequest.find({
            status: { $in: ["interested", "lead"] },
            "aiAutomation.enabled": { $ne: false },
            "aiAutomation.followupRepliedAt": null,
            $and: [
              {
                $or: [
                  { "aiAutomation.followupCount": { $exists: false } },
                  { "aiAutomation.followupCount": { $lt: 3 } },
                ],
              },
              {
                $or: [
                  { "aiAutomation.lastFollowupSentAt": null },
                  { "aiAutomation.lastFollowupSentAt": { $exists: false } },
                  { "aiAutomation.lastFollowupSentAt": { $lte: sixDaysAgo } },
                ],
              },
            ],
          })
            .sort({ createdAt: 1 })
            .limit(1)
            .select("_id name phone email price quickNote details projectTitle aiAutomation.followupCount")
            .lean()
        : Promise.resolve([]),
      GlobalSettings.findOne().sort({ updatedAt: -1 }).select("aiConfig").lean(),
    ]);

    const aiConfig: any = (globalSettings as any)?.aiConfig || {};
    const aiKeys = {
      hasGeminiKey: hasValidEncryptedKey(aiConfig.geminiApiKey),
      hasOpenRouterKey: hasValidEncryptedKey(aiConfig.openRouterApiKey),
    };

    const activeLeadPhones = Array.from(
      new Set(
        (activeLeads as any[])
          .filter((l) => !l.aiAutomation?.humanPausedAt)
          .map((l) => phoneTail(l.phone))
          .filter((t) => t.length >= 8)
      )
    );

    return NextResponse.json(
      {
        ok: true,
        activeLeadPhones,
        pendingOutreach,
        pendingDelivery,
        pendingFollowups,
        isFridayWindow,
        aiKeys,
      },
      { headers: corsHeaders }
    );
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, message: err?.message || "Failed to load automation queue" },
      { status: 500, headers: corsHeaders }
    );
  }
}

/**
 * POST /api/whatsapp-sync/automation-queue
 * Handles state transitions from Chrome Extension & Auto-Provisioner Worker.
 */
export async function POST(req: NextRequest) {
  const corsHeaders = buildCorsHeaders(req);
  if (!(await isAuthorized(req))) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401, headers: corsHeaders });
  }

  try {
    await dbConnect();
    const body = await req.json();
    const { action, leadId, phone } = body;

    let lead: any = null;
    if (leadId) {
      lead = await LandingRequest.findById(leadId);
    } else if (phone) {
      const tail = phoneTail(phone);
      if (tail.length >= 8) {
        lead = await LandingRequest.findOne({ phone: { $regex: `${tail}$` } }).sort({ createdAt: -1 });
      }
    }

    if (!lead) {
      return NextResponse.json({ ok: false, message: "Lead not found" }, { status: 404, headers: corsHeaders });
    }

    const now = new Date();
    const update: any = {};

    if (action === "generate_followup") {
      const settings: any = await GlobalSettings.findOne().sort({ updatedAt: -1 }).select("aiConfig").lean();
      let openRouterKey = "";
      try {
        openRouterKey = (decrypt(settings?.aiConfig?.openRouterApiKey) || "").trim();
      } catch {
        openRouterKey = String(settings?.aiConfig?.openRouterApiKey || "").trim();
      }
      if (!openRouterKey) {
        return NextResponse.json({ ok: false, message: "OpenRouter API key not configured in DB" }, { status: 400, headers: corsHeaders });
      }

      const weekNum = Number(lead.aiAutomation?.followupCount || 0) + 1;
      const adminNote = [lead.quickNote, lead.details].filter(Boolean).join(" | ").trim();
      const dbMsgs: Array<{ sender: string; text: string }> = Array.isArray(lead.aiAutomation?.recentMessages)
        ? lead.aiAutomation.recentMessages
            .map((m: any) => ({ sender: m.sender, text: String(m.text || "") }))
            .filter((m: { sender: string; text: string }) => m.text)
        : [];
      const bodyMsgs: Array<{ sender: string; text: string }> = Array.isArray(body?.messages) ? body.messages : [];
      const recentMsgs = (dbMsgs.length > 0 ? dbMsgs : bodyMsgs).slice(-15);
      const chatCtx = recentMsgs.map((m) => `${m.sender === "me" ? "Imran" : "Customer"}: ${m.text}`).join("\n");

      const prompt = `You are Md. Imran Hossen (founder of JIA Pixel, https://www.jiapixel.com) sending a warm, short Friday follow-up WhatsApp message to an "Interested" e-commerce website prospect (Follow-up Week ${weekNum} of 3).

Lead Info:
- Admin Note (very important context!): ${adminNote || "Interested in ৳3,500 e-commerce website (৳0 advance, 6 months free cloud hosting, 110+ features)."}
- Recent WhatsApp Chat:
${chatCtx || "(No recent messages in memory)"}

STRICT RULES:
1. Write in natural, warm, polite gender-neutral Bengali ("আপনি" — NEVER "ভাইয়া", "আপা", "চাচা", or "স্যার", and NEVER put their name or phone number after "আসসালামু আলাইকুম").
2. Start with a brief "আসসালামু আলাইকুম!" (since it's a new Friday).
3. Directly reference the Admin Note / chat context naturally (e.g., if note says clothing business / checking demo, gently ask how their business plan is going or if they got a chance to check the demo).
4. Keep it SUPER SHORT, CONCISE & HOOKING (2–4 short lines max, human WhatsApp style, NO essay, NO payment numbers).
5. End with 1 light engaging question (e.g. "কবে থেকে শুরু করার প্ল্যান করছেন? চাইলে ২–৩ দিনের মধ্যে আপনার ওয়েবসাইট রেডি করে দিতে পারি!"). NEVER mention domain unless it's in the Admin Note, and NEVER say "ডেমো তৈরি করে দেব".
6. Output ONLY the Bengali message text, nothing else.`;

      const models = [
        "google/gemini-2.5-flash-lite",
        "google/gemini-3.1-flash-lite",
        "google/gemini-3.5-flash-lite",
        "google/gemma-4-31b-it:free",
        "openrouter/free",
      ];

      let message = "";
      for (const model of models) {
        try {
          const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${openRouterKey}`,
              "Content-Type": "application/json",
              "HTTP-Referer": "https://www.jiapixel.com",
              "X-Title": "JIA Pixel Friday Follow-up",
            },
            body: JSON.stringify({
              model,
              messages: [{ role: "user", content: prompt }],
              max_tokens: 400,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            const txt = data?.choices?.[0]?.message?.content?.trim();
            const hasForeign = /[\u0900-\u0963\u0966-\u097F\u0400-\u04FF\u4E00-\u9FFF]/.test(txt || "");
            if (txt && !hasForeign) {
              message = txt;
              break;
            }
          }
        } catch {}
      }

      if (!message) {
        message =
          `আসসালামু আলাইকুম!\n` +
          `আপনার ই-কমার্স ওয়েবসাইটের ব্যাপারে খোঁজ নিতে মেসেজ দিলাম — কোনো অগ্রিম ছাড়াই ২–৩ দিনের মধ্যে আপনার ওয়েবসাইট রেডি করে দিতে পারি।\n` +
          `কবে থেকে শুরু করার প্ল্যান করছেন?`;
      }

      return NextResponse.json({ ok: true, message, weekNum }, { headers: corsHeaders });
    }

    if (action === "followup_sent") {
      const nextCount = Number(lead.aiAutomation?.followupCount || 0) + 1;
      update["aiAutomation.followupCount"] = nextCount;
      update["aiAutomation.lastFollowupSentAt"] = now;
      update["aiAutomation.humanPausedAt"] = null;
      update.lastContacted = now;
      update.contactedToday = true;
    } else if (action === "no_whatsapp") {
      const noWaNote = "এই মোবাইল নম্বরে WhatsApp অ্যাকাউন্ট নেই — সরাসরি কল করতে হবে।";
      update.status = "need contact";
      update["aiAutomation.outreachSentAt"] = now;
      update.quickNote = appendQuickNote(lead.quickNote, noWaNote);
      try {
        await sendTelegramNotification({
          title: "📞 WhatsApp নেই — সরাসরি কল দিতে হবে! (Need Contact)",
          name: lead.name || "Customer",
          phone: lead.phone || "",
          email: lead.email || "",
          price: lead.price || 3500,
          source: "No-WhatsApp Auto-Check",
          details: "অর্ডারের এই মোবাইল নম্বরে WhatsApp অ্যাকাউন্ট নেই। স্ট্যাটাস 'Need Contact' ও Admin Note আপডেট করা হয়েছে — অনুগ্রহ করে সরাসরি কল করুন।",
        });
      } catch {}
    } else if (action === "outreach_sent") {
      // Keep status as requested/lead so AI remains allowed to reply if customer answers within 30 min;
      // if no reply within 30 min, GET sweeper moves status -> "need contact".
      update["aiAutomation.outreachSentAt"] = now;
      update["aiAutomation.provisioningStatus"] = "awaiting_details";
      update.lastContacted = now;
      update.contactedToday = true;
    } else if (action === "toggle_ai") {
      const enabled = Boolean(body.enabled);
      update["aiAutomation.enabled"] = enabled;
      if (enabled) update["aiAutomation.humanPausedAt"] = null;
    } else if (action === "human_pause") {
      update["aiAutomation.humanPausedAt"] = now;
    } else if (action === "approve_provision") {
      update["aiAutomation.provisioningStatus"] = "queued";
      update.status = "processing";
      if (body.collectedDetails) {
        update["aiAutomation.collectedDetails"] = {
          ...(lead.aiAutomation?.collectedDetails || {}),
          ...body.collectedDetails,
          isComplete: true,
        };
      }
    } else if (action === "mark_building") {
      update["aiAutomation.provisioningStatus"] = "building";
      if (body.slug) update["aiAutomation.provisionedSlug"] = body.slug;
    } else if (action === "mark_deployed") {
      update["aiAutomation.provisioningStatus"] = "deployed";
      if (body.slug) update["aiAutomation.provisionedSlug"] = body.slug;
      if (body.url) update["aiAutomation.provisionedUrl"] = body.url;
      update.status = "ready to deliver";
      try {
        await sendTelegramNotification({
          title: "✅ ওয়েবসাইট লাইভ হয়ে গেছে! (Auto-Provisioner)",
          name: lead.aiAutomation?.collectedDetails?.shopName || lead.name,
          phone: lead.phone,
          email: lead.aiAutomation?.collectedDetails?.email || lead.email,
          price: lead.price || 3500,
          source: "Auto-Provisioner",
          details: `Live URL: ${body.url} — Queued for automatic WhatsApp delivery!`,
        });
      } catch {}
    } else if (action === "delivery_sent") {
      update["aiAutomation.provisioningStatus"] = "delivered";
      update["aiAutomation.deliverySentAt"] = now;
      update.status = "ready to deliver";
      update.lastContacted = now;
      update.contactedToday = true;
    } else if (action === "mark_failed") {
      update["aiAutomation.provisioningStatus"] = "failed";
      update["aiAutomation.lastError"] = String(body.error || "Unknown provisioning error").slice(0, 400);
      try {
        await sendTelegramNotification({
          title: "❌ অটো-প্রভিশনিং ফেইল হয়েছে!",
          name: lead.name,
          phone: lead.phone,
          email: lead.email,
          price: lead.price || 3500,
          source: "Auto-Provisioner",
          details: update["aiAutomation.lastError"],
        });
      } catch {}
    } else {
      return NextResponse.json({ ok: false, message: "Invalid action" }, { status: 400, headers: corsHeaders });
    }

    const updated = await LandingRequest.findByIdAndUpdate(
      lead._id,
      { $set: update },
      { new: true }
    ).lean();

    return NextResponse.json({ ok: true, lead: updated }, { headers: corsHeaders });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, message: err?.message || "Automation update failed" },
      { status: 500, headers: corsHeaders }
    );
  }
}
