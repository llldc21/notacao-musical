import { useEffect, useState } from 'react';
import { useDemo } from './components/PrototypeFrame';
import { V1 } from './variants/V1';
import { V2 } from './variants/V2';
import { V3 } from './variants/V3';

const VARIANTS = [
  {
    id: 'v1',
    name: 'V1 · Barra fixa',
    tagline:
      'Quatro controles grandes numa barra fixa embaixo, gaveta logo acima. Previsível e fácil de acertar no escuro.',
    best: 'Uso geral no palco, uma mão',
  },
  {
    id: 'v2',
    name: 'V2 · Dock flutuante',
    tagline:
      'Cifra em tela cheia e dock flutuante recolhível. Máximo espaço de leitura, controles por cima.',
    best: 'Músicas longas e tablets',
  },
  {
    id: 'v3',
    name: 'V3 · Zona do polegar',
    tagline:
      'Transpor nos cantos inferiores, capo e trava no centro. Alvos separados para o polegar não errar.',
    best: 'Celular em pé, polegar dominante',
  },
];

function Hub() {
  return (
    <div className="mx-auto flex w-full max-w-[900px] flex-col gap-6 px-4 py-6">
      <header className="flex flex-col gap-2">
        <p className="text-[12px] font-bold tracking-[0.18em] text-[#ffd166] uppercase">
          Notação musical · protótipos
        </p>
        <h1 className="text-[32px] leading-tight font-bold tracking-tight">
          Palco-first, três variantes
        </h1>
        <p className="max-w-[70ch] text-[15px] leading-relaxed text-[#a6acb8]">
          Direção escolhida: abrir a música direto no palco, cabeçalho de uma
          linha, controles na zona do polegar, fonte mínima de 20px com rolagem
          em vez de esconder. As três variantes mudam a hierarquia dos controles,
          não o produto.
        </p>
      </header>

      <ul className="grid gap-3 sm:grid-cols-3">
        {VARIANTS.map((variant, index) => (
          <li key={variant.id}>
            <a
              href={`#/${variant.id}`}
              className={`flex h-full flex-col gap-3 rounded-2xl border p-4 no-underline transition-colors ${
                index === 0
                  ? 'border-[#ffd166]/60 bg-[#ffd166]/[0.06] hover:bg-[#ffd166]/[0.12]'
                  : 'border-white/12 bg-white/[0.04] hover:bg-white/[0.09]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[16px] font-bold text-[#f5f6f7]">
                  {variant.name}
                </span>
                {index === 0 ? (
                  <span className="rounded-full bg-[#ffd166] px-2 py-0.5 text-[11px] font-bold text-[#191400]">
                    Recomendada
                  </span>
                ) : null}
              </div>
              <p className="text-[13px] leading-relaxed text-[#a6acb8]">
                {variant.tagline}
              </p>
              <span className="mt-auto text-[12px] font-semibold text-[#c9cdd4]">
                Melhor para: {variant.best}
              </span>
            </a>
          </li>
        ))}
      </ul>

      <section className="flex flex-col gap-3">
        <h2 className="text-[18px] font-bold">Como comparar</h2>
        <div className="overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="bg-white/[0.05] text-[#c9cdd4]">
              <tr>
                <th className="p-3 font-semibold">Critério</th>
                <th className="p-3 font-semibold">V1 Barra fixa</th>
                <th className="p-3 font-semibold">V2 Dock</th>
                <th className="p-3 font-semibold">V3 Polegar</th>
              </tr>
            </thead>
            <tbody className="text-[#a6acb8]">
              {[
                ['Área de leitura', 'Média', 'Alta', 'Média'],
                ['Facilidade de achar controle no escuro', 'Alta', 'Média', 'Alta'],
                ['Risco de toque acidental', 'Baixo', 'Médio', 'Médio'],
                ['Paisagem', 'Boa', 'Boa', 'Boa'],
                ['Complexidade de implementar', 'Baixa', 'Média', 'Média'],
              ].map((row) => (
                <tr key={row[0]} className="border-t border-white/10">
                  {row.map((cell, index) => (
                    <td
                      key={cell}
                      className={`p-3 ${index === 0 ? 'font-semibold text-[#e7e9ee]' : ''}`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-[13px] text-[#a6acb8]">
        Protótipo com dados mockados em memória. Sem backend, sem IndexedDB, sem
        PWA. Fonte e capo são simulados para demonstrar o fluxo.
      </p>
    </div>
  );
}

export function App() {
  const [route, setRoute] = useState(() => window.location.hash);
  const demo = useDemo();

  useEffect(() => {
    const onChange = () => setRoute(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const page = route.replace(/^#\/?/, '');

  const { setSetlist, setLongSong } = demo;
  useEffect(() => {
    setSetlist(true);
    setLongSong(false);
  }, [page, setSetlist, setLongSong]);

  if (page === 'v1') return <V1 demo={demo} />;
  if (page === 'v2') return <V2 demo={demo} />;
  if (page === 'v3') return <V3 demo={demo} />;

  return <Hub />;
}
