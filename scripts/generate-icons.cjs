"use strict";

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

function pythonCommand() {
  const candidates = process.platform === "win32" ? ["python", "py", "python3"] : ["python3", "python"];
  for (const cmd of candidates) {
    const probe = spawnSync(cmd, ["--version"], { stdio: "ignore" });
    if (probe.status === 0) return cmd;
  }
  return null;
}

function iconsReady() {
  const source = path.join(root, "build", "brand", "icon-1024.png");
  const ico = path.join(root, "build", "icon.ico");
  const icns = path.join(root, "build", "icon.icns");
  if (!fs.existsSync(source) || !fs.existsSync(ico) || !fs.existsSync(icns)) return false;
  const sourceTime = fs.statSync(source).mtimeMs;
  return fs.statSync(ico).mtimeMs >= sourceTime && fs.statSync(icns).mtimeMs >= sourceTime;
}

function generateIcons(force) {
  if (!force && iconsReady()) return;
  const py = pythonCommand();
  if (!py) {
    throw new Error("python3 is required to generate build/icon.ico and build/icon.icns from build/brand");
  }
  const result = spawnSync(py, [path.join(root, "scripts", "render-icon.py")], { cwd: root, stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error("Could not generate icons from build/brand");
  }
}

async function beforePack() {
  generateIcons(false);
}

module.exports = beforePack;

if (require.main === module) {
  generateIcons(!process.argv.includes("--if-missing"));
}
