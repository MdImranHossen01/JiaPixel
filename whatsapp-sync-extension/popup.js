const apiBaseUrlInput = document.getElementById("apiBaseUrl");
const syncSecretInput = document.getElementById("syncSecret");
const geminiApiKeyInput = document.getElementById("geminiApiKey");
const openRouterApiKeyInput = document.getElementById("openRouterApiKey");
const autoSyncInput = document.getElementById("autoSyncEnabled");
const aiAutoReplyInput = document.getElementById("aiAutoReplyEnabled");
const autoSendInput = document.getElementById("autoSendMessages");
const autoQueueInput = document.getElementById("autoQueueEnabled");
const quickRepliesInput = document.getElementById("quickReplies");
const labelMappingInput = document.getElementById("labelMapping");
const saveBtn = document.getElementById("saveBtn");
const testBtn = document.getElementById("testBtn");
const statusMsg = document.getElementById("statusMsg");
const logsContainer = document.getElementById("logsContainer");

function setStatus(msg, isError = false) {
  statusMsg.textContent = msg;
  statusMsg.style.color = isError ? "#f87171" : "#4ade80";
}

async function loadState() {
  const res = await chrome.runtime.sendMessage({ type: "GET_CONFIG" });
  if (res?.ok && res.config) {
    apiBaseUrlInput.value = res.config.apiBaseUrl || "https://www.jiapixel.com";
    syncSecretInput.value = res.config.syncSecret || "";
    geminiApiKeyInput.value = res.config.geminiApiKey || "";
    openRouterApiKeyInput.value = res.config.openRouterApiKey || "";
    autoSyncInput.checked = Boolean(res.config.autoSyncEnabled);
    aiAutoReplyInput.checked = Boolean(res.config.aiAutoReplyEnabled);
    autoSendInput.checked = Boolean(res.config.autoSendMessages);
    autoQueueInput.checked = Boolean(res.config.autoQueueEnabled);
    quickRepliesInput.value = JSON.stringify(res.config.quickReplies || [], null, 2);
    labelMappingInput.value = JSON.stringify(res.config.labelToStatus || {}, null, 2);
  }

  const { syncLogs = [] } = await chrome.storage.local.get(["syncLogs"]);
  if (syncLogs.length === 0) {
    logsContainer.innerHTML = `<div class="log-item" style="color:#64748b;">No sync activity yet.</div>`;
  } else {
    logsContainer.innerHTML = syncLogs
      .map(
        (log) => `
      <div class="log-item">
        <strong>[${log.direction}]</strong> ${log.leadName || log.phone} → <span style="color:#4ade80;">${log.status}</span>
        <div style="color:#64748b;font-size:10px;">${log.phone} • ${log.time}</div>
      </div>
    `
      )
      .join("");
  }
}

saveBtn.addEventListener("click", async () => {
  try {
    const parsedMap = JSON.parse(labelMappingInput.value);
    const normalizedMap = {};
    for (const [k, v] of Object.entries(parsedMap)) {
      normalizedMap[k.trim().toLowerCase()] = String(v).trim().toLowerCase();
    }

    const parsedReplies = JSON.parse(quickRepliesInput.value);
    if (!Array.isArray(parsedReplies)) {
      throw new Error("Quick Replies must be a JSON array");
    }

    const res = await chrome.runtime.sendMessage({ type: "GET_CONFIG" });
    const nextConfig = {
      ...(res?.config || {}),
      apiBaseUrl: apiBaseUrlInput.value.trim() || "https://www.jiapixel.com",
      syncSecret: syncSecretInput.value.trim(),
      geminiApiKey: geminiApiKeyInput.value.trim(),
      openRouterApiKey: openRouterApiKeyInput.value.trim(),
      autoSyncEnabled: autoSyncInput.checked,
      aiAutoReplyEnabled: aiAutoReplyInput.checked,
      autoSendMessages: autoSendInput.checked,
      autoQueueEnabled: autoQueueInput.checked,
      quickReplies: parsedReplies,
      labelToStatus: normalizedMap,
    };

    await chrome.storage.local.set({ config: nextConfig });
    setStatus("✓ Settings saved! Refresh web.whatsapp.com to apply.");
  } catch (err) {
    setStatus("Invalid JSON: " + err.message, true);
  }
});

testBtn.addEventListener("click", async () => {
  setStatus("Testing connection...");
  const res = await chrome.runtime.sendMessage({ type: "PING_API" });
  if (res?.ok && res.data?.ok) {
    setStatus("✓ Connected to JIA Pixel API!");
  } else {
    setStatus(`✗ ${res?.data?.message || res?.message || "Connection failed"}`, true);
  }
});

loadState();
