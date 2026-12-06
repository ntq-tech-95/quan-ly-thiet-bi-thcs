const fs = require("node:fs");
const path = require("node:path");

exports.default = async function afterPack(context) {
  const root = path.resolve(__dirname, "..");
  const srcStandalone = path.join(root, ".next", "standalone");
  const dstStandalone = path.join(context.appOutDir, "resources", "standalone");

  const srcNodeModules = path.join(srcStandalone, "node_modules");
  const dstNodeModules = path.join(dstStandalone, "node_modules");

  if (!fs.existsSync(srcNodeModules)) {
    throw new Error("Missing .next/standalone/node_modules. Run npm run build first.");
  }

  console.log("[afterPack] Copying standalone/node_modules ->", dstNodeModules);
  fs.cpSync(srcNodeModules, dstNodeModules, { recursive: true, force: true });
};
