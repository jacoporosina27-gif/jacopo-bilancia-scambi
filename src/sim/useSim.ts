import { useEffect, useRef, useState } from 'react';
import type { SimInput, SimTeamResult } from './simula';

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, (r: SimTeamResult[][]) => void>();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; results: SimTeamResult[][] }>) => {
      pending.get(e.data.id)?.(e.data.results);
      pending.delete(e.data.id);
    };
  }
  return worker;
}

/** Esegue una o più simulazioni nel Web Worker (la pagina resta reattiva). */
export function runSim(inputs: SimInput[]): Promise<SimTeamResult[][]> {
  return new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    getWorker().postMessage({ id, inputs });
  });
}

/** Simulazione automatica quando cambia la chiave (con un piccolo ritardo). */
export function useSim(make: () => SimInput[] | null, key: string, enabled = true) {
  const [res, setRes] = useState<SimTeamResult[][] | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    if (!enabled) return;
    const inputs = make();
    if (!inputs) return;
    const ticket = ++last.current;
    setBusy(true);
    const h = setTimeout(() => {
      runSim(inputs).then((r) => {
        if (ticket === last.current) { setRes(r); setBusy(false); }
      });
    }, 250);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return { res, busy };
}
