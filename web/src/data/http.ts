export class FetchError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 20_000;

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
    throw new FetchError(timedOut ? `${new URL(url).host} did not respond` : `Could not reach ${new URL(url).host}`);
  }
  if (!response.ok) {
    throw new FetchError(`${new URL(url).host} returned ${response.status}`, response.status);
  }
  return response;
}

export async function getJson<T>(url: string, accept = 'application/geo+json, application/json'): Promise<T> {
  return (await get(url, accept)).json() as Promise<T>;
}
