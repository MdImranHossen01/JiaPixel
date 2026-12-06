const DEFAULT_CONFIG = {
  apiBaseUrl: "https://www.jiapixel.com",
  syncSecret: "",
  openRouterApiKey: "",
  autoSyncEnabled: true,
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
  quickReplies: [
    {
      label: "Demo Link",
      text: "আসসালামু আলাইকুম! আমাদের ই-কমার্স ওয়েবসাইটের লাইভ ডেমো দেখুন: https://www.janopriyo.shop — যেকোনো প্রশ্ন থাকলে জানাবেন।"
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
      text: "ওয়েবসাইট রেডি করার জন্য নিচের তথ্যগুলো দিন:\n১. শপের নাম ও লোগো\n২. জিমেইল ও মোবাইল নম্বর\n৩. ফেসবুক পেজ লিংক (যদি থাকে)"
    },
    {
      label: "Site Ready",
      text: "আলহামদুলিল্লাহ! আপনার ওয়েবসাইট রেডি হয়ে গেছে। চেক করে কোনো পরিবর্তন লাগলে জানাবেন!"
    }
  ]
};

async function getConfig() {
  const stored = await chrome.storage.local.get(["config"]);
  const merged = {
    ...DEFAULT_CONFIG,
    ...(stored.config || {}),
    labelToStatus: {
      ...DEFAULT_CONFIG.labelToStatus,
      ...(stored.config?.labelToStatus || {}),
    },
    quickReplies:
      Array.isArray(stored.config?.quickReplies) && stored.config.quickReplies.length > 0
        ? stored.config.quickReplies
        : DEFAULT_CONFIG.quickReplies,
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
          ...(message.quickNote !== undefined ? { quickNote: message.quickNote } : {}),
          ...(message.payment !== undefined ? { payment: message.payment } : {}),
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
