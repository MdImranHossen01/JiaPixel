import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import pino from "pino";
import QRCode from "qrcode";
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  downloadMediaMessage,
} from "@whiskeysockets/baileys";
import { useMongoDBAuthState } from "./mongoAuthState.js";

const PORT = Number(process.env.PORT || 4000);
const API_BASE = (process.env.JIAPIXEL_API_URL || "https://www.jiapixel.com").replace(/\/$/, "");
const SYNC_SECRET = (process.env.WHATSAPP_SYNC_SECRET || "").trim();
const MONGODB_URI = (process.env.MONGODB_URI || "").trim();
const SESSION_KEY = (process.env.WA_SESSION_KEY || "jiapixel-main").trim();
const IMGBB_KEY = (process.env.IMGBB_API_KEY || "199bfc8b0719ea47c92b2c007da3b588").trim();
const POLL_MS = Math.max(10000, Number(process.env.POLL_INTERVAL_MS || 15000));
const latestLogoUrlByTail = new Map();

async function uploadBufferToImgbb(buffer) {
  if (!IMGBB_KEY || !buffer?.length) return "";
  try {
    const form = new URLSearchParams();
    form.append("image", buffer.toString("base64"));
    const res = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(IMGBB_KEY)}`, {
      method: "POST",
      body: form,
    });
    const json = await res.json();
    return json?.data?.url || "";
  } catch {
    return "";
  }
}

if (!MONGODB_URI) {
  console.error("❌ MONGODB_URI is required in .env");
  process.exit(1);
}
if (!SYNC_SECRET) {
  console.error("❌ WHATSAPP_SYNC_SECRET is required in .env (must match JiaPixel Vercel env)");
  process.exit(1);
}

let sock = null;
let connectionStatus = "starting"; // starting | qr | connected | disconnected
let latestQrDataUrl = "";
let connectedUser = null;
let activeLeadTails = new Set();
let lastPollStatus = null;
let lastPollError = "";
let lastPollAt = null;
let lastSendEvent = "";
let lastSendError = "";
let lastIncomingEvent = "";
const sentBotMessageIds = new Set(); // Track IDs sent by this bot so we distinguish bot vs manual phone replies
const chatHistoryMap = new Map(); // phoneTail -> Array<{ sender: 'me' | 'customer', text: string }>
const processingLeads = new Set();
const debounceTimers = new Map(); // phoneTail -> timeoutId (batches rapid consecutive customer messages into 1 reply!)
let authHelper = null;

function phoneTail(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function toBdJid(rawPhone) {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (digits.length < 10) return "";
  const full = digits.startsWith("880")
    ? digits
    : digits.startsWith("0")
    ? `88${digits}`
    : `880${digits}`;
  return `${full}@s.whatsapp.net`;
}

function recordMessage(tail, sender, text, skipDbSave = false) {
  if (!tail || !text) return;
  const cleanText = String(text).trim().slice(0, 500);
  if (!cleanText) return;
  const normalizedSender = sender === "me" ? "me" : "customer";
  const list = chatHistoryMap.get(tail) || [];
  const last = list[list.length - 1];
  if (!last || last.sender !== normalizedSender || last.text !== cleanText) {
    list.push({ sender: normalizedSender, text: cleanText });
    if (list.length > 15) list.shift();
    chatHistoryMap.set(tail, list);
  }

  // Persist strictly the last 15 messages in MongoDB (older messages are auto-deleted via $slice: -15)
  const db = mongoose.connection?.db;
  if (!skipDbSave && db && tail.length >= 8) {
    const flexRegex = `${tail.split("").join("\\D*")}$`;
    db.collection("landingrequests")
      .findOneAndUpdate(
        { phone: { $regex: flexRegex } },
        {
          $push: {
            "aiAutomation.recentMessages": {
              $each: [{ sender: normalizedSender, text: cleanText, timestamp: new Date() }],
              $slice: -15,
            },
          },
        },
        { sort: { updatedAt: -1 } }
      )
      .catch(() => {});
  }
}

async function callJiapixelApi(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json",
      "User-Agent": "JIA-Pixel-WhatsApp-Bot/1.0",
      "x-sync-secret": SYNC_SECRET,
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function sendTextViaBot(jid, text, tail, skipDbSave = false) {
  if (!sock || connectionStatus !== "connected") {
    throw new Error("WhatsApp not connected");
  }
  try {
    await sock.sendPresenceUpdate("composing", jid);
    await new Promise((r) => setTimeout(r, 1200));
  } catch {}

  const sent = await sock.sendMessage(jid, { text });
  if (sent?.key?.id) {
    sentBotMessageIds.add(sent.key.id);
    setTimeout(() => sentBotMessageIds.delete(sent.key.id), 120000);
  }
  try {
    await sock.sendPresenceUpdate("paused", jid);
  } catch {}
  recordMessage(tail, "me", text, skipDbSave);
  return sent;
}

function extractIncomingText(msg) {
  const m = msg?.message;
  if (!m) return "";
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.buttonsResponseMessage?.selectedDisplayText ||
    m.listResponseMessage?.title ||
    ""
  ).trim();
}

async function pollAutomationQueue() {
  if (!sock || connectionStatus !== "connected") return;
  try {
    const res = await callJiapixelApi("/api/whatsapp-sync/automation-queue", { method: "GET" });
    lastPollStatus = res.status;
    lastPollAt = new Date().toISOString();
    if (!res.ok || !res.data?.ok) {
      lastPollError = res.data?.message || `HTTP ${res.status}`;
      console.warn("⚠️ Queue poll non-OK:", res.status, lastPollError);
      return;
    }
    lastPollError = "";

    // Refresh Strict Lead-Only whitelist (requested, lead, real, ready to deliver)
    const phones = Array.isArray(res.data.activeLeadPhones) ? res.data.activeLeadPhones : [];
    activeLeadTails = new Set(phones.map((p) => phoneTail(p)).filter((t) => t.length >= 8));

    const pendingDelivery = Array.isArray(res.data.pendingDelivery) ? res.data.pendingDelivery : [];
    const pendingOutreach = Array.isArray(res.data.pendingOutreach) ? res.data.pendingOutreach : [];
    const pendingFollowups = Array.isArray(res.data.pendingFollowups) ? res.data.pendingFollowups : [];

    // 1. Process Site Deliveries first
    for (const delivery of pendingDelivery) {
      if (processingLeads.has(delivery._id)) continue;
      const jid = toBdJid(delivery.phone);
      const tail = phoneTail(delivery.phone);
      if (!jid) continue;

      processingLeads.add(delivery._id);
      try {
        const siteUrl = delivery.aiAutomation?.provisionedUrl || "";
        const shopName = delivery.aiAutomation?.collectedDetails?.shopName || delivery.projectTitle || "আপনার ওয়েবসাইট";
        const adminEmail = delivery.aiAutomation?.collectedDetails?.email || delivery.email || "";
        const msg =
          `আসসালামু আলাইকুম!\n\n` +
          `🎉 *${shopName}* ওয়েবসাইট রেডি হয়ে গেছে!\n\n` +
          `🌐 লাইভ লিংক: ${siteUrl}\n` +
          `🔑 অ্যাডমিন লগইন ইমেইল: ${adminEmail}\n` +
          `(এখন লগইন করতে পাসওয়ার্ড লাগবে না — লগইন করে সেটিংস থেকে পাসওয়ার্ড সেট করে নেবেন।)\n\n` +
          `🎥 ওয়েবসাইট পরিচালনার ভিডিও টিউটোরিয়াল:\nhttps://www.youtube.com/playlist?list=PLY4tuu-5ESSw\n\n` +
          `কোনো প্রশ্ন বা পরিবর্তন লাগলে জানাবেন!`;

        await sendTextViaBot(jid, msg, tail);
        await callJiapixelApi("/api/whatsapp-sync/automation-queue", {
          method: "POST",
          body: JSON.stringify({ action: "delivery_sent", leadId: delivery._id }),
        });
        console.log(`✅ [DELIVERY SENT] ${delivery.name} (${delivery.phone})`);
      } catch (err) {
        console.error(`❌ [DELIVERY FAIL] ${delivery.phone}:`, err?.message || err);
      } finally {
        processingLeads.delete(delivery._id);
      }
    }

    // 2. Process New Order Outreach
    for (const outreach of pendingOutreach) {
      if (processingLeads.has(outreach._id)) continue;
      const jid = toBdJid(outreach.phone);
      const tail = phoneTail(outreach.phone);
      if (!jid) continue;

      processingLeads.add(outreach._id);
      try {
        // Check if this phone number actually has a WhatsApp account before sending
        let hasWhatsApp = true;
        try {
          const cleanDigits = jid.split("@")[0];
          const waCheck = await sock.onWhatsApp(cleanDigits);
          if (Array.isArray(waCheck)) {
            if (waCheck.length === 0 || waCheck[0]?.exists === false) {
              hasWhatsApp = false;
            }
          }
        } catch (checkErr) {
          console.warn(`⚠️ [WA CHECK WARN] ${outreach.phone}:`, checkErr?.message || checkErr);
        }

        if (!hasWhatsApp) {
          const upd = await callJiapixelApi("/api/whatsapp-sync/automation-queue", {
            method: "POST",
            body: JSON.stringify({ action: "no_whatsapp", leadId: outreach._id }),
          });
          lastSendEvent = `NO_WHATSAPP:${outreach.phone} (api:${upd.status})`;
          lastSendError = "";
          console.log(`📵 [NO WHATSAPP] ${outreach.name} (${outreach.phone}) — marked Need Contact + Admin Note`);
          continue;
        }

        const msg =
          `আসসালামু আলাইকুম! JIA Pixel-এ আপনার ই-কমার্স ওয়েবসাইট অর্ডারের জন্য ধন্যবাদ।\n\n` +
          `আপনার ওয়েবসাইট রেডি করার জন্য শুধু নিচের ৩টি তথ্য দিন:\n` +
          `১. শপের নাম (ও লোগো, থাকলে)\n` +
          `২. কী নিয়ে ব্যবসা করবেন (ক্যাটাগরি)\n` +
          `৩. অ্যাডমিন জিমেইল\n\n` +
          `যেকোনো প্রশ্ন থাকলে নির্দ্বিধায় জিজ্ঞেস করুন!`;

        await sendTextViaBot(jid, msg, tail);
        const upd = await callJiapixelApi("/api/whatsapp-sync/automation-queue", {
          method: "POST",
          body: JSON.stringify({ action: "outreach_sent", leadId: outreach._id }),
        });
        activeLeadTails.add(tail);
        lastSendEvent = `OUTREACH_SENT:${outreach.phone} (api:${upd.status})`;
        lastSendError = "";
        console.log(`🚀 [OUTREACH SENT] ${outreach.name} (${outreach.phone})`);
      } catch (err) {
        lastSendError = `OUTREACH_FAIL:${outreach.phone}:${err?.message || String(err)}`;
        console.error(`❌ [OUTREACH FAIL] ${outreach.phone}:`, err?.message || err);
      } finally {
        processingLeads.delete(outreach._id);
      }
    }

    // 3. Process Friday Follow-ups for "interested" leads (paced safely 18s apart to protect WhatsApp account)
    for (const followup of pendingFollowups) {
      if (processingLeads.has(followup._id)) continue;
      const jid = toBdJid(followup.phone);
      const tail = phoneTail(followup.phone);
      if (!jid) continue;

      processingLeads.add(followup._id);
      try {
        const genRes = await callJiapixelApi("/api/whatsapp-sync/automation-queue", {
          method: "POST",
          body: JSON.stringify({
            action: "generate_followup",
            leadId: followup._id,
            messages: chatHistoryMap.get(tail) || [],
          }),
        });
        const msg = genRes?.data?.message;
        if (!genRes?.ok || !msg) {
          throw new Error(genRes?.data?.message || "Failed to generate follow-up");
        }

        await sendTextViaBot(jid, msg, tail);
        const upd = await callJiapixelApi("/api/whatsapp-sync/automation-queue", {
          method: "POST",
          body: JSON.stringify({ action: "followup_sent", leadId: followup._id }),
        });
        activeLeadTails.add(tail);
        lastSendEvent = `FOLLOWUP_W${genRes.data.weekNum || 1}:${followup.phone} (api:${upd.status})`;
        lastSendError = "";
        console.log(`📅 [FRIDAY FOLLOW-UP W${genRes.data.weekNum || 1} SENT] ${followup.name} (${followup.phone})`);
      } catch (err) {
        lastSendError = `FOLLOWUP_FAIL:${followup.phone}:${err?.message || String(err)}`;
        console.error(`❌ [FRIDAY FOLLOW-UP FAIL] ${followup.phone}:`, err?.message || err);
      } finally {
        processingLeads.delete(followup._id);
      }
    }
  } catch (err) {
    console.error("Queue poll error:", err?.message || err);
  }
}

