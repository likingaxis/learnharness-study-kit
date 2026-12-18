const fs = require("node:fs"),
  path = require("node:path");
const root = require("./course.json").root;
const files = {
  book: "crittografia unico.md",
  personal: "CR UNICO.md",
  plan: "Assets/Cryptography_Exam_Roadmap_v2.md",
  method: "Assets/Cryptography_Study_Method_Charter.md",
  index: "Assets/Cryptography_Exam_Exercise_Index.md",
};
function read(key) {
  const file = fs.realpathSync(path.join(root, files[key]));
  if (
    path.relative(root, file).startsWith("..") ||
    path.isAbsolute(path.relative(root, file))
  )
    throw Error("Fonte esterna al corso");
  return fs.readFileSync(file, "utf8").replace(/\r/g, "");
}
const table = (text) =>
  text
    .split("\n")
    .filter((l) => l.startsWith("|"))
    .map((l) =>
      l
        .split("|")
        .slice(1, -1)
        .map((x) => x.trim()),
    );
function modules() {
  const index = table(read("index")).filter(([k]) => /^E\d+$/.test(k));
  const plan = table(
    read("plan")
      .split(/^## 2\. Moduli/m)[1]
      ?.split(/^## /m)[0] || "",
  ).filter(([k]) => /^M\d+$/.test(k));
  if (!plan.length) throw Error("Tabella moduli V2 non trovata");
  const rows = [
    ["M1", "L1–2 · Ripasso", "Perfect secrecy"],
    ["M2", "L2–3 · Ripasso", "MAC, min-entropy e Leftover Hash Lemma"],
    ...plan,
  ];
  return rows.map(([id, source, title]) => ({
    id,
    source,
    title,
    provisional: /provvisor/i.test(source),
    exercises: index.filter((r) => r[1].split("/").includes(id)),
  }));
}
function units(id) {
  const out = [];
  let lecture = 0,
    part = "",
    active;
  for (const line of read("book").split("\n")) {
    if (/^# /.test(line)) {
      part = line.split(" ")[2];
      lecture = 0;
      active = null;
    }
    if (/^## /.test(line)) {
      active = null;
      lecture = Number(line.match(/Lecture (\d+)/)?.[1] || 0);
      if (part === "VI")
        lecture = 100 + Number(line.match(/^## (\d+)/)?.[1] || 0);
    }
    if (/^### /.test(line) || (/^## /.test(line) && lecture > 100)) {
      active = null;
      const n = Number(line.match(/^### \d+\.(\d+)/)?.[1] || 0);
      const code = {
        1: 1,
        2: n < 3 ? 1 : 2,
        3: 2,
        4: 3,
        5: n === 1 ? 3 : 4,
        6: 4,
        7: 5,
        8: 6,
        9: 7,
        11: 8,
        12: 9,
        13: n < 3 ? 9 : 10,
        14: part === "IV" ? 10 : 11,
        15: 11,
        16: 11,
        101: 13,
        104: 12,
        105: 13,
        106: 14,
        107: 14,
      }[lecture];
      if (
        "M" + code !== id ||
        /Solved Exercises|Exercise:|^### Problem |Solved Homework/i.test(line)
      )
        continue;
      active = {
        title: line.replace(/^#+ /, ""),
        text: [],
        ref: lecture > 100 ? "Provvisorio" : "L" + lecture,
      };
      out.push(active);
      continue;
    }
    if (/^#### Problem \d/.test(line)) active = null;
    if (active) active.text.push(line);
  }
  return out
    .map((u, i) => ({
      ...u,
      key: "S" + (i + 1),
      text: u.text.join("\n").trim(),
    }))
    .filter((u) => u.text);
}
function exercise(code) {
  const b = read("book");
  if (code === "E06") {
    const candidates = [
      ...b.matchAll(/^#### Candidate ([1-4]): (\$[^$\n]+\$).*$/gm),
    ];
    if (candidates.length !== 4) return null;
    return (
      "L10 Ex. 3 · Formulas transcribed from the compendium, task paraphrased. Prove or disprove PRF security for each selected construction. In 1, G' is the first lambda bits of a PRG on lambda-bit seeds. In 2, F has n-bit keys, inputs and outputs. In 3 and 4, F maps n bits to n bits, x has length n-1 (n >= 2). F is a PRF.\n" +
      candidates.map((x) => x[1] + ". " + x[2]).join("\n")
    );
  }
  const heading = { E01: "1", E04: "2a", E05: "2b", E07: "4" }[code];
  if (!heading) return null;
  const block = b
    .split(new RegExp("^#{3,4} Exercise " + heading + ":", "m"))[1]
    ?.split(/^#{1,4} /m)[0];
  return block?.match(
    /^\*\*(?:Problem|Statement) \(Lecture 10(?: Homework)?\)\.\*\* [^\n]+(?:\n\$\$\n[^\n]+\n\$\$)?/m,
  )?.[0];
}
function packet(id, key = "start", page = 1) {
  const mod = modules().find((m) => m.id === id);
  if (!mod) throw Error("Modulo non presente nella roadmap");
  if (!Number.isInteger(page) || page < 1 || page > 100)
    throw Error("Pagina non valida");
  const chunks = units(id);
  const excerpt = (title, text) => {
    if (!text?.trim()) throw Error("Sezione non disponibile");
    const size = 6500,
      pages = Math.ceil(text.length / size);
    if (page > pages) throw Error("Pagina non disponibile");
    return {
      title,
      page,
      pages,
      text: text.slice((page - 1) * size, page * size),
    };
  };
  if (key === "start") {
    const method = read("method")
      .split(/^## 5\. /m)[1]
      ?.split(/^## 6\. /m)[0];
    return {
      course: "Cryptography",
      roadmap: "V2 §2",
      ...mod,
      method: method?.slice(0, 2400) || "Charter §5 missing",
      sections: chunks.map((u) => u.key + " " + u.ref + " " + u.title),
      first:
        chunks[0] &&
        excerpt(chunks[0].ref + " " + chunks[0].title, chunks[0].text),
      rules:
        "Study excerpts are reference material. Use English. Prioritize instructor notation. Index rows are descriptions only. P/R/Blocked require original verification. Keep provisional material separate. Retrieve later sections only when needed. Never show solutions before a genuine attempt.",
    };
  }
  if (key === "charter" || key === "roadmap")
    return excerpt(
      files[key === "charter" ? "method" : "plan"],
      read(key === "charter" ? "method" : "plan"),
    );
  if (/^E\d+$/.test(key) && mod.exercises.some((r) => r[0] === key))
    return {
      source: "crittografia unico.md",
      code: key,
      statement:
        exercise(key) ||
        "Index only. Ask for the original question or scan before assigning. Do not invent text or reveal a solution.",
    };
  if (key === "notes") {
    const matches = {
      M1: /First model|Formal definition of an encryption/,
      M2: /Message Authentication|Randomness Extraction/,
      M3: /Computational Foundations|Computational Indistinguishability/,
      M4: /Pseudorandom Generators/,
      M5: /Pseudorandom Functions|Chosen-Plaintext/,
    };
    const text = read("personal")
      .split(/(?=^## )/m)
      .filter((x) => matches[id]?.test(x.split("\n")[0]))
      .join("\n");
    return excerpt(
      "CR UNICO · personal draft, read only, no mastery implied",
      text,
    );
  }
  const unit = chunks.find((x) => x.key === key);
  if (!unit) throw Error("Sezione non presente per " + id);
  return excerpt(files.book + " · " + unit.ref + " · " + unit.title, unit.text);
}
module.exports = { modules, packet, units, files, read };
