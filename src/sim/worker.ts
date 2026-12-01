import { simula, type SimInput } from './simula';

self.onmessage = (e: MessageEvent<{ id: number; inputs: SimInput[] }>) => {
  const results = e.data.inputs.map((i) => simula(i));
  (self as unknown as Worker).postMessage({ id: e.data.id, results });
};
