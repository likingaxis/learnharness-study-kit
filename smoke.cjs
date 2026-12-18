const assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os");
const dataDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "lh-kit-"));
const chat = {
  id: "test",
  messages: [
    { id: "first", role: "user", content: "Gestione corsi. Aggiungi Algebra" },
  ],
};
let factory;
const ops = {};
function activate() {
  require(
    path.resolve(process.argv[2] || "course-manager", "backend.cjs"),
  ).activate({
    dataDirectory,
    signal: new AbortController().signal,
    learning: { listSessions: () => [chat], getSession: () => chat },
    events: { on() {}, emit() {} },
    handle(k, v) {
      ops[k] = v;
    },
    registerTools(t) {
      factory = t;
    },
    registerInstructions() {},
  });
}
(async () => {
  activate();
  assert(ops.overview().empty);
  const call = async (name, args) => {
    const t = factory
      .create({ chatId: "test", agent: "prober" })
      .find((t) => t.name === name);
    const r = await t.execute("call", args);
    assert(!r.isError, r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  const draft = await call("study_propose", {
    courseId: "algebra",
    name: "Algebra",
    summary: "Primo modulo",
    modules: [{ id: "M1", title: "Vettori" }],
  });
  assert(ops.overview().empty);
  chat.messages.push({
    id: "second",
    role: "user",
    content: draft.confirmation,
  });
  assert(
    (
      await call("study_decide", {
        action: "apply",
        code: draft.confirmation.split(" ")[1],
      })
    ).saved,
  );
  activate();
  const o = ops.overview({ courseId: "crypto" });
  assert.equal(o.course.id, "algebra");
  assert(o.agenda.days.length);
  console.log("OK: empty profile, proposal, approval, restart");
})();
