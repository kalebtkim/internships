// Keeps requests to a service that allows one every so often (Cloudflare's free Browser Run: one a 10 seconds) apart, so none is refused for coming too soon.

/**
 * A function to await before each request: it returns at once if `gap` ms have passed since the last one it let through, else after the rest of the gap.
 * Each caller is given the next free slot, so requests that arrive together leave one gap apart. onWait(ms) is told first how long it will wait, so the
 * page can say so. `now` and `sleep` can be replaced for a test.
 */
export function pacer(gap, { now = () => Date.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let free = -Infinity;
  return async function turn(onWait) {
    const at = Math.max(now(), free), wait = at - now();
    free = at + gap;
    if (wait > 0) { onWait?.(wait); await sleep(wait); }
  };
}
