// Keyboard shortcuts, command palette and "reply ready" notice. Works from roles and visible
// button labels, so tabs and buttons that B-Line adds later show up here without changes.
(function () {
  if (window.__bln) return;
  const visible = (el) => !!el && !el.disabled && el.getClientRects().length > 0;
  const tabs = () => [...document.querySelectorAll('[role="tab"]')].filter(visible);
  const button = (name) => [...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === name);
  const composer = () => [...document.querySelectorAll("#prompt-input, main textarea")].find(visible);
  let palette;

  function actions() {
    const list = tabs().map((t) => ({ name: "Go to " + t.textContent.trim(), run: () => t.click() }));
    const seen = new Set();
    for (const b of document.querySelectorAll("main button, header button")) {
      const name = (b.getAttribute("aria-label") || b.textContent).trim();
      // Destructive buttons stay where they are, so one stray Enter cannot delete anything.
      if (!name || seen.has(name) || !visible(b) || b.getAttribute("role") === "tab" || b.classList.contains("danger") || b.closest(".bln-palette")) continue;
      seen.add(name);
      list.push({ name, run: () => b.click() });
    }
    return list;
  }

  function closePalette() { palette?.remove(); palette = null; }
  function openPalette() {
    if (palette) return closePalette();
    const all = actions();
    palette = document.createElement("div");
    palette.className = "bln-palette";
    const box = document.createElement("div");
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "Type a command...";
    input.setAttribute("aria-label", "Command");
    const results = document.createElement("div");
    box.append(input, results);
    palette.append(box);
    document.body.append(palette);
    let shown = [], at = 0;
    const run = (a) => { closePalette(); a.run(); };
    function draw() {
      const q = input.value.toLowerCase();
      shown = all.filter((a) => a.name.toLowerCase().includes(q)).slice(0, 12);
      at = Math.min(at, Math.max(shown.length - 1, 0));
      results.replaceChildren(...shown.map((a, i) => {
        const row = document.createElement("div");
        row.className = "bln-row" + (i === at ? " on" : "");
        row.textContent = a.name;
        row.addEventListener("click", () => run(a));
        return row;
      }));
    }
    input.addEventListener("input", () => { at = 0; draw(); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") at = Math.min(at + 1, shown.length - 1);
      else if (e.key === "ArrowUp") at = Math.max(at - 1, 0);
      else if (e.key === "Enter" && shown[at]) return run(shown[at]);
      else if (e.key === "Escape") { e.stopPropagation(); return closePalette(); }
      else return;
      e.preventDefault();
      draw();
    });
    palette.addEventListener("mousedown", (e) => { if (e.target === palette) closePalette(); });
    draw();
    input.focus();
  }

  window.__bln = {
    palette: openPalette,
    tab: (n) => tabs()[n]?.click(),
    newChat: () => { tabs()[0]?.click(); document.getElementById("new-chat-btn")?.click(); composer()?.focus(); },
    ask: () => { tabs()[0]?.click(); composer()?.focus(); }
  };

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || palette) return;
    const stop = button("Stop");
    if (visible(stop)) stop.click();
  });

  // A reply is running while Stop is enabled. Say so when it ends and the window is in the background.
  let busy = false;
  setInterval(() => {
    const stop = button("Stop");
    const now = !!stop && !stop.disabled && !stop.hidden;
    if (busy && !now && !document.hasFocus()) new Notification("B-Line Console", { body: "Your reply is ready." });
    busy = now;
  }, 700);
})();
