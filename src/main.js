// B-Line Console: a desktop window for a B-Line server's web UI, with its own look.
const { app, BrowserWindow, Menu, shell, ipcMain } = require("electron");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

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
function load() {
  try { return parseUrl(JSON.parse(fs.readFileSync(configFile(), "utf8")).url) || DEFAULT_URL; }
  catch { return DEFAULT_URL; }
}
const sameServer = (url) => { try { return new URL(url).origin === new URL(serverUrl).origin; } catch { return false; } };
const isConnectPage = (url) => url.split(/[?#]/)[0] === pathToFileURL(connectFile).href;
const openOutside = (url) => { if (/^https?:/i.test(url)) shell.openExternal(url); };

function showConnect(problem) {
  win.loadFile(connectFile, { query: { url: serverUrl, problem: problem || "" } });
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
    if (originalLook || !sameServer(web.getURL())) return;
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
  fs.writeFileSync(configFile(), JSON.stringify({ url }));
  win.loadURL(url).catch(() => {});
  return true;
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "Server", submenu: [
      { label: "Change address...", accelerator: "CmdOrCtrl+,", click: () => showConnect() },
      { label: "Reconnect", accelerator: "CmdOrCtrl+Shift+R", click: () => win.loadURL(serverUrl).catch(() => {}) },
      { type: "separator" }, { role: "quit" }
    ] },
    { role: "editMenu" },
    { label: "Look", submenu: [
      { label: "Original B-Line look", type: "checkbox", click: (item) => { originalLook = item.checked; win.webContents.reload(); } }
    ] },
    { role: "viewMenu" }, { role: "windowMenu" }
  ]));
  create();
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) create(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
