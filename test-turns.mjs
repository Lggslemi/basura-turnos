import assert from "node:assert/strict";
import { computeSchedule } from "./turns.js";

const people = [
  { id: "andres", name: "Andrés", order: 0 },
  { id: "luiggi", name: "Luiggi", order: 1 },
];
// 2026-12-01 es martes.
const base = { people, startDate: "2026-12-01", until: "2027-01-31" };

// 1) Todo cumplido: 3 Andrés, 3 Luiggi, 3 Andrés...
{
  const checks = {};
  const days = ["2026-12-01", "2026-12-03", "2026-12-05", "2026-12-08", "2026-12-10", "2026-12-12"];
  days.slice(0, 3).forEach((d) => (checks[d] = { personId: "andres" }));
  days.slice(3).forEach((d) => (checks[d] = { personId: "luiggi" }));
  const r = computeSchedule({ ...base, checks, today: "2026-12-12" });
  assert.equal(r.slots["2026-12-12"].personId, "luiggi");
  assert.equal(r.slots["2026-12-15"].personId, "andres");
  assert.equal(r.current.personId, "andres");
  assert.equal(r.current.doneInBlock, 0);
}

// 2) Ejemplo del usuario: Andrés hace mar y jue, NO el sábado -> le toca el martes siguiente.
{
  const checks = {
    "2026-12-01": { personId: "andres" },
    "2026-12-03": { personId: "andres" },
  };
  const r = computeSchedule({ ...base, checks, today: "2026-12-08" });
  assert.equal(r.slots["2026-12-05"].status, "missed");
  assert.equal(r.slots["2026-12-05"].personId, "andres");
  assert.equal(r.slots["2026-12-08"].personId, "andres", "el martes sigue siendo de Andrés");
  assert.equal(r.current.personId, "andres");
  assert.equal(r.current.doneInBlock, 2);
  // Si cumple el martes, el jueves ya es de Luiggi.
  assert.equal(r.slots["2026-12-10"].personId, "luiggi");
}

// 3) Al marcar el martes pendiente como hecho, se cierra el bloque.
{
  const checks = {
    "2026-12-01": { personId: "andres" },
    "2026-12-03": { personId: "andres" },
    "2026-12-08": { personId: "andres" },
  };
  const r = computeSchedule({ ...base, checks, today: "2026-12-10" });
  assert.equal(r.current.personId, "luiggi");
  assert.equal(r.current.doneInBlock, 0);
}

// 4) Agregar una persona nueva no reescribe el pasado.
{
  const checks = {
    "2026-12-01": { personId: "andres" },
    "2026-12-03": { personId: "andres" },
    "2026-12-05": { personId: "andres" },
    "2026-12-08": { personId: "luiggi" },
  };
  const three = [...people, { id: "maria", name: "María", order: 2 }];
  const r = computeSchedule({ ...base, people: three, checks, today: "2026-12-10" });
  assert.equal(r.slots["2026-12-08"].personId, "luiggi");
  assert.equal(r.current.personId, "luiggi");
  assert.equal(r.current.doneInBlock, 1);
}

// 5) Sin personas no truena.
{
  const r = computeSchedule({ ...base, people: [], checks: {}, today: "2026-12-10" });
  assert.equal(r.current.personId, null);
}

// 6) Elegir quién empieza: Luiggi abre el primer bloque y luego sigue Andrés.
{
  const r = computeSchedule({ ...base, firstPersonId: "luiggi", checks: {}, today: "2026-12-01" });
  assert.equal(r.slots["2026-12-01"].personId, "luiggi");
  assert.equal(r.slots["2026-12-05"].personId, "luiggi");
  assert.equal(r.slots["2026-12-08"].personId, "andres");
  assert.equal(r.current.personId, "luiggi");
  // Un id que no existe cae en la primera persona de la lista.
  const x = computeSchedule({ ...base, firstPersonId: "nadie", checks: {}, today: "2026-12-01" });
  assert.equal(x.slots["2026-12-01"].personId, "andres");
}

// 7) Lo no marcado se da por no sacado: hoy sigue pendiente, desde mañana cuenta como "no se sacó".
{
  const hoy = computeSchedule({ ...base, checks: {}, today: "2026-12-03" });
  assert.equal(hoy.slots["2026-12-01"].status, "missed");
  assert.equal(hoy.slots["2026-12-03"].status, "today");
  const manana = computeSchedule({ ...base, checks: {}, today: "2026-12-04" });
  assert.equal(manana.slots["2026-12-03"].status, "missed");
  // Y no avanza el turno: Andrés sigue debiendo sus 3.
  assert.equal(manana.current.personId, "andres");
  assert.equal(manana.current.doneInBlock, 0);
}

console.log("turns.js: todas las pruebas OK");
