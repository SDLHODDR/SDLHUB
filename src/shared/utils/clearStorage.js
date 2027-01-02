/*
 * Sign-out / session end: clears the browser's stored login data (localStorage) but keeps the marks that
 * must outlast a login, e.g. "Happy New Year already seen" (sdl-newyear-seen-<year>-<emp>).
 */
const KEEP_PREFIXES = ["sdl-newyear-seen-"];

export const clearLoginStorage = () => {
  const kept = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && KEEP_PREFIXES.some((p) => key.startsWith(p))) kept.push([key, localStorage.getItem(key)]);
  }
  localStorage.clear();
  kept.forEach(([key, value]) => localStorage.setItem(key, value));
};
