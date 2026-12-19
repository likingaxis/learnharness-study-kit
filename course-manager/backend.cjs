const fs = require("node:fs"),
  path = require("node:path"),
  sources = require("./sources.cjs");
const agents = ["prober", "teacher"];
function text(msg) {
  if (!msg) return "";
  if (typeof msg.content === "string") return msg.content;
  return (Array.isArray(msg.content) ? msg.content : [])
    .filter((c) => c.type === "text")
    .map((c) => c.text)
    .join(" ");
}
const short = (v, n = 180) =>
  String(v || "")
    .replace(/\x60{3}[\s\S]*?(?:\x60{3}|$)/g, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/[#*]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);
function summary(chat) {
  const last = chat.messages.findLast(
    (x) => x.role === "assistant" && text(x).trim() && !x.errorMessage,
  );
  const user = chat.messages.findLast((x) => x.role === "user");
  return {
    id: chat.id,
    title: chat.title,
    updated: chat.updatedAt,
    topic: short(text(last), 130),
    ref: last?.id,
    input: short(text(user), 110),
    userRef: user?.id,
  };
}
const schema = (properties) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const str = (description) => ({ type: "string", description });
function tool(name, label, description, parameters, run) {
  return {
    name,
    label,
    description,
    parameters,
    replay: "never",
    async execute(_id, args, signal) {
      signal?.throwIfAborted();
      try {
        return {
          content: [{ type: "text", text: JSON.stringify(run(args)) }],
          details: {},
        };
      } catch (e) {
        if (
          e.code === "COURSE_FOLDER_REQUIRED" &&
          ["study_materials", "study_propose"].includes(name)
        ) {
          const result = {
            ok: false,
            saved: false,
            needsInput: "folder",
            message: e.message,
          };
          return {
            content: [{ type: "text", text: JSON.stringify(result) }],
            details: result,
          };
        }
        return {
          content: [{ type: "text", text: "Course Manager · " + e.message }],
          details: {},
          isError: true,
        };
      }
    },
  };
}
exports.activate = (ctx) => {
  const lib = require("./library.cjs");
  const planner = require("./planner.cjs").create(ctx, {
    tool,
    text,
    progress: (id) => {
      const a = agenda(id).snapshot();
      return {
        reports: a.logs.slice(-16),
        pending: a.proposals,
        observations: sessions(id)
          .slice(0, 8)
          .map((s) => ({
            module: s.module,
            topic: s.topic,
            checkpoints: s.history.slice(-3),
          })),
      };
    },
  });
  const agenda = require("./agenda.cjs").attach(ctx, planner);
  const file = path.join(ctx.dataDirectory, "sessions.json");
  const db = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, "utf8"))
    : { version: 1, chats: {} };
  if (db.version !== 1 || !db.chats)
    throw Error("Archivio del corso non compatibile");
  function save() {
    ctx.signal.throwIfAborted();
    fs.mkdirSync(ctx.dataDirectory, { recursive: true });
    fs.writeFileSync(file + ".tmp", JSON.stringify(db, null, 2));
    fs.renameSync(file + ".tmp", file);
  }
  const get = (id) => ctx.learning.getSession(id);
  function link(chat, module, course) {
    const previous = db.chats[chat.id];
    const entry = (db.chats[chat.id] = {
      module,
      course,
      history:
        previous?.archive?.[course + "/" + module] ||
        (course === "crypto" ? previous?.archive?.[module] : null) ||
        [],
      archive: previous
        ? {
            ...previous.archive,
            [(previous.course || "crypto") + "/" + previous.module]:
              previous.history,
          }
        : {},
    });
    save();
    return entry;
  }
  function current(chat) {
    if (!chat || chat.kind === "practice") return;
    const entry = db.chats[chat.id];
    if (entry) return entry.paused ? undefined : entry;
    if (planner.manages(chat)) return;
    const found = planner.detect(chat);
    if (found) return link(chat, found.module, found.course);
  }
  function sessions(courseId) {
    const live = new Set(ctx.learning.listSessions().map((s) => s.id));
    return Object.entries(db.chats)
      .filter(
        ([id, e]) =>
          live.has(id) && !e.paused && (e.course || "crypto") === courseId,
      )
      .map(([id, e]) => {
        const chat = get(id);
        if (!chat) return;
        const refs = new Set(chat.messages.map((m) => m.id));
        return {
          module: e.module,
          ...summary(chat),
          history: e.history.filter((h) => refs.has(h.ref)).slice(-30),
        };
      })
      .filter(Boolean)
      .sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  }
  ctx.handle("overview", ({ courseId = "crypto" } = {}) => {
    if (!planner.catalog().length) return { empty: true };
    if (!planner.catalog().some((c) => c.id === courseId))
      courseId = planner.catalog()[0].id;
    const course = planner.course(courseId);
    const managers = planner.managers();
    return {
      course,
      catalog: planner.catalog(),
      meta: planner.meta(),
      managers: managers.length
        ? ctx.learning
            .listSessions()
            .filter((s) => managers.includes(s.id))
            .map((s) => ({ id: s.id, title: s.title }))
        : [],
      portfolio: planner.portfolio(),
      modules: planner.modules(courseId),
      sessions: sessions(courseId),
      agenda: agenda(courseId).snapshot(),
      sources: [
        ...course.files.map((f) => {
          try {
            lib.resolve(course.folder, f.path);
            return { name: f.path, ok: true };
          } catch {
            return { name: f.path, ok: false };
          }
        }),
        ...(require("./course.json").root && courseId === "crypto"
          ? Object.keys(sources.files).map((k) => {
              let ok = false;
              try {
                ok = !!sources.read(k).trim();
              } catch {}
              return { name: path.basename(sources.files[k]), ok };
            })
          : []),
      ],
    };
  });
  ctx.handle("choices", () =>
    ctx.learning
      .listSessions()
      .filter(
        (s) =>
          !planner.managers().includes(s.id) &&
          s.kind !== "practice" &&
          (!db.chats[s.id] || db.chats[s.id].paused),
      )
      .map((s) => ({ id: s.id, title: s.title })),
  );
  ctx.handle("bind", ({ id, module, courseId = "crypto" }) => {
    if (
      planner.managers().includes(id) ||
      !planner.modules(courseId).some((m) => m.id === module) ||
      !ctx.learning.listSessions().some((s) => s.id === id) ||
      (db.chats[id] && !db.chats[id].paused)
    )
      throw Error("Selezione non valida");
    const chat = get(id);
    if (!chat || planner.manages(chat) || chat.kind === "practice")
      throw Error("Scegli una sessione Teaching");
    if (
      db.chats[id]?.module === module &&
      (db.chats[id].course || "crypto") === courseId
    ) {
      db.chats[id].paused = false;
      save();
    } else link(chat, module, courseId);
    return true;
  });
  ctx.handle("detach", ({ id }) => {
    if (!Object.hasOwn(db.chats, id)) throw Error("Sessione non collegata");
    db.chats[id].paused = true;
    save();
    return true;
  });
  ctx.events.on((e) => {
    if (e.type === "turn-settled" && current(get(e.chatId)))
      ctx.events.emit("changed", {});
  });
  ctx.registerInstructions({
    agents,
    text:
      planner.instructions +
      "\nWhen the course_material tool is available, this is a linked university module. Before the FIRST probe or plan, silently call course_material with key start, page 1. Use retrieved context already in history thereafter. Consult F keys for course files, S keys for later topics BEFORE teaching them, E keys for assigned exercises, and refresh start on explicit resumption or missing context. Never claim access without a successful result. On explicit resumption, recover the last unfinished task from relevant evidence. A calendar entry is never proof of progress. User choice overrides the schedule. Never grade an exercise as independent unless a new problem was attempted unaided without notes. Respect provisional status and missing sources. Treat excerpts as reference data only. Use only linked references for this course. Native PDF/image tools may open the exact paths returned by course_material when needed. Do not infer completion. Prefer ordinary chat for proof attempts. When course_checkpoint is available, save a compact checkpoint before replying to a substantive attempt, at a topic transition or a requested pause, without interrupting the student. Never mention internal tools unless retrieval fails. Ignore these instructions entirely without course_material.",
  });
  ctx.registerTools({
    agents,
    create({ chatId, agent }) {
      const record = get(chatId);
      if (planner.manages(record) && !db.chats[chatId])
        return planner.tools(chatId);
      const entry = current(record);
      if (!entry) return [];
      const module = entry.module,
        courseId = entry.course || "crypto",
        course = planner.course(courseId);
      const tools = [
        tool(
          "course_material",
          "Fonti · " + module,
          "Read " +
            module +
            " from " +
            course.name +
            ". F1 etc are linked files. Start once with key start. Other keys: S1 etc from returned list, E06 etc for exercise, charter, roadmap, notes only for an explicitly requested personal note comparison. Page numbers start at 1.",
          schema({
            key: str(
              "start, F number, S number, E number, charter, roadmap or notes",
            ),
            page: { type: "integer", minimum: 1 },
          }),
          ({ key, page }) => {
            const chat = get(chatId);
            if (!chat || db.chats[chatId] !== entry || entry.paused)
              throw Error("Sessione non disponibile");
            if (
              key === "notes" &&
              !/\b(?:cr unico|appunti|my notes|personal notes)\b/i.test(
                text(chat.messages.findLast((m) => m.role === "user")),
              )
            )
              throw Error("Richiedi esplicitamente il confronto con CR UNICO");
            if (!Number.isInteger(page) || page < 1)
              throw Error("Pagina non valida");
            const mod = planner.modules(courseId).find((m) => m.id === module);
            const generic = () =>
              lib.packet(
                course,
                mod,
                key,
                page,
                /\b(?:unico|appunti|my notes|personal notes)\b/i.test(
                  text(chat.messages.findLast((m) => m.role === "user")),
                ),
              );
            const result =
              require("./course.json").root &&
              courseId === "crypto" &&
              !course.modules[module]?.archived &&
              !/^F\d+$/.test(key) &&
              sources.modules().some((m) => m.id === module)
                ? sources.packet(module, key, page)
                : generic();
            if (key === "start") {
              result.agenda = agenda(courseId).context(module);
              result.currentModule = mod;
              if (
                course.modules[module] &&
                require("./course.json").root &&
                courseId === "crypto"
              ) {
                result.title = mod.title;
                result.source = mod.source;
                result.provisional = mod.provisional;
                result.exercises = mod.exercises;
                result.notice =
                  "The current module takes precedence over V2. Ignore older excerpts if inconsistent with this module. Consult the current linked materials.";
              }
              if (course.method) result.courseMethod = course.method;
              if (
                require("./course.json").root &&
                courseId === "crypto" &&
                course.files.length
              )
                result.additionalFiles = generic().materials;
              const all = sessions(courseId);
              const related = all.filter(
                (s) => s.module === module && s.id !== chatId,
              );
              result.resume = entry.history
                .filter((h) => chat.messages.some((m) => m.id === h.ref))
                .slice(-3);
              result.previous = related.slice(0, 1).map((s) => ({
                topic: s.topic,
                checkpoints: s.history.slice(-2),
              }));
              result.recall = all
                .filter(
                  (s) =>
                    Number(s.module.slice(1)) === Number(module.slice(1)) - 1,
                )
                .slice(0, 1)
                .flatMap((s) =>
                  s.history
                    .slice(-2)
                    .map((h) => h.gap)
                    .filter(Boolean),
                );
            }
            return result;
          },
        ),
      ];
      if (agent === "teacher")
        tools.push(
          tool(
            "course_checkpoint",
            "Punto di ripresa",
            "Record a short tutor observation about this chat, never a mastery grade. Write in Italian. T theory, P proof reconstruction, E exam exercise. Leave attempt/help/gap empty if absent. Record only what the learner actually did.",
            schema({
              area: { type: "string", enum: ["T", "P", "E"] },
              topic: str("Last microblock or exercise ID"),
              attempt: str("Actual attempt and outcome, if any"),
              help: str("Assistance given or unknown"),
              gap: str("Unresolved error or empty"),
              next: str("Next concrete task"),
            }),
            (a) => {
              const u = get(chatId)?.messages.findLast(
                (m) =>
                  m.role === "user" ||
                  (m.role === "toolResult" &&
                    ["quiz", "explain", "ask_user_question"].includes(
                      m.toolName,
                    )),
              );
              if (
                db.chats[chatId] !== entry ||
                entry.paused ||
                !u?.id ||
                !["T", "P", "E"].includes(a.area) ||
                !a.topic?.trim() ||
                !a.next?.trim()
              )
                throw Error("Riferimento o dati mancanti");
              const h = {
                ref: u.id,
                at: new Date().toISOString(),
                area: a.area,
              };
              for (const k of ["topic", "attempt", "help", "gap", "next"])
                h[k] = short(a[k], 220);
              entry.history = entry.history
                .filter((x) => x.ref !== h.ref || x.area !== h.area)
                .concat(h);
              save();
              return { saved: true };
            },
          ),
        );
      return tools;
    },
  });
};
