import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";

// Node 18 no expone `crypto` global; el navegador sí.
globalThis.crypto ??= webcrypto;
const { checkPassword } = await import("./lock.js");

assert.equal(await checkPassword("salemi10"), true);
assert.equal(await checkPassword("Salemi10"), false);
assert.equal(await checkPassword("salemi10 "), false);
assert.equal(await checkPassword(""), false);
assert.equal(await checkPassword("otra"), false);

console.log("lock.js: todas las pruebas OK");
