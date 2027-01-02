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
      .select("_id name phone email price")
      .limit(10)
      .lean();

    if (timedOutLeads.length > 0) {
      await LandingRequest.updateMany(
        { _id: { $in: timedOutLeads.map((l) => l._id) } },
        { $set: { status: "need contact" } }
      );
      for (const l of timedOutLeads) {
        try {
          await sendTelegramNotification({
            name: `📞 কল করা প্রয়োজন (৩০ মিনিটে রিপ্লাই নেই): ${l.name || "Customer"}`,
            phone: l.phone || "",
            email: l.email || "",
            price: l.price || 3500,
            source: "30-Min No-Reply Auto-Sweep",
            details: "WhatsApp-এ মেসেজ পাঠানোর ৩০ মিনিট পার হলেও কাস্টমার রিপ্লাই দেয়নি। স্ট্যাটাস 'Need Contact' করা হয়েছে — অনুগ্রহ করে কল করুন।",
          });
        } catch {}
      }
    }

    const [activeLeads, pendingOutreach, pendingDelivery, globalSettings] = await Promise.all([
      LandingRequest.find({
        createdAt: { $gte: since60d },
        status: { $in: ["requested", "lead", "real", "ready to deliver"] },
        "aiAutomation.enabled": { $ne: false },
      })
        .select("_id name phone status aiAutomation.enabled aiAutomation.humanPausedAt aiAutomation.provisioningStatus")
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

    if (action === "outreach_sent") {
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
          name: `✅ Site Deployed: ${lead.aiAutomation?.collectedDetails?.shopName || lead.name}`,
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
          name: `❌ Auto-Provision Failed: ${lead.name}`,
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
