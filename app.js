import { createStore } from "./store.js";
import { BLOCK, addDays, computeSchedule, fmt, isSlot } from "./turns.js";

const $ = (id) => document.getElementById(id);
const store = await createStore();

let data = null; // último estado recibido del store
let view = new Date(); // mes visible
view = new Date(view.getFullYear(), view.getMonth(), 1);
let confirmingId = null; // persona a la que se le está pidiendo confirmar la eliminación
let popNext = false; // anima el hueco que se acaba de perforar, solo tras una acción del usuario

const ICON = {
  check:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  cross:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
};

const colorOf = (people, id) => {
  const sorted = [...people].sort((a, b) => a.order - b.order);
  return `var(--p${Math.max(0, sorted.findIndex((p) => p.id === id)) % 6})`;
};

const initial = (name) => (name?.trim()[0] ?? "?").toUpperCase();

const longDate = (d) =>
  d.toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" }).replace(",", "");

function parseKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function render() {
  if (!data) return;
  const people = [...data.people].sort((a, b) => a.order - b.order);
  const now = new Date();
  const todayKey = fmt(now);
  const startDate = data.config.startDate || todayKey;

  // Rango del mes visible, completado a semanas completas (lunes a domingo).
  const first = view;
  const last = new Date(view.getFullYear(), view.getMonth() + 1, 0);
  const gridStart = addDays(first, -((first.getDay() + 6) % 7));
  const gridEnd = addDays(last, 6 - ((last.getDay() + 6) % 7));
  const horizon = addDays(now, 21);

  const { slots, current } = computeSchedule({
    people,
    checks: data.checks,
    startDate,
    today: todayKey,
    until: fmt(gridEnd > horizon ? gridEnd : horizon),
    firstPersonId: data.config.firstPersonId,
  });

  renderTurn(people, current, slots, todayKey);
  renderPeople(people);
  renderManage(people);
  renderFirst(people, data.config.firstPersonId);
  renderCalendar(people, slots, gridStart, gridEnd, todayKey);

  $("start-date").value = startDate;
  const mode = $("mode");
  mode.hidden = false;
  mode.textContent = store.mode === "firebase" ? "Sincronizado" : "Solo en este navegador";
  mode.classList.toggle("warn", store.mode !== "firebase");
}

function renderTurn(people, current, slots, todayKey) {
  const el = $("turn");
  const p = people.find((x) => x.id === current.personId);
  if (!p) {
    el.innerHTML = '<div class="stub"><p class="empty">Agrega una persona para empezar.</p></div>';
    return;
  }
  el.style.setProperty("--c", colorOf(people, p.id));

  const next = Object.values(slots)
    .filter((s) => s.date >= todayKey && s.status !== "done")
    .sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  const when = !next
    ? ""
    : next.date === todayKey
      ? `Hoy, ${longDate(parseKey(next.date))}`
      : `Próximo turno: ${longDate(parseKey(next.date))}`;

  const n = current.doneInBlock;
  const holes = Array.from({ length: BLOCK }, (_, i) => {
    const on = i < n;
    const pop = popNext && i === n - 1;
    return `<span class="hole${on ? " on" : ""}${pop ? " pop" : ""}">${on ? ICON.check : ""}</span>`;
  }).join("");
  popNext = false;

  el.innerHTML = `
    <div class="stub">
      <p class="kicker">Le toca a</p>
      <div class="holder"><span class="avatar" aria-hidden="true"></span><h2 class="name"></h2></div>
      <p class="when"></p>
    </div>
    <div class="tear" aria-hidden="true"></div>
    <div class="punch">
      <div class="holes" role="img" aria-label="${n} de ${BLOCK} sacadas hechas">${holes}</div>
      <p class="count">${n} de ${BLOCK} sacadas de su turno</p>
      <div class="action"></div>
    </div>`;
  el.querySelector(".avatar").textContent = initial(p.name);
  el.querySelector(".name").textContent = p.name;
  el.querySelector(".when").textContent = when;

  // Acción rápida para el día de hoy, sin tener que buscarlo en el calendario.
  const today = slots[todayKey];
  const action = el.querySelector(".action");
  if (today?.status === "today") {
    action.append(
      button("Marcar como sacada", "btn", () => {
        popNext = true;
        setTimeout(() => (popNext = false), 1500);
        return store.setCheck(todayKey, today.personId);
      }),
    );
  } else if (today?.status === "done") {
    const note = document.createElement("p");
    note.className = "done-note";
    note.innerHTML = `${ICON.check}<span>Hoy ya se sacó la basura</span>`;
    action.append(note, button("Deshacer", "btn quiet", () => store.setCheck(todayKey, null)));
  }
}

function button(text, cls, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.textContent = text;
  b.addEventListener("click", async () => {
    b.disabled = true;
    try {
      await onClick();
    } finally {
      b.disabled = false;
    }
  });
  return b;
}

