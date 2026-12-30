// The web workers behind workers.rs: each runs its own copy of the game's program, only for jobs.

const inside = typeof document === "undefined";

// What a worker runs. `glue` is the program's own script, `module` its code (already compiled), `keep` the name of the
// cache what it makes is kept in.
const WORKER = `
const first = new Promise((go) => { onmessage = (e) => go(e.data); });
(async () => {
  const { glue, module, keep } = await first;
  const program = await import(glue);
  await program.default({ module_or_path: module });
  let kept = null;
  try { kept = await caches.open(keep); } catch {}
  const place = async (name) => {
    const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(name)));
    return "https://kept.invalid/" + [...sum].map((b) => b.toString(16).padStart(2, "0")).join("");
  };
  onmessage = async (e) => {
    const { id, name } = e.data;
    let bytes, at;
    try {
      at = kept && await place(name);
      const had = at && await kept.match(at);
      if (had) bytes = new Uint8Array(await had.arrayBuffer());
      else {
        bytes = program.overwound_job(name);
        if (bytes && at) await kept.put(at, new Response(bytes)).catch(() => {});
      }
    } catch (err) {
      // (a crash leaves this copy of the program broken: it says so and is replaced)
      postMessage({ id, broken: err instanceof WebAssembly.RuntimeError, trouble: String(err) });
      return;
    }
    postMessage({ id, bytes }, bytes ? [bytes.buffer] : []);
  };
  postMessage({ ready: true });
})().catch((err) => postMessage({ broken: true, trouble: String(err) }));
`;

let setup = null, url = null, broken = 0;
const idle = [];                          // workers with nothing to do
const waiting = [];                       // { id, name, soon }
const made = new Map();                   // job -> bytes, or null when it couldn't be made
let next = 1;

function hire() {
  const w = new Worker(url, { type: "module" });
  w.onmessage = ({ data }) => {
    if (data.trouble) console.warn("worker:", data.trouble);
    if (data.id) made.set(data.id, data.bytes ?? null);
    if (data.broken) {
      w.terminate();
      if (++broken < 8) hire();
      else for (const j of waiting.splice(0)) made.set(j.id, null); // (they don't work here: the game does it all)
      return;
    }
    idle.push(w);
    hand();
  };
  w.onerror = (e) => console.warn("worker:", e.message);
  w.postMessage(setup);
}

function hand() {
  while (idle.length && waiting.length) {
    const soon = waiting.findIndex((j) => j.soon);
    const [job] = waiting.splice(Math.max(soon, 0), 1);
    idle.pop().postMessage({ id: job.id, name: job.name });
  }
}

export function in_worker() { return inside; }

export function start(count, module, build) {
  const glue = document.querySelector('link[rel="modulepreload"]')?.href;
  if (!glue) { broken = 8; return; }
  const keep = `overwound-${build}`;
  // (what other versions of the game made is never read again)
  self.caches?.keys().then((all) => all.filter((k) => k.startsWith("overwound-") && k !== keep).forEach((k) => caches.delete(k))).catch(() => {});
  setup = { glue, module, keep };
  url = URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" }));
  const cores = navigator.hardwareConcurrency || 2;
  for (let i = 0; i < Math.max(1, Math.min(count, cores - 1)); i++) hire();
}

export function ask(name, soon) {
  const id = next++;
  if (broken >= 8) made.set(id, null);
  else { waiting.push({ id, name, soon }); hand(); }
  return id;
}

export function hurry(id) {
  const job = waiting.find((j) => j.id === id);
  if (job) job.soon = true;
}

// The page's loading screen can go.
export function ready() { window.gameReady?.(); }
export function take(id) {
  if (!made.has(id)) return undefined;
  const bytes = made.get(id);
  made.delete(id);
  return bytes;
}

// The net log's lines (a file on a desktop).
export function logged(line) { if (!inside) console.debug(line); }
