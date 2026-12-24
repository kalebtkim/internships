// An overall score from a few measured parts. How much each part counts is a judgement nobody has tested against interviews or
// offers, so the score uses one set of weights and the range reports the lowest and highest result under several sets. A part that
// is itself an estimate can come with its typical error, and the range then widens to cover it.
// Parts that are null (they do not apply) are left out and the others share their weight.

/** sets: { name: { part: weight } }, the first being the usual one. error: { part: typical error in 0..1 }. Returns 0..1. */
export function blend(parts, sets, error = {}) {
  const score = (w, sign = 0) => {
    let sum = 0, total = 0;
    for (const [k, weight] of Object.entries(w)) if (parts[k] != null) { sum += weight * Math.min(1, Math.max(0, parts[k] + sign * (error[k] ?? 0))); total += weight; }
    return total ? sum / total : 0;
  };
  const all = Object.values(sets).flatMap((w) => [-1, 0, 1].map((sign) => score(w, sign)));
  return { score: score(Object.values(sets)[0]), low: Math.min(...all), high: Math.max(...all) };
}
