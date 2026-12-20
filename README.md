# Turnos de basura

Web estática (GitHub Pages) + Firebase Firestore para guardar quién sacó la basura.
Sin login por ahora.

## Regla de turnos

- Basura martes, jueves y sábado.
- Cada persona hace un bloque de 3 sacadas seguidas y luego sigue la siguiente.
- Si un turno no se marca, esa persona sigue debiéndolo: el siguiente día de basura
  sigue siendo suyo hasta completar sus 3.
- Agregar personas nuevas no cambia el historial; entran al final de la rotación.

## Probar en local

```bash
python3 -m http.server 8765
```

Abrir http://localhost:8765. Mientras `firebase-config.js` esté vacío, los datos se guardan
solo en el navegador (localStorage). Con Firebase configurado, `http://localhost:8765/?local`
fuerza el modo local para probar sin tocar los datos reales. Pruebas de la lógica: `node test-turns.mjs`.

## Conectar Firebase (gratis, plan Spark)

1. https://console.firebase.google.com → Agregar proyecto (sin Analytics).
2. Build → Firestore Database → Crear base de datos (modo producción, cualquier región).
3. Pestaña Reglas → pegar el contenido de `firestore.rules` → Publicar.
4. Configuración del proyecto → Tus apps → Web (`</>`) → copiar `firebaseConfig`
   dentro de `firebase-config.js`.

## Publicar en GitHub Pages

Subir el repo y activar Settings → Pages → Deploy from branch → `main` / `(root)`.

## Ajustes con clave y confirmación

- Agregar/eliminar personas, fecha de inicio y quién empieza están en **Ajustes**, que pide clave
  cada vez que se abre. Solo se guarda el hash (ver `lock.js`, que explica cómo cambiarla).
- Tocar un día de basura abre un diálogo con **Sí, la sacó / No la sacó / Cancelar**; no se guarda
  nada hasta elegir. Lo que nunca se marca cuenta como "no sacada".
- Pruebas: `node test-turns.mjs` y `node test-lock.mjs`.

## Seguridad

La clave de Ajustes es solo un freno contra toques accidentales: corre en el navegador y el repo
es público, así que no es seguridad real.

Sin login, quien tenga la URL puede marcar o desmarcar turnos. Las reglas de Firestore
solo permiten datos con la forma esperada, pero no identifican quién escribe (cualquiera
puede también agregar o eliminar personas). Si luego quieres cerrarlo, se agrega Firebase Auth y se ajustan las reglas.
