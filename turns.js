// Lógica pura de turnos (sin DOM ni red) para poder probarla con node.
//
// Reglas:
//  - Se saca la basura martes, jueves y sábado.
//  - Cada persona hace un bloque de 3 sacadas y luego sigue la siguiente persona.
//  - Si un turno no se marca como hecho, ese turno "se debe": la misma persona
//    sigue siendo la responsable en el siguiente slot hasta completar sus 3.

export const SLOT_DAYS = [2, 4, 6]; // getDay(): martes, jueves, sábado
export const BLOCK = 3;

export function fmt(d) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function parse(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function isSlot(d) {
  return SLOT_DAYS.includes(d.getDay());
}

export function addDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export function nextSlotOnOrAfter(d) {
  let x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  while (!isSlot(x)) x = addDays(x, 1);
  return x;
}

/**
 * @param {object} o
 * @param {{id:string,name:string,order:number}[]} o.people
 * @param {Record<string,{personId?:string}>} o.checks  fecha "YYYY-MM-DD" -> registro de "hecho"
 * @param {string} o.startDate  primer día a considerar
 * @param {string} o.today      "YYYY-MM-DD"
 * @param {string} o.until      último día a simular "YYYY-MM-DD"
 * @param {string} [o.firstPersonId]  quién saca la basura primero desde startDate
 * @returns {{slots: Record<string,object>, current: {personId:string|null, doneInBlock:number}}}
 *
 * status de cada slot: done | missed | today | planned
 * Los slots de hoy y futuros se proyectan asumiendo que se cumplirán, así el
 * calendario muestra de quién serían los siguientes turnos.
 */
export function computeSchedule({ people, checks, startDate, today, until, firstPersonId }) {
  const list = [...people].sort((a, b) => a.order - b.order);
  const slots = {};
  const current = { personId: list[0]?.id ?? null, doneInBlock: 0 };
  if (list.length === 0) return { slots, current };

  // Quién abre el primer bloque. Si no se eligió (o la persona ya no existe), la primera de la lista.
  let idx = Math.max(0, list.findIndex((p) => p.id === firstPersonId));
  let count = 0;
  let currentCaptured = false;
  const end = parse(until);

  for (let d = parse(startDate); d <= end; d = addDays(d, 1)) {
    if (!isSlot(d)) continue;
    const key = fmt(d);
    const rec = checks[key];

    // El historial manda: si el registro guarda quién lo hizo, seguimos desde esa persona.
    if (rec?.personId) {
      const i = list.findIndex((p) => p.id === rec.personId);
      if (i !== -1 && i !== idx) {
        idx = i;
        count = 0;
      }
    }

    // "Quién sigue" = primer slot de hoy en adelante que aún no está hecho.
    if (!currentCaptured && !rec && key >= today) {
      current.personId = list[idx].id;
      current.doneInBlock = count;
      currentCaptured = true;
    }

    let status;
    let counts;
    if (rec) {
      status = "done";
      counts = true;
    } else if (key < today) {
      status = "missed";
      counts = false;
    } else {
      status = key === today ? "today" : "planned";
      counts = true; // proyección
    }

    slots[key] = { date: key, personId: list[idx].id, status };

    if (counts) {
      count += 1;
      if (count >= BLOCK) {
        idx = (idx + 1) % list.length;
        count = 0;
      }
    }
  }

  if (!currentCaptured) {
    current.personId = list[idx].id;
    current.doneInBlock = count;
  }
  return { slots, current };
}
