// Forecasts that need an API key come through the home server (/api/forecast/<source>),
// which holds the keys and caches one answer for every device. Without the server (offline,
// or plain `vite` with no server running) these sources just drop out.
import { getJson } from '../http';
import { fromGoogle } from './google';
import { fromPirate } from './pirate';
import type { SourceForecast } from './types';

export type KeyedSource = 'pirate' | 'google';
export const KEYED_SOURCES: KeyedSource[] = ['pirate', 'google'];

interface ServerAnswer {
  source: KeyedSource;
  /** when the server got it from the provider */
  fetched: string;
  stale: boolean;
  error?: string;
  data: unknown;
}

export async function getKeyedForecast(source: KeyedSource): Promise<SourceForecast> {
  const answer = await getJson<ServerAnswer>(`/api/forecast/${source}`, 'application/json');
  const fetched = new Date(answer.fetched);
  return source === 'pirate' ? fromPirate(answer.data as any, fetched) : fromGoogle(answer.data as any, fetched);
}
