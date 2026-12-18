export function activate(ctx) {
  const release = ctx.registerView({
    id: "courses",
    name: "Course Manager",
    mount(root, signal) {
      let courseId = "crypto",
        selected = "",
        manageOpen = false,
        revision = 0,
        view = "home",
        date = "",
        editing = false,
        loadedDate = "";
      const panel = document.createElement("div");
      panel.className = "lh-course";
      root.append(panel);
      function node(parent, tag, value = "", cls = "") {
        const el = document.createElement(tag);
        el.className = cls;
        el.textContent = value;
        parent.append(el);
        return el;
      }
      function button(parent, label, run, cls = "") {
        const b = node(parent, "button", label, cls);
        b.type = "button";
        b.onclick = async () => {
          if (b.disabled) return;
          b.disabled = true;
          try {
            await run(b);
          } catch (e) {
            if (!signal.aborted) node(parent, "p", e.message, "cm-error");
          } finally {
            b.disabled = false;
          }
        };
        return b;
      }
      async function load() {
        const token = ++revision;
        try {
          const data = await ctx.call("overview", { courseId });
          if (signal.aborted || token !== revision) return;
          if (data.empty) {
            panel.replaceChildren();
            const intro = node(panel, "div", "", "cm-page");
            node(intro, "h1", "Il tuo primo corso");
            node(
              intro,
              "p",
              "Apri una nuova chat Teaching e invia un messaggio come questo.",
            );
            const msg = node(intro, "textarea");
            msg.value =
              "Gestione corsi. Vorrei aggiungere il corso di … e pianificare insieme le lezioni.";
            msg.rows = 3;
            button(
              intro,
              "Copia messaggio",
              async (b) => {
                try {
                  await navigator.clipboard.writeText(msg.value);
                  b.textContent = "Copiato";
                } catch {
                  msg.select();
                }
              },
              "cm-primary",
            );
            node(
              intro,
              "p",
              "Dopo la conferma in chat troverai qui il calendario e i moduli.",
            );
            return;
          }
          courseId = data.course.id;
          const { modules, sessions, sources } = data;
          panel.replaceChildren();
          const page = node(panel, "div", "", "cm-page");
          const header = node(page, "header");
          const heading = node(header, "div");
          const course = data.course;
          async function switchTo(id, when) {
            if (editing) return;
            courseId = id;
            selected = "";
            date = when || "";
            view = when ? "calendar" : "home";
            manageOpen = false;
            panel.scrollTop = 0;
            await load();
          }
          if (data.catalog.length > 1) {
            const chooser = node(heading, "select", "", "cm-course-choice");
            chooser.setAttribute("aria-label", "Corso");
            for (const c of data.catalog)
              node(chooser, "option", c.name).value = c.id;
            chooser.value = courseId;
            chooser.onchange = () => {
              if (editing) {
                chooser.value = courseId;
                return;
              }
              switchTo(chooser.value);
            };
          } else node(heading, "h1", course.name);
          const actions = row(header, "cm-head-actions");
          const manage = node(page, "section", "", "cm-manage");
          manage.hidden = !manageOpen;
          const trigger = button(
            actions,
            "Pianifica in chat",
            (b) => {
              manage.hidden = !manage.hidden;
              manageOpen = !manage.hidden;
              b.setAttribute("aria-expanded", String(manageOpen));
            },
            "cm-outline",
          );
          trigger.setAttribute("aria-expanded", String(manageOpen));
          node(manage, "h2", "Gestione corsi");
          node(
            manage,
            "p",
            "Apri una nuova chat Teaching e descrivi cosa vuoi organizzare. Indica i materiali e il tempo disponibile. Per salvare, rispondi con la frase di conferma della bozza.",
          );
          for (const prompt of [
            "Gestione corsi. Vorrei aggiungere un corso e scegliere insieme i materiali.",
            "Gestione corsi. Rivediamo il piano di " +
              course.name +
              " per la prossima settimana. Controlla prima gli altri impegni.",
          ]) {
            const line = row(manage);
            node(line, "p", prompt);
            button(
              line,
              "Copia",
              async (b) => {
                try {
                  await navigator.clipboard.writeText(prompt);
                  b.textContent = "Copiato";
                } catch {
                  const area = node(line, "textarea");
                  area.value = prompt;
                  area.select();
                }
              },
              "cm-outline",
            );
          }
          if (data.managers.length) {
            node(manage, "h3", "Conversazioni di gestione");
            for (const session of data.managers)
              button(
                manage,
                session.title || "Riprendi pianificazione",
                () => ctx.app.openSession(session.id),
                "cm-link",
              );
          }

          const info = node(actions, "details");
          node(
            info,
            "summary",
            sources.filter((s) => s.ok).length +
              " / " +
              sources.length +
              " fonti",
          );
          const pop = node(info, "div", "", "cm-pop");
          node(pop, "strong", "Materiali · sola lettura");
          for (const s of sources)
            node(
              pop,
              "p",
              (s.ok ? "✓  " : "!  ") + s.name,
              s.ok ? "" : "cm-error",
            );
          node(
            pop,
            "p",
            "Gemini riceve gli estratti richiesti. Per gli appunti personali serve una richiesta esplicita.",
          );
          loadedDate = data.agenda.today;
          const a = data.agenda,
            day = a.days.find((d) => d.date === a.today);
          const fmt = (
            date,
            opts = { weekday: "long", day: "numeric", month: "long" },
          ) =>
            new Date(date + "T12:00:00Z").toLocaleDateString("it-IT", {
              ...opts,
              timeZone: "Europe/Rome",
            });
          const duration = (n) =>
            n === null
              ? "tempo non indicato"
              : n >= 60
                ? Math.floor(n / 60) +
                  " h" +
                  (n % 60 ? " " + (n % 60) + " min" : "")
                : n + " min";
          const area = { T: "Teoria", P: "Prove", E: "Esercizi d’esame" };
          const outcome = {
            "": "Esito non indicato",
            ok: "Corretto",
            partial: "Da completare",
            retry: "Da correggere",
          };
          const aid = {
            "": "Aiuto non indicato",
            none: "Senza aiuti",
            notes: "Con appunti",
            hint: "Con indizi",
            solution: "Con soluzione",
          };
          const states = {
            done: "Svolta",
            partial: "Parziale",
            deferred: "Rinviata",
          };
          const ids = Object.fromEntries(
            modules.map((m) => [m.id, m.id + " · " + m.title]),
          );
          ids.mix = "Attività mista";
          const tabs = node(page, "nav", "", "cm-tabs");
          tabs.setAttribute("aria-label", "Sezioni del corso");
          const content = node(page, "div");
          const views = {
            home: "Oggi",
            modules: "Moduli",
            calendar: "Calendario",
            journal: "Registro",
            all: "Tutti i corsi",
          };
          const controls = {};
          for (const [k, v] of Object.entries(views))
            controls[k] = button(tabs, v, () => go(k));
          function go(k, mod) {
            if (editing) {
              const error = content.querySelector(".cm-error");
              if (error)
                error.textContent =
                  "Salva o annulla la registrazione prima di cambiare sezione.";
              return;
            }
            view = k;
            if (mod) selected = mod;
            editing = false;
            panel.scrollTop = 0;
            content.replaceChildren();
            for (const [key, b] of Object.entries(controls))
              b.setAttribute("aria-pressed", String(key === k));
            if (a.error)
              node(
                content,
                "p",
                "Calendario non disponibile · " + a.error,
                "cm-warning",
              );
            if (k === "all") return combined();
            if (k === "modules") return moduleView(content);
            if (a.error) return;
            if (k === "calendar") return calendarView();
            if (k === "journal") return journal();
            home();
          }
          function row(parent, cls = "") {
            return node(parent, "div", "", "cm-row " + cls);
          }
          function openModule(parent, id) {
            const chat = sessions.find((s) => s.module === id);
            button(
              parent,
              chat ? "Riprendi " + id : "Apri " + id,
              () => (chat ? ctx.app.openSession(chat.id) : go("modules", id)),
              "cm-primary",
            );
          }
          function dayView(parent, d) {
            const group = row(parent, "cm-day");
            const body = node(group, "div");
            node(body, "h2", d.task);
            const line = [
              d.minutes ? duration(d.minutes) + " in programma" : "",
              d.network &&
              !data.portfolio.calendar
                .find((r) => r.date === d.date)
                ?.items.some(
                  (i) => i.id && /network/i.test(i.name + " " + i.id),
                )
                ? "Quota Network V2 " + duration(d.network * 60)
                : "",
              d.used ? duration(d.used) + " registrati" : "",
              d.kind === "review" ? "Solo ripasso" : "",
              d.used > d.minutes && d.minutes
                ? "Oltre il piano di " + duration(d.used - d.minutes)
                : "",
            ].filter(Boolean);
            if (line.length) node(body, "p", line.join("   ·   "));
            if (d.used > d.minutes && d.minutes)
              node(
                body,
                "p",
                "Non aggiungere altre ore in automatico. Registra eventuali attività da recuperare.",
              );
            if (
              d.modules.some(
                (id) => modules.find((m) => m.id === id)?.provisional,
              )
            )
              node(
                body,
                "p",
                "Programma provvisorio · verifica le lezioni disponibili.",
              );
            const actions = row(group);
            for (const id of d.modules
              .filter((id) => modules.some((m) => m.id === id))
              .slice(0, 2))
              openModule(actions, id);
            if (d.modules.length > 2)
              button(actions, "Altri moduli", () => go("modules"), "cm-link");
            if (d.kind !== "exam" && d.date <= a.today)
              button(actions, "Registra attività", () => form(d), "cm-outline");
          }
          function recovery(parent, items) {
            if (!items.length) return;
            node(parent, "h3", "Da riprendere");
            for (const p of items) {
              const l = a.logs.find((x) => x.id === p.id),
                line = row(parent, "cm-entry");
              const desc = node(line, "div");
              node(
                desc,
                "strong",
                (p.module === "mix" ? "Attività mista" : p.module) +
                  " · " +
                  p.next,
              );
              node(
                desc,
                "p",
                p.date
                  ? fmt(p.date) +
                      " · " +
                      duration(p.minutes) +
                      " nel tempo previsto per il corso" +
                      (p.left ? ", restano " + duration(p.left) : "") +
                      " (" +
                      p.basis +
                      ")"
                  : "Nessuno spazio nel piano attuale. Rivedi le priorità senza occupare i giorni liberi.",
              );
              if (p.date) {
                const slot = a.days.find((x) => x.date === p.date);
                node(
                  desc,
                  "small",
                  "Proposta · riduci prima gli extra. Dopo i recuperi restano " +
                    duration(slot.minutes - slot.used - slot.reserved) +
                    " del blocco previsto.",
                );
              }
              const actions = row(line);
              if (p.module !== "mix") openModule(actions, p.module);
              if (day && day.kind !== "exam")
                button(
                  actions,
                  "Registra seguito",
                  () => form(day, l),
                  "cm-outline",
                );
            }
          }
          function combined() {
            const head = row(content, "cm-head");
            node(head, "h2", "Carico di studio");
            node(
              head,
              "small",
              "Piani salvati · revisione " + data.meta.revision,
            );
            const upcoming = data.portfolio.calendar.filter(
              (x) => x.date >= a.today,
            );
            if (!upcoming.length)
              node(
                content,
                "p",
                "Nessuna attività futura. Prepara un piano in chat.",
              );
            for (const r of upcoming) {
              const block = node(content, "section", "", "cm-combined");
              const title = row(block);
              node(title, "strong", fmt(r.date), "cm-date");
              node(
                title,
                "strong",
                duration(r.minutes),
                r.minutes > 300 ? "cm-warning" : "",
              );
              if (r.minutes > 300)
                node(
                  block,
                  "small",
                  "Oltre 5 ore di studio previste. Verifica gli impegni in chat.",
                );
              for (const item of r.items) {
                const line = item.id
                  ? button(
                      block,
                      "",
                      () => switchTo(item.id, r.date),
                      "cm-line",
                    )
                  : node(block, "div", "", "cm-line");
                node(line, "span", item.name);
                node(line, "span", item.task);
                node(
                  line,
                  "strong",
                  item.kind === "exam" ? "Esame" : duration(item.minutes),
                );
              }
            }
            const past = node(content, "details");
            node(past, "summary", "Revisioni dei piani");
            for (const h of data.meta.history.slice().reverse())
              node(past, "p", "N. " + h.revision + " · " + h.summary);
            if (!data.meta.history.length)
              node(past, "p", "Non ci sono ancora revisioni.");
          }
          function home() {
            const head = row(content, "cm-head");
            node(head, "h2", fmt(a.today), "cm-date");
            node(
              head,
              "small",
              a.days.at(-1).kind === "exam"
                ? "Esame in piano · " +
                    fmt(a.days.at(-1).date, {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })
                : "Esame da definire",
            );
            if (day) dayView(content, day);
            else
              node(
                content,
                "p",
                "Oggi è fuori dal periodo del piano. Puoi consultare i moduli e le sessioni salvate.",
              );
            recovery(content, a.proposals);
            if (sessions.length) {
              const latest = sessions[0],
                last = latest.history.at(-1);
              const resume = row(content, "cm-entry");
              const desc = node(resume, "div");
              node(desc, "h3", "Ultima lezione · " + latest.module);
              node(
                desc,
                "strong",
                last?.topic || latest.title || latest.module,
              );
              node(desc, "p", last?.next || latest.topic || latest.input);
              const actions = row(resume);
              button(
                actions,
                "Riprendi lezione",
                () => ctx.app.openSession(latest.id),
                "cm-outline",
              );
              if (day && day.kind !== "exam" && last)
                button(
                  actions,
                  "Registra lezione",
                  () => form(day, null, latest),
                  "cm-link",
                );
            }
            const future = a.days
              .filter((d) => d.date > a.today && d.kind !== "free")
              .slice(0, 4);
            if (future.length) {
              const top = row(content, "cm-head");
              node(top, "h3", "Prossimi giorni");
              button(
                top,
                "Calendario completo",
                () => go("calendar"),
                "cm-link",
              );
              for (const d of future) dayLine(content, d);
            }
            if (!sessions.length && modules.some((m) => !m.archived))
              node(
                content,
                "p",
                "Per iniziare scrivi corso e modulo in Teaching, ad esempio «Continuiamo con il modulo " +
                  (day?.modules[0] || modules.find((m) => !m.archived)?.id) +
                  " di " +
                  course.name +
                  "».",
                "cm-hint",
              );
          }
          function dayLine(parent, d) {
            const b = button(
              parent,
              "",
              () => {
                date = d.date;
                go("calendar");
              },
              "cm-line",
            );
            node(
              b,
              "span",
              fmt(d.date, { weekday: "short", day: "numeric", month: "short" }),
            );
            node(b, "span", d.task);
            node(b, "strong", d.minutes ? duration(d.minutes) : "");
          }
          function calendarView() {
            const i = a.days.findIndex((d) => d.date === (date || a.today));
            const index =
              i < 0 ? (a.today < a.days[0].date ? 0 : a.days.length - 1) : i;
            const d = a.days[index];
            date = d.date;
            const start = index - (index % 7),
              week = a.days.slice(start, start + 7);
            const head = row(content, "cm-head");
            node(
              head,
              "h2",
              fmt(week[0].date, { day: "numeric", month: "long" }) +
                " – " +
                fmt(week.at(-1).date, { day: "numeric", month: "long" }),
            );
            const buttons = row(head);
            const shift = (i) => {
              date = a.days[i].date;
              go("calendar");
            };
            button(
              buttons,
              "Precedente",
              () => shift(start - 7),
              "cm-outline",
            ).disabled = !start;
            button(
              buttons,
              "Oggi",
              () => {
                date = "";
                go("calendar");
              },
              "cm-link",
            ).disabled = !day;
            button(
              buttons,
              "Successiva",
              () => shift(start + 7),
              "cm-outline",
            ).disabled = start + 7 >= a.days.length;
            const strip = node(content, "div", "", "cm-week");
            for (const x of week) {
              const b = button(strip, "", () => {
                date = x.date;
                go("calendar");
              });
              b.setAttribute("aria-pressed", String(x === d));
              b.title = x.task;
              if (x.date === a.today) b.setAttribute("aria-current", "date");
              node(b, "small", fmt(x.date, { weekday: "short" }));
              node(b, "strong", String(Number(x.date.slice(-2))));
              node(
                b,
                "span",
                x.kind === "free"
                  ? "Libero"
                  : x.kind === "exam"
                    ? "Esame"
                    : x.minutes
                      ? duration(x.minutes)
                      : "Pausa",
              );
            }
            node(content, "h3", fmt(d.date), "cm-date");
            dayView(content, d);
            recovery(
              content,
              a.proposals.filter((p) => p.date === date),
            );
            entries(
              content,
              a.logs.filter((l) => l.date === date),
            );
            node(
              content,
              "h3",
              "Settimana · " +
                duration(week.reduce((s, x) => s + x.minutes, 0)) +
                " di studio previste",
            );
            for (const x of week) dayLine(content, x);
          }
          function entries(parent, logs) {
            for (const l of [...logs].reverse()) {
              const line = row(parent, "cm-entry");
              const body = node(line, "div");
              node(
                body,
                "strong",
                (l.module === "mix" ? "Misto" : l.module) +
                  " · " +
                  (l.exercise ? l.exercise + " · " : "") +
                  l.topic,
              );
              node(
                body,
                "p",
                [
                  fmt(l.date),
                  area[l.area],
                  states[l.state],
                  duration(l.minutes),
                  l.planned !== null ? duration(l.planned) + " previsti" : "",
                ]
                  .filter(Boolean)
                  .join(" · "),
              );
              if (l.result || l.help || l.fresh)
                node(
                  body,
                  "small",
                  [
                    outcome[l.result],
                    aid[l.help],
                    l.fresh === "yes"
                      ? "Quesito nuovo"
                      : l.fresh === "no"
                        ? "Già affrontato"
                        : "",
                  ]
                    .filter(Boolean)
                    .join(" · "),
                );
              if (l.next)
                node(
                  body,
                  "p",
                  (a.logs.some((x) => x.parent === l.id)
                    ? "Seguito registrato · "
                    : "Seguito · ") + l.next,
                );
              if (l.minutes && l.planned && l.minutes - l.planned >= 60)
                node(
                  body,
                  "p",
                  "Sforamento di " +
                    duration(l.minutes - l.planned) +
                    ". Riduci il prossimo blocco e mantieni il tentativo autonomo.",
                  "cm-warning",
                );
              if (l === a.logs.at(-1))
                button(
                  line,
                  "Annulla inserimento",
                  async (b) => {
                    if (!b.dataset.ok) {
                      b.dataset.ok = "1";
                      b.textContent = "Conferma annullamento";
                      return;
                    }
                    await ctx.call("activity", {
                      courseId,
                      rev: a.rev,
                      action: "undo",
                      item: { id: l.id },
                    });
                    await load();
                  },
                  "cm-detach",
                );
            }
          }
          function journal() {
            const head = row(content, "cm-head");
            node(head, "h2", "Attività dichiarate");
            if (a.days.length >= 2 && a.today >= a.days[0].date)
              button(
                head,
                "Registra attività",
                () => form(day?.kind !== "exam" && day ? day : a.days.at(-2)),
                "cm-primary",
              );
            const summary = node(content, "div", "", "cm-stats");
            for (const [k, v] of Object.entries(area)) {
              const rows = a.logs.filter(
                (l) => l.area === k && l.state !== "deferred",
              );
              const col = node(summary, "div");
              node(col, "strong", v);
              node(
                col,
                "p",
                rows.length
                  ? rows.length +
                      " attività · " +
                      (rows.some((l) => l.minutes !== null)
                        ? duration(
                            rows.reduce((n, l) => n + (l.minutes || 0), 0),
                          ) + " registrati"
                        : "tempo non indicato")
                  : "Nessun dato",
              );
              if (rows.length) {
                const unaided = rows.filter(
                  (l) =>
                    l.result === "ok" &&
                    l.help === "none" &&
                    (k !== "E" || l.fresh === "yes"),
                ).length;
                node(
                  col,
                  "small",
                  unaided +
                    (k === "E"
                      ? " corretti, nuovi e senza aiuto"
                      : " corretti senza aiuto"),
                );
              }
            }
            node(
              content,
              "p",
              "Il registro distingue le attività svolte dai risultati. Per l’autonomia d’esame serve un quesito nuovo senza appunti.",
              "cm-hint",
            );
            recovery(content, a.proposals);
            if (a.logs.length) {
              const filter = node(content, "select", "", "cm-filter");
              filter.setAttribute("aria-label", "Filtra le attività");
              for (const [v, t] of Object.entries({
                all: "Tutti i moduli",
                ...ids,
              }))
                node(filter, "option", t).value = v;
              const feed = node(content, "div");
              filter.onchange = () => {
                feed.replaceChildren();
                const rows = a.logs.filter(
                  (l) => filter.value === "all" || l.module === filter.value,
                );
                if (!rows.length)
                  node(feed, "p", "Nessuna attività registrata.");
                entries(feed, rows);
              };
              filter.onchange();
            }
            const tutor = sessions.filter((s) => s.history.length);
            if (tutor.length) {
              node(content, "h3", "Osservazioni del tutor");
              for (const s of tutor) {
                const last = s.history.at(-1);
                button(
                  content,
                  s.module +
                    " · " +
                    last.topic +
                    " · " +
                    (last.gap || last.next),
                  () => go("modules", s.module),
                  "cm-link",
                );
              }
            }
          }
          function form(d, prev, session) {
            const hint = session?.history.at(-1);
            editing = true;
            content.replaceChildren();
            panel.scrollTop = 0;
            const top = row(content, "cm-head");
            node(top, "h2", prev ? "Registra il seguito" : "Registra attività");
            button(
              top,
              "Annulla",
              () => {
                editing = false;
                go(view);
              },
              "cm-link",
            );
            const f = node(content, "form", "", "cm-fields");
            const field = (title, type, initial, options) => {
              const label = node(f, "label", title),
                el = node(label, options ? "select" : "input");
              if (options)
                for (const [v, t] of Object.entries(options))
                  node(el, "option", t).value = v;
              else {
                el.type = type;
                if (type === "number") {
                  el.min = 0;
                  el.max = 1440;
                } else el.maxLength = 300;
              }
              el.value = initial ?? "";
              return el;
            };
            const when = field("Data", "date", d.date);
            when.min = prev?.date || a.days[0].date;
            when.max = [
              a.today,
              (a.days.at(-1).kind === "exam" ? a.days.at(-2) : a.days.at(-1))
                .date,
            ].sort()[0];
            when.required = true;
            const mod = field(
              "Modulo",
              "",
              prev?.module || session?.module || d.modules[0] || "mix",
              ids,
            );
            const kind = field(
              "Attività",
              "",
              prev?.area || hint?.area || "T",
              area,
            );
            mod.disabled = kind.disabled = !!prev;
            const ex = field("Quesito", "", "", { "": "Nessuno" });
            function exercise() {
              ex.replaceChildren();
              node(ex, "option", "Nessuno").value = "";
              for (const [id] of modules.find((m) => m.id === mod.value)
                ?.exercises || [])
                node(ex, "option", id).value = id;
              ex.parentElement.hidden =
                kind.value !== "E" || ex.options.length === 1;
            }
            kind.onchange = mod.onchange = exercise;
            exercise();
            if (prev?.exercise) ex.value = prev.exercise;
            const topic = field(
              "Argomento",
              "text",
              prev?.next || hint?.topic || "",
            );
            topic.placeholder = "Es. riduzione di sicurezza";
            topic.required = true;
            const status = field("Stato dell’attività", "", "", {
              "": "Scegli lo stato",
              ...states,
            });
            status.required = true;
            const time = field("Minuti attivi", "number"),
              planned = field(
                "Minuti stimati inizialmente",
                "number",
                prev?.remaining,
              );
            const result = field("Esito", "", "", outcome),
              help = field("Aiuto", "", "", aid);
            const fresh = field("Quesito mai affrontato", "", "", {
              "": "Non indicato",
              yes: "Sì",
              no: "No",
            });
            fresh.parentElement.hidden = kind.value !== "E";
            const next = field("Prossimo passo", "text", hint?.next || ""),
              remaining = field("Minuti ancora necessari", "number");
            status.onchange = () => {
              fresh.parentElement.hidden =
                kind.value !== "E" || status.value === "deferred";
              for (const x of [time, result, help])
                x.parentElement.hidden = status.value === "deferred";
              for (const x of [next, remaining])
                x.parentElement.hidden =
                  !status.value || status.value === "done";
              next.required = !next.parentElement.hidden;
            };
            status.onchange();
            kind.onchange = () => {
              exercise();
              status.onchange();
            };
            const footer = row(f, "cm-footer");
            node(
              footer,
              "small",
              "I tempi sono facoltativi. I dati restano nel plugin e aiutano Gemini a riprendere il modulo.",
            );
            const submit = node(
              footer,
              "button",
              "Salva attività",
              "cm-primary",
            );
            submit.type = "submit";
            const err = node(f, "p", "", "cm-error");
            err.setAttribute("role", "alert");
            const value = (x) => (x.parentElement.hidden ? "" : x.value);
            const number = (x) => (value(x) === "" ? null : Number(x.value));
            f.onsubmit = async (e) => {
              e.preventDefault();
              if (submit.disabled) return;
              submit.disabled = true;
              try {
                const item = {
                  date: when.value,
                  module: mod.value,
                  area: kind.value,
                  exercise: value(ex),
                  topic: topic.value,
                  state: status.value,
                  minutes: number(time),
                  planned: number(planned),
                  help: value(help),
                  fresh: value(fresh),
                  result: value(result),
                  next: value(next),
                  remaining: number(remaining),
                  parent: prev?.id || "",
                };
                await ctx.call("activity", {
                  courseId,
                  rev: a.rev,
                  action: "add",
                  item,
                });
                editing = false;
                view = "journal";
                await load();
              } catch (e) {
                err.textContent = e.message;
                submit.disabled = false;
              }
            };
          }
          go(view);
          function moduleView(page) {
            if (!modules.length) {
              node(
                page,
                "p",
                "Non ci sono ancora moduli. Aggiungili nella chat di gestione.",
              );
              return;
            }
            const grid = node(page, "div", "", "cm-grid");
            const list = node(grid, "div", "", "cm-list");
            const detail = node(grid, "div", "", "cm-detail");
            const buttons = [];
            for (const m of modules) {
              const b = button(list, "", () => show(m));
              buttons.push(b);
              node(b, "strong", m.id);
              const col = node(b, "span");
              node(col, "span", m.title);
              node(
                col,
                "small",
                m.archived ? "Archiviato · " + m.source : m.source,
              );
              if (sessions.some((s) => s.module === m.id))
                node(b, "span", "Chat", "cm-arrow").title = "Chat collegata";
            }
            function show(m) {
              selected = m.id;
              buttons.forEach((b, i) =>
                b.setAttribute(
                  "aria-pressed",
                  String(modules[i].id === selected),
                ),
              );
              detail.replaceChildren();
              node(detail, "h2", m.id + " · " + m.title);
              node(detail, "small", m.source);
              if (m.provisional)
                node(
                  detail,
                  "p",
                  "Materiale provvisorio. Verifica le lezioni dell’anno corrente prima di procedere.",
                  "cm-warning",
                );
              const chats = sessions.filter((s) => s.module === m.id);
              for (const c of chats) {
                const box = node(detail, "section", "", "cm-chat");
                button(
                  box,
                  "Apri  ·  " + (c.title || m.id),
                  () => ctx.app.openSession(c.id),
                  "cm-link",
                );
                if (c.topic) node(box, "p", c.topic);
                button(
                  box,
                  "Scollega chat",
                  async (b) => {
                    if (b.dataset.sure) {
                      await ctx.call("detach", { id: c.id });
                      await load();
                    } else {
                      b.dataset.sure = "yes";
                      b.textContent =
                        "Conferma · la chat rimarrà in LearnHarness";
                    }
                  },
                  "cm-detach",
                );
                const h = c.history.at(-1);
                if (h) {
                  node(box, "small", "PROSSIMO PASSO");
                  node(box, "p", h.next);
                  const records = node(box, "details");
                  node(
                    records,
                    "summary",
                    "Osservazioni del tutor (" + c.history.length + ")",
                  );
                  for (const item of [...c.history].reverse()) {
                    node(
                      records,
                      "strong",
                      { T: "Teoria", P: "Prova", E: "Esercizio" }[item.area] +
                        " · " +
                        item.topic,
                    );
                    for (const [k, l] of [
                      ["attempt", "Tentativo"],
                      ["help", "Aiuto"],
                      ["gap", "Da rivedere"],
                    ])
                      if (item[k]) node(records, "p", l + " · " + item[k]);
                    node(
                      records,
                      "small",
                      new Date(item.at).toLocaleDateString("it-IT") +
                        " · Rif. " +
                        item.ref.slice(-8),
                    );
                  }
                }
              }
              if (!chats.length && !m.archived) {
                const prompt =
                  "Continuiamo con il modulo " +
                  m.id +
                  " di " +
                  course.name +
                  ".";
                const input = node(detail, "textarea");
                input.readOnly = true;
                input.value = prompt;
                input.rows = 2;
                input.setAttribute("aria-label", "Messaggio iniziale");
                button(
                  detail,
                  "Copia messaggio iniziale",
                  async (b) => {
                    try {
                      await navigator.clipboard.writeText(prompt);
                      b.textContent = "Copiato · incolla in New session";
                    } catch {
                      input.focus();
                      input.select();
                      b.textContent = "Premi Ctrl+C per copiare";
                    }
                  },
                  "cm-primary",
                );
              }
              const more = node(detail, "details");
              more.hidden = !!m.archived;
              node(more, "summary", "Collega una chat esistente");
              more.ontoggle = async () => {
                if (!more.open || more.children.length > 1) return;
                try {
                  const choices = await ctx.call("choices");
                  if (!more.isConnected) return;
                  if (!choices.length)
                    node(
                      more,
                      "p",
                      "Nessuna altra sessione Teaching disponibile.",
                    );
                  for (const c of choices)
                    button(
                      more,
                      c.title || c.id,
                      async () => {
                        await ctx.call("bind", {
                          courseId,
                          module: m.id,
                          id: c.id,
                        });
                        await load();
                      },
                      "cm-link",
                    );
                } catch (e) {
                  node(more, "p", e.message, "cm-error");
                }
              };
              if (m.exercises.length) node(detail, "h3", "Esercizi");
              for (const [code, , desc, type, , status] of m.exercises) {
                const ex = node(detail, "div", "", "cm-ex");
                node(ex, "strong", code);
                const col = node(ex, "div");
                node(col, "div", desc);
                node(col, "small", type + " · " + status);
              }
            }
            show(
              modules.find((m) => m.id === (selected || sessions[0]?.module)) ||
                modules[0],
            );
            list
              .querySelector('[aria-pressed="true"]')
              ?.scrollIntoView({ block: "nearest" });
          }
        } catch (e) {
          if (signal.aborted) return;
          panel.replaceChildren();
          node(panel, "p", "Corso non disponibile · " + e.message, "cm-error");
          button(panel, "Riprova", load);
        }
      }
      const off = ctx.onNotification((e) => {
        if (!editing && e.topic === "changed") load();
      });
      const sync = ctx.onResync(() => {
        if (!editing) load();
      });
      load();
      const timer = setInterval(() => {
        if (
          !editing &&
          loadedDate &&
          loadedDate !==
            new Intl.DateTimeFormat("sv-SE", {
              timeZone: "Europe/Rome",
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
            }).format(new Date())
        ) {
          date = "";
          load();
        }
      }, 60000);
      return () => {
        clearInterval(timer);
        off();
        sync();
        panel.remove();
      };
    },
  });
  const action = ctx.registerAction({
    id: "open",
    name: "Course Manager",
    run: () => ctx.app.openView("courses"),
  });
  const sidebar = ctx.placeAction({
    id: "open-sidebar",
    actionId: "open",
    location: "sidebar",
  });
  return () => {
    sidebar();
    action();
    release();
  };
}
