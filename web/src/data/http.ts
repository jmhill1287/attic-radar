export class FetchError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 20_000;

/** Who to name in an error: the host for another site, "the home server" for our own paths. */
function who(url: string) {
  return url.startsWith('/') ? 'the home server' : new URL(url).host;
}

async function get(url: string, accept: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: accept },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === 'TimeoutError';
    throw new FetchError(timedOut ? `${who(url)} did not respond` : `Could not reach ${who(url)}`);
  }
  if (!response.ok) {
    // the home server says why in { error }; other sites get a plain status
    const reason = url.startsWith('/') ? await response.json().then((b) => b?.error as string | undefined, () => undefined) : undefined;
    throw new FetchError(reason ?? `${who(url)} returned ${response.status}`, response.status);
  }
  return response;
}

export async function getJson<T>(url: string, accept = 'application/geo+json, application/json'): Promise<T> {
  return (await get(url, accept)).json() as Promise<T>;
}
