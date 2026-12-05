const DEFAULT_CONFIG = {
  apiBaseUrl: "https://www.jiapixel.com",
  syncSecret: "",
  autoSyncEnabled: true,
  pollIntervalSec: 25,
  // WhatsApp Business Label (case-insensitive) -> JIA Pixel status
  labelToStatus: {
    "processing": "processing",
    "fake": "fake",
    "need followup": "need followup",
    "interested": "interested",
    "client": "client",
    "lead": "requested",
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
  }
};

async function getConfig() {
  const stored = await chrome.storage.local.get(["config"]);
  return {
    ...DEFAULT_CONFIG,
    ...(stored.config || {}),
    labelToStatus: {
      ...DEFAULT_CONFIG.labelToStatus,
      ...(stored.config?.labelToStatus || {}),
    },
  };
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
        const result = await callApi("/api/whatsapp-sync", {
          method: "POST",
          body: JSON.stringify({
            phone: message.phone,
            status: message.status,
            labelName: message.labelName || "",
          }),
        });

        if (result.ok && result.data?.matched && !result.data?.unchanged) {
          await appendLog({
            direction: "WA → Web",
            phone: message.phone,
            status: message.status,
            label: message.labelName || message.status,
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

  return true; // keep message channel open for async response
});
