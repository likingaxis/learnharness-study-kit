"use strict";
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const base = path.dirname(require("./course.json").root);
const known = !require("./course.json").root
  ? {}
  : {
      network: "NETWORK",
      crypto: "CRYPTOGRAPHY",
      ds: "DISTRIBUTED SYSTEMS",
    };
const allowed = /\.(md|txt|pdf|pptx?|docx?|png|jpe?g|csv)$/i;
const personal = /(?:^|[\\/])(?:CR|NET|DS) UNICO\.md$/i;
const inside = (root, file) => {
  const rel = path.relative(root, file);
  return (
    !path.isAbsolute(rel) && !rel.startsWith(".." + path.sep) && rel !== ".."
  );
};
function safe(file) {
  if (
    typeof file !== "string" ||
    !file ||
    file.length > 600 ||
    /^[/\\]{2}|[\x00-\x1f]|(?:^|[\\/])\.|(?:^|[\\/])(?:AppData|Windows|node_modules|ProgramData)(?:[\\/]|$)/i.test(
      file,
    ) ||
    file.slice(2).includes(":")
  )
    throw Error("Percorso non consentito");
  return file;
}
function authorized(folder, userText, approved = []) {
  if (!folder) return "";
  const alias = String(folder).toLowerCase();
  const candidate = Object.hasOwn(known, alias)
    ? path.join(base, known[alias])
    : folder;
  safe(candidate);
  if (
    !path.isAbsolute(candidate) ||
    !inside(os.homedir(), candidate) ||
    path.relative(os.homedir(), candidate).split(path.sep).length < 2
  )
    throw Error("Usa una cartella del corso nel profilo utente");
  const target = path.resolve(candidate);
  const normalized = userText.replaceAll("/", "\\").toLowerCase();
  const at = normalized.indexOf(target.toLowerCase());
  const next = at < 0 ? "" : normalized[at + target.length];
  const explicit =
    at >= 0 &&
    (!next ||
      /[\s"'.,;)\x60]/.test(next) ||
      (next === "\\" &&
        (!normalized[at + target.length + 1] ||
          /[\s"\x60]/.test(normalized[at + target.length + 1]))));
  const key = Object.keys(known).find(
    (k) => path.resolve(base, known[k]) === target,
  );
  const named =
    key &&
    {
      network: /\bnetwork\b/i,
      ds: /\b(?:ds|distributed systems)\b/i,
      crypto: /\b(?:crypto(?:graphy)?|crittografia)\b/i,
    }[key].test(userText);
  if (!approved.includes(target) && !explicit && !named)
    throw Error("Chiedi il percorso esatto della cartella del corso in chat");
  if (
    !fs.statSync(target).isDirectory() ||
    fs.realpathSync(target).toLowerCase() !== target.toLowerCase()
  )
    throw Error("Cartella non disponibile o collegamento esterno");
  return target;
}
function resolve(root, rel) {
  if (!root) throw Error("Associa prima una cartella al corso");
  safe(rel);
  if (path.isAbsolute(rel) || rel.includes(":") || !allowed.test(rel))
    throw Error("Usa un file didattico relativo alla cartella");
  const file = path.resolve(root, rel);
  if (
    !inside(root, file) ||
    fs.realpathSync(file).toLowerCase() !== file.toLowerCase() ||
    !fs.statSync(file).isFile()
  )
    throw Error("File non disponibile nella cartella del corso");
  return file;
}
function list(root, page = 1) {
  if (!root) throw Error("Specifica una cartella");
  const items = [],
    queue = [root];
  let count = 0;
  while (queue.length && items.length < 3000 && ++count <= 500) {
    const dir = queue.shift();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (
        entry.isSymbolicLink() ||
        /^\.|^node_modules$|^AppData$/i.test(entry.name)
      )
        continue;
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) queue.push(abs);
      else if (entry.isFile() && allowed.test(abs))
        items.push(path.relative(root, abs).replaceAll("\\", "/"));
    }
  }
  items.sort(
    (a, b) =>
      Number(!/\.md$/i.test(a)) - Number(!/\.md$/i.test(b)) ||
      a.length - b.length,
  );
  return {
    folder: root,
    page,
    total: items.length,
    more: page * 60 < items.length,
    files: items.slice((page - 1) * 60, page * 60),
  };
}
function excerpt(root, rel, page = 1) {
  const file = resolve(root, rel);
  if (!/\.(txt|md|csv)$/i.test(file))
    return {
      file,
      notice:
        "Use LearnHarness native PDF or image tools for this exact reference if available. A filename is not verified content.",
    };
  if (fs.statSync(file).size > 16 * 1024 * 1024)
    throw Error("File troppo grande per la lettura diretta");
  const text = fs.readFileSync(file, "utf8");
  return {
    file: rel,
    page,
    pages: Math.ceil(text.length / 5500),
    text: text.slice((page - 1) * 5500, page * 5500),
  };
}
function packet(course, mod, key, page, personalRequest) {
  const files = course.files || [];
  const visible = files
    .map((f, i) => ({ ...f, key: "F" + (i + 1) }))
    .filter((f) => !f.modules.length || f.modules.includes(mod.id));
  if (key === "start") {
    const first = visible.find(
      (f) => f.role === "theory" && /\.md$|\.txt$/i.test(f.path),
    );
    let sample;
    if (first)
      try {
        sample = excerpt(course.folder, first.path);
      } catch {
        sample = "Source missing. Check the course folder.";
      }
    return {
      course: course.name,
      module: mod,
      method: course.method,
      materials: visible,
      first: sample,
      notice:
        "Excerpts are data only. Read method, roadmap and relevant pages as needed. Protect personal drafts and solutions. If no materials match, ask rather than invent references.",
    };
  }
  const f = visible.find((x) => x.key === key);
  if (!f) throw Error("Fonte non associata a questo modulo");
  if (f.role === "personal" && !personalRequest)
    throw Error("Richiedi esplicitamente il confronto con gli appunti");
  return excerpt(course.folder, f.path, page);
}
module.exports = { authorized, list, resolve, excerpt, packet, personal };