async function handleIncomingMessage(msg) {
  try {
    if (!msg?.message || !msg?.key?.remoteJid) return;
    const jid = msg.key.remoteJid;

    // Ignore groups, newsletters, status broadcasts
    if (jid.endsWith("@g.us") || jid === "status@broadcast" || jid.endsWith("@newsletter")) return;

    // Baileys v7 LID support: resolve @lid -> actual phone number via remoteJidAlt or lidMapping
    let phoneJid = jid;
    if (jid.endsWith("@lid")) {
      phoneJid =
        msg.key.remoteJidAlt ||
        (await sock?.signalRepository?.lidMapping?.getPNForLID?.(jid).catch(() => null)) ||
        jid;
    }

    const rawPhone = String(phoneJid).split("@")[0].split(":")[0];
    const tail = phoneTail(rawPhone);
    if (tail.length < 8) return;

    let text = extractIncomingText(msg);
    const hasImage = Boolean(msg.message?.imageMessage);
    if (!text && !hasImage) return;

    // If customer sent a logo image (on an active lead), download & upload it so Auto-Provisioner converts it to 1:1 WebP!
    if (hasImage && !msg.key.fromMe && activeLeadTails.has(tail)) {
      try {
        const imgBuf = await downloadMediaMessage(msg, "buffer", {});
        const uploadedUrl = await uploadBufferToImgbb(imgBuf);
        if (uploadedUrl) {
          latestLogoUrlByTail.set(tail, uploadedUrl);
          console.log(`🖼️ [LOGO CAPTURED] ${rawPhone} -> ${uploadedUrl}`);
        }
      } catch (imgErr) {
        console.warn("⚠️ Logo download failed:", imgErr?.message || imgErr);
      }
      if (!text) text = "[Customer sent logo image]";
    }
    if (!text) return;

    lastIncomingEvent = `${msg.key.fromMe ? "ME" : "IN"}:${rawPhone}(${jid.endsWith("@lid") ? "lid" : "pn"}):${text.slice(0, 30)}|match=${activeLeadTails.has(tail)}`;

    // Outgoing message (fromMe === true):
    if (msg.key.fromMe) {
      // If sent by this bot, ignore
      if (sentBotMessageIds.has(msg.key.id)) return;
      // Otherwise, Admin manually replied from phone/desktop -> auto-pause AI for this lead!
      recordMessage(tail, "me", text);
      if (activeLeadTails.has(tail)) {
        console.log(`⏸️ [HUMAN TAKEOVER] Manual reply detected for ${tail} — pausing AI`);
        await callJiapixelApi("/api/whatsapp-sync/automation-queue", {
          method: "POST",
          body: JSON.stringify({ action: "human_pause", phone: rawPhone }),
        }).catch(() => {});
        activeLeadTails.delete(tail);
      }
      return;
    }

    // Always record incoming text in rolling memory (even if lead is currently paused) so context is preserved if AI is resumed
    recordMessage(tail, "customer", text);

    // STRICT LEAD-ONLY GUARD: Ignore friends, family, and any non-whitelisted numbers!
    if (!activeLeadTails.has(tail)) {
      return;
    }

    console.log(`💬 [LEAD MESSAGE] ${rawPhone}: ${text.slice(0, 80)}`);

    // 5-second debounce: if customer sends "Hi" then "Price?" back-to-back, combine into ONE single AI reply!
    if (debounceTimers.has(tail)) {
      clearTimeout(debounceTimers.get(tail));
    }
    const latestMsgId = msg.key.id || Date.now();
    const timer = setTimeout(async () => {
      debounceTimers.delete(tail);
      if (processingLeads.has(`ai:${tail}`)) return;
      processingLeads.add(`ai:${tail}`);
      try {
        const messages = chatHistoryMap.get(tail) || [{ sender: "customer", text }];
        const msgHash = `${tail}:${latestMsgId}`;
        const detectedLogoUrl = latestLogoUrlByTail.get(tail) || "";
        const res = await callJiapixelApi("/api/whatsapp-sync/ai-agent", {
          method: "POST",
          body: JSON.stringify({
            phone: rawPhone,
            messages,
            lastMessageHash: msgHash,
            ...(detectedLogoUrl ? { detectedLogoUrl } : {}),
          }),
        });

        if (res.ok && !res.data?.skipped && res.data?.reply) {
          await sendTextViaBot(jid, res.data.reply, tail, true);
          lastSendEvent = `AI_REPLIED:${rawPhone} (${res.data.model || "ai"})`;
          lastSendError = "";
          console.log(`🤖 [AI REPLIED] ${rawPhone} (model: ${res.data.model || "unknown"}, status: ${res.data.leadStatus})`);
          if (res.data.needsHumanAttention) {
            activeLeadTails.delete(tail);
          }
        } else if (res.data?.skipped) {
          lastSendEvent = `AI_SKIPPED:${rawPhone}:${res.data.reason}`;
          console.log(`⏭️ [AI SKIPPED] ${rawPhone}: ${res.data.reason}`);
        } else {
          lastSendError = `AI_ERR:${rawPhone}:${res.data?.message || res.status}`;
          console.warn(`⚠️ [AI ERROR] ${rawPhone}:`, res.data?.message || res.status);
        }
      } catch (err) {
        lastSendError = `AI_ERR:${rawPhone}:${err?.message || String(err)}`;
        console.error("Debounced AI reply error:", err?.message || err);
      } finally {
        processingLeads.delete(`ai:${tail}`);
      }
    }, 5000);
    debounceTimers.set(tail, timer);
  } catch (err) {
    console.error("Message handler error:", err?.message || err);
  }
}

