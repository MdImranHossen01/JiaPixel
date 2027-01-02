(() => {
  const ALLOWED_STATUSES = [
    { value: "requested", label: "Requested" },
    { value: "lead", label: "Lead" },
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
    "lead": 6,
    "requested": 5,
  };

  let config = null;
  let lastActivePhone = "";
  let activeLead = null;
  let activeBillSummary = null;
  let triggerAutoQueueProcess = null;
  let triggerStrictAiCheck = null;

  function syncLeadAiButtons() {
    const widget = document.getElementById("jp-wa-sync-widget");
    if (!widget) return;
    const aiToggleBtn = widget.querySelector("#jp-wa-ai-toggle-btn");
    const buildSiteBtn = widget.querySelector("#jp-wa-build-site-btn");
    if (!aiToggleBtn || !buildSiteBtn) return;

    if (!activeLead?._id) {
      aiToggleBtn.style.display = "none";
      buildSiteBtn.style.display = "none";
      return;
    }

    const ai = activeLead.aiAutomation || {};
    const isOn = ai.enabled !== false && !ai.humanPausedAt;
    aiToggleBtn.style.display = "inline-block";
    aiToggleBtn.textContent = isOn ? "🤖 AI: ON" : "⏸️ AI: OFF";
    aiToggleBtn.style.color = isOn ? "#38bdf8" : "#94a3b8";
    aiToggleBtn.style.borderColor = isOn ? "#38bdf8" : "#475569";

    const pStatus = ai.provisioningStatus || "none";
    if (pStatus === "ready_for_approval") {
      buildSiteBtn.style.display = "inline-block";
      buildSiteBtn.textContent = "🚀 Build Site";
      buildSiteBtn.style.background = "#059669";
    } else if (pStatus === "queued" || pStatus === "building") {
      buildSiteBtn.style.display = "inline-block";
      buildSiteBtn.textContent = pStatus === "building" ? "⚙️ Building..." : "⏳ Queued";
      buildSiteBtn.style.background = "#d97706";
    } else if (pStatus === "deployed" || pStatus === "delivered") {
      buildSiteBtn.style.display = "inline-block";
      buildSiteBtn.textContent = "✅ Site Live";
      buildSiteBtn.style.background = "#16a34a";
    } else {
      buildSiteBtn.style.display = "none";
    }
  }
  // phoneTail10 -> last known WhatsApp label status (to detect real changes & avoid spam)
  const observedChatStatus = new Map();
  let hasCompletedInitialBaselineScan = false;
  // phoneTail10 -> timestamp of last sync to avoid echo loops
  const recentSyncTimestamps = new Map();
  // "YYYY-MM-DD:tail" -> prevents sending more than 1 markContacted call per lead per day
  const markedContactedToday = new Set();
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
      const firstTitleEl = row.querySelector('span[dir="auto"][title], [title]');
      const titleText = firstTitleEl ? firstTitleEl.getAttribute("title") || firstTitleEl.textContent || "" : "";
      const phone = extractPhoneFromText(titleText);
      if (phone && normalizePhoneTail(phone) === tail) {
        return row;
      }
    }
    return null;
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 16 || rect.height < 16) return false;
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
  }

  function isInsideExcludedArea(el) {
    if (!el) return true;
    if (el.closest("#pane-side") || el.closest("#jp-wa-sync-widget")) return true;
    if (el.closest('[data-animate-drawer-right="true"], aside')) return true;
    if (el.closest("#main footer, .message-in, .message-out")) return true;
    return false;
  }

  /**
   * Finds the WhatsApp Web "Lists / Labels" pill button inside #main header
   * (e.g. "Processing", "due", "2 selected", "Add to list", or aria-label containing list/label).
   */
  function findHeaderListButton() {
    const header = document.querySelector("#main header");
    if (!header) return null;

    const buttons = Array.from(header.querySelectorAll('button, [role="button"], [tabindex="0"]'));
    return (
      buttons.find((btn) => {
        if (!isElementVisible(btn)) return false;
        const rawTxt = (btn.innerText || btn.textContent || "").replace(/[^a-z0-9\s]/gi, " ").replace(/\s+/g, " ").trim().toLowerCase();
        const aria = (btn.getAttribute("aria-label") || "").trim().toLowerCase();
        if (aria.includes("list") || aria.includes("label") || aria.includes("tag")) return true;
        if (/\d+\s+(selected|label|list)/i.test(rawTxt)) return true;
        if (rawTxt.includes("add to list") || rawTxt === "lists" || rawTxt === "labels" || rawTxt === "label") return true;
        if (rawTxt && mapLabelToStatus(rawTxt)) return true;
        if (btn.querySelector('[data-icon*="label"], [data-icon*="list"], [data-icon*="tag"]')) return true;
        return false;
      }) || null
    );
  }

  function findVisibleLabelPopover(existingCheckboxes, existingOverlays) {
    // 1. Best signal: any NEW checkbox/menuitemcheckbox that just appeared (including inside #main!)
    const allCheckboxes = document.querySelectorAll('input[type="checkbox"], [role="checkbox"], [role="menuitemcheckbox"]');
    for (const cb of allCheckboxes) {
      if (existingCheckboxes?.has(cb)) continue;
      if (isInsideExcludedArea(cb) || !isElementVisible(cb)) continue;
      const container =
        cb.closest('[role="dialog"], [role="menu"], [role="listbox"], [data-animate-modal-popup="true"], ul') ||
        cb.parentElement?.parentElement?.parentElement?.parentElement;
      if (container && !container.closest("#pane-side") && !container.closest("#jp-wa-sync-widget")) {
        return container;
      }
    }

    // 2. Check newly opened role=dialog/menu/listbox/popover containers (including inside #main!)
    const selectors = [
      '[role="dialog"]',
      '[role="menu"]',
      '[role="listbox"]',
      '[data-animate-modal-popup="true"]',
    ];
    const candidates = [];
    for (const sel of selectors) {
      document.querySelectorAll(sel).forEach((el) => {
        if (existingOverlays?.has(el)) return;
        if (isInsideExcludedArea(el)) return;
        if (isElementVisible(el)) candidates.push(el);
      });
    }

    for (let i = candidates.length - 1; i >= 0; i--) {
      const box = candidates[i];
      if (box.querySelector('input[type="checkbox"], [role="checkbox"], [role="menuitemcheckbox"], [data-animate-dropdown-item="true"]')) {
        return box;
      }
      const text = (box.textContent || "").toLowerCase();
      if (ALLOWED_STATUSES.some((s) => text.includes(s.label.toLowerCase()))) {
        return box;
      }
    }

    // 3. Fallback: locate floating dropdown via data-animate-dropdown-item
    const dropdownItem = Array.from(document.querySelectorAll('[data-animate-dropdown-item="true"]')).find(
      (el) => !isInsideExcludedArea(el) && isElementVisible(el)
    );
    if (dropdownItem) {
      return dropdownItem.closest('ul, [role="menu"], [role="listbox"], [role="dialog"]') || dropdownItem.parentElement;
    }

    // 4. Fallback: any newly mounted floating portal div directly under #app or body containing status label text
    const portalRoots = [
      ...Array.from(document.body.children),
      ...Array.from(document.querySelector("#app")?.children || []),
    ];
    for (let i = portalRoots.length - 1; i >= 0; i--) {
      const node = portalRoots[i];
      if (!node || node.id === "app" || node.id === "jp-wa-sync-widget" || node.id === "jp-wa-sync-toast") continue;
      if (node.querySelector("#main") || node.querySelector("#pane-side")) continue;
      if (!isElementVisible(node)) continue;
      const text = (node.textContent || "").toLowerCase();
      if (ALLOWED_STATUSES.some((s) => text.includes(s.label.toLowerCase()))) {
        return node;
      }
    }

    return candidates.length > 0 ? candidates[candidates.length - 1] : null;
  }

  async function waitForLabelPopover(existingCheckboxes, existingOverlays, timeoutMs = 1000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const pop = findVisibleLabelPopover(existingCheckboxes, existingOverlays);
      if (pop) return pop;
      await sleep(60);
    }
    return null;
  }

  /**
   * Automatically applies a WhatsApp Business label/list via WhatsApp Web's own #main header Lists dropdown
   * (or context menu fallback). Syncs automatically to Windows Desktop App & Phone!
   */
  async function applyWhatsAppLabelToChat(tail, targetLabelName) {
    try {
      const targetLower = targetLabelName.trim().toLowerCase();
      let menuRoot = null;
      let headerBtn = null;

      // Snapshot any pre-existing checkboxes/dialogs/menus so we only pick the newly opened popover
      const existingCheckboxes = new Set(
        Array.from(document.querySelectorAll('input[type="checkbox"], [role="checkbox"], [role="menuitemcheckbox"]'))
      );
      const existingOverlays = new Set(
        Array.from(document.querySelectorAll('[role="dialog"], [role="menu"], [role="listbox"], [data-animate-modal-popup="true"]'))
      );

      // Method 1 (Primary): Use the direct Lists/Label pill button in #main header if this chat is open
      if (normalizePhoneTail(lastActivePhone) === tail) {
        headerBtn = findHeaderListButton();
        if (headerBtn) {
          headerBtn.click();
          menuRoot = await waitForLabelPopover(existingCheckboxes, existingOverlays, 500);
          if (!menuRoot) {
            const rect = headerBtn.getBoundingClientRect();
            const opts = { bubbles: true, cancelable: true, view: window, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 };
            headerBtn.dispatchEvent(new MouseEvent("mousedown", opts));
            headerBtn.dispatchEvent(new MouseEvent("mouseup", opts));
            headerBtn.click();
            menuRoot = await waitForLabelPopover(existingCheckboxes, existingOverlays, 700);
          }
        }
        console.log("[JIA Sync] Label sync:", {
          target: targetLower,
          headerBtnFound: !!headerBtn,
          headerBtnText: headerBtn ? (headerBtn.innerText || headerBtn.textContent || "").trim() : null,
          menuRootFound: !!menuRoot,
          menuRootTag: menuRoot ? `${menuRoot.tagName}[role=${menuRoot.getAttribute("role") || ""}]` : null,
        });
      }

      // Method 2 (Fallback): Right-click the chat row in #pane-side ONLY when chat isn't open via header
      if (!menuRoot && !headerBtn) {
        const row = findChatRowByTail(tail);
        if (!row) {
          console.warn("[JIA Sync] Could not find header label button or sidebar row.");
          return false;
        }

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
        await sleep(350);

        const menuItems = Array.from(
          document.querySelectorAll('[role="application"] [role="button"], [role="menu"] [role="menuitem"], ul li [role="button"], div[role="button"], [role="menuitem"]')
        );
        const labelMenuBtn = menuItems.find((el) => {
          if (isInsideExcludedArea(el) || !isElementVisible(el)) return false;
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
          // Close context menu safely by clicking neutral sidebar header (NEVER Escape, which closes open chat!)
          document.querySelector("#pane-side")?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
          return false;
        }

        const beforeSubCheckboxes = new Set(
          Array.from(document.querySelectorAll('input[type="checkbox"], [role="checkbox"], [role="menuitemcheckbox"]'))
        );
        const beforeSubOverlays = new Set(
          Array.from(document.querySelectorAll('[role="dialog"], [role="menu"], [role="listbox"], [data-animate-modal-popup="true"]'))
        );
        labelMenuBtn.click();
        menuRoot = await waitForLabelPopover(beforeSubCheckboxes, beforeSubOverlays, 1000);
      }

      if (!menuRoot) {
        console.warn("[JIA Sync] Label popover did not open in WhatsApp Web.");
        return false;
      }

      // Match either exact label name OR the status's display label (e.g. "Ordered", "Processing", "Client")
      const statusObj = ALLOWED_STATUSES.find(
        (s) => s.value === targetLower || s.label.toLowerCase() === targetLower
      );
      const acceptableNames = new Set([targetLower]);
      if (statusObj) {
        acceptableNames.add(statusObj.value.toLowerCase());
        acceptableNames.add(statusObj.label.toLowerCase());
      }

      const candidates = Array.from(
        menuRoot.querySelectorAll('li, [role="listitem"], [role="menuitemcheckbox"], [role="menuitem"], [role="option"], label, [data-animate-dropdown-item="true"], button, [role="button"], span, div')
      );

      let clickedLabel = false;
      const processedTargets = new Set();
      const actionsToRun = [];

      for (const el of candidates) {
        if (isInsideExcludedArea(el)) continue;
        if (el.children.length > 6) continue;

        const txt = (el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
        if (!txt || txt.length > 50) continue;

        const isTarget = acceptableNames.has(txt);
        const isOtherStatus = !isTarget && !!mapLabelToStatus(txt);
        if (!isTarget && !isOtherStatus) continue;

        // Walk up a couple levels to find the checkbox/row associated with this label text
        let rowContainer =
          el.closest('li, [role="listitem"], [role="menuitemcheckbox"], [role="menuitem"], [role="option"], label, [data-animate-dropdown-item="true"], button, [role="button"]') ||
          el;
        let checkbox = rowContainer.querySelector('input[type="checkbox"], [role="checkbox"]');
        if (!checkbox && rowContainer.parentElement && rowContainer.parentElement.children.length <= 6) {
          const parentCb = rowContainer.parentElement.querySelector('input[type="checkbox"], [role="checkbox"]');
          if (parentCb) {
            rowContainer = rowContainer.parentElement;
            checkbox = parentCb;
          }
        }
        const clickTarget = checkbox || rowContainer;

        // Prevent double-clicking the same row/checkbox (which would check then immediately uncheck!)
        if (processedTargets.has(clickTarget) || processedTargets.has(rowContainer)) continue;
        processedTargets.add(clickTarget);
        processedTargets.add(rowContainer);

        const isChecked =
          checkbox?.checked === true ||
          checkbox?.getAttribute("aria-checked") === "true" ||
          rowContainer.getAttribute("aria-checked") === "true" ||
          rowContainer.getAttribute("aria-selected") === "true" ||
          !!rowContainer.querySelector('[data-icon*="check"], [data-testid*="check"], input[type="checkbox"]:checked');

        if (isTarget) {
          actionsToRun.push({ type: "check", clickTarget, isChecked });
        } else if (isOtherStatus && isChecked) {
          actionsToRun.push({ type: "uncheck", clickTarget, isChecked });
        }
      }

      // Execute clicks sequentially with short pauses so WhatsApp Web React state processes each toggle reliably
      for (const act of actionsToRun) {
        if (act.type === "check") {
          if (!act.isChecked) {
            act.clickTarget.click();
            await sleep(140);
          }
          clickedLabel = true;
        } else if (act.type === "uncheck") {
          act.clickTarget.click();
          await sleep(140);
        }
      }

      await sleep(220);

      // Click Save/Done if present; otherwise close popover via headerBtn toggle (NEVER Escape, which closes the open chat!)
      const saveBtn = Array.from(menuRoot.querySelectorAll('button, [role="button"]')).find((b) => {
        const txt = (b.textContent || "").trim().toLowerCase();
        return txt === "save" || txt === "done" || txt === "apply";
      });

      if (saveBtn) {
        saveBtn.click();
      } else if (headerBtn && isElementVisible(menuRoot)) {
        headerBtn.click();
      }

      return clickedLabel;
    } catch (err) {
      console.warn("[JIA Sync] Auto-apply label error:", err);
      return false;
    }
  }

  function formatCopyableContact(raw) {
    const trimmed = String(raw || "").trim();
    if (!trimmed) return "";
    if (trimmed.startsWith("@")) return trimmed;
    const digits = trimmed.replace(/[^0-9]/g, "");
    if (digits.length === 13 && digits.startsWith("880")) {
      return `0${digits.slice(3)}`;
    }
    return digits || trimmed;
  }

  function insertTextIntoWhatsAppComposer(text) {
    const composer =
      document.querySelector('#main footer [contenteditable="true"][role="textbox"]') ||
      document.querySelector('#main footer [contenteditable="true"]') ||
      document.querySelector('footer [contenteditable="true"]');

    if (!composer) {
      navigator.clipboard?.writeText(text).catch(() => {});
      showToast("Copied to clipboard — paste in chat (Ctrl+V)");
      return false;
    }

    composer.focus();
    const dt = new DataTransfer();
    dt.setData("text/plain", text);
    composer.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
      })
    );
    return true;
  }

  function extractRecentChatMessages(limit = 6) {
    let nodes = Array.from(document.querySelectorAll("#main .message-in, #main .message-out"));
    if (nodes.length === 0) {
      nodes = Array.from(document.querySelectorAll('#main [data-id^="true_"], #main [data-id^="false_"]'));
    }
    if (nodes.length === 0) {
      nodes = Array.from(document.querySelectorAll("#main [data-pre-plain-text]"));
    }
    const mainEl = document.querySelector("#main");
    const mainRect = mainEl ? mainEl.getBoundingClientRect() : null;
    const mainMidX = mainRect ? mainRect.left + mainRect.width * 0.5 : 600;

    return nodes
      .slice(-limit)
      .map((node) => {
        const dataId = node.getAttribute("data-id") || node.closest("[data-id]")?.getAttribute("data-id") || "";
        let sender = "customer";
        if (node.classList.contains("message-out") || node.closest(".message-out") || dataId.startsWith("true_")) {
          sender = "me";
        } else if (node.classList.contains("message-in") || node.closest(".message-in") || dataId.startsWith("false_")) {
          sender = "customer";
        } else {
          const rect = node.getBoundingClientRect();
          const centerX = rect.left + rect.width / 2;
          sender = centerX > mainMidX ? "me" : "customer";
        }
        const selectableEls = Array.from(
          node.querySelectorAll(".selectable-text, span[dir='ltr'], span[dir='auto']")
        ).filter((el) => !el.closest('[data-testid="quoted-message"]'));
        const textEl = selectableEls.length > 0 ? selectableEls[selectableEls.length - 1] : node;
        const text = (textEl.innerText || textEl.textContent || "").trim().slice(0, 350);
        return { sender, text };
      })
      .filter((m) => m.text.length > 0);
  }

  const PAYMENT_METHODS_TEXT = [
    "💳 *পেমেন্ট মাধ্যম:*",
    "• *bKash (Personal):* 01919011101",
    "",
    "🏦 *ব্যাংক ট্রান্সফার:*",
    "• Bank: Islami Bank Bangladesh PLC",
    "• Title: MD IMRAN HOSSEN",
    "• Account: 20503050203083010",
    "• Branch: Matlab, Chandpur",
    "• Routing No: 125131188",
  ].join("\n");

  function buildBillInvoiceMessage(bill) {
    const cur = bill.currency === "USD" ? "$" : "৳";
    const total = Number(bill.gTotal || 0);
    const paid = Number(bill.cashIn || 0);
    const due = Number(bill.currentBillDue || 0);
    const namePart = bill.clientName ? ` ${bill.clientName}` : "";

    const lines = [
      `আসসালামু আলাইকুম${namePart}!`,
      "",
      `🧾 *ইনভয়েস #${bill.invoiceNo}*`,
    ];

    if (Array.isArray(bill.items) && bill.items.length > 0) {
      bill.items.forEach((it) => {
        const itemName = it.name || it.description || "Service";
        const qty = Number(it.quantity || 1);
        const lineTotal = qty * Number(it.price || 0);
        lines.push(`• ${itemName}${qty > 1 ? ` (${qty}×)` : ""} — ${cur}${lineTotal.toLocaleString()}`);
      });
    }

    lines.push("");
    lines.push("📊 *বিল সামারি:*");
    lines.push(`• মোট বিল: *${cur}${total.toLocaleString()}*`);
    lines.push(`• পরিশোধিত: *${cur}${paid.toLocaleString()}*`);
    if (due > 0) {
      lines.push(`• অবশিষ্ট বকেয়া (Due): *${cur}${due.toLocaleString()}*`);
    } else {
      lines.push(`• স্ট্যাটাস: *সম্পূর্ণ পরিশোধিত (Paid) ✅*`);
    }

    if (bill.shareUrl) {
      lines.push("");
      lines.push("🔗 *ইনভয়েস লিংক:*");
      lines.push(bill.shareUrl);
    }

    if (due > 0) {
      lines.push("");
      lines.push(PAYMENT_METHODS_TEXT);
      lines.push("");
      lines.push("পেমেন্ট করে অনুগ্রহ করে স্ক্রিনশট/লাস্ট ৪ ডিজিট জানাবেন। ধন্যবাদ — *JIA Pixel*");
    } else {
      lines.push("");
      lines.push("ধন্যবাদ — *JIA Pixel*");
    }

    return lines.join("\n");
  }

  function getDueOrRenewalAlert(lead) {
    if (!lead) return null;
    if (lead.status === "due") {
      const billDue = Number(activeBillSummary?.totalDue || 0);
      const leadRemaining = Math.max(0, Number(lead.price || 3500) - Number(lead.payment || 0));
      const remaining = billDue > 0 ? billDue : leadRemaining;
      return {
        type: "due",
        badge: remaining > 0 ? `⚠️ Due ৳${remaining.toLocaleString()}` : "⚠️ Due",
        reminderText: `আসসালামু আলাইকুম ${lead.name || "ভাই"}! আপনার ওয়েবসাইটের বকেয়া পেমেন্ট${remaining > 0 ? ` (৳${remaining.toLocaleString()})` : ""} পরিশোধ করার জন্য বিনীত অনুরোধ রইল। পেমেন্ট করে অনুগ্রহ করে স্ক্রিনশট/লাস্ট ৪ ডিজিট জানাবেন।\n\n${PAYMENT_METHODS_TEXT}\n\nধন্যবাদ!`,
      };
    }
    if (lead.renewDate) {
      const daysLeft = Math.ceil((new Date(lead.renewDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      if (daysLeft <= 30) {
        const dateStr = new Date(lead.renewDate).toLocaleDateString("en-GB");
        return {
          type: "renew",
          badge: daysLeft < 0 ? `⏰ Expired` : `⏰ Renew (${daysLeft}d)`,
          reminderText: `আসসালামু আলাইকুম ${lead.name || "ভাই"}! আপনার ওয়েবসাইটের ডোমেইন/হোস্টিং রিনিউয়ালের তারিখ (${dateStr}) কাছে চলে এসেছে${lead.renewFee ? ` (রিনিউ ফি: ৳${lead.renewFee})` : ""}। সাইট নিরবচ্ছিন্ন চালু রাখতে অনুগ্রহ করে রিনিউ সম্পন্ন করে নেবেন।\n\n${PAYMENT_METHODS_TEXT}\n\nধন্যবাদ!`,
        };
      }
    }
    return null;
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
      flexWrap: "wrap",
      gap: "6px",
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: "12px",
      boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
      width: "fit-content",
      maxWidth: "min(560px, calc(100vw - 380px))",
    });

    widget.innerHTML = `
      <span style="display:inline-flex;align-items:center;gap:5px;font-weight:700;color:#25d366;white-space:nowrap;flex:0 0 auto;">
        <span style="width:8px;height:8px;border-radius:50%;background:#25d366;display:inline-block;"></span>
        JIA Sync
      </span>
      <span id="jp-wa-lead-info" style="color:#aebac1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:140px;flex:0 1 auto;">
        Select a chat
      </span>
      <button id="jp-wa-copy-phone-btn" type="button" style="display:none;background:#202c33;color:#e9edef;border:1px solid #3b4a54;border-radius:7px;padding:3px 7px;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;flex:0 0 auto;" title="Copy phone / username">
        📋 Copy
      </button>
      <button id="jp-wa-call-phone-btn" type="button" style="display:none;background:#16a34a;color:#ffffff;border:none;border-radius:7px;padding:3px 8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;flex:0 0 auto;" title="Dial via Android SIM Call Companion">
        📞 Call
      </button>
      <select id="jp-wa-status-select" style="display:none;width:auto !important;max-width:145px;flex:0 0 auto;background:#202c33;color:#e9edef;border:1px solid #3b4a54;border-radius:8px;padding:4px 7px;font-size:11px;font-weight:600;cursor:pointer;outline:none;">
        ${ALLOWED_STATUSES.map((s) => `<option value="${s.value}">${s.label}</option>`).join("")}
      </select>
      <button id="jp-wa-alert-btn" style="display:none;background:#dc2626;color:#fff;border:none;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;" title="Click to paste reminder message">
        ⚠️ Due
      </button>
      <button id="jp-wa-details-btn" style="display:none;background:#202c33;color:#e9edef;border:1px solid #3b4a54;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;">
        Details/Note
      </button>
      <button id="jp-wa-bills-btn" style="display:none;background:#0f766e;color:#fff;border:none;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;" title="View client invoices & record payments">
        🧾 Bills (0)
      </button>
      <button id="jp-wa-new-bill-btn" type="button" style="display:none;background:#2563eb;color:#fff;border:none;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;" title="Create new client invoice in Manage Bills">
        + Invoice
      </button>
      <button id="jp-wa-add-lead-btn" style="display:none;background:#25d366;color:#052e16;border:none;border-radius:8px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;">
        + Add to JIA
      </button>
      <button id="jp-wa-replies-btn" style="background:#1e293b;color:#38bdf8;border:1px solid #334155;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;">
        ⚡ Replies
      </button>
      <button id="jp-wa-ai-reply-btn" style="background:#581c87;color:#f3e8ff;border:1px solid #7e22ce;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;">
        ✨ AI Reply
      </button>
      <button id="jp-wa-ai-toggle-btn" type="button" style="display:none;background:#0f172a;color:#38bdf8;border:1px solid #38bdf8;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;" title="Toggle Strict Lead-Only AI for this lead">
        🤖 AI: ON
      </button>
      <button id="jp-wa-build-site-btn" type="button" style="display:none;background:#059669;color:#ffffff;border:none;border-radius:8px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;" title="Approve collected shop details and auto-build Single-Tenant website">
        🚀 Build Site
      </button>
      <button id="jp-wa-auto-queue-btn" type="button" style="display:none;background:#0284c7;color:#ffffff;border:none;border-radius:8px;padding:4px 8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;" title="Process pending New Order outreach or Live Site delivery">
        📬 Auto Queue (0)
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
        if (applied) {
          observedChatStatus.set(tail, newStatus);
        }
        recentSyncTimestamps.set(tail, Date.now());
        showToast(
          applied
            ? `✓ Synced both: ${res.data.lead?.name || lastActivePhone} → ${newStatus}`
            : `✓ JIA Pixel updated (${newStatus}) — create "${targetLabel}" list in WhatsApp to auto-tag`
        );
      } else {
        showToast(res?.data?.message || "Failed to update JIA Pixel", true);
      }
    });

    const copyPhoneBtn = widget.querySelector("#jp-wa-copy-phone-btn");
    copyPhoneBtn.addEventListener("click", async () => {
      const toCopy = formatCopyableContact(lastActivePhone || activeLead?.phone || "");
      if (!toCopy) return;
      try {
        await navigator.clipboard.writeText(toCopy);
        const orig = copyPhoneBtn.textContent;
        copyPhoneBtn.textContent = "✓ Copied";
        showToast(`✓ Copied: ${toCopy}`);
        setTimeout(() => {
          copyPhoneBtn.textContent = orig;
        }, 1500);
      } catch {
        showToast("Failed to copy", true);
      }
    });

    const callPhoneBtn = widget.querySelector("#jp-wa-call-phone-btn");
    callPhoneBtn.addEventListener("click", async () => {
      const rawPhone =
        (lastActivePhone && !String(lastActivePhone).startsWith("__name__:") ? lastActivePhone : "") ||
        activeLead?.phone ||
        "";
      const dialNumber = formatCopyableContact(rawPhone);
      const digits = dialNumber.replace(/\D/g, "");
      if (digits.length < 7) {
        showToast("No valid phone number found for this chat", true);
        return;
      }

      const origText = callPhoneBtn.textContent;
      callPhoneBtn.disabled = true;
      callPhoneBtn.textContent = "⏳ Dialing...";

      try {
        const res = await chrome.runtime.sendMessage({
          type: "TRIGGER_PHONE_CALL",
          phone: dialNumber,
          customerName: activeLead?.name || getActiveChatDisplayName() || dialNumber,
          leadId: activeLead?._id || undefined,
        });

        if (res?.ok && res.data?.success) {
          callPhoneBtn.textContent = "✓ Dialing";
          if (res.data.deviceOnline) {
            showToast(`📞 Dialing ${dialNumber} on your Android SIM!`);
          } else {
            showToast(`📞 Call sent (${dialNumber}) — open Call Companion app if phone is offline`);
          }
        } else {
          showToast(res?.data?.message || "Failed to trigger call (check JiaPixel login)", true);
        }
      } catch (err) {
        showToast("Extension error triggering call", true);
      } finally {
        setTimeout(() => {
          callPhoneBtn.disabled = false;
          callPhoneBtn.textContent = origText;
        }, 1800);
      }
    });

    const addLeadBtn = widget.querySelector("#jp-wa-add-lead-btn");
    addLeadBtn.addEventListener("click", () => {
      toggleAddLeadDrawer();
    });

    const aiToggleBtn = widget.querySelector("#jp-wa-ai-toggle-btn");
    aiToggleBtn.addEventListener("click", async () => {
      if (!activeLead?._id) return;
      const currentlyOn = activeLead.aiAutomation?.enabled !== false && !activeLead.aiAutomation?.humanPausedAt;
      const nextEnabled = !currentlyOn;
      aiToggleBtn.disabled = true;
      const res = await chrome.runtime.sendMessage({
        type: "UPDATE_AUTOMATION_STATE",
        action: "toggle_ai",
        leadId: activeLead._id,
        enabled: nextEnabled,
      });
      aiToggleBtn.disabled = false;
      if (res?.ok && res.data?.lead) {
        activeLead = res.data.lead;
        syncLeadAiButtons();
        showToast(nextEnabled ? "🤖 AI resumed for this lead" : "⏸️ AI paused for this lead");
      } else {
        showToast("Failed to toggle AI state", true);
      }
    });

    const buildSiteBtn = widget.querySelector("#jp-wa-build-site-btn");
    buildSiteBtn.addEventListener("click", async () => {
      if (!activeLead?._id) return;
      const d = activeLead.aiAutomation?.collectedDetails || {};
      const ok = window.confirm(
        `Approve & Auto-Build Single-Tenant Site?\n\nShop: ${d.shopName || activeLead.name}\nEmail: ${d.email || activeLead.email}\nPhone: ${d.phone || activeLead.phone}\nAddress: ${d.address || "N/A"}\n\nThis will queue the SingleTenant-Master Auto-Provisioner.`
      );
      if (!ok) return;
      buildSiteBtn.disabled = true;
      buildSiteBtn.textContent = "⏳ Queuing...";
      const res = await chrome.runtime.sendMessage({
        type: "UPDATE_AUTOMATION_STATE",
        action: "approve_provision",
        leadId: activeLead._id,
      });
      buildSiteBtn.disabled = false;
      if (res?.ok && res.data?.lead) {
        activeLead = res.data.lead;
        syncLeadAiButtons();
        showToast("🚀 Queued for Auto-Provisioning! Worker will build & deploy automatically.");
      } else {
        buildSiteBtn.textContent = "🚀 Build Site";
        showToast(res?.data?.message || "Failed to queue build", true);
      }
    });

    const autoQueueBtn = widget.querySelector("#jp-wa-auto-queue-btn");
    autoQueueBtn.addEventListener("click", () => {
      if (typeof triggerAutoQueueProcess === "function") triggerAutoQueueProcess();
    });

    const detailsBtn = widget.querySelector("#jp-wa-details-btn");
    detailsBtn.addEventListener("click", () => {
      toggleLeadDetailsDrawer();
    });

    const billsBtn = widget.querySelector("#jp-wa-bills-btn");
    billsBtn.addEventListener("click", () => {
      toggleBillsDrawer();
    });

    const alertBtn = widget.querySelector("#jp-wa-alert-btn");
    alertBtn.addEventListener("click", () => {
      const alertInfo = getDueOrRenewalAlert(activeLead);
      if (alertInfo?.reminderText) {
        insertTextIntoWhatsAppComposer(alertInfo.reminderText);
        showToast("✓ Reminder pasted into chat — press Enter to send!");
      }
    });

    const repliesBtn = widget.querySelector("#jp-wa-replies-btn");
    repliesBtn.addEventListener("click", () => {
      toggleQuickRepliesDrawer();
    });

    const aiReplyBtn = widget.querySelector("#jp-wa-ai-reply-btn");
    aiReplyBtn.addEventListener("click", async () => {
      const messages = extractRecentChatMessages(6);
      aiReplyBtn.disabled = true;
      aiReplyBtn.textContent = "✨ Thinking...";
      const res = await chrome.runtime.sendMessage({
        type: "GENERATE_AI_REPLY",
        messages,
        lead: activeLead,
      });
      aiReplyBtn.disabled = false;
      aiReplyBtn.textContent = "✨ AI Reply";

      if (res?.ok && res.data?.reply) {
        insertTextIntoWhatsAppComposer(res.data.reply);
        showToast("✓ AI Reply pasted — review & press Enter!");
      } else {
        showToast(res?.data?.message || "Failed to generate AI reply", true);
      }
    });

    const updatesBtn = widget.querySelector("#jp-wa-web-updates-btn");
    updatesBtn.addEventListener("click", () => {
      toggleUpdatesDrawer();
    });

    const newBillBtn = widget.querySelector("#jp-wa-new-bill-btn");
    newBillBtn.addEventListener("click", () => {
      toggleCreateBillDrawer();
    });

    return widget;
  }

  function closeAllDrawers(exceptId = "") {
    [
      "jp-wa-add-lead-drawer",
      "jp-wa-details-drawer",
      "jp-wa-bills-drawer",
      "jp-wa-create-bill-drawer",
      "jp-wa-replies-drawer",
      "jp-wa-updates-drawer",
    ].forEach(
      (id) => {
        if (id !== exceptId) {
          document.getElementById(id)?.remove();
        }
      }
    );
  }

  function updateBillsButton() {
    const widget = ensureFloatingWidget();
    const billsBtn = widget.querySelector("#jp-wa-bills-btn");
    if (!billsBtn) return;

    if (activeBillSummary && activeBillSummary.count > 0) {
      billsBtn.style.display = "inline-block";
      if (activeBillSummary.totalDue > 0) {
        billsBtn.style.background = "#b45309";
        billsBtn.textContent = `🧾 ${activeBillSummary.count} • Due ৳${activeBillSummary.totalDue.toLocaleString()}`;
      } else {
        billsBtn.style.background = "#047857";
        billsBtn.textContent = `🧾 ${activeBillSummary.count} • Paid ✓`;
      }
    } else {
      billsBtn.style.display = "none";
    }
  }

  function toggleBillsDrawer() {
    const existing = document.getElementById("jp-wa-bills-drawer");
    if (existing) {
      existing.remove();
      return;
    }
    if (!activeBillSummary || activeBillSummary.count === 0) return;
    closeAllDrawers("jp-wa-bills-drawer");

    const drawer = document.createElement("div");
    drawer.id = "jp-wa-bills-drawer";
    Object.assign(drawer.style, {
      position: "fixed",
      top: "112px",
      right: "18px",
      zIndex: "99999",
      width: "355px",
      maxHeight: "430px",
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

    const billsHtml = (activeBillSummary.bills || [])
      .map((bill) => {
        const cur = bill.currency === "USD" ? "$" : "৳";
        const dateStr = bill.date ? new Date(bill.date).toLocaleDateString("en-GB") : "";
        const isDue = bill.currentBillDue > 0 && bill.status !== "Fraud";
        const payments = Array.isArray(bill.payments) ? bill.payments : [];
        const progressPct = bill.gTotal > 0 ? Math.min(100, Math.round((bill.cashIn / bill.gTotal) * 100)) : 0;

        let runningPaid = 0;
        const enrichedPayments = payments.map((p, idx) => {
          runningPaid += Number(p.amount || 0);
          return {
            ...p,
            installNum: idx + 1,
            paidSoFar: runningPaid,
            remainingAfter: Math.max(0, Number(bill.gTotal || 0) - runningPaid),
          };
        });
        const installmentsHtml = enrichedPayments
          .slice()
          .reverse()
          .map((p, revIdx) => {
            const pDate = p.date
              ? new Date(p.date).toLocaleString("en-GB", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "";
            return `
              <div style="background:#0f172a;border:1px solid #334155;border-radius:7px;padding:6px 8px;margin-top:5px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                  <div style="font-size:10.5px;font-weight:700;color:#e2e8f0;">
                    #${p.installNum} ${p.note || "Payment"}
                    ${revIdx === 0 ? `<span style="background:#065f46;color:#a7f3d0;padding:1px 4px;border-radius:4px;font-size:9px;margin-left:3px;">Latest</span>` : ""}
                    <span style="background:#1e293b;color:#94a3b8;padding:1px 4px;border-radius:4px;font-size:9px;margin-left:3px;">${p.method || "Cash"}</span>
                  </div>
                  <span style="color:#4ade80;font-weight:700;font-size:11px;">+${cur}${Number(p.amount || 0).toLocaleString()}</span>
                </div>
                <div style="font-size:9.5px;color:#94a3b8;margin-top:2px;">
                  ${pDate} • Paid so far: ${cur}${p.paidSoFar.toLocaleString()} • Due: <span style="color:${p.remainingAfter > 0 ? "#f87171" : "#4ade80"};">${cur}${p.remainingAfter.toLocaleString()}</span>
                </div>
                <div style="display:flex;gap:4px;margin-top:5px;">
                  <button type="button" class="jp-bill-receipt-btn" data-bill-id="${bill._id}" data-inst="${p.installNum}" style="background:#1e293b;color:#e2e8f0;border:1px solid #475569;border-radius:5px;padding:3px 7px;font-size:9.5px;font-weight:700;cursor:pointer;">
                    🖨️ Receipt PDF
                  </button>
                  <button type="button" class="jp-bill-send-receipt-btn" data-bill-id="${bill._id}" data-inst="${p.installNum}" style="background:#0369a1;color:#fff;border:none;border-radius:5px;padding:3px 7px;font-size:9.5px;font-weight:700;cursor:pointer;">
                    📤 Send Receipt
                  </button>
                </div>
              </div>
            `;
          })
          .join("");
        return `
          <div style="background:#202c33;border:1px solid #334155;border-radius:8px;padding:9px;margin-bottom:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <a href="${bill.shareUrl}" target="_blank" rel="noopener noreferrer" style="font-weight:700;color:#38bdf8;text-decoration:none;font-size:12px;">
                #${bill.invoiceNo}
              </a>
              <span style="font-size:10px;font-weight:700;padding:2px 6px;border-radius:999px;background:${isDue ? "#991b1b" : "#065f46"};color:${isDue ? "#fecaca" : "#a7f3d0"};">
                ${bill.status}
              </span>
            </div>
            <div style="font-size:10px;color:#94a3b8;margin-top:2px;">${bill.clientName || ""} • ${dateStr}</div>
            <div style="display:flex;justify-content:space-between;margin-top:6px;font-size:11px;background:#0f172a;padding:5px 7px;border-radius:6px;">
              <span>Total: <strong>${cur}${bill.gTotal.toLocaleString()}</strong></span>
              <span style="color:#4ade80;">Paid: <strong>${cur}${bill.cashIn.toLocaleString()}</strong></span>
              <span style="color:${isDue ? "#f87171" : "#4ade80"};">Due: <strong>${cur}${bill.currentBillDue.toLocaleString()}</strong></span>
            </div>
            <div style="display:flex;gap:5px;margin-top:7px;">
              <button type="button" class="jp-bill-copy-link" data-url="${bill.shareUrl}" data-inv="${bill.invoiceNo}" style="flex:1;background:#334155;color:#f8fafc;border:none;border-radius:6px;padding:5px;font-size:10px;font-weight:700;cursor:pointer;">
                📋 Copy Link
              </button>
              <button type="button" class="jp-bill-send-link" data-url="${bill.shareUrl}" data-inv="${bill.invoiceNo}" data-total="${bill.gTotal}" data-paid="${bill.cashIn}" data-due="${bill.currentBillDue}" data-cur="${cur}" style="flex:1;background:#0284c7;color:#fff;border:none;border-radius:6px;padding:5px;font-size:10px;font-weight:700;cursor:pointer;">
                📤 Send Link
              </button>
              <button type="button" class="jp-bill-edit-btn" data-id="${bill._id}" style="background:#4f46e5;color:#fff;border:none;border-radius:6px;padding:5px 7px;font-size:10px;font-weight:700;cursor:pointer;">
                ✏️ Edit
              </button>
              <button type="button" class="jp-bill-history-toggle" data-id="${bill._id}" style="background:#334155;color:#e2e8f0;border:none;border-radius:6px;padding:5px 7px;font-size:10px;font-weight:700;cursor:pointer;">
                📜 History (${payments.length})
              </button>
              ${
                isDue
                  ? `<button type="button" class="jp-bill-pay-toggle" data-id="${bill._id}" style="flex:1;background:#16a34a;color:#fff;border:none;border-radius:6px;padding:5px;font-size:10px;font-weight:700;cursor:pointer;">
                      💵 Collect Pay
                    </button>`
                  : ""
              }
            </div>
            <div id="jp-bill-history-${bill._id}" style="display:none;margin-top:7px;padding-top:7px;border-top:1px solid #334155;">
              <div style="display:flex;justify-content:space-between;font-size:10px;color:#94a3b8;margin-bottom:3px;">
                <span>Payment Progress</span>
                <strong style="color:#4ade80;">${progressPct}%</strong>
              </div>
              <div style="height:5px;background:#0f172a;border-radius:999px;overflow:hidden;margin-bottom:6px;">
                <div style="height:100%;width:${progressPct}%;background:#16a34a;"></div>
              </div>
              ${installmentsHtml || `<div style="font-size:10.5px;color:#94a3b8;text-align:center;padding:4px;">No payments recorded yet</div>`}
            </div>
            ${
              isDue
                ? `<div id="jp-bill-pay-form-${bill._id}" style="display:none;margin-top:7px;padding-top:7px;border-top:1px solid #334155;flex-direction:column;gap:5px;">
                    <div style="display:flex;gap:5px;">
                      <input type="number" class="jp-pay-amt" value="${bill.currentBillDue}" placeholder="Amount" style="flex:1;padding:5px 7px;border-radius:6px;border:1px solid #475569;background:#0f172a;color:#fff;font-size:11px;" />
                      <select class="jp-pay-method" style="width:95px;padding:5px;border-radius:6px;border:1px solid #475569;background:#0f172a;color:#fff;font-size:11px;">
                        <option value="bKash">bKash</option>
                        <option value="Nagad">Nagad</option>
                        <option value="Bank">Bank</option>
                        <option value="Cash">Cash</option>
                      </select>
                    </div>
                    <input type="text" class="jp-pay-note" placeholder="Note (e.g. TrxID / partial payment)" style="width:100%;padding:5px 7px;border-radius:6px;border:1px solid #475569;background:#0f172a;color:#fff;font-size:11px;" />
                    <button type="button" class="jp-bill-pay-submit" data-id="${bill._id}" data-inv="${bill.invoiceNo}" style="background:#25d366;color:#052e16;border:none;border-radius:6px;padding:6px;font-size:11px;font-weight:700;cursor:pointer;">
                      Save Payment
                    </button>
                  </div>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    drawer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid #2a3942;padding-bottom:6px;gap:6px;">
        <strong style="color:#25d366;">🧾 Client Invoices (${activeBillSummary.count})</strong>
        <div style="display:flex;align-items:center;gap:6px;">
          <button id="jp-bills-open-create" type="button" style="background:#2563eb;color:#fff;border:none;border-radius:6px;padding:3px 7px;font-size:10.5px;font-weight:700;cursor:pointer;">+ New Invoice</button>
          <button id="jp-close-bills" style="background:transparent;border:none;color:#8696a0;cursor:pointer;font-size:14px;">✕</button>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;background:#0f172a;border-radius:8px;padding:7px 9px;margin-bottom:9px;font-size:11px;">
        <span>Billed: <strong>৳${activeBillSummary.totalBilled.toLocaleString()}</strong></span>
        <span style="color:#4ade80;">Paid: <strong>৳${activeBillSummary.totalPaid.toLocaleString()}</strong></span>
        <span style="color:${activeBillSummary.totalDue > 0 ? "#f87171" : "#4ade80"};">Due: <strong>৳${activeBillSummary.totalDue.toLocaleString()}</strong></span>
      </div>
      ${billsHtml}
    `;

    document.body.appendChild(drawer);
    drawer.querySelector("#jp-close-bills")?.addEventListener("click", () => drawer.remove());
    drawer.querySelector("#jp-bills-open-create")?.addEventListener("click", () => {
      drawer.remove();
      toggleCreateBillDrawer();
    });

    drawer.querySelectorAll(".jp-bill-copy-link").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const url = btn.getAttribute("data-url") || "";
        if (!url) return;
        await navigator.clipboard.writeText(url).catch(() => {});
        showToast(`✓ Copied invoice link (#${btn.getAttribute("data-inv")})`);
      });
    });

    drawer.querySelectorAll(".jp-bill-send-link").forEach((btn) => {
      btn.addEventListener("click", () => {
        const inv = btn.getAttribute("data-inv") || "";
        const foundBill = (activeBillSummary?.bills || []).find((b) => String(b.invoiceNo) === String(inv));
        const billObj = foundBill || {
          invoiceNo: inv,
          shareUrl: btn.getAttribute("data-url") || "",
          gTotal: Number(btn.getAttribute("data-total") || 0),
          cashIn: Number(btn.getAttribute("data-paid") || 0),
          currentBillDue: Number(btn.getAttribute("data-due") || 0),
          currency: btn.getAttribute("data-cur") === "$" ? "USD" : "BDT",
        };
        insertTextIntoWhatsAppComposer(buildBillInvoiceMessage(billObj));
        drawer.remove();
        showToast(`✓ Invoice #${inv} message pasted into chat!`);
      });
    });

    drawer.querySelectorAll(".jp-bill-edit-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-id");
        const foundBill = (activeBillSummary?.bills || []).find((b) => String(b._id) === String(id));
        if (foundBill) {
          drawer.remove();
          toggleCreateBillDrawer(foundBill);
        }
      });
    });

    drawer.querySelectorAll(".jp-bill-history-toggle").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-id");
        const histEl = drawer.querySelector(`#jp-bill-history-${id}`);
        if (histEl) {
          histEl.style.display = histEl.style.display === "block" ? "none" : "block";
        }
      });
    });

    drawer.querySelectorAll(".jp-bill-receipt-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const billId = btn.getAttribute("data-bill-id");
        const instNum = Number(btn.getAttribute("data-inst") || 1);
        const bill = (activeBillSummary?.bills || []).find((b) => String(b._id) === String(billId));
        if (!bill?.shareUrl) return;
        const sep = bill.shareUrl.includes("?") ? "&" : "?";
        window.open(`${bill.shareUrl}${sep}downloadReceipt=${instNum}`, "_blank", "noopener,noreferrer");
        showToast(`✓ Downloading official Money Receipt PDF (#${bill.invoiceNo} - #${instNum})...`);
      });
    });

    drawer.querySelectorAll(".jp-bill-send-receipt-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const billId = btn.getAttribute("data-bill-id");
        const instNum = Number(btn.getAttribute("data-inst") || 1);
        const bill = (activeBillSummary?.bills || []).find((b) => String(b._id) === String(billId));
        if (!bill) return;
        const payments = Array.isArray(bill.payments) ? bill.payments : [];
        let paidSoFar = 0;
        let targetPay = null;
        for (let i = 0; i < payments.length; i++) {
          paidSoFar += Number(payments[i].amount || 0);
          if (i + 1 === instNum) {
            targetPay = payments[i];
            break;
          }
        }
        if (!targetPay) return;
        const cur = bill.currency === "USD" ? "$" : "৳";
        const remainingDue = Math.max(0, Number(bill.gTotal || 0) - paidSoFar);
        const msg = [
          `আসসালামু আলাইকুম ${bill.clientName || ""}!`,
          `আপনার ইনভয়েস #${bill.invoiceNo}-এর পেমেন্ট রিসিট (কিস্তি #${instNum}):`,
          `• প্রাপ্ত টাকা: *${cur}${Number(targetPay.amount || 0).toLocaleString()}* (${targetPay.method || "Cash"})`,
          `• মোট বিল: ${cur}${Number(bill.gTotal || 0).toLocaleString()}`,
          `• মোট পরিশোধিত: ${cur}${paidSoFar.toLocaleString()}`,
          `• অবশিষ্ট বকেয়া: *${cur}${remainingDue.toLocaleString()}*`,
          `ইনভয়েস লিংক: ${bill.shareUrl}`,
          `ধন্যবাদ — JIA Pixel`,
        ].join("\n");
        insertTextIntoWhatsAppComposer(msg);
        drawer.remove();
        showToast(`✓ Payment Receipt #${instNum} pasted into chat!`);
      });
    });

    drawer.querySelectorAll(".jp-bill-pay-toggle").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-id");
        const formEl = drawer.querySelector(`#jp-bill-pay-form-${id}`);
        if (formEl) {
          formEl.style.display = formEl.style.display === "flex" ? "none" : "flex";
        }
      });
    });

    drawer.querySelectorAll(".jp-bill-pay-submit").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const billId = btn.getAttribute("data-id");
        const inv = btn.getAttribute("data-inv");
        const formEl = drawer.querySelector(`#jp-bill-pay-form-${billId}`);
        const amount = Number(formEl?.querySelector(".jp-pay-amt")?.value || 0);
        const method = formEl?.querySelector(".jp-pay-method")?.value || "bKash";
        const note = formEl?.querySelector(".jp-pay-note")?.value || "";

        if (amount <= 0) {
          showToast("Enter a valid payment amount", true);
          return;
        }

        btn.disabled = true;
        btn.textContent = "Saving...";
        const res = await chrome.runtime.sendMessage({
          type: "RECORD_BILL_PAYMENT",
          billId,
          amount,
          method,
          note,
          phone: lastActivePhone,
        });

        if (res?.ok && res.data?.ok) {
          if (res.data.billSummary) {
            activeBillSummary = res.data.billSummary;
            updateBillsButton();
          }
          drawer.remove();
          showToast(`✓ Payment ৳${amount} recorded for #${inv}!`);
          toggleBillsDrawer();
        } else {
          btn.disabled = false;
          btn.textContent = "Save Payment";
          showToast(res?.data?.message || "Failed to record payment", true);
        }
      });
    });
  }

  function toggleCreateBillDrawer(existingBill = null) {
    const existing = document.getElementById("jp-wa-create-bill-drawer");
    if (existing) {
      existing.remove();
      if (!existingBill) return;
    }
    closeAllDrawers("jp-wa-create-bill-drawer");

    const isEdit = !!(existingBill && existingBill._id);
    const cleanPhone =
      lastActivePhone && !lastActivePhone.startsWith("__name__:")
        ? formatCopyableContact(lastActivePhone)
        : "";
    const defaultName = isEdit
      ? existingBill.clientName || ""
      : activeLead?.name || getActiveChatDisplayName() || cleanPhone || "";
    const defaultBiz = isEdit ? existingBill.businessName || "" : "";
    const defaultPhone = isEdit ? existingBill.clientPhone || cleanPhone : cleanPhone;
    const defaultEmail = isEdit ? existingBill.clientEmail || "" : activeLead?.email || "";
    const defaultAddress = isEdit ? existingBill.clientAddress || "Bangladesh" : "Bangladesh";
    const defaultCurrency = isEdit ? existingBill.currency || "BDT" : "BDT";
    const defaultService = isEdit ? Number(existingBill.serviceCharge || 0) : 0;
    const defaultDiscType = isEdit ? existingBill.discountType || "fixed" : "fixed";
    const defaultDiscVal = isEdit ? Number(existingBill.discountValue || 0) : 0;
    const defaultPrevDue = isEdit ? Number(existingBill.prevDue || 0) : 0;
    const defaultCashIn = isEdit ? Number(existingBill.cashIn || 0) : 0;
    const defaultRenewDate = isEdit ? existingBill.renewDate || "" : "";
    const defaultRenewFee = isEdit ? Number(existingBill.renewFee || 0) : 0;
    const defaultNote = isEdit ? existingBill.adminNote || "" : "";
    const defaultPrice = Number(activeLead?.price || 3500);

    const drawer = document.createElement("div");
    drawer.id = "jp-wa-create-bill-drawer";
    Object.assign(drawer.style, {
      position: "fixed",
      top: "110px",
      right: "18px",
      zIndex: "99999",
      width: "395px",
      maxWidth: "calc(100vw - 36px)",
      maxHeight: "min(560px, calc(100vh - 135px))",
      overflowY: "auto",
      background: "#111b21",
      color: "#e9edef",
      border: "1px solid #2a3942",
      borderRadius: "12px",
      padding: "12px",
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: "12px",
      boxShadow: "0 12px 32px rgba(0,0,0,0.5)",
    });

    const inpStyle =
      "width:100%;box-sizing:border-box;padding:5px 7px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:11.5px;";
    const lblStyle = "font-size:10px;color:#8696a0;margin-bottom:2px;display:block;";

    drawer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid #2a3942;padding-bottom:6px;">
        <strong style="color:#38bdf8;font-size:13px;">${isEdit ? `✏️ Edit Invoice #${existingBill.invoiceNo}` : "🧾 Create New Invoice (Manage Bills)"}</strong>
        <button id="jp-close-create-bill" type="button" style="background:transparent;border:none;color:#8696a0;cursor:pointer;font-size:15px;">✕</button>
      </div>

      <div style="display:flex;flex-direction:column;gap:7px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <div>
            <label style="${lblStyle}">Client Name *</label>
            <input id="jp-cb-name" type="text" value="${defaultName.replace(/"/g, "&quot;")}" placeholder="Full name" style="${inpStyle}" />
          </div>
          <div>
            <label style="${lblStyle}">Business Name</label>
            <input id="jp-cb-biz" type="text" value="${defaultBiz.replace(/"/g, "&quot;")}" placeholder="Optional" style="${inpStyle}" />
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <div>
            <label style="${lblStyle}">WhatsApp # / @user (comma for multiple) *</label>
            <input id="jp-cb-phone" type="text" value="${defaultPhone.replace(/"/g, "&quot;")}" placeholder="017..., @username" style="${inpStyle}" />
          </div>
          <div>
            <label style="${lblStyle}">Client Email(s) (comma for multiple)</label>
            <input id="jp-cb-email" type="text" value="${defaultEmail.replace(/"/g, "&quot;")}" placeholder="a@gmail.com, b@gmail.com" style="${inpStyle}" />
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 90px;gap:6px;">
          <div>
            <label style="${lblStyle}">Client Address</label>
            <input id="jp-cb-addr" type="text" value="${defaultAddress.replace(/"/g, "&quot;")}" placeholder="Billing address" style="${inpStyle}" />
          </div>
          <div>
            <label style="${lblStyle}">Currency</label>
            <select id="jp-cb-currency" style="${inpStyle}">
              <option value="BDT" ${defaultCurrency === "BDT" ? "selected" : ""}>BDT (৳)</option>
              <option value="USD" ${defaultCurrency === "USD" ? "selected" : ""}>USD ($)</option>
            </select>
          </div>
        </div>

        <div style="background:#0b141a;border:1px solid #1f2c34;border-radius:8px;padding:7px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
            <span style="font-size:11px;font-weight:700;color:#cbd5e1;">Invoice Items *</span>
            <button id="jp-cb-add-item" type="button" style="background:#1e293b;color:#38bdf8;border:1px solid #334155;border-radius:5px;padding:2px 6px;font-size:10px;font-weight:700;cursor:pointer;">+ Add Item</button>
          </div>
          <div id="jp-cb-items-list" style="display:flex;flex-direction:column;gap:5px;"></div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
          <div>
            <label style="${lblStyle}">Maintenance</label>
            <input id="jp-cb-service" type="number" min="0" value="${defaultService}" style="${inpStyle}" />
          </div>
          <div>
            <label style="${lblStyle}">Discount Type</label>
            <select id="jp-cb-disc-type" style="${inpStyle}">
              <option value="fixed" ${defaultDiscType === "fixed" ? "selected" : ""}>Fixed</option>
              <option value="percentage" ${defaultDiscType === "percentage" ? "selected" : ""}>Percent %</option>
            </select>
          </div>
          <div>
            <label style="${lblStyle}">Discount Val</label>
            <input id="jp-cb-disc-val" type="number" min="0" value="${defaultDiscVal}" style="${inpStyle}" />
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">
          <div>
            <label style="${lblStyle}">Prev Due</label>
            <input id="jp-cb-prevdue" type="number" min="0" value="${defaultPrevDue}" style="${inpStyle}" />
          </div>
          <div>
            <label style="${lblStyle}">Cash In / Paid</label>
            <input id="jp-cb-cashin" type="number" min="0" value="${defaultCashIn}" style="${inpStyle}" />
          </div>
          <div>
            <label style="${lblStyle}">Pay Method</label>
            <select id="jp-cb-method" style="${inpStyle}">
              <option value="bKash">bKash</option>
              <option value="Bank Transfer">Bank</option>
              <option value="Nagad">Nagad</option>
              <option value="Cash">Cash</option>
              <option value="Rocket">Rocket</option>
            </select>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <div>
            <label style="${lblStyle}">Renew Date (Optional)</label>
            <input id="jp-cb-renewdate" type="date" value="${defaultRenewDate}" style="${inpStyle}" />
          </div>
          <div>
            <label style="${lblStyle}">Renewal Fee</label>
            <input id="jp-cb-renewfee" type="number" min="0" value="${defaultRenewFee}" style="${inpStyle}" />
          </div>
        </div>

        <div>
          <label style="${lblStyle}">Internal Admin Note (Hidden from Client)</label>
          <textarea id="jp-cb-note" rows="2" placeholder="Optional internal note..." style="${inpStyle}resize:vertical;">${defaultNote.replace(/</g, "&lt;")}</textarea>
        </div>

        <div id="jp-cb-summary" style="background:#0f172a;border:1px solid #1e293b;border-radius:8px;padding:7px 9px;display:flex;justify-content:space-between;align-items:center;font-size:11px;">
          <span>Total: <strong id="jp-cb-gtotal" style="color:#38bdf8;">৳0</strong></span>
          <span>Paid: <strong id="jp-cb-paid-lbl" style="color:#4ade80;">৳0</strong></span>
          <span>Due: <strong id="jp-cb-due-lbl" style="color:#f87171;">৳0</strong></span>
        </div>

        <label style="display:flex;align-items:center;gap:6px;font-size:11px;color:#cbd5e1;cursor:pointer;">
          <input id="jp-cb-autopaste" type="checkbox" ${isEdit ? "" : "checked"} />
          Save করেই Invoice Link ও পেমেন্ট তথ্য চ্যাটে পেস্ট করো
        </label>

        <button id="jp-cb-submit" type="button" style="background:${isEdit ? "#4f46e5" : "#2563eb"};color:#fff;border:none;border-radius:8px;padding:8px;font-weight:700;font-size:12px;cursor:pointer;">
          ${isEdit ? "✓ Update Invoice" : "✓ Create & Save Invoice"}
        </button>
      </div>
    `;

    document.body.appendChild(drawer);
    drawer.querySelector("#jp-close-create-bill")?.addEventListener("click", () => drawer.remove());

    const itemsListEl = drawer.querySelector("#jp-cb-items-list");

    function recalcSummary() {
      const cur = drawer.querySelector("#jp-cb-currency").value === "USD" ? "$" : "৳";
      let subtotal = 0;
      itemsListEl.querySelectorAll(".jp-cb-item-row").forEach((row) => {
        const qty = Math.max(1, Number(row.querySelector(".jp-cb-qty").value || 1));
        const price = Math.max(0, Number(row.querySelector(".jp-cb-price").value || 0));
        subtotal += qty * price;
      });
      const service = Math.max(0, Number(drawer.querySelector("#jp-cb-service").value || 0));
      const discType = drawer.querySelector("#jp-cb-disc-type").value;
      const discVal = Math.max(0, Number(drawer.querySelector("#jp-cb-disc-val").value || 0));
      const disc =
        discType === "percentage"
          ? Math.round(((subtotal + service) * discVal) / 100)
          : Math.min(subtotal + service, discVal);
      const prevDue = Math.max(0, Number(drawer.querySelector("#jp-cb-prevdue").value || 0));
      const gTotal = Math.max(0, subtotal + service - disc) + prevDue;
      const cashIn = Math.max(0, Number(drawer.querySelector("#jp-cb-cashin").value || 0));
      const due = Math.max(0, gTotal - cashIn);

      drawer.querySelector("#jp-cb-gtotal").textContent = `${cur}${gTotal.toLocaleString()}`;
      drawer.querySelector("#jp-cb-paid-lbl").textContent = `${cur}${cashIn.toLocaleString()}`;
      drawer.querySelector("#jp-cb-due-lbl").textContent = `${cur}${due.toLocaleString()}`;
    }

    function addItemRow(desc = "", qty = 1, price = 0) {
      const row = document.createElement("div");
      row.className = "jp-cb-item-row";
      row.style.cssText = "display:grid;grid-template-columns:1fr 48px 76px 22px;gap:4px;align-items:center;";
      row.innerHTML = `
        <input type="text" class="jp-cb-desc" value="${String(desc).replace(/"/g, "&quot;")}" placeholder="Service / Website..." style="${inpStyle}" />
        <input type="number" class="jp-cb-qty" min="1" value="${qty}" title="Qty" style="${inpStyle}" />
        <input type="number" class="jp-cb-price" min="0" value="${price}" title="Price" style="${inpStyle}" />
        <button type="button" class="jp-cb-rm" title="Remove" style="background:transparent;border:none;color:#f87171;cursor:pointer;font-size:13px;padding:0;">✕</button>
      `;
      row.querySelector(".jp-cb-qty").addEventListener("input", recalcSummary);
      row.querySelector(".jp-cb-price").addEventListener("input", recalcSummary);
      row.querySelector(".jp-cb-rm").addEventListener("click", () => {
        if (itemsListEl.querySelectorAll(".jp-cb-item-row").length > 1) {
          row.remove();
          recalcSummary();
        }
      });
      itemsListEl.appendChild(row);
      recalcSummary();
    }

    if (isEdit && Array.isArray(existingBill.items) && existingBill.items.length > 0) {
      existingBill.items.forEach((it) => addItemRow(it.name || it.description || "", it.quantity || 1, it.price || 0));
    } else {
      addItemRow("E-Commerce Website Package", 1, defaultPrice);
    }

    drawer.querySelector("#jp-cb-add-item").addEventListener("click", () => addItemRow("", 1, 0));
    ["#jp-cb-currency", "#jp-cb-service", "#jp-cb-disc-type", "#jp-cb-disc-val", "#jp-cb-prevdue", "#jp-cb-cashin"].forEach(
      (sel) => {
        drawer.querySelector(sel)?.addEventListener("input", recalcSummary);
        drawer.querySelector(sel)?.addEventListener("change", recalcSummary);
      }
    );

    drawer.querySelector("#jp-cb-submit").addEventListener("click", async () => {
      const clientName = drawer.querySelector("#jp-cb-name").value.trim();
      const businessName = drawer.querySelector("#jp-cb-biz").value.trim();
      const clientPhone = drawer.querySelector("#jp-cb-phone").value.trim();
      const clientEmail = drawer.querySelector("#jp-cb-email").value.trim();
      const clientAddress = drawer.querySelector("#jp-cb-addr").value.trim() || "Bangladesh";
      const currency = drawer.querySelector("#jp-cb-currency").value;
      const serviceCharge = Number(drawer.querySelector("#jp-cb-service").value || 0);
      const discountType = drawer.querySelector("#jp-cb-disc-type").value;
      const discountValue = Number(drawer.querySelector("#jp-cb-disc-val").value || 0);
      const prevDue = Number(drawer.querySelector("#jp-cb-prevdue").value || 0);
      const cashIn = Number(drawer.querySelector("#jp-cb-cashin").value || 0);
      const paymentMethod = drawer.querySelector("#jp-cb-method").value;
      const renewDate = drawer.querySelector("#jp-cb-renewdate").value || "";
      const renewFee = Number(drawer.querySelector("#jp-cb-renewfee").value || 0);
      const adminNote = drawer.querySelector("#jp-cb-note").value.trim();
      const autoPaste = drawer.querySelector("#jp-cb-autopaste").checked;

      const items = [];
      itemsListEl.querySelectorAll(".jp-cb-item-row").forEach((row) => {
        const name = row.querySelector(".jp-cb-desc").value.trim();
        const quantity = Math.max(1, Number(row.querySelector(".jp-cb-qty").value || 1));
        const price = Math.max(0, Number(row.querySelector(".jp-cb-price").value || 0));
        if (name) items.push({ name, description: name, quantity, price });
      });

      if (!clientName || !clientPhone || items.length === 0) {
        showToast("Client name, WhatsApp #/@username, and at least 1 item required", true);
        return;
      }

      const btn = drawer.querySelector("#jp-cb-submit");
      btn.disabled = true;
      btn.textContent = isEdit ? "Updating Invoice..." : "Creating Invoice...";

      const res = await chrome.runtime.sendMessage({
        type: isEdit ? "UPDATE_BILL_ON_WEBSITE" : "CREATE_BILL_ON_WEBSITE",
        payload: {
          ...(isEdit ? { billId: existingBill._id, activePhone: lastActivePhone } : {}),
          clientName,
          businessName,
          clientPhone,
          clientEmail,
          clientAddress,
          currency,
          items,
          serviceCharge,
          discountType,
          discountValue,
          prevDue,
          cashIn,
          paymentMethod,
          renewDate: renewDate || undefined,
          renewFee,
          adminNote,
        },
      });

      if (res?.ok && res.data?.ok && res.data.bill) {
        const b = res.data.bill;
        if (res.data.billSummary) {
          activeBillSummary = res.data.billSummary;
          updateBillsButton();
        }
        drawer.remove();
        showToast(isEdit ? `✓ Invoice #${b.invoiceNo} updated!` : `✓ Invoice #${b.invoiceNo} created in Manage Bills!`);

        if (autoPaste) {
          insertTextIntoWhatsAppComposer(
            buildBillInvoiceMessage({
              ...b,
              clientName,
              items,
            })
          );
        }
      } else {
        btn.disabled = false;
        btn.textContent = isEdit ? "✓ Update Invoice" : "✓ Create & Save Invoice";
        showToast(res?.data?.message || (isEdit ? "Failed to update invoice" : "Failed to create invoice"), true);
      }
    });
  }

  function toggleQuickRepliesDrawer() {
    const existing = document.getElementById("jp-wa-replies-drawer");
    if (existing) {
      existing.remove();
      return;
    }
    closeAllDrawers("jp-wa-replies-drawer");

    const replies = Array.isArray(config?.quickReplies) ? config.quickReplies : [];
    const drawer = document.createElement("div");
    drawer.id = "jp-wa-replies-drawer";
    Object.assign(drawer.style, {
      position: "fixed",
      top: "112px",
      right: "18px",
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

    drawer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid #2a3942;padding-bottom:6px;">
        <strong style="color:#38bdf8;">⚡ Quick Reply Templates</strong>
        <button id="jp-close-replies" style="background:transparent;border:none;color:#8696a0;cursor:pointer;font-size:14px;">✕</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;">
        ${replies
          .map(
            (r, i) => `
          <button type="button" data-idx="${i}" class="jp-qr-item" style="text-align:left;background:#202c33;color:#e9edef;border:1px solid #334155;border-radius:8px;padding:8px;cursor:pointer;">
            <div style="font-weight:700;color:#25d366;font-size:11px;margin-bottom:3px;">${r.label}</div>
            <div style="color:#cbd5e1;font-size:11px;white-space:pre-line;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${r.text}</div>
          </button>
        `
          )
          .join("")}
      </div>
    `;

    document.body.appendChild(drawer);
    drawer.querySelector("#jp-close-replies")?.addEventListener("click", () => drawer.remove());
    drawer.querySelectorAll(".jp-qr-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-idx"));
        const item = replies[idx];
        if (item?.text) {
          insertTextIntoWhatsAppComposer(item.text);
          drawer.remove();
          showToast(`✓ Inserted "${item.label}"`);
        }
      });
    });
  }

  function toggleLeadDetailsDrawer() {
    const existing = document.getElementById("jp-wa-details-drawer");
    if (existing) {
      existing.remove();
      return;
    }
    if (!activeLead || !lastActivePhone) return;
    closeAllDrawers("jp-wa-details-drawer");

    const renewVal = activeLead.renewDate
      ? new Date(activeLead.renewDate).toISOString().split("T")[0]
      : "";
    const alertInfo = getDueOrRenewalAlert(activeLead);

    const drawer = document.createElement("div");
    drawer.id = "jp-wa-details-drawer";
    Object.assign(drawer.style, {
      position: "fixed",
      top: "112px",
      right: "18px",
      zIndex: "99999",
      width: "320px",
      background: "#111b21",
      color: "#e9edef",
      border: "1px solid #2a3942",
      borderRadius: "12px",
      padding: "12px",
      fontFamily: "system-ui, -apple-system, sans-serif",
      fontSize: "12px",
      boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
    });

    drawer.style.width = "360px";
    drawer.style.maxHeight = "82vh";
    drawer.style.overflowY = "auto";
    drawer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid #2a3942;padding-bottom:6px;">
        <strong style="color:#25d366;">Edit Request Details & Note</strong>
        <button id="jp-close-details" style="background:transparent;border:none;color:#8696a0;cursor:pointer;font-size:14px;">✕</button>
      </div>
      <div style="background:#202c33;border-radius:8px;padding:7px 8px;margin-bottom:8px;font-size:11px;line-height:1.4;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <span style="background:#0f172a;padding:2px 6px;border-radius:4px;color:#38bdf8;">Source: ${activeLead.source || "N/A"}</span>
          <span style="background:#0f172a;padding:2px 6px;border-radius:4px;color:#4ade80;">Price: ৳${activeLead.price || 3500}</span>
          ${activeLead.purchaseEventSent ? `<span style="background:#064e3b;padding:2px 6px;border-radius:4px;color:#6ee7b7;">✓ FB Purchase Sent</span>` : ""}
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:7px;">
        <div style="display:flex;gap:6px;">
          <div style="flex:1;">
            <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Name</div>
            <input id="jp-det-name" type="text" value="${(activeLead.name || "").replace(/"/g, "&quot;")}" placeholder="Customer Name" style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;" />
          </div>
          <div style="flex:1;">
            <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Mobile Number</div>
            <input id="jp-det-phone" type="text" value="${(activeLead.phone || "").replace(/"/g, "&quot;")}" placeholder="017..., 016..." style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;" />
          </div>
        </div>
        <div style="display:flex;gap:6px;">
          <div style="flex:1;">
            <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Email Address</div>
            <input id="jp-det-email" type="email" value="${(activeLead.email || "").replace(/"/g, "&quot;")}" placeholder="email@example.com" style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;" />
          </div>
          <div style="flex:1;">
            <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Project Title</div>
            <input id="jp-det-project" type="text" value="${(activeLead.projectTitle || "").replace(/"/g, "&quot;")}" placeholder="Project Title" style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;" />
          </div>
        </div>
        <div>
          <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Credential Link (URL)</div>
          <input id="jp-det-credential" type="text" value="${(activeLead.credential || "").replace(/"/g, "&quot;")}" placeholder="https://..." style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;" />
        </div>
        <div>
          <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Quick Note</div>
          <textarea id="jp-det-note" rows="2" placeholder="e.g. শনিবার পেমেন্ট করবে..." style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;resize:vertical;">${activeLead.quickNote || ""}</textarea>
        </div>
        <div style="display:flex;gap:6px;">
          <div style="flex:1;">
            <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Paid Amount (৳)</div>
            <input id="jp-det-payment" type="number" value="${activeLead.payment ?? ""}" placeholder="0" style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;" />
          </div>
          <div style="flex:1;">
            <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Renew Fee (৳)</div>
            <input id="jp-det-renewfee" type="number" value="${activeLead.renewFee ?? ""}" placeholder="e.g. 500" style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;" />
          </div>
        </div>
        <div style="display:flex;gap:6px;">
          <div style="flex:1;">
            <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Renew Date</div>
            <input id="jp-det-renew" type="date" value="${renewVal}" style="width:100%;padding:5px 6px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:11px;" />
          </div>
          <div style="flex:1;">
            <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Payment Number / Ref</div>
            <input id="jp-det-paynum" type="text" value="${(activeLead.paymentNumber || "").replace(/"/g, "&quot;")}" placeholder="bKash/Nagad number" style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;" />
          </div>
        </div>
        <div style="display:flex;gap:6px;margin-top:4px;">
          <button id="jp-save-details" style="flex:1;background:#25d366;color:#052e16;border:none;border-radius:8px;padding:7px;font-weight:700;font-size:12px;cursor:pointer;">
            Save to JIA Pixel
          </button>
          ${
            alertInfo
              ? `<button id="jp-send-reminder-btn" style="background:#dc2626;color:#fff;border:none;border-radius:8px;padding:7px 9px;font-weight:700;font-size:11px;cursor:pointer;">Send Reminder</button>`
              : ""
          }
        </div>
      </div>
    `;

    document.body.appendChild(drawer);
    drawer.querySelector("#jp-close-details")?.addEventListener("click", () => drawer.remove());

    drawer.querySelector("#jp-send-reminder-btn")?.addEventListener("click", () => {
      if (alertInfo?.reminderText) {
        insertTextIntoWhatsAppComposer(alertInfo.reminderText);
        drawer.remove();
        showToast("✓ Reminder pasted into chat!");
      }
    });

    drawer.querySelector("#jp-save-details")?.addEventListener("click", async () => {
      const btn = drawer.querySelector("#jp-save-details");
      btn.disabled = true;
      btn.textContent = "Saving...";

      const rawPay = drawer.querySelector("#jp-det-payment").value.trim();
      const rawRenewFee = drawer.querySelector("#jp-det-renewfee").value.trim();
      const res = await chrome.runtime.sendMessage({
        type: "UPDATE_STATUS_ON_WEBSITE",
        phone: lastActivePhone,
        name: drawer.querySelector("#jp-det-name").value.trim(),
        updatedPhone: drawer.querySelector("#jp-det-phone").value.trim(),
        email: drawer.querySelector("#jp-det-email").value.trim(),
        projectTitle: drawer.querySelector("#jp-det-project").value.trim(),
        credential: drawer.querySelector("#jp-det-credential").value.trim(),
        quickNote: drawer.querySelector("#jp-det-note").value,
        payment: rawPay === "" ? 0 : Number(rawPay),
        renewFee: rawRenewFee === "" ? null : Number(rawRenewFee),
        paymentNumber: drawer.querySelector("#jp-det-paynum").value,
        renewDate: drawer.querySelector("#jp-det-renew").value || null,
      });

      if (res?.ok && res.data?.lead) {
        activeLead = res.data.lead;
        const alertBtn = document.querySelector("#jp-wa-alert-btn");
        const newAlert = getDueOrRenewalAlert(activeLead);
        if (alertBtn) {
          if (newAlert) {
            alertBtn.textContent = newAlert.badge;
            alertBtn.style.display = "inline-block";
          } else {
            alertBtn.style.display = "none";
          }
        }
        drawer.remove();
        showToast("✓ Saved Request Details to JIA Pixel!");
      } else {
        btn.disabled = false;
        btn.textContent = "Save to JIA Pixel";
        showToast(res?.data?.message || "Failed to save", true);
      }
    });
  }

  function toggleAddLeadDrawer() {
    let drawer = document.getElementById("jp-wa-add-lead-drawer");
    if (drawer) {
      drawer.remove();
      return;
    }

    if (!lastActivePhone && !getActiveChatDisplayName()) return;
    const cleanDrawerPhone = lastActivePhone.startsWith("__name__:") ? "" : lastActivePhone;
    const tail = normalizePhoneTail(cleanDrawerPhone);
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

    const chatDisplayName = getActiveChatDisplayName();
    const defaultName = chatDisplayName || cleanDrawerPhone || "";

    drawer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid #2a3942;padding-bottom:6px;">
        <strong style="color:#25d366;">+ Add Lead to JIA Pixel</strong>
        <button id="jp-close-add-drawer" style="background:transparent;border:none;color:#8696a0;cursor:pointer;font-size:14px;">✕</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:7px;">
        <div>
          <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Phone</div>
          <input id="jp-add-phone" type="text" value="${cleanDrawerPhone}" placeholder="01XXXXXXXXX or @username" style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;" />
        </div>
        <div>
          <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Customer Name</div>
          <input id="jp-add-name" type="text" value="${defaultName}" placeholder="e.g. Mamun / Taqwa Shop" style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;" />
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
        <div>
          <div style="font-size:10px;color:#8696a0;margin-bottom:2px;">Admin Note (Optional)</div>
          <textarea id="jp-add-note" rows="2" placeholder="e.g. clothing business, demo dekhbe, friday followup..." style="width:100%;padding:6px 8px;border-radius:6px;border:1px solid #3b4a54;background:#202c33;color:#e9edef;font-size:12px;resize:vertical;font-family:inherit;"></textarea>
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
      const nameVal = drawer.querySelector("#jp-add-name").value.trim() || phoneVal || "WhatsApp Lead";
      const emailVal = drawer.querySelector("#jp-add-email").value.trim();
      const statusVal = drawer.querySelector("#jp-add-status").value;
      const priceVal = Number(drawer.querySelector("#jp-add-price").value) || 3500;
      const noteVal = (drawer.querySelector("#jp-add-note")?.value || "").trim();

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
        quickNote: noteVal,
        source: "whatsapp",
      });

      if (res?.ok && res.data?.lead) {
        activeLead = res.data.lead;
        syncLeadAiButtons();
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

  function getActiveChatDisplayName() {
    const ignoredPattern =
      /^(contact info|business info|profile details|profile photo|click here for contact info|last seen|online|typing|recording|search|menu|voice call|video call|add to list|lists|labels|\d+\s+selected)$/i;

    const header = document.querySelector("#main header");
    if (header) {
      // 1. Prefer visible name spans inside #main header
      const spans = header.querySelectorAll('span[dir="auto"], [data-testid="conversation-info-header-chat-title"]');
      for (const el of spans) {
        const txt = (el.getAttribute("title") || el.textContent || "").trim();
        if (txt && !ignoredPattern.test(txt)) {
          return txt;
        }
      }

      // 2. Fallback to [title] attributes that are not UI tooltips
      const titled = header.querySelectorAll("[title]");
      for (const el of titled) {
        const candidate = (el.getAttribute("title") || "").trim();
        if (candidate && !ignoredPattern.test(candidate)) {
          return candidate;
        }
      }
    }

    // 3. Fallback to selected chat row in left sidebar
    const selectedRow =
      document.querySelector('#pane-side [aria-selected="true"]') ||
      document.querySelector('#pane-side [data-active="true"]');
    if (selectedRow) {
      const rowTitle = selectedRow.querySelector('span[dir="auto"][title], [title]');
      const txt = (rowTitle?.getAttribute("title") || rowTitle?.textContent || "").trim();
      if (txt && !ignoredPattern.test(txt)) {
        return txt;
      }
    }
    return "";
  }

  /**
   * Reads the currently opened chat's phone number or @username from WhatsApp Web.
   * Checks [title] attributes first (handles truncated headers like "@..." when Contact Info sidebar is open),
   * then header text, then the selected row in #pane-side, then #main message [data-id] (@c.us),
   * and finally the right-hand Contact Info panel if open (handles @lid saved contacts).
   */
  function getActiveChatPhone() {
    const header = document.querySelector("#main header");
    if (header) {
      // 1. Check [title] attributes first (always contains full untruncated phone or @username)
      const titled = header.querySelectorAll("[title]");
      for (const el of titled) {
        const found = extractPhoneFromText(el.getAttribute("title"));
        if (found) return found;
      }

      // 2. Fallback to header innerText
      const direct = extractPhoneFromText(header.innerText || "");
      if (direct) return direct;
    }

    // 3. Fallback: read ONLY the contact title (first [title]) in the selected sidebar row — NEVER the last message preview!
    const selectedRow =
      document.querySelector('#pane-side [aria-selected="true"]') ||
      document.querySelector('#pane-side [data-active="true"]');
    if (selectedRow) {
      const firstTitleEl = selectedRow.querySelector('span[dir="auto"][title], [title]');
      if (firstTitleEl) {
        const titleVal = (firstTitleEl.getAttribute("title") || "").trim();
        const found = extractPhoneFromText(titleVal);
        if (found) return found;
      }
    }

    // 4. Fallback for saved contacts (e.g. "Md. Rezaul Islam"): extract real phone from message data-id="..._8801XXXXXXXXX@c.us_..."
    const msgWithJid = document.querySelector('#main [data-id*="@c.us"]');
    if (msgWithJid) {
      const dataId = msgWithJid.getAttribute("data-id") || "";
      const jidMatch = dataId.match(/(?:true|false)_(\d{10,15})@c\.us_/);
      if (jidMatch) {
        return `+${jidMatch[1]}`;
      }
    }

    // 5. Fallback for @lid saved contacts when the right-hand Contact Info / Business Info drawer is open
    const sideHeaders = document.querySelectorAll("#app header");
    for (const h of sideHeaders) {
      if (h.closest("#pane-side") || h.closest("#main") || h.closest("#jp-wa-sync-widget")) continue;
      if (/contact info|business info/i.test(h.innerText || "")) {
        // Walk up ONLY while the ancestor stays strictly inside the right-hand Contact Info drawer
        let container = h.parentElement;
        while (
          container &&
          container.parentElement &&
          container.parentElement.id !== "app" &&
          !container.parentElement.querySelector("#main") &&
          !container.parentElement.querySelector("#pane-side")
        ) {
          container = container.parentElement;
        }
        if (container && !container.querySelector("#main") && !container.querySelector("#pane-side")) {
          const found = extractPhoneFromText(container.innerText || "");
          if (found) return found;
        }
      }
    }
    const infoSections = document.querySelectorAll('#app section, #app [data-animate-drawer-right="true"], #app aside');
    for (const sec of infoSections) {
      if (
        sec.closest("#pane-side") ||
        sec.closest("#main") ||
        sec.closest("#jp-wa-sync-widget") ||
        sec.querySelector("#main") ||
        sec.querySelector("#pane-side")
      ) {
        continue;
      }
      const text = sec.innerText || "";
      if (/contact info|business info|about and phone number|media, links and docs/i.test(text)) {
        const found = extractPhoneFromText(text);
        if (found) return found;
      }
    }

    return "";
  }

  async function refreshActiveChatLead() {
    const widget = ensureFloatingWidget();
    const infoEl = widget.querySelector("#jp-wa-lead-info");
    const copyPhoneBtn = widget.querySelector("#jp-wa-copy-phone-btn");
    const callPhoneBtn = widget.querySelector("#jp-wa-call-phone-btn");
    const selectEl = widget.querySelector("#jp-wa-status-select");
    const addLeadBtn = widget.querySelector("#jp-wa-add-lead-btn");
    const detailsBtn = widget.querySelector("#jp-wa-details-btn");
    const alertBtn = widget.querySelector("#jp-wa-alert-btn");
    const newBillBtn = widget.querySelector("#jp-wa-new-bill-btn");

    const phone = getActiveChatPhone();
    const displayName = getActiveChatDisplayName();
    if (!phone) {
      if (displayName) {
        // Saved contact without visible phone number (e.g. @lid): still allow "+ Add to JIA"
        if (lastActivePhone !== `__name__:${displayName}`) {
          lastActivePhone = `__name__:${displayName}`;
          activeLead = null;
          activeBillSummary = null;
          updateBillsButton();
          infoEl.textContent = `${displayName} (Click name for #)`;
          infoEl.title = "Saved contact: click the contact name in WhatsApp header to open Contact Info & auto-detect phone number";
          copyPhoneBtn.style.display = "none";
          callPhoneBtn.style.display = "none";
          selectEl.style.display = "none";
          detailsBtn.style.display = "none";
          alertBtn.style.display = "none";
          addLeadBtn.style.display = "inline-block";
          newBillBtn.style.display = "inline-block";
          closeAllDrawers();
        }
        return;
      }
      if (lastActivePhone !== "") {
        lastActivePhone = "";
        activeLead = null;
        activeBillSummary = null;
        updateBillsButton();
        infoEl.textContent = "Select a chat";
        copyPhoneBtn.style.display = "none";
        callPhoneBtn.style.display = "none";
        selectEl.style.display = "none";
        addLeadBtn.style.display = "none";
        newBillBtn.style.display = "none";
        detailsBtn.style.display = "none";
        alertBtn.style.display = "none";
        syncLeadAiButtons();
        closeAllDrawers();
      }
      return;
    }

    if (phone === lastActivePhone) return;
    lastActivePhone = phone;
    activeBillSummary = null;
    updateBillsButton();
    closeAllDrawers();
    infoEl.textContent = `Checking ${phone}...`;
    copyPhoneBtn.style.display = "inline-block";
    callPhoneBtn.style.display = "inline-block";
    newBillBtn.style.display = "inline-block";
    selectEl.style.display = "none";
    addLeadBtn.style.display = "none";
    detailsBtn.style.display = "none";
    alertBtn.style.display = "none";

    let res = null;
    try {
      res = await chrome.runtime.sendMessage({
        type: "FETCH_LEAD_BY_PHONE",
        phone,
      });
    } catch (err) {
      const msg = String(err?.message || err || "");
      if (msg.toLowerCase().includes("context invalidated")) {
        infoEl.textContent = "Reload WhatsApp tab (F5)";
        return;
      }
      lastActivePhone = "";
      infoEl.textContent = "Sync error — retrying...";
      return;
    }

    if (res?.ok && res.data?.billSummary) {
      activeBillSummary = res.data.billSummary;
      updateBillsButton();
    }

    if (res?.ok && res.data?.matched && res.data.lead) {
      activeLead = res.data.lead;
      // observedChatStatus strictly tracks the WhatsApp DOM label so opening a chat
      // never falsely triggers a WA -> Website overwrite.
      infoEl.textContent = `${activeLead.name || phone} (৳${activeLead.price || 3500})`;
      selectEl.value = activeLead.status;
      selectEl.style.display = "inline-block";
      detailsBtn.style.display = "inline-block";
      addLeadBtn.style.display = "none";

      const alertInfo = getDueOrRenewalAlert(activeLead);
      if (alertInfo) {
        alertBtn.textContent = alertInfo.badge;
        alertBtn.style.display = "inline-block";
      } else {
        alertBtn.style.display = "none";
      }
      syncLeadAiButtons();
      if (typeof triggerStrictAiCheck === "function") {
        setTimeout(() => triggerStrictAiCheck(), 1200);
      }
    } else if (res?.status === 401) {
      infoEl.textContent = "Auth required (open popup)";
      selectEl.style.display = "none";
      detailsBtn.style.display = "none";
      alertBtn.style.display = "none";
      addLeadBtn.style.display = "none";
    } else {
      activeLead = null;
      syncLeadAiButtons();
      infoEl.textContent = `Not in JIA Pixel`;
      selectEl.style.display = "none";
      detailsBtn.style.display = "none";
      alertBtn.style.display = "none";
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
      const firstTitleEl = row.querySelector('span[dir="auto"][title], [title]');
      const titleText = firstTitleEl ? firstTitleEl.getAttribute("title") || firstTitleEl.textContent || "" : "";
      const phone = extractPhoneFromText(titleText);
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

      if (!mappedStatus) {
        if (!hasCompletedInitialBaselineScan && !observedChatStatus.has(tail)) {
          observedChatStatus.set(tail, "");
        }
        continue;
      }

      const previous = observedChatStatus.get(tail);
      // Only on the very first page-load scan, record existing labels as baseline without overwriting website
      if (!hasCompletedInitialBaselineScan) {
        observedChatStatus.set(tail, mappedStatus);
        continue;
      }

      // Label added for the first time OR changed (e.g. from Windows App, Phone, or Web)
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

    if (!hasCompletedInitialBaselineScan && rows.length > 0) {
      hasCompletedInitialBaselineScan = true;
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

    const pollMs = Math.max(30, Number(config?.pollIntervalSec || 60)) * 1000;
    setInterval(() => {
      // Save Vercel invocations: pause polling while WhatsApp Web tab is hidden
      if (document.visibilityState === "visible") {
        pollWebsiteUpdates();
      }
    }, pollMs);

    // Poll immediately whenever user switches back to the WhatsApp Web tab
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        pollWebsiteUpdates();
      }
    });

    // =========================================================================
    // STRICT LEAD-ONLY AI AGENT & AUTO-QUEUE (Outreach + Delivery)
    // =========================================================================
    let isAiAgentBusy = false;
    let isAiSendingNow = false;
    const processedMsgHashes = new Set();
    let autoQueueState = { pendingOutreach: [], pendingDelivery: [] };

    function clickWhatsAppSendButton() {
      const composer =
        document.querySelector('#main footer [contenteditable="true"][role="textbox"]') ||
        document.querySelector('#main footer [contenteditable="true"]') ||
        document.querySelector('footer [contenteditable="true"]');

      const sendBtn =
        document.querySelector('#main footer button[aria-label="Send"]') ||
        document.querySelector('#main footer button[aria-label*="Send"]') ||
        document.querySelector('#main footer [data-icon="send"]')?.closest("button") ||
        document.querySelector('#main footer [data-icon="wds-ic-send-filled"]')?.closest("button") ||
        document.querySelector('#main footer span[data-icon*="send"]')?.closest("button") ||
        (() => {
          const btns = Array.from(document.querySelectorAll("#main footer button"));
          return btns.length > 0 ? btns[btns.length - 1] : null;
        })();

      isAiSendingNow = true;
      if (sendBtn) {
        sendBtn.click();
      } else if (composer) {
        composer.focus();
        composer.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            code: "Enter",
            keyCode: 13,
            which: 13,
            bubbles: true,
            cancelable: true,
          })
        );
      }
      setTimeout(() => {
        isAiSendingNow = false;
      }, 1500);
      return Boolean(sendBtn || composer);
    }

    async function runStrictLeadAiCheck() {
      if (isAiAgentBusy) return;
      if (!activeLead?._id || !lastActivePhone || String(lastActivePhone).startsWith("__name__:")) return;

      const cfgRes = await chrome.runtime.sendMessage({ type: "GET_CONFIG" }).catch(() => null);
      const cfg = cfgRes?.config;
      if (!cfg?.aiAutoReplyEnabled) {
        console.log("[JIA AI] paused: aiAutoReplyEnabled is OFF in extension popup");
        return;
      }

      const ALLOWED_AI_STATUSES = ["requested", "lead", "real", "ready to deliver"];
      const ai = activeLead.aiAutomation || {};
      if (ai.enabled === false || ai.humanPausedAt) return;
      if (!activeLead.status || !ALLOWED_AI_STATUSES.includes(String(activeLead.status).toLowerCase())) return;

      const messages = extractRecentChatMessages(10);
      if (messages.length === 0) {
        console.log("[JIA AI] no messages found in #main");
        return;
      }

      const lastMsg = messages[messages.length - 1];
      if (lastMsg.sender !== "customer") {
        console.log("[JIA AI] waiting for customer reply (last sender:", lastMsg.sender, ")");
        return;
      }

      const msgHash = `${normalizePhoneTail(lastActivePhone)}:${messages.length}:${lastMsg.text.slice(0, 80)}`;
      if (processedMsgHashes.has(msgHash)) return;
      if (ai.lastProcessedMessageHash === msgHash) {
        processedMsgHashes.add(msgHash);
        return;
      }

      isAiAgentBusy = true;
      showToast(`🤖 AI thinking for ${activeLead.name || lastActivePhone}...`);
      try {
        const res = await chrome.runtime.sendMessage({
          type: "RUN_STRICT_AI_AGENT",
          leadId: activeLead._id,
          phone: lastActivePhone,
          messages,
          lastMessageHash: msgHash,
        });

        if (res?.ok && !res.data?.skipped && res.data?.reply) {
          processedMsgHashes.add(msgHash);
          if (res.data.leadStatus) {
            activeLead.status = res.data.leadStatus;
            const selectEl = document.querySelector("#jp-wa-status-select");
            if (selectEl) selectEl.value = res.data.leadStatus;
          }
          activeLead.aiAutomation = {
            ...(activeLead.aiAutomation || {}),
            collectedDetails: res.data.collectedDetails || activeLead.aiAutomation?.collectedDetails,
            provisioningStatus: res.data.provisioningStatus || activeLead.aiAutomation?.provisioningStatus,
            lastProcessedMessageHash: msgHash,
            ...(res.data.needsHumanAttention ? { humanPausedAt: new Date().toISOString() } : {}),
          };
          syncLeadAiButtons();

          const inserted = insertTextIntoWhatsAppComposer(res.data.reply);
          if (inserted && cfg.autoSendMessages) {
            setTimeout(() => clickWhatsAppSendButton(), 450);
            showToast(`🤖 AI replied to ${activeLead.name || lastActivePhone}`);
          } else {
            showToast(`🤖 AI draft ready for ${activeLead.name || lastActivePhone} (review & press Enter)`);
          }
        } else if (res?.ok && res.data?.skipped) {
          processedMsgHashes.add(msgHash);
          console.log("[JIA AI] skipped:", res.data.reason);
          if (res.data.reason !== "already_processed") {
            showToast(`ℹ️ AI skipped: ${res.data.reason}`);
          }
        } else {
          showToast(`⚠️ AI Agent: ${res?.data?.message || res?.message || "Retrying..."}`, true);
        }
      } catch (err) {
        showToast(`⚠️ AI Agent error: ${err?.message || "Retrying..."}`, true);
      } finally {
        isAiAgentBusy = false;
      }
    }

    async function pollAutoQueue() {
      const cfgRes = await chrome.runtime.sendMessage({ type: "GET_CONFIG" }).catch(() => null);
      const cfg = cfgRes?.config || {};
      if (!cfg.autoQueueEnabled) return;
      const res = await chrome.runtime.sendMessage({ type: "FETCH_AUTOMATION_QUEUE" }).catch(() => null);
      if (!res?.ok || !res.data?.ok) return;

      autoQueueState = {
        pendingOutreach: res.data.pendingOutreach || [],
        pendingDelivery: res.data.pendingDelivery || [],
      };
      const total = autoQueueState.pendingOutreach.length + autoQueueState.pendingDelivery.length;
      const btn = document.getElementById("jp-wa-auto-queue-btn");
      if (btn) {
        if (total > 0) {
          btn.style.display = "inline-block";
          btn.textContent = `📬 Auto Queue (${total})`;
        } else {
          btn.style.display = "none";
        }
      }

      // 100% Zero-Click Auto-Send: when Auto-Click Send is ON and user isn't typing a message,
      // automatically open the customer's chat and send the outreach/delivery message!
      if (total > 0 && cfg.autoSendMessages && !sessionStorage.getItem("jpAutoQueueAutoSend")) {
        const composer = document.querySelector('footer div[contenteditable="true"]');
        const userIsTyping = composer && (composer.textContent || "").trim().length > 0;
        if (!userIsTyping) {
          processNextAutoQueueItem(true);
        }
      }
    }

    async function processNextAutoQueueItem(forceAutoSend = false) {
      const delivery = autoQueueState.pendingDelivery[0];
      const outreach = autoQueueState.pendingOutreach[0];
      const target = delivery || outreach;
      if (!target) {
        showToast("No pending outreach or delivery items");
        return;
      }

      const cfgRes = await chrome.runtime.sendMessage({ type: "GET_CONFIG" }).catch(() => null);
      const shouldAutoSend = forceAutoSend || Boolean(cfgRes?.config?.autoSendMessages);

      const digits = String(target.phone || "").replace(/\D/g, "");
      const waPhone = digits.startsWith("880") ? digits : digits.startsWith("0") ? `88${digits}` : `880${digits}`;

      if (delivery) {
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

        if (shouldAutoSend) {
          sessionStorage.setItem(
            "jpAutoQueueAutoSend",
            JSON.stringify({ name: delivery.name || waPhone, kind: "delivery", ts: Date.now() })
          );
        }
        await chrome.runtime.sendMessage({
          type: "UPDATE_AUTOMATION_STATE",
          action: "delivery_sent",
          leadId: delivery._id,
        });
        window.open(`https://web.whatsapp.com/send?phone=${waPhone}&text=${encodeURIComponent(msg)}`, "_self");
        return;
      }

      if (outreach) {
        const msg =
          `আসসালামু আলাইকুম! JIA Pixel-এ আপনার ই-কমার্স ওয়েবসাইট অর্ডারের জন্য ধন্যবাদ।\n\n` +
          `আপনার ওয়েবসাইট রেডি করার জন্য নিচের তথ্যগুলো দিন:\n` +
          `১. শপের নাম ও লোগো (থাকলে)\n` +
          `২. শপের ক্যাটাগরি/নিশ (যেমন: ফ্যাশন, গ্যাজেট, অর্গানিক ফুড)\n` +
          `৩. শপের ঠিকানা (Address)\n` +
          `৪. অ্যাডমিন জিমেইল ও মোবাইল নম্বর\n` +
          `৫. ফেসবুক পেজ লিংক (যদি থাকে)\n\n` +
          `যেকোনো প্রশ্ন থাকলে নির্দ্বিধায় জিজ্ঞেস করুন!`;

        if (shouldAutoSend) {
          sessionStorage.setItem(
            "jpAutoQueueAutoSend",
            JSON.stringify({ name: outreach.name || waPhone, kind: "outreach", ts: Date.now() })
          );
        }
        await chrome.runtime.sendMessage({
          type: "UPDATE_AUTOMATION_STATE",
          action: "outreach_sent",
          leadId: outreach._id,
        });
        window.open(`https://web.whatsapp.com/send?phone=${waPhone}&text=${encodeURIComponent(msg)}`, "_self");
      }
    }

    let autoQueueSendAttempts = 0;

    async function checkPendingAutoQueueSend() {
      let data = null;
      let fromBgStorage = false;
      const raw = sessionStorage.getItem("jpAutoQueueAutoSend");
      if (raw) {
        try {
          data = JSON.parse(raw);
        } catch {
          sessionStorage.removeItem("jpAutoQueueAutoSend");
        }
      }
      if (!data) {
        try {
          const st = await chrome.storage.local.get(["pendingBgAutoSend"]);
          if (st?.pendingBgAutoSend) {
            data = st.pendingBgAutoSend;
            fromBgStorage = true;
          }
        } catch {}
      }
      if (!data) {
        autoQueueSendAttempts = 0;
        return;
      }

      const clearPending = () => {
        autoQueueSendAttempts = 0;
        if (fromBgStorage) {
          chrome.storage.local.remove(["pendingBgAutoSend"]).catch(() => {});
        } else {
          sessionStorage.removeItem("jpAutoQueueAutoSend");
        }
      };

      // Allow up to 12 hours in case PC was locked overnight; expire only after 8 active send attempts
      if (Date.now() - Number(data.ts || 0) > 12 * 60 * 60 * 1000 || autoQueueSendAttempts >= 8) {
        clearPending();
        return;
      }

      const composer =
        document.querySelector('#main footer [contenteditable="true"][role="textbox"]') ||
        document.querySelector('#main footer [contenteditable="true"]') ||
        document.querySelector('footer div[contenteditable="true"]');
      const hasText = composer && (composer.textContent || "").trim().length > 10;

      if (hasText) {
        autoQueueSendAttempts += 1;
        clickWhatsAppSendButton();
        // Verify after 900ms that composer actually cleared before marking outreach_sent / delivery_sent in DB!
        setTimeout(async () => {
          const stillHasText = (composer.textContent || "").trim().length > 10;
          if (!stillHasText) {
            clearPending();
            if (data.leadId && data.action) {
              await chrome.runtime
                .sendMessage({
                  type: "UPDATE_AUTOMATION_STATE",
                  action: data.action,
                  leadId: data.leadId,
                })
                .catch(() => {});
            }
            showToast(`🚀 Auto-sent ${data.kind} message to ${data.name}!`);
          }
        }, 900);
      } else if (autoQueueSendAttempts > 0) {
        clearPending();
      }
    }

    triggerAutoQueueProcess = processNextAutoQueueItem;
    triggerStrictAiCheck = runStrictLeadAiCheck;
    setInterval(checkPendingAutoQueueSend, 1500);
    setInterval(runStrictLeadAiCheck, 5000);
    setInterval(pollAutoQueue, 15000);
    setTimeout(pollAutoQueue, 3500);

    // Auto-mark "Today: ON" & lastContacted when user sends a message to a JIA Pixel lead (max 1 call/lead/day)
    async function markActiveLeadContacted() {
      if (!activeLead || !lastActivePhone) return;
      // If the admin manually sent a message (not AI), auto-pause AI for this lead so AI never interrupts
      if (!isAiSendingNow && activeLead._id && activeLead.aiAutomation?.enabled !== false && !activeLead.aiAutomation?.humanPausedAt) {
        chrome.runtime
          .sendMessage({
            type: "UPDATE_AUTOMATION_STATE",
            action: "human_pause",
            leadId: activeLead._id,
          })
          .then((r) => {
            if (r?.ok && r.data?.lead) {
              activeLead = r.data.lead;
              syncLeadAiButtons();
            }
          })
          .catch(() => {});
      }
      const tail = normalizePhoneTail(lastActivePhone);
      if (!tail) return;
      const todayKey = `${new Date().toISOString().slice(0, 10)}:${tail}`;
      if (markedContactedToday.has(todayKey)) return;

      markedContactedToday.add(todayKey);
      const res = await chrome.runtime.sendMessage({
        type: "UPDATE_STATUS_ON_WEBSITE",
        phone: lastActivePhone,
        markContacted: true,
      });
      if (res?.ok && res.data?.matched) {
        showToast(`✓ Marked "${activeLead.name || lastActivePhone}" contacted today`);
      }
    }

    document.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          const target = e.target;
          if (target && target.closest?.("#main footer") && (target.textContent || "").trim().length > 0) {
            markActiveLeadContacted();
          }
        }
      },
      true
    );

    document.addEventListener(
      "click",
      (e) => {
        const target = e.target;
        if (
          target &&
          target.closest?.('#main footer button[aria-label*="Send"], #main footer [data-icon="send"], #main footer [data-icon="wds-ic-send-filled"]')
        ) {
          markActiveLeadContacted();
        }
      },
      true
    );
  }

  // Wait until WhatsApp Web mounts
  const bootInterval = setInterval(() => {
    if (document.querySelector("#pane-side") || document.querySelector("#app")) {
      clearInterval(bootInterval);
      init();
    }
  }, 1500);
})();
