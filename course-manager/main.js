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
            const chooser = button(
              heading,
              course.name,
              () => {},
              "cm-course-choice",
            );
            chooser.setAttribute("aria-label", "Cambia corso · " + course.name);
            const menu = node(heading, "div", "", "cm-choices");
            menu.popover = "auto";
            chooser.onclick = null;
            chooser.popoverTargetElement = menu;
            menu.onbeforetoggle = (e) => {
              if (e.newState !== "open") return;
              if (editing) {
                e.preventDefault();
                go(view);
                return;
              }
              const rect = chooser.getBoundingClientRect();
              menu.style.left =
                Math.max(8, Math.min(rect.left, window.innerWidth - 328)) +
                "px";
              menu.style.top = rect.bottom + 6 + "px";
              menu.style.maxHeight =
                Math.max(120, window.innerHeight - rect.bottom - 20) + "px";
            };
            menu.ontoggle = () => {
              const open = menu.matches(":popover-open");
              chooser.setAttribute("aria-expanded", String(open));
              if (open)
                menu
                  .querySelector("[aria-pressed=true]")
                  ?.focus({ preventScroll: true });
            };
            menu.onkeydown = (e) => {
              if (e.key === "Escape") chooser.focus();
            };
            for (const c of data.catalog) {
              const option = button(menu, c.name, () => {
                menu.hidePopover();
                chooser.focus();
                if (c.id !== courseId || view === "all") return switchTo(c.id);
              });
              option.setAttribute("aria-pressed", String(c.id === courseId));
            }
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
            info.hidden = k === "all";
            const name = heading.querySelector(".cm-course-choice,h1");
            if (name) {
              name.textContent = k === "all" ? "Tutti i corsi" : course.name;
              if (name.tagName === "BUTTON")
                name.setAttribute(
                  "aria-label",
                  "Cambia corso · " + name.textContent,
                );
            }
            if (k === "all") return calendarView();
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
            const group = row(
              parent,
              parent === content && d.minutes ? "cm-day cm-feature" : "cm-day",
            );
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
            date ||= a.today;
            const [year, month, dayNum] = date.split("-").map(Number);
            const iso = (offset, n) =>
              new Date(Date.UTC(year, month - 1 + offset, n))
                .toISOString()
                .slice(0, 10);
            const mondayIndex = (key) =>
              (new Date(key + "T12:00Z").getUTCDay() + 6) % 7;
            const start = mondayIndex(iso(0, 1));
            const count = Number(iso(1, 0).slice(-2));
            const all = view === "all";
            const days = all
              ? data.portfolio.calendar.map((x) => ({
                  ...x,
                  task: x.items.map((i) => i.name + " · " + i.task).join(" / "),
                  kind: x.items.some((i) => i.kind === "exam")
                    ? "exam"
                    : "study",
                }))
              : a.days;
            const byDate = new Map(days.map((x) => [x.date, x]));
            function mark(parent, id) {
              const dot = node(parent, "i", "", "cm-dot");
              dot.setAttribute("aria-hidden", "true");
              const idx = data.catalog.findIndex((c) => c.id === id);
              if (idx >= 0)
                dot.style.setProperty("--hue", String((257 + idx * 137) % 360));
            }
            function portfolioView(left, detail, d) {
              const month = days
                .filter((x) => x.date.startsWith(date.slice(0, 7)))
                .flatMap((x) => x.items);
              node(left, "h3", "Ore per corso nel mese", "cm-breakdown");
              const list = node(left, "div", "", "cm-legend");
              for (const c of data.catalog) {
                const entry = button(
                  list,
                  "",
                  () => switchTo(c.id, date),
                  "cm-key",
                );
                mark(entry, c.id);
                node(entry, "span", c.name);
                node(entry, "strong", sum(month.filter((i) => i.id === c.id)));
                entry.title = "Apri il calendario di " + c.name;
              }
              const reserve = month.filter((i) => !i.id);
              if (reserve.length) {
                const key = node(list, "div", "", "cm-key");
                mark(key);
                node(key, "span", "Quote riservate");
                node(key, "strong", sum(reserve));
              }
              if (!d)
                node(
                  detail,
                  "p",
                  "Nessuna attività pianificata per questa data.",
                );
              else {
                const exams = d.items.filter((i) => i.kind === "exam").length;
                const sub = row(detail, "cm-sub");
                node(
                  sub,
                  "span",
                  d.minutes
                    ? duration(d.minutes) + " in programma"
                    : exams === 1
                      ? "Esame in programma"
                      : "Esami in programma",
                );
                if (d.minutes > 300 || exams > 1)
                  node(
                    sub,
                    "strong",
                    [
                      d.minutes > 300 ? "Oltre 5 ore" : "",
                      exams > 1 ? "Più esami" : "",
                    ]
                      .filter(Boolean)
                      .join(" · "),
                    "cm-alert",
                  );
                for (const i of d.items) {
                  const item = i.id
                    ? button(detail, "", () => switchTo(i.id, date), "cm-event")
                    : node(detail, "div", "", "cm-event");
                  const title = node(item, "div", "", "cm-event-name");
                  mark(title, i.id);
                  node(title, "strong", i.name);
                  node(
                    title,
                    "span",
                    i.kind === "exam" ? "Esame" : duration(i.minutes),
                  );
                  node(item, "div", i.task);
                  if (i.id) item.title = "Apri il calendario di " + i.name;
                }
              }
              const next = days.filter((x) => x.date > date).slice(0, 3);
              if (next.length) {
                node(detail, "h3", "Prossimi impegni");
                for (const x of next) {
                  const b = button(
                    detail,
                    "",
                    () => choose(x.date),
                    "cm-upcoming",
                  );
                  node(
                    b,
                    "strong",
                    fmt(x.date, { day: "numeric", month: "short" }),
                  );
                  node(b, "span", x.items.map((i) => i.name).join(", "));
                  node(
                    b,
                    "strong",
                    x.kind === "exam" && !x.minutes
                      ? "Esame"
                      : duration(x.minutes),
                    x.minutes > 300 ? "cm-alert" : "",
                  );
                  b.title = x.task;
                }
              }
              const past = node(shell, "details", "", "cm-history");
              node(past, "summary", "Revisioni dei piani");
              for (const h of data.meta.history.slice().reverse())
                node(past, "p", "N. " + h.revision + " · " + h.summary);
              if (!data.meta.history.length)
                node(past, "p", "Non ci sono ancora revisioni.");
            }
            const shell = node(content, "div", "", "cm-calendar");
            const left = node(shell, "section");
            const top = row(left, "cm-month");
            node(
              top,
              "h2",
              fmt(date, { month: "long", year: "numeric" }),
              "cm-date",
            );
            const nav = row(top);
            function choose(key, focus = ".cm-cell[aria-pressed=true]") {
              if (editing) return;
              date = key;
              shell.remove();
              calendarView();
              content.querySelector(focus)?.focus({ preventScroll: true });
            }
            function shift(delta) {
              return iso(
                delta,
                Math.min(dayNum, Number(iso(delta + 1, 0).slice(-2))),
              );
            }
            function arrow(label, delta, cls) {
              const b = button(
                nav,
                delta < 0 ? "‹" : "›",
                () => choose(shift(delta), "." + cls),
                cls,
              );
              b.title = label;
              b.setAttribute("aria-label", label);
            }
            arrow("Mese precedente", -1, "cm-prev");
            button(nav, "Oggi", () => choose(a.today), "cm-now");
            arrow("Mese successivo", 1, "cm-next");
            const grid = node(left, "div", "", "cm-month-grid");
            for (const name of [
              "Lun",
              "Mar",
              "Mer",
              "Gio",
              "Ven",
              "Sab",
              "Dom",
            ])
              node(grid, "small", name);
            for (
              let i = 1 - start;
              i <= Math.ceil((start + count) / 7) * 7 - start;
              i++
            ) {
              const key = iso(0, i),
                x = byDate.get(key);
              const label =
                x?.kind === "exam"
                  ? "Esame"
                  : x?.minutes
                    ? duration(x.minutes)
                    : x?.kind === "review"
                      ? "Ripasso"
                      : "";
              const b = button(grid, "", () => choose(key), "cm-cell");
              b.dataset.date = key;
              b.classList.toggle("cm-outside", i < 1 || i > count);
              b.classList.toggle("cm-planned", Boolean(label));
              b.classList.toggle("cm-exam", x?.kind === "exam");
              b.setAttribute("aria-pressed", String(key === date));
              b.tabIndex = key === date ? 0 : -1;
              if (key === a.today) b.setAttribute("aria-current", "date");
              b.title = [fmt(key), x?.task, label].filter(Boolean).join(" · ");
              b.setAttribute("aria-label", b.title);
              node(b, "strong", String(Number(key.slice(-2))));
              const short = label
                .replace(" h ", "h")
                .replace(" h", "h")
                .replace(" min", "′");
              node(b, "span", short);
              if (all && x?.minutes > 300) b.title += " · Oltre 5 ore";
              if (all) {
                b.classList.toggle("cm-busy", x?.minutes > 300);
                const dots = node(b, "div", "", "cm-dots");
                for (const item of x?.items.slice(0, 4) || [])
                  mark(dots, item.id);
              }
              b.onkeydown = (e) => {
                const delta = {
                  ArrowLeft: -1,
                  ArrowRight: 1,
                  ArrowUp: -7,
                  ArrowDown: 7,
                }[e.key];
                if (delta) {
                  e.preventDefault();
                  choose(iso(0, i + delta));
                }
              };
            }
            const monday = dayNum - mondayIndex(date);
            const week = Array.from({ length: 7 }, (_, i) =>
              byDate.get(iso(0, monday + i)),
            ).filter(Boolean);
            const sum = (list) =>
              duration(list.reduce((s, x) => s + (x.minutes || 0), 0));
            const foot = row(left, "cm-totals");
            node(node(foot, "span", "Settimana  "), "strong", sum(week));
            node(
              node(foot, "span", "Mese  "),
              "strong",
              sum(days.filter((x) => x.date.startsWith(date.slice(0, 7)))),
            );
            const detail = node(shell, "section", "", "cm-selected");
            detail.setAttribute("aria-live", "polite");
            node(
              detail,
              "h3",
              (date === a.today ? "Oggi · " : "") + fmt(date),
              "cm-date",
            );
            const d = byDate.get(date);
            if (all) return portfolioView(left, detail, d);
            if (d) dayView(detail, d);
            else
              node(
                detail,
                "p",
                "Nessuna attività pianificata per questa data.",
              );
            recovery(
              detail,
              a.proposals.filter((p) => p.date === date),
            );
            entries(
              detail,
              a.logs.filter((l) => l.date === date),
            );
            const others = week.filter(
              (x) => x.date !== date && x.kind !== "free",
            );
            if (others.length) {
              node(detail, "h3", "In settimana");
              for (const x of others) {
                const item = button(
                  detail,
                  "",
                  () => choose(x.date),
                  "cm-mini",
                );
                node(
                  item,
                  "strong",
                  fmt(x.date, { weekday: "short", day: "numeric" }),
                );
                item.title = x.task;
                node(item, "span", x.task);
              }
            }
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
