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
const dbGeminiBadge = document.getElementById("dbGeminiBadge");
const dbOpenRouterBadge = document.getElementById("dbOpenRouterBadge");

async function refreshDbKeyBadges() {
  if (!dbGeminiBadge || !dbOpenRouterBadge) return;
  dbGeminiBadge.textContent = "Checking DB...";
  dbGeminiBadge.style.color = "#94a3b8";
  dbOpenRouterBadge.textContent = "Checking DB...";
  dbOpenRouterBadge.style.color = "#94a3b8";
  try {
    const q = await chrome.runtime.sendMessage({ type: "FETCH_AUTOMATION_QUEUE" });
    const aiKeys = q?.data?.aiKeys;
    if (q?.ok && aiKeys) {
      if (aiKeys.hasGeminiKey) {
        dbGeminiBadge.textContent = "✅ Database Connected";
        dbGeminiBadge.style.color = "#4ade80";
      } else {
        dbGeminiBadge.textContent = geminiApiKeyInput.value.trim() ? "✅ Local Key Set" : "— Not in DB";
        dbGeminiBadge.style.color = geminiApiKeyInput.value.trim() ? "#38bdf8" : "#94a3b8";
      }

      if (aiKeys.hasOpenRouterKey) {
        dbOpenRouterBadge.textContent = "✅ Database Connected";
        dbOpenRouterBadge.style.color = "#4ade80";
      } else {
        dbOpenRouterBadge.textContent = openRouterApiKeyInput.value.trim() ? "✅ Local Key Set" : "— Not in DB";
        dbOpenRouterBadge.style.color = openRouterApiKeyInput.value.trim() ? "#38bdf8" : "#94a3b8";
      }
    } else {
      dbGeminiBadge.textContent = "";
      dbOpenRouterBadge.textContent = "";
    }
  } catch {
    dbGeminiBadge.textContent = "";
    dbOpenRouterBadge.textContent = "";
  }
}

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
  refreshDbKeyBadges();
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

async function quickSaveToggles() {
  try {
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
    };
    await chrome.storage.local.set({ config: nextConfig });
    setStatus("✓ Toggle saved automatically!");
  } catch {}
}

[autoSyncInput, aiAutoReplyInput, autoSendInput, autoQueueInput].forEach((el) => {
  el?.addEventListener("change", quickSaveToggles);
});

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
    refreshDbKeyBadges();
  } else {
    setStatus(`✗ ${res?.data?.message || res?.message || "Connection failed"}`, true);
  }
});

loadState();