async function startWhatsApp() {
  const { version } = await fetchLatestBaileysVersion();
  const db = mongoose.connection.db;
  const authCol = db.collection("whatsapp_bot_auth");
  authHelper = await useMongoDBAuthState(authCol, SESSION_KEY);

  const logger = pino({ level: "silent" });
  sock = makeWASocket({
    version,
    logger,
    auth: {
      creds: authHelper.state.creds,
      keys: makeCacheableSignalKeyStore(authHelper.state.keys, logger),
    },
    printQRInTerminal: false,
    browser: ["JIA Pixel 24/7 Bot", "Chrome", "124.0.0"],
    markOnlineOnConnect: false,
    syncFullHistory: false,
  });

  sock.ev.on("creds.update", authHelper.saveCreds);

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      connectionStatus = "qr";
      latestQrDataUrl = await QRCode.toDataURL(qr);
      console.log(`📱 Scan QR code at http://localhost:${PORT}/qr?secret=YOUR_SECRET`);
    }

    if (connection === "open") {
      connectionStatus = "connected";
      latestQrDataUrl = "";
      connectedUser = sock.user || null;
      console.log(`✅ WhatsApp 24/7 Bot CONNECTED as ${connectedUser?.id || "WhatsApp"}!`);
      pollAutomationQueue();
    }

    if (connection === "close") {
      connectionStatus = "disconnected";
      const code = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = code !== DisconnectReason.loggedOut;
      console.log(`⚠️ WhatsApp disconnected (code: ${code}). Reconnect: ${shouldReconnect}`);
      if (code === DisconnectReason.loggedOut && authHelper) {
        await authHelper.clearSession();
      }
      setTimeout(() => startWhatsApp().catch(console.error), 5000);
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const m of messages) {
      await handleIncomingMessage(m);
    }
  });
}

