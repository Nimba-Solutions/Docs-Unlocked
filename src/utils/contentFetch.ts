// External hosts can serve plain GET requests without custom CORS headers.
export function fetchContent(url: string): Promise<Response> {
  if ((window as any).DOCS_EXTERNAL_CONTENT) {
    return fetch(url, { credentials: 'omit' });
  }
  return fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
}
