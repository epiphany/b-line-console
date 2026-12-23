// Adaptive layer. Nothing here is required for B-Line to work: every step looks for what it
// needs first, and is skipped (or undone) when a B-Line update has changed that part.
(function () {
  if (window.__blnOverlay) return;
  window.__blnOverlay = true;
  const root = document.documentElement;
  root.classList.add("bln-clean");

  const text = (sel) => document.querySelector(sel)?.textContent.trim() || "";
  // Each card lists the ways to find its value, newest first. Add a line here if B-Line renames something.
  const cards = [
    { label: "Status", read: () => text("#health-text") || text('.health[role="status"]') },
    { label: "Model", read: () => (document.getElementById("model-select") || document.querySelector('select[aria-label="Model"]'))?.value || "" },
    { label: "Context", read: () => text("#ctx-meter-label").replace(/^Context\s*/, "") },
    { label: "Address", read: () => location.host }
  ];

  const bar = document.createElement("div");
  bar.className = "bln-summary";
  for (const card of cards) {
    card.item = document.createElement("div");
    card.item.className = "bln-item";
    const label = document.createElement("span");
    label.className = "bln-label";
    label.textContent = card.label;
    card.value = document.createElement("span");
    card.value.className = "bln-value";
    card.item.append(label, card.value);
    bar.append(card.item);
  }

  // The shell is whatever holds the tab list and its panels, however it is named.
  function findShell() {
    const list = document.querySelector('[role="tablist"]');
    const shell = list?.parentElement;
    return shell && shell.querySelector(':scope > [role="tabpanel"]') ? shell : null;
  }

  // Only write when something differs, so the observer cannot feed itself.
  const hide = (el, value) => { if (el.hidden !== value) el.hidden = value; };
  function update() {
    const shell = findShell();
    if (root.classList.contains("bln-layout") !== !!shell) root.classList.toggle("bln-layout", !!shell);
    if (!shell) { bar.remove(); return; }
    if (!shell.classList.contains("bln-shell")) shell.classList.add("bln-shell");
    if (bar.nextElementSibling !== shell) shell.before(bar);
    hide(bar, shell.hidden);
    for (const card of cards) {
      let value = "";
      try { value = card.read(); } catch { /* leave the card hidden */ }
      if (card.value.textContent !== value) card.value.textContent = value;
      hide(card.item, !value);
    }
  }

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    setTimeout(() => { queued = false; update(); }, 100);
  };
  new MutationObserver(schedule).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  document.addEventListener("change", schedule);
  update();
})();
