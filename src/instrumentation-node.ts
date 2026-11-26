/* Node-only start-up work (imported from instrumentation.ts). */
const t = Date.now();
import("./db")
  .then(({ getDb }) => getDb())
  .then(() => console.log(`[spotter] database ready in ${Date.now() - t} ms`))
  .catch((e) => console.error("[spotter] database warm-up failed", e));

export {};
