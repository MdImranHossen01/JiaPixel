const DEFAULT_CONFIG = {
  apiBaseUrl: "https://www.jiapixel.com",
  syncSecret: "",
  geminiApiKey: "",
  openRouterApiKey: "",
  autoSyncEnabled: true,
  aiAutoReplyEnabled: false,
  autoSendMessages: false,
  autoQueueEnabled: true,
  pollIntervalSec: 60,
  labelToStatus: {
    "processing": "processing",
    "fake": "fake",
    "need followup": "need followup",
    "interested": "interested",
    "client": "client",
    "lead": "lead",
    "due": "due",
    "not matching": "canceled",
    "real": "real",
    "confirm": "confirm",
    "contacted": "contacted",
    "ordered": "ordered",
    "ready to deliver": "ready to deliver",
    "delivered": "delivered",
    "paid": "paid",
    "canceled": "canceled"
  },
  quickRepliesVersion: 10,
  quickReplies: [
    {
      label: "Greeting (Hi Reply)",
      text: "আসসালামু আলাইকুম! আপনার বিজনেসের জন্য কি ই-কমার্স ওয়েবসাইট নিতে চাচ্ছেন? জানালে আমি আমাদের লাইভ ডেমো ও বিস্তারিত পাঠিয়ে দিচ্ছি।"
    },
    {
      label: "Package ৳3,500",
      text: "🛒 *৳৩,৫০০ অল-ইন-ওয়ান ই-কমার্স প্যাকেজ (১১০টি ফিচার):*\n• ৳০ অগ্রিম — আগে কাজ দেখে পছন্দ হলে পরে পেমেন্ট\n• ১ বছর `.shop` ডোমেইন ও প্রথম ৬ মাস Unlimited Cloud হোস্টিং ফ্রি\n• কুরিয়ার হাব (Steadfast/Pathao/RedX), POS রিসিট, Facebook/TikTok CAPI ও একাউন্টিং\n\n📄 সম্পূর্ণ বিস্তারিত দেখুন:\nhttps://www.jiapixel.com/3500"
    },
    {
      label: "Package ৳15,000",
      text: "🚀 *৳১৫,০০০ মাল্টি-টেন্যান্ট ড্রপশিপিং প্যাকেজ (১৫০টি ফিচার):*\n• ৳০ অগ্রিম — আগে কাজ দেখে পছন্দ হলে পরে পেমেন্ট\n• আনলিমিটেড রিসেলার (সাবডোমেইন/কাস্টম ডোমেইন), অটো কমিশন ও ওয়ালেট\n• ১ম ১ বছর `.com` ডোমেইন ও Unlimited Cloud হোস্টিং ফ্রি\n\n📄 সম্পূর্ণ বিস্তারিত দেখুন:\nhttps://www.jiapixel.com/15000"
    },
    {
      label: "Package ৳30,000",
      text: "👑 *৳৩০,০০০ Extended মাল্টি-টেন্যান্ট + Omnichannel Inbox প্যাকেজ (১৭০টি ফিচার):*\n• ৬-চ্যানেল ইউনিফায়েড ইনবক্স (Website, Messenger, FB Comments, IG, WhatsApp, SMS)\n• WhatsApp Order Manager এক্সটেনশন + Telegram/Email অটোমেশন + ড্যাশবোর্ডে GA4/GSC\n• ১ম ১ বছর `.com` ডোমেইন ও Unlimited Cloud হোস্টিং ফ্রি\n\n📄 সম্পূর্ণ বিস্তারিত দেখুন:\nhttps://www.jiapixel.com/30000"
    },
    {
      label: "Demo Link",
      text: "আসসালামু আলাইকুম! আমাদের ই-কমার্স ওয়েবসাইটের লাইভ ডেমোগুলো দেখুন:\n\n🌐 https://janopriyo.com/\n🌐 https://www.hutbuzzmart.com/\n🌐 https://gentsity.shop/\n🌐 https://swapnobaz.com/\n🌐 https://elyjen.shop/\n🌐 https://dhakafairprice.com/\n🌐 https://www.trishnaelectronics.com/\n\nযেকোনো প্রশ্ন থাকলে জানাবেন।"
    },
    {
      label: "Features List",
      text: "📦 *প্যাকেজে যা যা সম্পূর্ণ ফ্রি অন্তর্ভুক্ত থাকছে:*\n\n✅ *১. হাই-স্পিড Cloud Hosting ও SSL (প্রথম ৬ মাস ফ্রি)*\nপিক সিজনেও সুপার-ফাস্ট স্পিড বজায় রাখতে প্রথম ৬ মাস প্রিমিয়াম ক্লাউড হোস্টিং ও SSL সার্টিফিকেট সম্পূর্ণ ফ্রি।\n\n✅ *২. ফ্রি DNS সেটআপ*\nআপনি চাইলে নিজের পছন্দমতো ডোমেইন (.com, .shop, .com.bd ইত্যাদি) নিজে কিনতে পারবেন। অথবা আমাদের কাছ থেকেও সম্পূর্ণ মার্কেট প্রাইসে ডোমেইন কিনতে পারবেন। ডোমেইন কানেকশন ও DNS সেটআপ আমরা সম্পূর্ণ ফ্রিতে করে দেব।\n\n✅ *৩. AI Chatbot Integration*\n২৪/৭ গ্রাহকসেবার জন্য স্মার্ট AI Virtual Sales Assistant।\n\n✅ *৪. Unlimited Product Upload*\nযত খুশি প্রোডাক্ট, ক্যাটাগরি ও ভ্যারিয়েন্ট আপলোড করার সুবিধা।\n\n✅ *৫. Unlimited Order Management*\nকোনো মাসিক অর্ডার লিমিট বা অতিরিক্ত ট্রানজ্যাকশন ফি ছাড়াই আনলিমিটেড অর্ডার প্রসেসিং।\n\n✅ *৬. Push Notification + PWA App*\nমোবাইল ও ডেস্কটপে নতুন অর্ডারের ইনস্ট্যান্ট রিয়েল-টাইম পুশ নোটিফিকেশন।\n\n✅ *৭. POS Counter Billing & Printing*\nPOS কাউন্টার বিলিং, ৮০মিমি থার্মাল রিসিট ও বারকোড স্টিকার প্রিন্টিং সুবিধা।\n\n✅ *৮. Advanced Server-Side Tracking*\nFacebook CAPI, TikTok CAPI এবং Meta Pixel ইন্টিগ্রেশন ও ট্র্যাকিং কনফিগারেশন।\n\n✅ *৯. Courier & Payment Gateway Integration*\nPathao, RedX, Steadfast এবং bKash, Nagad ও SSLCommerz ইন্টিগ্রেশন।\n\n✅ *১০. Double-Entry Accounting & Business Reports*\nলাভ-ক্ষতি, সেলস, পারচেজ ও এক্সপেন্সসহ মোট ৮ ধরনের বিজনেস রিপোর্ট।\n\n✅ *১১. Step-by-Step Video Tutorial*\nসম্পূর্ণ প্ল্যাটফর্ম পরিচালনার জন্য বিস্তারিত ভিডিও টিউটোরিয়াল সিরিজ।\n\n✅ *১২. Lifetime Technical Support*\nJiaPixel Cloud Infrastructure-এ লাইফটাইম ফ্রি মেইনটেন্যান্স ও বাগ-ফিক্সিং সাপোর্ট।\n\n🎯 *একটি সম্পূর্ণ ই-কমার্স বিজনেস পরিচালনার জন্য প্রয়োজনীয় সবকিছু এক প্যাকেজেই!*"
    },
    {
      label: "Price",
      text: "আমাদের ফুল রেডি ই-কমার্স ওয়েবসাইট প্যাকেজ মাত্র ৳৩,৫০০ টাকা (অ্যাডমিন প্যানেল, কুরিয়ার ইন্টিগ্রেশন, ফেসবুক পিক্সেল/CAPI, ল্যান্ডিং পেজ সবসহ)।"
    },
    {
      label: "Payment",
      text: "অর্ডার কনফার্ম / পেমেন্ট করতে নিচের মাধ্যমে টাকা পাঠিয়ে স্ক্রিনশট বা লাস্ট ৪ ডিজিট জানাবেন:\n\nbKash (Personal): 01919011101\n\nBank: Islami Bank Bangladesh PLC\nTitle: MD IMRAN HOSSEN\nAccount: 20503050203083010\nBranch: Matlab, Chandpur\nRouting No: 125131188"
    },
    {
      label: "Info Needed",
      text: "ওয়েবসাইট রেডি করার জন্য নিচের তথ্যগুলো দিন:\n১. শপের নাম ও লোগো\n২. শপের ঠিকানা (Address)\n৩. জিমেইল ও মোবাইল নম্বর\n৪. ফেসবুক পেজ লিংক (যদি থাকে)"
    },
    {
      label: "Site Ready",
      text: "আপনার ওয়েবসাইট রেডি হয়ে গেছে। আপনার ইমেইল দিয়ে লগইন করে চেক করুন — এখন লগইন করতে পাসওয়ার্ড লাগবে না। লগইন করার পর সেটিংস থেকে আপনার নিজের পাসওয়ার্ড সেট করে নেবেন।"
    },
    {
      label: "Browser Extension",
      text: "আপনার ওয়েবসাইটের ব্রাউজার এক্সটেনশন নিচের লিংক থেকে ডাউনলোড করে ভিডিও দেখে ব্যবহার করুন:\n\n🔗 https://drive.google.com/file/d/19NCeANpTL5vI-yCjmAOIhSpwtt_hKqYE/view"
    },
    {
      label: "Multi-Tenant Extension",
      text: "আপনার মাল্টি-টেন্যান্ট ওয়েবসাইটের ব্রাউজার এক্সটেনশন নিচের লিংক থেকে ডাউনলোড করে ভিডিও দেখে ব্যবহার করুন:\n\n🔗 https://drive.google.com/file/d/1XRN6a9QtOjtqi0NqghCcUqRiRLzC4e5c/view?usp=drive_link"
    },
    {
      label: "Google Meet",
      text: "এই গুগল মিট লিংকে জয়েন করুন:\n\n🔗 https://meet.google.com/juu-sgxp-ajy"
    },
    {
      label: "Video Guidelines",
      text: "ওয়েবসাইট পরিচালনার গাইডলাইন বুঝতে নিচের ভিডিওগুলো দেখুন:\n\n🎥 https://www.youtube.com/playlist?list=PLY4tuu-5ESSw\n\nআরও কয়েকটি ভিডিও তৈরি করে খুব শীঘ্রই এই প্লেলিস্টে যুক্ত করে দেব।"
    },
    {
      label: "Multi-Tenant Tutorials",
      text: "মাল্টি-টেন্যান্ট ওয়েবসাইট পরিচালনার গাইডলাইন বুঝতে নিচের ভিডিও টিউটোরিয়ালগুলো দেখুন:\n\n🎥 ১. https://youtu.be/rYllyKc-Hao\n🎥 ২. https://youtu.be/gycHq72Cl80\n🎥 ৩. https://youtu.be/iaUWaFUd3Dk"
    },
    {
      label: "Domain & DNS",
      text: "আপনার ডোমেইন কেনা থাকলে অথবা নিজে কিনে নিলে আপনার ডোমেইনের Custom DNS / Nameserver-এ নিচের ২টি অ্যাড করে দিন:\n\n🔹 alina.ns.cloudflare.com\n🔹 brodie.ns.cloudflare.com\n\nঅথবা নিজে কিনতে না পারলে আমাদের সহযোগিতা নিতে পারেন। সেক্ষেত্রে ডোমেইন চার্জ মার্কেট প্রাইসে:\n• .shop ডোমেইন — ২০০ টাকা (১ বছর)\n• .com ডোমেইন — ১,৫০০ টাকা (১ বছর)\n\nআমরা মার্কেট প্রাইসে ডোমেইন কিনে ওয়েবসাইট লাইভ করে আপনার অ্যাকাউন্টে ট্রান্সফার করে দেব।"
    }
  ]
};

