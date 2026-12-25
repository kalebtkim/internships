import assert from "node:assert/strict";
import { pacer } from "../site/reviewer/pace.js";

// a clock the test moves: sleeping advances it
let t = 1000;
const turn = pacer(10_500, { now: () => t, sleep: async (ms) => { t += ms; } });
const told = [];
await turn((ms) => told.push(ms));
assert.deepEqual(told, [], "the first request goes at once");
t += 4000;
await turn((ms) => told.push(ms));
assert.deepEqual(told, [6500], "4 s later it waits the other 6.5 s, and says so");
assert.equal(t, 1000 + 4000 + 6500);
t += 20_000;
await turn((ms) => told.push(ms));
assert.equal(told.length, 1, "after a long pause there is no wait");
// requests that arrive together leave one gap apart
const queued = [], still = pacer(10_500, { now: () => 5000, sleep: async () => {} });
await Promise.all([1, 2, 3].map(() => still((ms) => queued.push(ms))));
assert.deepEqual(queued, [10_500, 21_000], "the first of three goes at once, the others a gap apart");
console.log("pace ok");
