/// <reference lib="webworker" />
// Fetches, decompresses and decodes one Level 3 file and builds its mesh, off the
// main thread so the map keeps moving.
import { bunzip2 } from './bzip2';
import { parseLevel3 } from './level3';
import { buildMesh } from './mesh';

export interface ScanRequest {
  id: number;
  url: string;
}

// values the color scales draw transparent; leaving them out of the mesh saves memory
const MIN_VALUE: Record<number, number> = { 153: 5, 94: 5, 161: 0.2 };

self.onmessage = async (e: MessageEvent<ScanRequest>) => {
  const { id, url } = e.data;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Radar file returned ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const l3 = parseLevel3(bytes, (data) => bunzip2(data));
    const mesh = buildMesh(l3, MIN_VALUE[l3.product] ?? -Infinity);
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, ok: true, l3, mesh }, [
      mesh.positions.buffer,
      mesh.levels.buffer,
      l3.levels.buffer,
      l3.startAz.buffer,
      l3.widthAz.buffer,
      l3.lut.buffer,
    ]);
  } catch (err) {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, ok: false, error: (err as Error).message });
  }
};