async function getConfig() {
  const stored = await chrome.storage.local.get(["config"]);
  const storedVersion = stored.config?.quickRepliesVersion || 1;
  const shouldMigrateQuickReplies = storedVersion < DEFAULT_CONFIG.quickRepliesVersion;

  let resolvedQuickReplies =
    Array.isArray(stored.config?.quickReplies) && stored.config.quickReplies.length > 0
      ? stored.config.quickReplies
      : DEFAULT_CONFIG.quickReplies;

  if (shouldMigrateQuickReplies) {
    const defaultLabels = new Set(DEFAULT_CONFIG.quickReplies.map((d) => d.label));
    const customReplies = resolvedQuickReplies.filter((qr) => qr && !defaultLabels.has(qr.label));
    resolvedQuickReplies = [...DEFAULT_CONFIG.quickReplies, ...customReplies];
  }

  const merged = {
    ...DEFAULT_CONFIG,
    ...(stored.config || {}),
    quickRepliesVersion: DEFAULT_CONFIG.quickRepliesVersion,
    labelToStatus: {
      ...DEFAULT_CONFIG.labelToStatus,
      ...(stored.config?.labelToStatus || {}),
    },
    quickReplies: resolvedQuickReplies,
  };
  // Migrate older saved mapping (Lead used to map to "requested")
  if (merged.labelToStatus.lead === "requested") {
    merged.labelToStatus.lead = "lead";
  }
  // Migrate older placeholder Payment quick reply (01XXXXXXXXX) to real bKash + Bank details
  merged.quickReplies = merged.quickReplies.map((qr) =>
    qr && qr.label === "Payment" && String(qr.text || "").includes("01XXXXXXXXX")
      ? DEFAULT_CONFIG.quickReplies.find((d) => d.label === "Payment") || qr
      : qr
  );
  if (shouldMigrateQuickReplies && stored.config) {
    await chrome.storage.local.set({ config: merged });
  }
  return merged;
}

