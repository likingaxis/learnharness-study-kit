"use strict";
const fs = require("node:fs"),
  path = require("node:path"),
  { randomUUID } = require("node:crypto");
const { read, modules } = require("./sources.cjs");
function rome(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
const iso = (t) => new Date(t).toISOString().slice(0, 10);
function calendar(plan = read("plan")) {
  // Schema della V2. Rifiuta tabelle incomplete anziché spostare gli impegni.
  const exam = plan.match(/Appello (\d+) gennaio (20\d\d)/i);
  if (!exam) throw Error("Data d’esame V2 non trovata");
  const end = Date.UTC(+exam[2], 0, +exam[1]);
  const days = [],
    labels = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];
  let time = Date.UTC(+exam[2] - 1, 11, 7),
    review = false;
  for (const line of plan
    .split(/^## 3\. Calendario/m)[1]
    ?.split(/^## 5\./m)[0]
    .split("\n") || []) {
    if (/^## 4\./.test(line)) review = true;
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((s) => s.trim());
    const m = cells[0]?.match(
      /^([a-z]{3}) (\d{1,2})(?:[–-][a-z]{3} (\d{1,2}))?(?: gen)?$/i,
    );
    if (!m) continue;
    const h = Number(cells[1]),
      net = cells.length === 4 ? Number(cells[2]) : null,
      task = cells.at(-1);
    if (
      ![3, 4].includes(cells.length) ||
      !task ||
      !(h >= 0 && h <= 5) ||
      !(net === null || (net >= 0 && net + h <= 5)) ||
      +m[2] !== new Date(time).getUTCDate() ||
      m[1].toLowerCase() !== labels[new Date(time).getUTCDay()]
    )
      throw Error("Controlla la riga " + cells[0] + " nella roadmap V2");
    const count = Number(m[3] || m[2]) - Number(m[2]) + 1;
    for (let i = 0; i < count; i++, time += 86400000) {
      const ids = [];
      for (const hit of task.matchAll(/\bM(\d+)(?:[–-]M?(\d+))?\b/g)) {
        for (let n = +hit[1]; n <= Math.min(14, +(hit[2] || hit[1])); n++)
          ids.push("M" + n);
      }
      days.push({
        date: iso(time),
        minutes: h * 60,
        network: net,
        task,
        modules: [...new Set(ids)],
        kind: !h
          ? "off"
          : review
            ? "review"
            : /^Checkpoint|^Buffer/.test(task)
              ? "check"
              : "study",
      });
    }
  }
  if (time !== end || !review || !days.length)
    throw Error("Calendario V2 incompleto. Verifica le date della roadmap.");
  days.push({
    date: iso(end),
    task: "Esame di Cryptography · secondo la roadmap V2",
    minutes: 0,
    kind: "exam",
    modules: [],
  });
  return days;
}
const spent = (logs, date) =>
  logs
    .filter((l) => l.date === date)
    .reduce((sum, l) => sum + (l.minutes || 0), 0);
function build(days, logs, today = rome()) {
  const closed = new Set(logs.map((l) => l.parent).filter(Boolean));
  const pending = logs
    .filter((l) => l.state !== "done" && !closed.has(l.id))
    .sort((a, b) => a.date.localeCompare(b.date));
  const slots = days.map((d) => ({
    ...d,
    used: spent(logs, d.date),
    reserved: 0,
  }));
  const proposals = pending.map((l) => {
    const sample = logs
      .filter((x) => x.area === l.area && x.minutes > 0 && x.state === "done")
      .slice(-7)
      .map((x) => x.minutes)
      .sort((a, b) => a - b);
    const median =
      sample.length >= 3
        ? Math.round(
            (sample[Math.floor(sample.length / 2)] +
              sample[Math.ceil(sample.length / 2) - 1]) /
              2,
          )
        : null;
    const estimate = l.remaining || median || 30;
    const review = days.find((d) => d.date === l.date)?.kind === "review";
    const day = slots.find(
      (d) =>
        d.date >= today &&
        d.date >= l.date &&
        d.minutes > d.used + d.reserved &&
        (review
          ? d.kind === "review" && !/^Mock/.test(d.task)
          : d.kind !== "review") &&
        !(d.date === l.date && l.state === "deferred"),
    );
    const minutes = day
      ? Math.min(estimate, day.minutes - day.used - day.reserved)
      : 0;
    if (day) day.reserved += minutes;
    return {
      id: l.id,
      module: l.module,
      area: l.area,
      next: l.next,
      date: day?.date || null,
      minutes,
      estimate,
      basis: l.remaining
        ? "stima personale"
        : median
          ? "mediana di " + sample.length + " attività simili"
          : "blocco breve",
      left: estimate - minutes,
    };
  });
  return { days: slots, proposals, today, logs };
}
function clean(input, logs, days, choices) {
  const l = {};
  for (const k of [
    "date",
    "module",
    "area",
    "state",
    "topic",
    "next",
    "help",
    "result",
    "fresh",
    "parent",
    "exercise",
  ]) {
    const v = input[k] ?? "";
    if (typeof v !== "string" || v.length > 300) throw Error("Dato non valido");
    l[k] = v.trim();
  }
  if (
    !days.some((d) => d.date === l.date && d.kind !== "exam") ||
    l.date > rome()
  )
    throw Error("Scegli una giornata trascorsa o quella di oggi");
  const m = choices.find((x) => x.id === l.module);
  if (!m && l.module !== "mix") throw Error("Modulo non valido");
  if (l.exercise && !m?.exercises.some((r) => r[0] === l.exercise))
    throw Error("Esercizio non incluso nel modulo");
  for (const [k, allowed] of Object.entries({
    fresh: ["", "yes", "no"],
    area: ["T", "P", "E"],
    state: ["done", "partial", "deferred"],
    help: ["", "none", "notes", "hint", "solution"],
    result: ["", "ok", "partial", "retry"],
  })) {
    if (!allowed.includes(l[k])) throw Error("Valore non ammesso per " + k);
  }
  if (!l.topic || (!l.next && l.state !== "done"))
    throw Error("Indica l’attività e, se incompleta, il prossimo passo");
  for (const k of ["minutes", "remaining", "planned"]) {
    const n = input[k] ?? null;
    if (n !== null && (!Number.isInteger(n) || n < 0 || n > 1440))
      throw Error("Minuti non validi");
    l[k] = n;
  }
  if (l.area !== "E" && (l.fresh || l.exercise))
    throw Error("Seleziona esercizi per registrare il quesito");
  if (l.state === "deferred" && (l.minutes || l.result || l.help || l.fresh))
    throw Error("Per un rinvio lascia vuoti durata, aiuto ed esito");
  if (l.state === "done") {
    l.remaining = null;
    l.next = "";
  }
  if (spent(logs, l.date) + (l.minutes || 0) > 1440)
    throw Error("Minuti giornalieri non validi");
  if (l.parent) {
    const prev = logs.find((p) => p.id === l.parent);
    if (
      !prev ||
      prev.module !== l.module ||
      prev.area !== l.area ||
      prev.date > l.date ||
      prev.state === "done" ||
      logs.some((p) => p.parent === l.parent)
    )
      throw Error("Questo recupero non è più disponibile");
  }
  return { ...l, id: randomUUID(), at: new Date().toISOString() };
}
function attach(ctx, planner) {
  function instance(courseId) {
    planner.course(courseId);
    const file = path.join(
      ctx.dataDirectory,
      courseId === "crypto" ? "agenda.json" : "agenda-" + courseId + ".json",
    );
    const readState = () => {
      if (!fs.existsSync(file)) return { version: 1, rev: 0, logs: [] };
      const data = JSON.parse(fs.readFileSync(file, "utf8"));
      if (
        data.version !== 1 ||
        !Array.isArray(data.logs) ||
        !Number.isInteger(data.rev)
      )
        throw Error("Registro non riconosciuto");
      return data;
    };
    function change({ rev, action, item }) {
      ctx.signal.throwIfAborted();
      const data = readState();
      if (rev !== data.rev)
        throw Error(
          "Registro cambiato in un’altra finestra. Riapri il pannello.",
        );
      if (action === "add")
        data.logs.push(
          clean(
            item,
            data.logs,
            planner.days(courseId),
            planner.modules(courseId),
          ),
        );
      else if (
        action === "undo" &&
        data.logs.length &&
        data.logs.at(-1).id === item.id
      )
        data.logs.pop();
      else throw Error("Operazione non disponibile");
      data.rev++;
      fs.mkdirSync(ctx.dataDirectory, { recursive: true });
      if (fs.existsSync(file)) fs.copyFileSync(file, file + ".bak");
      fs.writeFileSync(file + ".tmp", JSON.stringify(data, null, 2));
      fs.renameSync(file + ".tmp", file);
      ctx.events.emit("changed", {});
      return data.rev;
    }

    function snapshot() {
      try {
        const data = readState();
        return { rev: data.rev, ...build(planner.days(courseId), data.logs) };
      } catch (e) {
        return {
          error: e.message,
          today: rome(),
          logs: [],
          days: [],
          proposals: [],
        };
      }
    }
    return {
      change,
      snapshot,
      context(mod) {
        const a = snapshot(),
          d = a.days.find((x) => x.date === a.today);
        if (a.error) return { warning: a.error };
        return {
          date: a.today,
          scheduled: d?.task,
          plannedMinutes: d?.minutes,
          recordedMinutes: d?.used,
          proposed: a.proposals.filter((p) => p.module === mod).slice(0, 2),
          recentSelfReports: a.logs
            .filter((l) => l.module === mod)
            .slice(-3)
            .map(
              ({
                date,
                topic,
                area,
                state,
                exercise,
                help,
                result,
                fresh,
                next,
                minutes,
              }) => ({
                date,
                topic,
                area,
                state,
                exercise,
                help,
                result,
                fresh,
                next,
                minutes,
              }),
            ),
          instruction:
            "Proposals only. Do not infer completion, mastery, free time or delay from dates. Respect the learner's chosen module. Protect review days. Minutes are self-reported.",
        };
      },
    };
  }
  ctx.handle("activity", (input) =>
    instance(input.courseId || "crypto").change(input),
  );
  return instance;
}
module.exports = { calendar, build, rome, attach };
