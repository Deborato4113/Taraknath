// "Recently viewed" — remembered in this browser only (localStorage), so no
// login or backend is needed. Every access is wrapped in try/catch because
// storage can be unavailable (private windows, blocked cookies) and the
// site must work fine without it.

const KEY = "tew-recently-viewed";
const MAX = 10;

export function readRecentlyViewed() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(list) ? list.filter((p) => p && p.slug && p.category) : [];
  } catch {
    return [];
  }
}

// item: { slug, category, name, image, price, mrp }
export function recordRecentlyViewed(item) {
  try {
    const rest = readRecentlyViewed().filter((p) => p.slug !== item.slug);
    localStorage.setItem(KEY, JSON.stringify([item, ...rest].slice(0, MAX)));
  } catch {
    // storage unavailable — silently skip
  }
}
