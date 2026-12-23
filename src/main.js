// B-Line Console: a desktop window for a B-Line server's web UI, with its own look.
const { app, BrowserWindow, Menu, shell, ipcMain, dialog, safeStorage, globalShortcut, session, net } = require("electron");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const local = require("./local");

const DEFAULT_URL = "http://127.0.0.1:8000/ui";
const connectFile = path.join(__dirname, "connect.html");
let win;
let serverUrl = DEFAULT_URL;
let originalLook = false;

const configFile = () => path.join(app.getPath("userData"), "config.json");
function parseUrl(text) {
  try {
    const u = new URL(text);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (u.pathname === "/") u.pathname = "/ui";
    return u.href;
  } catch { return null; }
}
function settings() {
  try { return JSON.parse(fs.readFileSync(configFile(), "utf8")); } catch { return {}; }
}
function save(change) {
  fs.writeFileSync(configFile(), JSON.stringify({ ...settings(), ...change }));
}
// An address typed by hand wins; otherwise use the local install's own address.
const load = () => parseUrl(settings().url) || local.findInstall()?.url || DEFAULT_URL;

/* ---- signing in ---- */
const keyStore = () => path.join(app.getPath("userData"), "key.json");
const origin = () => new URL(serverUrl).origin;
// The key file is only ever used for the server that install describes, on this computer.
function localKey() {
  const install = local.findInstall();
  const here = install && new URL(install.url).origin === origin() && ["127.0.0.1", "localhost"].includes(new URL(serverUrl).hostname);
  return here ? local.readKey(install) : "";
}
const canEncrypt = () => safeStorage.isEncryptionAvailable() &&
  !(process.platform === "linux" && safeStorage.getSelectedStorageBackend() === "basic_text");
function savedKey() {
  try {
    const stored = JSON.parse(fs.readFileSync(keyStore(), "utf8"));
    return stored.origin === origin() && canEncrypt() ? safeStorage.decryptString(Buffer.from(stored.data, "base64")) : "";
  } catch { return ""; }
}
function rememberKey(key) {
  if (key && canEncrypt()) fs.writeFileSync(keyStore(), JSON.stringify({ origin: origin(), data: safeStorage.encryptString(key).toString("base64") }), { mode: 0o600 });
}
async function signIn() {
  const key = settings().autoSignIn ? localKey() || savedKey() : "";
  if (!key) return;
  await win.webContents.executeJavaScript(`new Promise((done) => {
    let tries = 0;
    const timer = setInterval(() => {
      const gate = document.getElementById("auth-gate");
      const input = gate && gate.querySelector('input[type="password"]');
      const go = document.getElementById("connect-btn");
      if (input && go && !gate.hidden && document.title.startsWith("B-Line")) { input.value = ${JSON.stringify(key)}; go.click(); }
      if (input || ++tries > 20) { clearInterval(timer); done(); }
    }, 150);
  })`);
}
// When asked to remember and there is no key file here, keep the one that was just typed, encrypted.
setInterval(async () => {
  if (!win || win.isDestroyed() || !settings().autoSignIn || !sameServer(win.webContents.getURL()) || localKey() || savedKey()) return;
  rememberKey(await win.webContents.executeJavaScript('sessionStorage.getItem("bline_api_key")').catch(() => ""));
}, 3000);
async function setAutoSignIn(on) {
  if (on && !localKey() && !canEncrypt()) {
    await dialog.showMessageBox(win, { message: "This computer has no secure key storage, so the key cannot be saved.", detail: "Install or unlock a system keyring, then try again." });
    on = false;
  }
  save({ autoSignIn: on });
  if (!on) fs.rmSync(keyStore(), { force: true });
  else signIn();
  buildMenu();
}
async function offerAutoSignIn() {
  if (settings().autoSignIn !== undefined || !localKey()) return;
  const { response } = await dialog.showMessageBox(win, {
    message: "Sign in automatically?", buttons: ["Sign in automatically", "Not now"], defaultId: 0, cancelId: 1,
    detail: "The console will read your B-Line API key file on this computer, so you do not have to paste the key each time."
  });
  await setAutoSignIn(response === 0);
}