async function appendLog(entry) {
  const { syncLogs = [] } = await chrome.storage.local.get(["syncLogs"]);
  const nextLogs = [
    {
      time: new Date().toLocaleTimeString(),
      ...entry,
    },
    ...syncLogs,
  ].slice(0, 25);
  await chrome.storage.local.set({ syncLogs: nextLogs });
}

async function callApi(path, options = {}) {
  const config = await getConfig();
  const base = (config.apiBaseUrl || "https://www.jiapixel.com").replace(/\/+$/, "");
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (config.syncSecret) {
    headers["x-sync-secret"] = config.syncSecret;
  }

  const res = await fetch(`${base}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });

  const data = await res.json().catch(() => ({ ok: false, message: `HTTP ${res.status}` }));
  return { status: res.status, ok: res.ok, data };
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(["config"]);
  if (!existing.config) {
    await chrome.storage.local.set({ config: DEFAULT_CONFIG });
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message.type === "GET_CONFIG") {
        const config = await getConfig();
        sendResponse({ ok: true, config });
        return;
      }

      if (message.type === "PING_API") {
        const result = await callApi("/api/whatsapp-sync?ping=1", { method: "GET" });
        sendResponse(result);
        return;
      }

      if (message.type === "FETCH_LEAD_BY_PHONE") {
        const phone = encodeURIComponent(message.phone || "");
        const result = await callApi(`/api/whatsapp-sync?phone=${phone}`, { method: "GET" });
        sendResponse(result);
        return;
      }

      if (message.type === "UPDATE_STATUS_ON_WEBSITE") {
        const payload = {
          phone: message.phone,
          ...(message.status ? { status: message.status } : {}),
          ...(message.labelName ? { labelName: message.labelName } : {}),
          ...(message.name !== undefined ? { name: message.name } : {}),
          ...(message.updatedPhone !== undefined ? { updatedPhone: message.updatedPhone } : {}),
          ...(message.email !== undefined ? { email: message.email } : {}),
          ...(message.projectTitle !== undefined ? { projectTitle: message.projectTitle } : {}),
          ...(message.credential !== undefined ? { credential: message.credential } : {}),
          ...(message.quickNote !== undefined ? { quickNote: message.quickNote } : {}),
          ...(message.payment !== undefined ? { payment: message.payment } : {}),
          ...(message.renewFee !== undefined ? { renewFee: message.renewFee } : {}),
          ...(message.paymentNumber !== undefined ? { paymentNumber: message.paymentNumber } : {}),
          ...(message.renewDate !== undefined ? { renewDate: message.renewDate } : {}),
          ...(message.price !== undefined ? { price: message.price } : {}),
          ...(message.markContacted === true ? { markContacted: true } : {}),
        };
        const result = await callApi("/api/whatsapp-sync", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        if (result.ok && result.data?.matched && !result.data?.unchanged) {
          await appendLog({
            direction: "WA → Web",
            phone: message.phone,
            status: message.status || result.data?.lead?.status || "updated",
            label: message.labelName || message.status || "note/payment",
            leadName: result.data?.lead?.name || "",
          });
        }

        sendResponse(result);
        return;
      }

      if (message.type === "CREATE_LEAD_ON_WEBSITE") {
        const result = await callApi("/api/whatsapp-sync", {
          method: "POST",
          body: JSON.stringify({
            createIfMissing: true,
            phone: message.phone,
            name: message.name || "WhatsApp Lead",
            email: message.email || "",
            status: message.status || "requested",
            price: Number(message.price) || 3500,
            source: message.source || "whatsapp",
            quickNote: message.quickNote || "",
          }),
        });

        if (result.ok && result.data?.created) {
          await appendLog({
            direction: "WA → Web (New)",
            phone: message.phone,
            status: message.status || "requested",
            leadName: result.data?.lead?.name || message.name || "",
          });
        }

        sendResponse(result);
        return;
      }

      if (message.type === "CREATE_BILL_ON_WEBSITE") {
        const result = await callApi("/api/whatsapp-sync", {
          method: "POST",
          body: JSON.stringify({
            action: "create_bill",
            ...(message.payload || {}),
          }),
        });

        if (result.ok && result.data?.ok) {
          await appendLog({
            direction: "WA → New Bill",
            phone: message.payload?.clientPhone || "",
            status: `INV #${result.data?.bill?.invoiceNo || ""} (৳${result.data?.bill?.gTotal || 0})`,
            leadName: message.payload?.clientName || "",
          });
        }

        sendResponse(result);
        return;
      }

      if (message.type === "UPDATE_BILL_ON_WEBSITE") {
        const result = await callApi("/api/whatsapp-sync", {
          method: "POST",
          body: JSON.stringify({
            action: "update_bill",
            ...(message.payload || {}),
          }),
        });

        if (result.ok && result.data?.ok) {
          await appendLog({
            direction: "WA → Edit Bill",
            phone: message.payload?.clientPhone || "",
            status: `Updated #${result.data?.bill?.invoiceNo || ""}`,
            leadName: message.payload?.clientName || "",
          });
        }

        sendResponse(result);
        return;
      }

      if (message.type === "RECORD_BILL_PAYMENT") {
        const result = await callApi("/api/whatsapp-sync", {
          method: "POST",
          body: JSON.stringify({
            action: "record_bill_payment",
            billId: message.billId,
            amount: Number(message.amount || 0),
            method: message.method || "bKash",
            note: message.note || "",
            phone: message.phone || "",
          }),
        });

        if (result.ok && result.data?.ok) {
          await appendLog({
            direction: "WA → Bill Pay",
            phone: message.phone || "",
            status: `Paid ৳${message.amount} (#${result.data?.bill?.invoiceNo || ""})`,
            leadName: result.data?.bill?.invoiceNo || "",
          });
        }

        sendResponse(result);
        return;
      }

      if (message.type === "GENERATE_AI_REPLY") {
        const config = await getConfig();
        const result = await callApi("/api/whatsapp-sync/ai-reply", {
          method: "POST",
          body: JSON.stringify({
            messages: message.messages || [],
            lead: message.lead || null,
            openRouterApiKey: config.openRouterApiKey || "",
          }),
        });
        sendResponse(result);
        return;
      }

      if (message.type === "POLL_WEBSITE_UPDATES") {
        const since = message.since ? encodeURIComponent(message.since) : "";
        const query = since ? `?since=${since}&limit=30` : `?limit=20`;
        const result = await callApi(`/api/whatsapp-sync${query}`, { method: "GET" });
        sendResponse(result);
        return;
      }

      if (message.type === "FETCH_AUTOMATION_QUEUE") {
        const result = await callApi("/api/whatsapp-sync/automation-queue", { method: "GET" });
        sendResponse(result);
        return;
      }

      if (message.type === "RUN_STRICT_AI_AGENT") {
        const config = await getConfig();
        const result = await callApi("/api/whatsapp-sync/ai-agent", {
          method: "POST",
          body: JSON.stringify({
            leadId: message.leadId || "",
            phone: message.phone || "",
            messages: message.messages || [],
            lastMessageHash: message.lastMessageHash || "",
            force: Boolean(message.force),
            geminiApiKey: config.geminiApiKey || "",
            openRouterApiKey: config.openRouterApiKey || "",
          }),
        });
        if (result.ok && !result.data?.skipped && result.data?.reply) {
          await appendLog({
            direction: "AI → WA",
            phone: message.phone,
            status: result.data?.provisioningStatus === "ready_for_approval" ? "Details Ready!" : "AI Replied",
            leadName: result.data?.collectedDetails?.shopName || "",
          });
        }
        sendResponse(result);
        return;
      }

      if (message.type === "UPDATE_AUTOMATION_STATE") {
        const result = await callApi("/api/whatsapp-sync/automation-queue", {
          method: "POST",
          body: JSON.stringify({
            action: message.action,
            leadId: message.leadId,
            phone: message.phone,
            enabled: message.enabled,
            collectedDetails: message.collectedDetails,
          }),
        });
        sendResponse(result);
        return;
      }

      if (message.type === "TRIGGER_PHONE_CALL") {
        const result = await callApi("/api/calls/trigger", {
          method: "POST",
          body: JSON.stringify({
            phone: message.phone || "",
            customerName: message.customerName || "",
            leadId: message.leadId || undefined,
          }),
        });
        if (result.ok) {
          await appendLog({
            direction: "WA → Call",
            phone: message.phone,
            status: result.data?.deviceOnline ? "Dialing on Phone" : "Queued (Phone Offline)",
            leadName: message.customerName || "",
          });
        }
        sendResponse(result);
        return;
      }

      if (message.type === "LOG_WEB_TO_WA") {
        await appendLog({
          direction: "Web → WA",
          phone: message.phone,
          status: message.status,
          label: message.label || "",
          leadName: message.leadName || "",
        });
        sendResponse({ ok: true });
        return;
      }

      sendResponse({ ok: false, message: "Unknown message type" });
    } catch (err) {
      sendResponse({ ok: false, message: err?.message || "Extension background error" });
    }
  })();

  return true;
});

