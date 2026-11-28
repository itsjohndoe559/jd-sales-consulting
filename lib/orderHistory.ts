// Customer's own past orders on this device (browser localStorage only -
// there are no customer accounts). Stores the public status tokens,
// newest first. Every access is wrapped: storage can be blocked or empty.

const KEY = 'jd-orders';
const LEGACY_KEY = 'jd-last-order';
const MAX = 20;

export function getOrderTokens(): string[] {
  try {
    const list: string[] = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy && !list.includes(legacy)) list.push(legacy);
    return list.filter((t) => /^[a-f0-9]{32}$/.test(t)).slice(0, MAX);
  } catch {
    return [];
  }
}

export function addOrderToken(token: string) {
  try {
    const list = [token, ...getOrderTokens().filter((t) => t !== token)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(list));
    localStorage.removeItem(LEGACY_KEY);
  } catch {}
}

export function removeOrderToken(token: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify(getOrderTokens().filter((t) => t !== token)));
  } catch {}
}