/* ---- the local server ---- */
function showText(title, text) {
  const view = new BrowserWindow({ width: 820, height: 560, title, parent: win, autoHideMenuBar: true, webPreferences: { sandbox: true, javascript: false } });
  const safe = String(text || "(no output)").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  view.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(`<title>${title}</title><body style="background:#0b1f3a;color:#e8edf4"><pre style="white-space:pre-wrap;font:13px/1.5 monospace">${safe}</pre>`));
}
async function ctl(title, args) {
  const install = local.findInstall();
  if (!install) return dialog.showMessageBox(win, { message: "No B-Line install was found on this computer.", detail: "These commands work on the Linux machine that runs B-Line." });
  const result = await local.runCtl(install, args);
  showText(title + (result.ok ? "" : " (failed)"), result.text);
  return result;
}
async function confirmThen(message, run) {
  const { response } = await dialog.showMessageBox(win, { message, detail: "Anyone using the server now will be interrupted.", buttons: ["Cancel", "Continue"], cancelId: 0 });
  if (response === 1) await run();
}
async function startAndConnect() {
  const result = await ctl("Start B-Line", ["start"]);
  if (!result?.ok) return false;
  // Loading a model takes a while: wait up to five minutes for the server to answer.
  for (let i = 0; i < 150; i++) {
    const up = await net.fetch(origin() + "/health").then((r) => r.ok).catch(() => false);
    if (up) { win.loadURL(serverUrl).catch(() => {}); return true; }
    await new Promise((r) => setTimeout(r, 2000));
  }
  return false;
}
async function connectTool(tool, writable) {
  const install = local.findInstall();
  if (!install) return ctl("Connect", ["connect", tool]);
  const preview = await local.runCtl(install, ["connect", tool]);
  showText("Connect " + tool, preview.text);
  if (!preview.ok || !writable) return;
  const { response } = await dialog.showMessageBox(win, { message: `Write the ${tool} configuration now?`, detail: "B-Line backs up your old file first. Check the preview window.", buttons: ["Cancel", "Write it"], cancelId: 0 });
  if (response === 1) await ctl("Connect " + tool, ["connect", tool, "--write"]);
}

/* ---- menus and shortcuts ---- */
const page = (code) => { if (sameServer(win.webContents.getURL())) win.webContents.executeJavaScript(`window.__bln?.${code}`).catch(() => {}); };
function buildMenu() {
  const tools = [["Codex CLI", "codex", true], ["OpenCode", "opencode", true], ["Continue", "continue", true], ["Cline", "cline"], ["Aider", "aider"], ["Open WebUI", "openwebui"]];
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "Server", submenu: [
      { label: "Start B-Line", click: () => startAndConnect() },
      { label: "Restart B-Line...", click: () => confirmThen("Restart B-Line?", () => ctl("Restart B-Line", ["restart"])) },
      { label: "Stop B-Line...", click: () => confirmThen("Stop B-Line?", () => ctl("Stop B-Line", ["stop"])) },
      { label: "Status", click: () => ctl("Status", ["status"]) },
      { label: "Health check (doctor)", click: () => ctl("Health check", ["doctor"]) },
      { label: "Check for B-Line updates", click: () => ctl("Updates", ["update", "--check"]) },
      { type: "separator" },
      { label: "Change address...", accelerator: "CmdOrCtrl+,", click: () => showConnect() },
      { label: "Reconnect", accelerator: "CmdOrCtrl+Shift+R", click: () => win.loadURL(serverUrl).catch(() => {}) },
      { label: "Sign in automatically", type: "checkbox", checked: !!settings().autoSignIn, click: (item) => setAutoSignIn(item.checked) },
      { type: "separator" }, { role: "quit" }
    ] },
    { label: "Go", submenu: [
      { label: "Command palette", accelerator: "CmdOrCtrl+K", click: () => page("palette()") },
      { label: "New chat", accelerator: "CmdOrCtrl+N", click: () => page("newChat()") },
      { label: "Write a message", accelerator: "CmdOrCtrl+L", click: () => page("ask()") },
      { type: "separator" },
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ label: "Tab " + n, accelerator: "CmdOrCtrl+" + n, click: () => page(`tab(${n - 1})`) }))
    ] },
    { label: "Connect tools", submenu: tools.map(([label, id, writable]) => ({ label, click: () => connectTool(id, writable) })) },
    { role: "editMenu" },
    { label: "Look", submenu: [
      { label: "Original B-Line look", type: "checkbox", checked: originalLook, click: (item) => { originalLook = item.checked; win.webContents.reload(); } }
    ] },
    { role: "viewMenu" }, { role: "windowMenu" }
  ]));
}

