import { useEffect, useState } from 'react';
import { Valutatore } from './pages/Valutatore';
import { Pesi } from './pages/Pesi';
import { Taratura } from './pages/Taratura';
import { Rose } from './pages/Rose';
import { Svincolati } from './pages/Svincolati';
import { Dati } from './pages/Dati';
import { Proiezione } from './pages/Proiezione';
import { staleSources, useApp, useDerived, adoptPublishedData } from './store';
import { BASE_DATE } from './data/base';

const PAGES = [
  ['scambio', 'Scambio', Valutatore],
  ['pesi', 'Pesi', Pesi],
  ['taratura', 'Taratura', Taratura],
  ['rose', 'Rose', Rose],
  ['svincolati', 'Svincolati', Svincolati],
  ['proiezione', 'Proiezione', Proiezione],
  ['dati', 'Dati e regole', Dati],
] as const;

const fromHash = () => location.hash.replace(/^#\/?/, '') || 'scambio';

export default function App() {
  const [page, setPage] = useState(fromHash);
  useEffect(() => {
    const h = () => { setPage(fromHash()); window.scrollTo(0, 0); };
    addEventListener('hashchange', h);
    return () => removeEventListener('hashchange', h);
  }, []);
  const { updatedAt } = useDerived();
  const app = useApp();
  const stale = staleSources(app);
  const Page = (PAGES.find((p) => p[0] === page) ?? PAGES[0])[2];
  return (
    <>
      <nav className="nav">
        <div className="wrap navin">
          <a className="brand" href="#/scambio">⚖ Bilancia</a>
          {PAGES.map(([id, label]) => (
            <a key={id} href={`#/${id}`} aria-current={page === id ? 'page' : undefined}>{label}</a>
          ))}
        </div>
      </nav>
      {stale.length > 0 && (
        <div className="banner" role="status">
          <div className="wrap">
            <span>Sono stati pubblicati dati più recenti (del {new Date(BASE_DATE).toLocaleDateString('it-IT')}) di quelli caricati in questo browser.</span>
            <button className="pri" onClick={() => { if (confirm('Sostituire i dati di questo browser (listone, statistiche, rose, classifica) con quelli pubblicati? Pesi e correzioni restano.')) adoptPublishedData(); }}>Usa i dati pubblicati</button>
          </div>
        </div>
      )}
      <main><Page /></main>
      <footer className="band foot">
        <div className="wrap hint">Dati aggiornati al {new Date(updatedAt).toLocaleDateString('it-IT')} (<a href="#/dati">aggiorna</a>) · rose, pesi e correzioni sono salvati in questo browser.</div>
      </footer>
    </>
  );
}
