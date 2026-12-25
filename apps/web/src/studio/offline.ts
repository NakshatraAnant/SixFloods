/**
 * Lets the studio open without the server, where the browser allows it: on this computer, or on a site with https.
 * A phone on the home network uses plain http, and there browsers refuse. The page then has to stay open.
 */
export const canOpenOffline = (): boolean => import.meta.env.PROD && 'serviceWorker' in navigator;

export async function prepareOffline(): Promise<void> {
  if (!canOpenOffline()) return;
  try {
    await navigator.serviceWorker.register('/sw.js', { scope: '/studio' });
    const { active } = await navigator.serviceWorker.ready;
    // The first visit loaded everything before the helper was there, so it is told what to keep.
    const loaded = performance.getEntriesByType('resource').map((entry) => entry.name);
    active?.postMessage({ keep: loaded.filter((url) => url.startsWith(location.origin) && !new URL(url).pathname.startsWith('/api/')) });
  } catch {
    // Without it the studio still works, as long as the page stays open.
  }
}
