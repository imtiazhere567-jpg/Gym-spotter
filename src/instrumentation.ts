/** Runs once when the server starts: open + migrate the database right away, so the first click isn't slow. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