// Express Status & QR Dashboard
const app = express();

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    status: connectionStatus,
    connectedUser: connectedUser?.id || null,
    activeLeadCount: activeLeadTails.size,
    lastPollStatus,
    lastPollError,
    lastPollAt,
    lastSendEvent,
    lastSendError,
    lastIncomingEvent,
  });
});

app.get("/", (req, res) => {
  const secret = String(req.query.secret || "").trim();
  if (secret !== SYNC_SECRET) {
    return res
      .status(401)
      .send("<h2>JIA Pixel 24/7 WhatsApp Bot</h2><p>Append <code>?secret=YOUR_WHATSAPP_SYNC_SECRET</code> to view QR &amp; status.</p>");
  }

  const badgeColor =
    connectionStatus === "connected" ? "#16a34a" : connectionStatus === "qr" ? "#d97706" : "#64748b";

  res.send(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta http-equiv="refresh" content="12" />
  <title>JIA Pixel 24/7 WhatsApp Bot</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 16px; padding: 28px; max-width: 420px; width: 92%; text-align: center; }
    .badge { display: inline-block; padding: 5px 12px; border-radius: 999px; font-weight: 700; font-size: 13px; background: ${badgeColor}; color: #fff; }
    img { background: #fff; padding: 12px; border-radius: 12px; margin-top: 16px; width: 260px; height: 260px; }
    .meta { margin-top: 14px; font-size: 13px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="card">
    <h2 style="margin-top:0;color:#25d366;">🤖 JIA Pixel 24/7 WhatsApp Bot</h2>
    <div class="badge">${connectionStatus.toUpperCase()}</div>
    ${
      connectionStatus === "connected"
        ? `<p style="margin-top:16px;color:#4ade80;font-weight:600;">✅ Connected as ${connectedUser?.id || "WhatsApp Business"}</p>
           <p class="meta">Active Whitelisted Leads: <strong>${activeLeadTails.size}</strong><br/>Polling ${API_BASE} every ${POLL_MS / 1000}s</p>`
        : latestQrDataUrl
        ? `<p class="meta">Open WhatsApp Business → Linked Devices → Link a Device and scan:</p><img src="${latestQrDataUrl}" alt="WhatsApp QR" />`
        : `<p class="meta">Initializing WhatsApp connection... refreshing automatically.</p>`
    }
  </div>
</body>
</html>`);
});

async function bootstrap() {
  console.log("🔌 Connecting to MongoDB for persistent WhatsApp session...");
  await mongoose.connect(MONGODB_URI);
  console.log("✅ MongoDB connected");

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🌐 Bot status/QR dashboard listening on 0.0.0.0:${PORT}`);
  });

  await startWhatsApp();
  setInterval(pollAutomationQueue, POLL_MS);
}

bootstrap().catch((err) => {
  console.error("Fatal startup error:", err);
  process.exit(1);
});
