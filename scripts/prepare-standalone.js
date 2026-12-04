const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const standaloneDir = path.join(root, ".next", "standalone");
const staticSrc = path.join(root, ".next", "static");
const staticDst = path.join(standaloneDir, ".next", "static");
const publicSrc = path.join(root, "public");
const publicDst = path.join(standaloneDir, "public");

if (!fs.existsSync(standaloneDir)) {
  console.error("Missing .next/standalone. Run `npm run build` first.");
  process.exit(1);
}

fs.mkdirSync(path.join(standaloneDir, ".next"), { recursive: true });
fs.cpSync(staticSrc, staticDst, { recursive: true, force: true });
fs.cpSync(publicSrc, publicDst, { recursive: true, force: true });

console.log("Prepared Next.js standalone bundle for Electron packaging!");