const sameServer = (url) => { try { return new URL(url).origin === new URL(serverUrl).origin; } catch { return false; } };
const isConnectPage = (url) => url.split(/[?#]/)[0] === pathToFileURL(connectFile).href;
const openOutside = (url) => { if (/^https?:/i.test(url)) shell.openExternal(url); };

const paletteCss = () => { const css = fs.readFileSync(path.join(__dirname, "skin.css"), "utf8"); return css.slice(css.indexOf("/* Command palette */")); };

function showConnect(problem) {
  win.loadFile(connectFile, { query: { url: serverUrl, problem: problem || "", local: local.findInstall() ? "1" : "" } });
}

function create() {
  serverUrl = load();
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 420, minHeight: 600, title: "B-Line Console",
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  const web = win.webContents;
  web.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: "deny" }; });
  web.on("will-navigate", (e, url) => {
    if (!sameServer(url) && !isConnectPage(url)) { e.preventDefault(); openOutside(url); }
  });
  web.on("dom-ready", async () => {
    if (!sameServer(web.getURL())) return;
    // Shortcuts and the palette stay on even with the original look (the palette brings its own styles).
    await web.executeJavaScript(fs.readFileSync(path.join(__dirname, "powerups.js"), "utf8"));
    signIn().then(offerAutoSignIn).catch(() => {});
    if (originalLook) return web.insertCSS(paletteCss());
    await web.insertCSS(fs.readFileSync(path.join(__dirname, "skin.css"), "utf8"));
    await web.executeJavaScript(fs.readFileSync(path.join(__dirname, "overlay.js"), "utf8"));
  });
  web.on("did-fail-load", (_e, code, description, _url, isMainFrame) => {
    if (isMainFrame && code !== -3) showConnect(description);
  });
  web.on("did-navigate", (_e, url, status) => {
    if (sameServer(url) && status >= 400) showConnect("The server answered with HTTP " + status);
  });
  win.loadURL(serverUrl).catch(() => {});
}

ipcMain.handle("connect", (event, text) => {
  if (!isConnectPage(event.senderFrame.url)) return false;
  const url = parseUrl(text);
  if (!url) return false;
  serverUrl = url;
  save({ url });
  win.loadURL(url).catch(() => {});
  return true;
});

ipcMain.handle("start", (event) => (isConnectPage(event.senderFrame.url) ? startAndConnect() : false));

app.whenReady().then(() => {
  // The server's page may copy text and show notifications, nothing else.
  const allowed = ["notifications", "clipboard-sanitized-write"];
  session.defaultSession.setPermissionRequestHandler((_wc, permission, done) => done(allowed.includes(permission)));
  create();
  buildMenu();
  // From any program: bring the console forward, ready to type.
  globalShortcut.register("CommandOrControl+Shift+Space", () => { if (win.isMinimized()) win.restore(); win.show(); win.focus(); page("ask()"); });
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) create(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("will-quit", () => globalShortcut.unregisterAll());
