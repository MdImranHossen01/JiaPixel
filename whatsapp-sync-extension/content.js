(() => {
  const ALLOWED_STATUSES = [
    { value: "requested", label: "Requested" },
    { value: "real", label: "Real" },
    { value: "need contact", label: "Need Contact" },
    { value: "contacted", label: "Contacted" },
    { value: "confirm", label: "Confirm" },
    { value: "need to contact again", label: "Need to Contact Again" },
    { value: "ordered", label: "Ordered" },
    { value: "processing", label: "Processing" },
    { value: "ready to deliver", label: "Ready to Deliver" },
    { value: "delivered", label: "Delivered" },
    { value: "due", label: "Due" },
    { value: "paid", label: "Paid" },
    { value: "client", label: "Client" },
    { value: "canceled", label: "Canceled" },
    { value: "fake", label: "Fake" },
    { value: "interested", label: "Interested" },
    { value: "need followup", label: "Need Followup" },
  ];

  // Priority order when multiple WhatsApp labels are checked on the same chat (higher number wins)
  // Example: LEAD + PROCESSING + INTERESTED -> picks "processing"; LEAD + CLIENT -> picks "client"
  const STATUS_PRIORITY = {
    "client": 100,
    "paid": 95,
    "due": 92,
    "delivered": 90,
    "ready to deliver": 85,
    "processing": 80,
    "ordered": 75,
    "confirm": 70,
    "fake": 65,
    "canceled": 60,
    "need followup": 55,
    "interested": 50,
    "real": 45,
    "contacted": 40,
    "need to contact again": 35,
    "need contact": 30,
    "requested": 5, // "Lead" is lowest so newer stages always override it
  };

  let config = null;
  let lastActivePhone = "";
  let activeLead = null;
  // phoneTail10 -> last known WhatsApp label status (to detect real changes & avoid spam)
  const observedChatStatus = new Map();
  // phoneTail10 -> timestamp of last sync to avoid echo loops
  const recentSyncTimestamps = new Map();
  let lastWebsitePollTime = new Date().toISOString();
  const pendingWebsiteUpdates = new Map(); // phoneTail10 -> { phone, name, status, targetLabel, updatedAt }

  function normalizePhoneTail(raw) {
    const trimmed = String(raw || "").trim();
    if (trimmed.startsWith("@")) {
      return trimmed.toLowerCase().replace(/\s+/g, "");
    }
    const digits = trimmed.replace(/[^0-9]/g, "");
    return digits.length >= 10 ? digits.slice(-10) : "";
  }

  function extractPhoneFromText(text) {
    if (!text) return "";
    // 1. Matches Bangladesh & international phone formats like +880 1768-854801, 01768854801, 8801768854801
    const phoneMatch = String(text).match(/(?:\+?880[\s\-]?1[3-9]\d{2}[\s\-]?\d{6}|01[3-9]\d{2}[\s\-]?\d{6}|\+\d{1,3}[\s\-]?\d{3,5}[\s\-]?\d{4,6})/);
    if (phoneMatch) return phoneMatch[0].trim();

    // 2. Matches WhatsApp @username handles like @abdur.rashid50, @eliasmia786
    const usernameMatch = String(text).match(/(?:^|\s)(@[a-zA-Z0-9._]{3,40})(?:\s|$)/);
    if (usernameMatch) return usernameMatch[1].trim();

    return "";
  }

  function mapLabelToStatus(labelText) {
    if (!labelText || !config?.labelToStatus) return null;
    const key = labelText.trim().toLowerCase();
    if (config.labelToStatus[key]) {
      return config.labelToStatus[key];
    }
    // Direct match against allowed statuses
    const direct = ALLOWED_STATUSES.find((s) => s.value === key || s.label.toLowerCase() === key);
    return direct ? direct.value : null;
  }

  function mapStatusToLabel(statusValue) {
    if (!statusValue || !config?.labelToStatus) return statusValue;
    const target = statusValue.trim().toLowerCase();
    for (const [labelKey, mappedStatus] of Object.entries(config.labelToStatus)) {
      if (String(mappedStatus).toLowerCase() === target) {
        return labelKey;
      }
    }
    return statusValue;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function findChatRowByTail(tail) {
    const rows = document.querySelectorAll('#pane-side [role="listitem"], #pane-side [role="row"]');
    for (const row of rows) {
      const phone = extractPhoneFromText(row.innerText || "");
      if (phone && normalizePhoneTail(phone) === tail) {
        return row;
      }
    }
    return null;
  }

  /**
   * Automatically applies a WhatsApp Business label/list to a chat row via WhatsApp Web's own UI menu.
   * Because WhatsApp Web syncs labels to WhatsApp servers, it automatically appears in Windows Desktop App & Phone too!
   */
  async function applyWhatsAppLabelToChat(tail, targetLabelName) {
    try {
      const row = findChatRowByTail(tail);
      if (!row) return false;

      // 1. Open context menu on the chat row
      const rect = row.getBoundingClientRect();
      row.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          view: window,
          button: 2,
          clientX: rect.left + Math.min(80, rect.width / 2),
          clientY: rect.top + rect.height / 2,
        })
      );
      await sleep(300);

      // 2. Click "Label chat" / "Add to list" / "Labels" in the context menu
      const menuItems = Array.from(
        document.querySelectorAll('[role="application"] [role="button"], [role="menu"] [role="menuitem"], ul li [role="button"], div[role="button"]')
      );
      const labelMenuBtn = menuItems.find((el) => {
        const txt = (el.textContent || "").trim().toLowerCase();
        return (
          txt === "label chat" ||
          txt === "labels" ||
          txt === "add to list" ||
          txt === "edit lists" ||
          txt.includes("label chat") ||
          txt.includes("add to list")
        );
      });

      if (!labelMenuBtn) {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return false;
      }

      labelMenuBtn.click();
      await sleep(350);

      // 3. Find the target label checkbox inside the popup/dialog
      const targetLower = targetLabelName.trim().toLowerCase();
      const dialogRoot =
        document.querySelector('[role="dialog"]') ||
        document.querySelector('[data-animate-modal-popup="true"]') ||
        document.body;

      const labelElements = Array.from(
        dialogRoot.querySelectorAll('li, [role="listitem"], [role="menuitemcheckbox"], [role="option"], label, div[role="button"]')
      );

      let clickedLabel = false;
      for (const el of labelElements) {
        const txt = (el.textContent || "").trim().toLowerCase();
        if (txt === targetLower) {
          const checkbox = el.querySelector('input[type="checkbox"], [role="checkbox"]');
          const isChecked =
            checkbox?.checked === true ||
            checkbox?.getAttribute("aria-checked") === "true" ||
            el.getAttribute("aria-checked") === "true";

          if (!isChecked) {
            (checkbox || el).click();
          }
          clickedLabel = true;
          break;
        }
      }

      await sleep(250);

      // 4. Click "Save" / "Done" button if the dialog has one, otherwise close with Escape
      const saveBtn = Array.from(dialogRoot.querySelectorAll('button, [role="button"]')).find((b) => {
        const txt = (b.textContent || "").trim().toLowerCase();
        return txt === "save" || txt === "done" || txt === "apply";
      });

      if (saveBtn) {
        saveBtn.click();
      } else {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      }

      return clickedLabel;
    } catch (err) {
      console.warn("[JIA Sync] Auto-apply label error:", err);
      return false;
    }
  }

  function showToast(text, isError = false) {
    const existing = document.getElementById("jp-wa-sync-toast");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.id = "jp-wa-sync-toast";
    toast.textContent = text;
    Object.assign(toast.style, {
      position: "fixed",
      bottom: "20px",
      left: "20px",
      zIndex: "999999",
      background: isError ? "#dc2626" : "#059669",
      color: "#ffffff",
      padding: "10px 14px",
      borderRadius: "10px",
      fontSize: "12px",
      fontWeight: "600",
      fontFamily: "system-ui, -apple-system, sans-serif",
      boxShadow: "0 10px 25px rgba(0,0,0,0.3)",
      transition: "opacity 0.25s ease",
    });
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      setTimeout(() => toast.remove(), 300);
    }, 3200);
  }

  function ensureFloatingWidget() {
    let widget = document.getElementById("jp-wa-sync-widget");
    if (widget) return widget;

    widget = document.createElement("div");
    widget.id = "jp-wa-sync-widget";
    Object.assign(widget.style, {
      position: "fixed",
      top: "66px",
      right: "18px",
      zIndex: "99999",
      background: "#111b21",
      color: "#e9edef",
      border: "1px solid #2a3942",
      borderRadius: "12px",
      padding: "7px 11px",
      display: "flex",
      alignItems: "center",
      gap: "8px",
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: "12px",
      boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
      maxWidth: "460px",
    });

    widget.innerHTML = `
      <span style="display:inline-flex;align-items:center;gap:5px;font-weight:700;color:#25d366;white-space:nowrap;">
        <span style="width:8px;height:8px;border-radius:50%;background:#25d366;display:inline-block;"></span>
        JIA Sync
      </span>
      <span id="jp-wa-lead-info" style="color:#aebac1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:160px;">
        Select a chat
      </span>
      <select id="jp-wa-status-select" style="display:none;background:#202c33;color:#e9edef;border:1px solid #3b4a54;border-radius:8px;padding:4px 8px;font-size:12px;font-weight:600;cursor:pointer;outline:none;">
        ${ALLOWED_STATUSES.map((s) => `<option value="${s.value}">${s.label}</option>`).join("")}
      </select>
      <button id="jp-wa-add-lead-btn" style="display:none;background:#25d366;color:#052e16;border:none;border-radius:8px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;">
        + Add to JIA
      </button>
      <button id="jp-wa-web-updates-btn" style="display:none;background:#d97706;color:#fff;border:none;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;">
        Web Updates (0)
      </button>
    `;

    document.body.appendChild(widget);

    const selectEl = widget.querySelector("#jp-wa-status-select");
    selectEl.addEventListener("change", async (e) => {
      const newStatus = e.target.value;
      if (!lastActivePhone || !newStatus) return;

      selectEl.disabled = true;
      const tail = normalizePhoneTail(lastActivePhone);
      recentSyncTimestamps.set(tail, Date.now());
      observedChatStatus.set(tail, newStatus);

      const res = await chrome.runtime.sendMessage({
        type: "UPDATE_STATUS_ON_WEBSITE",
        phone: lastActivePhone,
        status: newStatus,
        labelName: mapStatusToLabel(newStatus),
      });
      selectEl.disabled = false;

      if (res?.ok && res.data?.matched) {
        activeLead = res.data.lead;
        const targetLabel = mapStatusToLabel(newStatus);
        const applied = await applyWhatsAppLabelToChat(tail, targetLabel);
        showToast(
          applied
            ? `✓ Synced both: ${res.data.lead?.name || lastActivePhone} → ${newStatus}`
            : `✓ JIA Pixel updated: ${res.data.lead?.name || lastActivePhone} → ${newStatus}`
        );
      } else {
        showToast(res?.data?.message || "Failed to update JIA Pixel", true);
      }
    });

    const addLeadBtn = widget.querySelector("#jp-wa-add-lead-btn");
    addLeadBtn.addEventListener("click", () => {
      toggleAddLeadDrawer();
    });

    const updatesBtn = widget.querySelector("#jp-wa-web-updates-btn");
    updatesBtn.addEventListener("click", () => {
      toggleUpdatesDrawer();
    });

    return widget;
  }

  function toggleAddLeadDrawer() {
    let drawer = document.getElementById("jp-wa-add-lead-drawer");
    if (drawer) {
      drawer.remove();
      return;
    }

    if (!lastActivePhone) return;
    const tail = normalizePhoneTail(lastActivePhone);
    const detectedStatus = observedChatStatus.get(tail) || "requested";

    drawer = document.createElement("div");
    drawer.id = "jp-wa-add-lead-drawer";
    Object.assign(drawer.style, {
      position: "fixed",
      top: "110px",
      right: "18px",
      zIndex: "99999",
      width: "290px",
      background: "#111b21",
      color: "#e9edef",
      border: "1px solid #2a3942",
      borderRadius: "12px",
      padding: "12px",
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: "12px",
      boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
    });

    drawer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid #2a3942;padding-bottom:6px;">
        <strong style="color:#25d366;">+ Add Lead to JIA Pixel</strong>
        <button id="jp-close-add-drawer" style="background:transparent;border:none;color:#8696a0;cursor:pointer;font-size:14px;">✕</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:7px;">
        <div>
          <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Phone</div>
          <input id="jp-add-phone" type="text" value="${lastActivePhone}" style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;" />
        </div>
        <div>
          <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Customer Name</div>
          <input id="jp-add-name" type="text" placeholder="e.g. Mamun / Taqwa Shop" style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;" />
        </div>
        <div>
          <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Email (Optional)</div>
          <input id="jp-add-email" type="email" placeholder="customer@gmail.com" style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;" />
        </div>
        <div style="display:flex;gap:6px;">
          <div style="flex:1;">
            <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Status</div>
            <select id="jp-add-status" style="width:100%;padding:6px 6px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;">
              ${ALLOWED_STATUSES.map((s) => `<option value="${s.value}" ${s.value === detectedStatus ? "selected" : ""}>${s.label}</option>`).join("")}
            </select>
          </div>
          <div style="width:88px;">
            <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Price (৳)</div>
            <input id="jp-add-price" type="number" value="3500" style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;" />
          </div>
        </div>
        <button id="jp-submit-add-lead" style="margin-top:4px;background:#25d366;color:#052e16;border:none;border-radius:8px;padding:8px;font-weight:700;font-size:12px;cursor:pointer;">
          Save to JIA Pixel
        </button>
      </div>
    `;

    document.body.appendChild(drawer);

    drawer.querySelector("#jp-close-add-drawer")?.addEventListener("click", () => drawer.remove());

    drawer.querySelector("#jp-submit-add-lead")?.addEventListener("click", async () => {
      const btn = drawer.querySelector("#jp-submit-add-lead");
      const phoneVal = drawer.querySelector("#jp-add-phone").value.trim();
      const nameVal = drawer.querySelector("#jp-add-name").value.trim() || "WhatsApp Lead";
      const emailVal = drawer.querySelector("#jp-add-email").value.trim();
      const statusVal = drawer.querySelector("#jp-add-status").value;
      const priceVal = Number(drawer.querySelector("#jp-add-price").value) || 3500;

      if (!phoneVal) {
        showToast("Phone number is required", true);
        return;
      }

      btn.disabled = true;
      btn.textContent = "Saving...";

      const res = await chrome.runtime.sendMessage({
        type: "CREATE_LEAD_ON_WEBSITE",
        phone: phoneVal,
        name: nameVal,
        email: emailVal,
        status: statusVal,
        price: priceVal,
        source: "whatsapp",
      });

      if (res?.ok && res.data?.lead) {
        activeLead = res.data.lead;
        const phoneTail = normalizePhoneTail(phoneVal);
        observedChatStatus.set(phoneTail, activeLead.status);
        recentSyncTimestamps.set(phoneTail, Date.now());

        const widget = ensureFloatingWidget();
        const infoEl = widget.querySelector("#jp-wa-lead-info");
        const selectEl = widget.querySelector("#jp-wa-status-select");
        const addBtn = widget.querySelector("#jp-wa-add-lead-btn");
        infoEl.textContent = `${activeLead.name || phoneVal} (৳${activeLead.price || 3500})`;
        selectEl.value = activeLead.status;
        selectEl.style.display = "inline-block";
        addBtn.style.display = "none";

        drawer.remove();
        showToast(`✓ Added to JIA Pixel: ${activeLead.name} (${activeLead.status})`);
      } else {
        btn.disabled = false;
        btn.textContent = "Save to JIA Pixel";
        showToast(res?.data?.message || "Failed to add lead", true);
      }
    });
  }

  function updateUpdatesBadge() {
    const widget = ensureFloatingWidget();
    const btn = widget.querySelector("#jp-wa-web-updates-btn");
    const count = pendingWebsiteUpdates.size;
    if (count > 0) {
      btn.style.display = "inline-block";
      btn.textContent = `Web → WA (${count})`;
    } else {
      btn.style.display = "none";
      const drawer = document.getElementById("jp-wa-updates-drawer");
      if (drawer) drawer.remove();
    }
  }

  function toggleUpdatesDrawer() {
    let drawer = document.getElementById("jp-wa-updates-drawer");
    if (drawer) {
      drawer.remove();
      return;
    }

    drawer = document.createElement("div");
    drawer.id = "jp-wa-updates-drawer";
    Object.assign(drawer.style, {
      position: "fixed",
      top: "58px",
      right: "72px",
      zIndex: "99999",
      width: "320px",
      maxHeight: "360px",
      overflowY: "auto",
      background: "#111b21",
      color: "#e9edef",
      border: "1px solid #2a3942",
      borderRadius: "12px",
      padding: "12px",
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: "12px",
      boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
    });

    const items = Array.from(pendingWebsiteUpdates.values());
    drawer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid #2a3942;padding-bottom:6px;">
        <strong style="color:#f59e0b;">Website → WhatsApp Updates</strong>
        <button id="jp-clear-updates" style="background:transparent;border:none;color:#8696a0;cursor:pointer;font-size:11px;">Clear all</button>
      </div>
      ${
        items.length === 0
          ? `<div style="color:#8696a0;">No pending updates</div>`
          : items
              .map(
                (item) => `
          <div style="padding:8px;border-radius:8px;background:#202c33;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div style="min-width:0;">
              <div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${item.name || item.phone}</div>
              <div style="color:#8696a0;font-size:11px;">${item.phone}</div>
              <div style="color:#25d366;font-size:11px;margin-top:2px;">Label: <strong>${item.targetLabel}</strong> (${item.status})</div>
            </div>
            <button data-phone="${item.phone}" data-tail="${item.tail}" data-label="${item.targetLabel}" data-status="${item.status}" data-name="${item.name || ""}" class="jp-apply-wa-label" style="background:#25d366;color:#111b21;border:none;border-radius:6px;padding:5px 8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;">
              Open Chat
            </button>
          </div>
        `
              )
              .join("")
      }
    `;

    document.body.appendChild(drawer);

    drawer.querySelector("#jp-clear-updates")?.addEventListener("click", () => {
      pendingWebsiteUpdates.clear();
      updateUpdatesBadge();
    });

    drawer.querySelectorAll(".jp-apply-wa-label").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const phone = btn.getAttribute("data-phone") || "";
        const tail = btn.getAttribute("data-tail") || "";
        const label = btn.getAttribute("data-label") || "";
        const status = btn.getAttribute("data-status") || "";
        const name = btn.getAttribute("data-name") || "";
        const fullBdPhone = tail.length === 10 && tail.startsWith("1") ? `880${tail}` : phone.replace(/[^0-9]/g, "");

        // 1. If chat row is already visible in left sidebar, click it directly & apply label
        const existingRow = findChatRowByTail(tail);
        if (existingRow) {
          existingRow.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
          existingRow.click();
          await sleep(250);
          const applied = await applyWhatsAppLabelToChat(tail, label);
          showToast(
            applied
              ? `✓ Opened & labeled ${name || phone} → ${label}`
              : `Opened ${name || phone} — apply label "${label}"`
          );
        } else {
          // 2. Try searching in WhatsApp Web's search box via native paste/input event
          const searchBox =
            document.querySelector('#side input') ||
            document.querySelector('#side [role="textbox"]') ||
            document.querySelector('#side [contenteditable="true"]') ||
            document.querySelector('[aria-label*="Search"] [contenteditable="true"]');

          let openedViaSearch = false;
          if (searchBox) {
            searchBox.focus();
            const searchQuery = tail.startsWith("@") ? tail : `0${tail}`;
            if (searchBox.tagName === "INPUT") {
              const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
              nativeSetter?.call(searchBox, searchQuery);
              searchBox.dispatchEvent(new Event("input", { bubbles: true }));
            } else {
              const dt = new DataTransfer();
              dt.setData("text/plain", searchQuery);
              searchBox.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
            }
            await sleep(700);
            const matchedAfterSearch = findChatRowByTail(tail);
            if (matchedAfterSearch) {
              matchedAfterSearch.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
              matchedAfterSearch.click();
              openedViaSearch = true;
              await sleep(250);
              const applied = await applyWhatsAppLabelToChat(tail, label);
              showToast(
                applied
                  ? `✓ Opened & labeled ${name || phone} → ${label}`
                  : `Opened ${name || phone} — apply label "${label}"`
              );
            }
          }

          // 3. Guaranteed fallback: open chat directly via WhatsApp Web URL
          if (!openedViaSearch && fullBdPhone) {
            showToast(`Opening chat for ${name || phone}...`);
            window.location.href = `https://web.whatsapp.com/send?phone=${fullBdPhone}`;
          }
        }

        pendingWebsiteUpdates.delete(tail);
        observedChatStatus.set(tail, status);
        recentSyncTimestamps.set(tail, Date.now());
        await chrome.runtime.sendMessage({
          type: "LOG_WEB_TO_WA",
          phone,
          status,
          label,
          leadName: name,
        });
        updateUpdatesBadge();
        // Close & reopen drawer so list stays in sync with badge count
        const openDrawer = document.getElementById("jp-wa-updates-drawer");
        if (openDrawer) {
          openDrawer.remove();
          if (pendingWebsiteUpdates.size > 0) {
            toggleUpdatesDrawer();
          }
        }
      });
    });
  }

  /**
   * Reads the currently opened chat's phone number from the WhatsApp Web header.
   */
  function getActiveChatPhone() {
    const header = document.querySelector("#main header");
    if (!header) return "";
    const text = header.innerText || "";
    const direct = extractPhoneFromText(text);
    if (direct) return direct;

    // Fallback: check title attributes inside header
    const titled = header.querySelectorAll("[title]");
    for (const el of titled) {
      const found = extractPhoneFromText(el.getAttribute("title"));
      if (found) return found;
    }
    return "";
  }

  async function refreshActiveChatLead() {
    const widget = ensureFloatingWidget();
    const infoEl = widget.querySelector("#jp-wa-lead-info");
    const selectEl = widget.querySelector("#jp-wa-status-select");
    const addLeadBtn = widget.querySelector("#jp-wa-add-lead-btn");

    const phone = getActiveChatPhone();
    if (!phone) {
      if (lastActivePhone !== "") {
        lastActivePhone = "";
        activeLead = null;
        infoEl.textContent = "Select a phone chat";
        selectEl.style.display = "none";
        addLeadBtn.style.display = "none";
        document.getElementById("jp-wa-add-lead-drawer")?.remove();
      }
      return;
    }

    if (phone === lastActivePhone) return;
    lastActivePhone = phone;
    document.getElementById("jp-wa-add-lead-drawer")?.remove();
    infoEl.textContent = `Checking ${phone}...`;
    selectEl.style.display = "none";
    addLeadBtn.style.display = "none";

    const res = await chrome.runtime.sendMessage({
      type: "FETCH_LEAD_BY_PHONE",
      phone,
    });

    if (res?.ok && res.data?.matched && res.data.lead) {
      activeLead = res.data.lead;
      const tail = normalizePhoneTail(phone);
      if (!observedChatStatus.has(tail)) {
        observedChatStatus.set(tail, activeLead.status);
      }
      infoEl.textContent = `${activeLead.name || phone} (৳${activeLead.price || 3500})`;
      selectEl.value = activeLead.status;
      selectEl.style.display = "inline-block";
      addLeadBtn.style.display = "none";
    } else if (res?.status === 401) {
      infoEl.textContent = "Auth required (open popup)";
      selectEl.style.display = "none";
      addLeadBtn.style.display = "none";
    } else {
      activeLead = null;
      infoEl.textContent = `Not in JIA Pixel`;
      selectEl.style.display = "none";
      addLeadBtn.style.display = "inline-block";
    }
  }

  /**
   * Scans visible WhatsApp Web chat list rows for WhatsApp Business label badges.
   * Because WhatsApp Desktop App & Mobile sync labels to WhatsApp Web in 1-2s,
   * any label change you make in the Windows App is automatically detected here!
   */
  async function scanChatListLabels() {
    if (!config?.autoSyncEnabled) return;

    const rows = document.querySelectorAll('#pane-side [role="listitem"], #pane-side [role="row"]');
    for (const row of rows) {
      const rowText = row.innerText || "";
      const phone = extractPhoneFromText(rowText);
      if (!phone) continue;

      const tail = normalizePhoneTail(phone);
      if (!tail) continue;

      // Look for label pills / aria-labels / short badge spans inside the row
      const candidates = new Set();
      row.querySelectorAll("span, div[aria-label]").forEach((el) => {
        const txt = (el.textContent || "").trim();
        if (txt && txt.length >= 1 && txt.length <= 28) {
          candidates.add(txt);
        }
        const aria = (el.getAttribute("aria-label") || "").trim();
        if (aria && aria.length >= 1 && aria.length <= 38) {
          candidates.add(aria.replace(/^label:\s*/i, ""));
        }
      });

      // Pick the highest-priority label if multiple labels are checked (e.g. LEAD + PROCESSING + INTERESTED -> processing)
      let matchedLabel = "";
      let mappedStatus = null;
      let bestPriority = -1;
      for (const candidate of candidates) {
        const mapped = mapLabelToStatus(candidate);
        if (mapped) {
          const priority = STATUS_PRIORITY[mapped] ?? 1;
          if (priority > bestPriority) {
            bestPriority = priority;
            matchedLabel = candidate;
            mappedStatus = mapped;
          }
        }
      }

      if (!mappedStatus) continue;

      const previous = observedChatStatus.get(tail);
      // First time seeing this chat row on initial page load -> record baseline without overwriting website
      if (previous === undefined) {
        observedChatStatus.set(tail, mappedStatus);
        continue;
      }

      // Label changed! (e.g. from Windows Desktop App, Mobile, or Web)
      if (previous !== mappedStatus) {
        const lastSync = recentSyncTimestamps.get(tail) || 0;
        if (Date.now() - lastSync < 5000) continue;

        observedChatStatus.set(tail, mappedStatus);
        recentSyncTimestamps.set(tail, Date.now());

        const res = await chrome.runtime.sendMessage({
          type: "UPDATE_STATUS_ON_WEBSITE",
          phone,
          status: mappedStatus,
          labelName: matchedLabel,
        });

        if (res?.ok && res.data?.matched && !res.data?.unchanged) {
          showToast(`✓ Auto-synced ${res.data.lead?.name || phone}: ${matchedLabel} → ${mappedStatus}`);
          // If this is the currently open chat, update the widget dropdown too
          if (normalizePhoneTail(lastActivePhone) === tail) {
            const selectEl = document.querySelector("#jp-wa-status-select");
            if (selectEl) selectEl.value = mappedStatus;
          }
        }
      }
    }
  }

  /**
   * Polls JIA Pixel for any status changes made directly on the website (Website -> WhatsApp sync).
   */
  async function pollWebsiteUpdates() {
    if (!config?.autoSyncEnabled) return;
    const res = await chrome.runtime.sendMessage({
      type: "POLL_WEBSITE_UPDATES",
      since: lastWebsitePollTime,
    });

    if (!res?.ok || !res.data?.ok) return;
    if (res.data.serverTime) {
      lastWebsitePollTime = res.data.serverTime;
    }

    const leads = res.data.leads || [];
    for (const lead of leads) {
      const tail = normalizePhoneTail(lead.phone);
      if (!tail) continue;

      const lastSync = recentSyncTimestamps.get(tail) || 0;
      if (Date.now() - lastSync < 10000) continue; // Ignore our own recent WA -> Web update

      const knownStatus = observedChatStatus.get(tail);
      if (knownStatus && knownStatus === lead.status) continue;

      const targetLabel = mapStatusToLabel(lead.status);

      // If this lead is currently open in WhatsApp Web, update widget dropdown immediately
      if (normalizePhoneTail(lastActivePhone) === tail) {
        const selectEl = document.querySelector("#jp-wa-status-select");
        if (selectEl) selectEl.value = lead.status;
      }

      // Try to auto-apply the WhatsApp Business label immediately if chat row is visible
      const autoApplied = await applyWhatsAppLabelToChat(tail, targetLabel);
      if (autoApplied) {
        observedChatStatus.set(tail, lead.status);
        recentSyncTimestamps.set(tail, Date.now());
        await chrome.runtime.sendMessage({
          type: "LOG_WEB_TO_WA",
          phone: lead.phone,
          status: lead.status,
          label: targetLabel,
          leadName: lead.name || "",
        });
        showToast(`✓ Web → WA auto-labeled: ${lead.name || lead.phone} → ${targetLabel}`);
        continue;
      }

      pendingWebsiteUpdates.set(tail, {
        tail,
        phone: lead.phone,
        name: lead.name,
        status: lead.status,
        targetLabel,
        updatedAt: lead.updatedAt,
      });
    }

    updateUpdatesBadge();
  }

  async function init() {
    const res = await chrome.runtime.sendMessage({ type: "GET_CONFIG" });
    if (res?.ok) {
      config = res.config;
    }

    ensureFloatingWidget();

    // Listen for config changes from popup
    chrome.storage.onChanged.addListener((changes) => {
      if (changes.config?.newValue) {
        config = changes.config.newValue;
      }
    });

    // Periodic lightweight checks
    setInterval(() => {
      refreshActiveChatLead();
      scanChatListLabels();
    }, 2500);

    const pollMs = Math.max(15, Number(config?.pollIntervalSec || 25)) * 1000;
    setInterval(() => {
      pollWebsiteUpdates();
    }, pollMs);

    // Poll immediately whenever user switches back to the WhatsApp Web tab
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        pollWebsiteUpdates();
      }
    });
  }

  // Wait until WhatsApp Web mounts
  const bootInterval = setInterval(() => {
    if (document.querySelector("#pane-side") || document.querySelector("#app")) {
      clearInterval(bootInterval);
      init();
    }
  }, 1500);
})();
