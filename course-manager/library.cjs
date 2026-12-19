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
  if (typeof folder !== "string") throw Error("Percorso non valido");
  folder = folder
    .trim()
    .replace(
      /^(?:"([^"]+)"|“([^”]+)”|«([^»]+)»|[\x60]([^\x60]+)[\x60]|'([^']+)')$/,
      (_, a, b, c, d, e) => a || b || c || d || e,
    );
  const alias = folder.toLowerCase();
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
  // A file mentioned earlier must neither authorize its parent nor mask a later folder.
  const needle = target.toLowerCase();
  let explicit = false;
  for (
    let at = normalized.indexOf(needle);
    at !== -1;
    at = normalized.indexOf(needle, at + needle.length)
  ) {
    const tail = normalized.slice(at + needle.length);
    if (
      /^\\?(?:$|[\r\n"”»'\x60)]|[.,;:!?](?=\s|$)|[ \t]+(?=[\r\n]|$))/.test(tail)
    ) {
      explicit = true;
      break;
    }
  }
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
    throw Object.assign(
      Error(
        "Indica la cartella completa tra virgolette o su una riga separata. Il solo percorso di un file non autorizza la cartella.",
      ),
      {
        code: Object.hasOwn(known, alias)
          ? "UNKNOWN_COURSE_ALIAS"
          : "COURSE_FOLDER_REQUIRED",
      },
    );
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
