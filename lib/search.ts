// Shared search/ranking helpers so every "search by SKU or name" box in the
// app behaves the same way: SKU matches always rank ahead of name matches,
// but searching by name still works everywhere it used to.
//
// Lower score = better match. `null` = no match at all.
export function matchScore(query: string, sku: string, name: string): number | null {
  const q = query.trim().toLowerCase();
  if (!q) return 0;

  const s = sku.toLowerCase();
  const n = name.toLowerCase();

  if (s === q) return 0; // exact SKU match
  if (s.startsWith(q)) return 1; // SKU starts with query
  if (s.includes(q)) return 2; // SKU contains query
  if (n.startsWith(q)) return 3; // name starts with query
  if (n.includes(q)) return 4; // name contains query

  return null; // no match on either field
}

/**
 * Filters + ranks a list of SKU/name-bearing items against a query, SKU
 * matches first. Pass `limit` for autocomplete-style suggestion lists
 * (Add Sale, Create Invoice); omit it for full result lists (Inventory).
 */
export function rankBySkuThenName<T>(
  items: T[],
  query: string,
  getSku: (item: T) => string,
  getName: (item: T) => string,
  limit?: number
): T[] {
  const q = query.trim();
  if (!q) return limit ? [] : items;

  const scored = items
    .map((item) => ({ item, score: matchScore(q, getSku(item), getName(item)) }))
    .filter((x): x is { item: T; score: number } => x.score !== null)
    .sort((a, b) => a.score - b.score);

  const ranked = scored.map((x) => x.item);
  return typeof limit === 'number' ? ranked.slice(0, limit) : ranked;
}

// ---------------------------------------------------------------------------
// /order menu search (item names only, never flavors): forgiving of typos
// ("frid" finds Fryd, "geekbar" finds Geek Bar). Lower = better, null = no match.
// ---------------------------------------------------------------------------

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Optimal-string-alignment distance (typos incl. swapped letters), capped for speed. */
function editDistance(a: string, b: string, cap: number): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  const prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > cap) return cap + 1;
    prev2.splice(0, prev2.length, ...prev);
    prev = cur;
  }
  return prev[b.length];
}

/** Does one typed word loosely match one name word (whole word or its start)? */
function fuzzyWord(q: string, w: string): boolean {
  if (q.length < 3) return w.startsWith(q);
  const cap = q.length <= 5 ? 1 : 2;
  return editDistance(q, w, cap) <= cap || (w.length > q.length && editDistance(q, w.slice(0, q.length), cap) <= cap);
}

export function menuSearchScore(query: string, name: string): number | null {
  const q = norm(query);
  if (!q) return 0;
  const n = norm(name);
  const words = n.split(' ');
  const qWords = q.split(' ');
  const squashQ = q.replace(/ /g, '');
  const squashN = n.replace(/ /g, '');
  if (n.startsWith(q)) return 0;
  if (words.some((w) => w.startsWith(q))) return 1;
  if (n.includes(q) || squashN.includes(squashQ)) return 2;
  if (qWords.every((qw) => words.some((w) => w.startsWith(qw)))) return 3;
  if (qWords.every((qw) => words.some((w) => fuzzyWord(qw, w)))) return 4;
  if (squashQ.length >= 4 && fuzzyWord(squashQ, squashN)) return 5;
  return null;
}

/** Ranks menu items for a search: best match first, ties by `tieRank` (lower = first). */
export function rankMenuSearch<T>(items: T[], query: string, getName: (item: T) => string, tieRank: (item: T) => number): T[] {
  if (!query.trim()) return items;
  return items
    .map((item) => ({ item, score: menuSearchScore(query, getName(item)) }))
    .filter((x): x is { item: T; score: number } => x.score !== null)
    .sort((a, b) => a.score - b.score || tieRank(a.item) - tieRank(b.item))
    .map((x) => x.item);
}