function renderPeople(people) {
  $("people").replaceChildren(
    ...people.map((p) => {
      const li = document.createElement("li");
      li.style.setProperty("--c", colorOf(people, p.id));
      li.textContent = p.name;
      return li;
    }),
  );
}

// Selector de quién abre el primer bloque (botones tipo radio).
function renderFirst(people, firstId) {
  const active = people.some((p) => p.id === firstId) ? firstId : people[0]?.id;
  $("first-person").replaceChildren(
    ...people.map((p) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pick";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(p.id === active));
      b.style.setProperty("--c", colorOf(people, p.id));
      b.textContent = p.name;
      b.addEventListener("click", () => {
        if (p.id !== active) store.setFirstPerson(p.id).catch((err) => console.error("No se pudo guardar quién empieza", err));
      });
      return b;
    }),
  );
}

// Eliminar vive en Ajustes y pide una segunda confirmación en la misma fila,
// para que no se borre a nadie por un toque accidental.
function renderManage(people) {
  if (confirmingId && !people.some((p) => p.id === confirmingId)) confirmingId = null;
  $("manage").replaceChildren(
    ...people.map((p) => {
      const li = document.createElement("li");
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = p.name;
      li.append(name);

      if (confirmingId === p.id) {
        const q = document.createElement("span");
        q.className = "ask";
        q.textContent = "¿Eliminar?";
        li.append(
          q,
          button("Cancelar", "btn", async () => {
            confirmingId = null;
            renderManage(people);
          }),
          button("Sí, eliminar", "btn danger", async () => {
            confirmingId = null;
            await store.removePerson(p.id);
          }),
        );
      } else {
        const only = people.length <= 1;
        const del = button("Eliminar", "btn", async () => {
          confirmingId = p.id;
          renderManage(people);
        });
        if (only) {
          del.disabled = true;
          del.title = "Debe quedar al menos una persona";
        }
        li.append(del);
      }
      return li;
    }),
  );
}

function renderCalendar(people, slots, gridStart, gridEnd, todayKey) {
  $("month-title").textContent = view.toLocaleDateString("es", { month: "long", year: "numeric" });
  const cells = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) {
    const key = fmt(d);
    const out = d.getMonth() !== view.getMonth();
    const slot = isSlot(d) ? slots[key] : undefined;
    const num = `<span class="num">${d.getDate()}</span>`;

    if (!slot) {
      const div = document.createElement("div");
      div.className = `day${out ? " out" : ""}${key === todayKey ? " is-today" : ""}`;
      div.innerHTML = num;
      cells.push(div);
      continue;
    }

    const person = people.find((p) => p.id === slot.personId);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `day slot ${slot.status}${out ? " out" : ""}${key === todayKey ? " is-today" : ""}`;
    btn.style.setProperty("--c", colorOf(people, slot.personId));
    const icon = { done: ICON.check, missed: ICON.cross, today: "", planned: "" }[slot.status];
    btn.innerHTML = `${num}<span class="st">${icon}</span><span class="who"></span>`;
    const who = btn.querySelector(".who");
    who.textContent = person?.name ?? "";
    who.dataset.i = initial(person?.name); // en pantallas angostas se muestra solo la inicial

    const label = { done: "sacada", missed: "no se sacó", today: "pendiente hoy", planned: "próximo turno" }[slot.status];
    btn.setAttribute("aria-label", `${longDate(d)}: ${person?.name}, ${label}`);

    if (key > todayKey) {
      btn.disabled = true; // no se puede marcar el futuro
    } else {
      btn.addEventListener("click", () => {
        btn.disabled = true;
        if (slot.status !== "done") {
          popNext = true;
          setTimeout(() => (popNext = false), 1500);
        }
        store.setCheck(key, slot.status === "done" ? null : slot.personId).finally(() => (btn.disabled = false));
      });
    }
    cells.push(btn);
  }
  $("grid").replaceChildren(...cells);
}

// ---------------------------------------------------------------- eventos
$("prev").addEventListener("click", () => {
  view = new Date(view.getFullYear(), view.getMonth() - 1, 1);
  render();
});
$("next").addEventListener("click", () => {
  view = new Date(view.getFullYear(), view.getMonth() + 1, 1);
  render();
});
$("go-today").addEventListener("click", () => {
  const n = new Date();
  view = new Date(n.getFullYear(), n.getMonth(), 1);
  render();
});
$("add-person").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("new-name");
  const name = input.value.trim();
  if (!name) return;
  input.value = "";
  await store.addPerson(name);
});
$("start-date").addEventListener("change", (e) => {
  if (e.target.value) store.setStartDate(e.target.value);
});

store.subscribe((state) => {
  data = state;
  render();
});
