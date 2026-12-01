/** The part of an address that identifies a screen: host, path and, for hash routers, the "#/..." route. */
export function pageKey(url: string): string {
  try {
    const { host, pathname, hash } = new URL(url);
    // Other fragments are in-page anchors, not screens.
    return `${host}${pathname}${hash.startsWith('#/') ? hash.split('?')[0] : ''}`;
  } catch {
    return url;
  }
}
