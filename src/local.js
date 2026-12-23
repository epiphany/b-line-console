// Everything about a B-Line installed on this computer (Linux). Read from the layout file
// that B-Line's installer writes; commands go through its own bline-ctl.sh, never a shell string.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

const home = () => process.env.BLINE_HOME || path.join(os.homedir(), ".local/share/bline");

function findInstall() {
  if (process.platform !== "linux") return null;
  try {
    const values = {};
    for (const line of fs.readFileSync(path.join(home(), "layout"), "utf8").split("\n")) {
      const eq = line.indexOf("=");
      if (eq > 0) values[line.slice(0, eq)] = line.slice(eq + 1).trim();
    }
    const ctl = path.join(values.scripts || path.join(values.repo || "", "scripts"), "bline-ctl.sh");
    if (!path.isAbsolute(ctl) || !fs.existsSync(ctl)) return null;
    const host = !values.host || values.host === "0.0.0.0" ? "127.0.0.1" : values.host;
    const port = Number(values.ui_port || values.port) || 8000;
    return { ctl, keyFile: values.keyfile || path.join(home(), "api-key"), url: `http://${host}:${port}/ui` };
  } catch { return null; }
}

function readKey(install) {
  try { return fs.readFileSync(install.keyFile, "utf8").trim(); } catch { return ""; }
}

// Output goes to a file, so a server left running by "start" cannot hold this call open.
function runCtl(install, args, timeoutMs = 600000) {
  return new Promise((resolve) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "blc-"));
    const log = path.join(dir, "out.txt");
    const fd = fs.openSync(log, "w");
    const finish = (code, note = "") => {
      clearTimeout(timer);
      let text = "";
      try { text = fs.readFileSync(log, "utf8"); } catch { /* already reported */ }
      fs.rmSync(dir, { recursive: true, force: true });
      resolve({ ok: code === 0, text: (text + note).replace(/\x1b\[[0-9;]*m/g, "").slice(-20000) });
    };
    const child = spawn("bash", [install.ctl, ...args], {
      stdio: ["ignore", fd, fd], env: { ...process.env, BLINE_HOME: home() }
    });
    fs.closeSync(fd);
    const timer = setTimeout(() => { child.kill(); }, timeoutMs);
    child.on("error", (err) => finish(1, String(err)));
    child.on("exit", (code) => finish(code));
  });
}

module.exports = { findInstall, readKey, runCtl };
