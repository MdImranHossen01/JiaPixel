const apiBaseUrlInput = document.getElementById("apiBaseUrl");
const syncSecretInput = document.getElementById("syncSecret");
const autoSyncInput = document.getElementById("autoSyncEnabled");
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
    autoSyncInput.checked = Boolean(res.config.autoSyncEnabled);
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

    const res = await chrome.runtime.sendMessage({ type: "GET_CONFIG" });
    const nextConfig = {
      ...(res?.config || {}),
      apiBaseUrl: apiBaseUrlInput.value.trim() || "https://www.jiapixel.com",
      syncSecret: syncSecretInput.value.trim(),
      autoSyncEnabled: autoSyncInput.checked,
      labelToStatus: normalizedMap,
    };

    await chrome.storage.local.set({ config: nextConfig });
    setStatus("✓ Settings saved! Refresh web.whatsapp.com if needed.");
  } catch (err) {
    setStatus("Invalid JSON in Label Mapping: " + err.message, true);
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
