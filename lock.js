// Bloqueo de Ajustes con clave.
//
// ⚠ Esto es un freno contra cambios accidentales o curiosos, NO seguridad real:
// corre en el navegador, el repo es público y las reglas de Firestore no exigen login,
// así que alguien con conocimientos podría saltárselo. Se guarda solo el hash de la
// clave (no la clave en texto) para que no aparezca tal cual en el código.
//
// Para cambiar la clave: sustituye HASH por el resultado de
//   node -e 'console.log(require("crypto").createHash("sha256").update("basura-turnos:NUEVA_CLAVE").digest("hex"))'

const SALT = "basura-turnos:";
const HASH = "9492e942640da8540b911f28de3959ac642c47f26463ee13a3c44010b901b2aa";

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function checkPassword(input) {
  return (await sha256(SALT + input)) === HASH;
}