// =========================================================================
// BACKGROUND SERVICE WORKER AUTO-QUEUE (Works even when WhatsApp tab is in background!)
// =========================================================================
let isBgQueueRunning = false;

async function runBackgroundAutoQueue() {
  if (isBgQueueRunning) return;
  isBgQueueRunning = true;
  try {
    const config = await getConfig();
    if (!config.autoQueueEnabled || !config.autoSendMessages) return;

    // Avoid re-navigating if a background auto-send is already loaded & waiting in the tab
    const { pendingBgAutoSend } = await chrome.storage.local.get(["pendingBgAutoSend"]);
    if (pendingBgAutoSend && Date.now() - Number(pendingBgAutoSend.ts || 0) < 120000) {
      return;
    }

    // Must have an open web.whatsapp.com tab (can be in background tab or another window)
    const waTabs = await chrome.tabs.query({ url: "https://web.whatsapp.com/*" });
    if (!waTabs || waTabs.length === 0) return;
    const targetTab = waTabs[0];

    const res = await callApi("/api/whatsapp-sync/automation-queue", { method: "GET" });
    if (!res?.ok || !res.data?.ok) return;

    const delivery = (res.data.pendingDelivery || [])[0];
    const outreach = (res.data.pendingOutreach || [])[0];
    const target = delivery || outreach;
    if (!target) return;

    // If this exact lead is already pending in the tab (e.g., PC was locked), don't reload the tab repeatedly
    if (pendingBgAutoSend && pendingBgAutoSend.leadId === target._id) {
      return;
    }

    const digits = String(target.phone || "").replace(/\D/g, "");
    const waPhone = digits.startsWith("880") ? digits : digits.startsWith("0") ? `88${digits}` : `880${digits}`;
    if (waPhone.length < 10) return;

    let msg = "";
    let action = "";
    let kind = "";
    if (delivery) {
      const siteUrl = delivery.aiAutomation?.provisionedUrl || "";
      const shopName = delivery.aiAutomation?.collectedDetails?.shopName || delivery.projectTitle || "আপনার ওয়েবসাইট";
      const adminEmail = delivery.aiAutomation?.collectedDetails?.email || delivery.email || "";
      msg =
        `আসসালামু আলাইকুম!\n\n` +
        `🎉 *${shopName}* ওয়েবসাইট রেডি হয়ে গেছে!\n\n` +
        `🌐 লাইভ লিংক: ${siteUrl}\n` +
        `🔑 অ্যাডমিন লগইন ইমেইল: ${adminEmail}\n` +
        `(এখন লগইন করতে পাসওয়ার্ড লাগবে না — লগইন করে সেটিংস থেকে পাসওয়ার্ড সেট করে নেবেন।)\n\n` +
        `🎥 ওয়েবসাইট পরিচালনার ভিডিও টিউটোরিয়াল:\nhttps://www.youtube.com/playlist?list=PLY4tuu-5ESSw\n\n` +
        `কোনো প্রশ্ন বা পরিবর্তন লাগলে জানাবেন!`;
      action = "delivery_sent";
      kind = "delivery";
    } else {
      msg =
        `আসসালামু আলাইকুম! JIA Pixel-এ আপনার ই-কমার্স ওয়েবসাইট অর্ডারের জন্য ধন্যবাদ।\n\n` +
        `আপনার ওয়েবসাইট রেডি করার জন্য নিচের তথ্যগুলো দিন:\n` +
        `১. শপের নাম ও লোগো (থাকলে)\n` +
        `২. শপের ক্যাটাগরি/নিশ (যেমন: ফ্যাশন, গ্যাজেট, অর্গানিক ফুড)\n` +
        `৩. শপের ঠিকানা (Address)\n` +
        `৪. অ্যাডমিন জিমেইল ও মোবাইল নম্বর\n` +
        `৫. ফেসবুক পেজ লিংক (যদি থাকে)\n\n` +
        `যেকোনো প্রশ্ন থাকলে নির্দ্বিধায় জিজ্ঞেস করুন!`;
      action = "outreach_sent";
      kind = "outreach";
    }

    // Store pending send — DO NOT mark outreach_sent in DB until content.js verifies Send actually cleared the composer!
    await chrome.storage.local.set({
      pendingBgAutoSend: {
        leadId: target._id,
        action,
        phone: target.phone || waPhone,
        name: target.name || waPhone,
        kind,
        ts: Date.now(),
      },
    });

    // Navigate the background WhatsApp tab silently without stealing focus
    await chrome.tabs.update(targetTab.id, {
      url: `https://web.whatsapp.com/send?phone=${waPhone}&text=${encodeURIComponent(msg)}`,
    });
  } catch {
    // silent
  } finally {
    isBgQueueRunning = false;
  }
}

function ensureBgAlarm() {
  if (!chrome.alarms) return;
  chrome.alarms.create("jp_bg_auto_queue", { periodInMinutes: 0.5 });
}

chrome.runtime.onInstalled.addListener(() => {
  ensureBgAlarm();
});

chrome.runtime.onStartup.addListener(() => {
  ensureBgAlarm();
});

if (chrome.alarms) {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "jp_bg_auto_queue") {
      runBackgroundAutoQueue();
    }
  });
}

ensureBgAlarm();
