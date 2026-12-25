// One simulated viewer's scan of a page, for "Watch a scan". No page code here, so it can be tested; portfolio-page.js draws it.
//
// The fixations are drawn at random from the same heat map the colours show, so over many scans they land where the map is red and rarely where it is
// blue. It is a picture of what the map means, not a recording of anyone. Real eyes tend to move on to a nearby spot more often than a far one, so 6 in 10
// fixations are drawn from the map weighted by closeness to the last one (a bell curve 6 columns by 4 rows wide: a judgement, not fitted to data), and the
// rest from the map alone, which keeps the whole scan close to the map's shares. How long each stays: a fixation in looking at a scene typically lasts 200 to 300 ms (Rayner 2009, Quarterly Journal of
// Experimental Psychology 62:1457), so a lognormal around 230 ms, cut to 100 ms to 800 ms, with 30 ms between them.

export const MEDIAN = 0.23, GAP = 0.03, SPREAD = 0.4;

const gauss = (rand) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

export const NEAR = { cols: 6, rows: 4, share: 0.6 };

/** A cell of the grid, chosen with chance proportional to its value, and to its closeness to `near` ({ row, col }) when that is given: { row, col }. */
export function sample(grid, rand = Math.random, near = null) {
  const weight = (r, c) => grid[r][c] * (near ? Math.exp(-0.5 * (((c - near.col) / NEAR.cols) ** 2 + ((r - near.row) / NEAR.rows) ** 2)) : 1);
  let total = 0;
  for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid[r].length; c++) total += weight(r, c);
  let at = rand() * total, last = { row: 0, col: 0 };
  for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid[r].length; c++) {
    const w = weight(r, c);
    if (!(w > 0)) continue;
    last = { row: r, col: c };
    at -= w;
    if (at <= 0) return last;
  }
  return last;
}

/**
 * The fixations of one viewer over `seconds`: [{ t, dur, x, y }], x and y as fractions of the page's width and height, t and dur in seconds.
 * at(t) says where the viewer's screen is at time t: { grid, y0, y1 }, the grid of looking over the part of the page from y0 to y1 (fractions of its height);
 * for a look of 7 seconds or less that is the first screen throughout, for a longer one it moves down the page as people scrolled.
 */
export function scanPath({ seconds, at, rand = Math.random }) {
  const out = [];
  let last = null;
  for (let t = 0; t < seconds;) {
    const { grid, y0, y1 } = at(t), { row, col } = sample(grid, rand, last && rand() < NEAR.share ? last : null);
    last = { row, col };
    const dur = Math.min(0.8, Math.max(0.1, MEDIAN * Math.exp(SPREAD * gauss(rand))));
    out.push({ t, dur, x: (col + rand()) / grid[0].length, y: y0 + ((row + rand()) / grid.length) * (y1 - y0) });
    t += dur + GAP;
  }
  return out;
}
