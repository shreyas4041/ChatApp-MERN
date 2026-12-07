#!/usr/bin/env node
/**
 * Fails when any package imported by src/ resolves from OUTSIDE this
 * project's node_modules (for example a stray ~/node_modules). Webpack walks
 * up the directory tree, so a missing dependency can silently be satisfied by
 * a different version somewhere else and only break at runtime.
 *
 * Run:  npm run check:deps
 */
const fs = require("fs");
const path = require("path");
const { createRequire } = require("module");

const root = path.resolve(__dirname, "..");
const requireFromProject = createRequire(path.join(root, "package.json"));
const localModules = path.join(root, "node_modules") + path.sep;

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return /\.(js|jsx)$/.test(entry.name) ? [full] : [];
  });

const specifiers = new Set();
for (const file of walk(path.join(root, "src"))) {
  const source = fs.readFileSync(file, "utf8");
  for (const match of source.matchAll(/(?:from|import)\s*\(?\s*["']([^"'.][^"']*)["']/g)) {
    const parts = match[1].split("/");
    specifiers.add(match[1].startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]);
  }
}

const problems = [];
for (const name of [...specifiers].sort()) {
  try {
    const resolved = requireFromProject.resolve(`${name}/package.json`);
    if (!resolved.startsWith(localModules)) problems.push(`${name} -> ${resolved}`);
  } catch (err) {
    // Some packages do not expose package.json; try the entry point instead.
    try {
      const resolved = requireFromProject.resolve(name);
      if (!resolved.startsWith(localModules)) problems.push(`${name} -> ${resolved}`);
    } catch (e) {
      problems.push(`${name} -> NOT FOUND (add it to package.json)`);
    }
  }
}

if (problems.length) {
  console.error("Dependencies resolving outside frontend/node_modules:\n  " + problems.join("\n  "));
  process.exit(1);
}
console.log(`OK: ${specifiers.size} imported packages all resolve inside frontend/node_modules.`);
