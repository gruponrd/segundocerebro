import { memo, useEffect, useRef, useState, type ReactNode } from "react";

export interface CityRegion { day: number; name: string; effect: string; district: string }

/* Cada prédio ocupa uma célula de 120 × 200, com o chão em y = 200. */
type Light = [x: number, y: number, w: number, h: number];
interface Building { body: ReactNode; lights: Light[] }

const grid = (xs: number[], ys: number[], w: number, h: number): Light[] => ys.flatMap(y => xs.map((x): Light => [x, y, w, h]));

const BUILDINGS: Building[] = [
  { // Centro de Comando: torre com antena
    body: <path d="M57 54V18H61V54H78V70H90V200H30V70H42V54Z" />,
    lights: [[48, 59, 24, 6], ...grid([38, 50, 62, 74], [80, 94, 108, 122, 136, 150, 164], 7, 8)],
  },
  { // Usina de Energia: chaminés
    body: <path d="M10 200V142H26L31 66H47L52 142H60L64 88H79L83 142H110V200Z" />,
    lights: [[33, 72, 12, 4], [66, 94, 11, 4], ...grid([18, 32, 46, 60, 74, 88], [152, 170], 8, 9)],
  },
  { // Rede de Trilhos: viaduto com trem
    body: <><path d="M0 134H120V146H0Z M14 146H26V200H14Z M54 146H66V200H54Z M94 146H106V200H94Z" /><path d="M12 134V116Q12 106 22 106H88Q104 106 110 134Z" /></>,
    lights: [...grid([20, 36, 52, 68], [113], 11, 9), [84, 113, 10, 9]],
  },
  { // Fábrica de Hábitos: telhado em serra
    body: <path d="M8 200V126L34 102V126L60 102V126L82 106V62H98V126H112V200Z" />,
    lights: [[84, 68, 12, 4], ...grid([16, 34, 52, 70, 88], [138, 156, 174], 11, 8)],
  },
  { // Fortaleza Emocional: torres com ameias
    body: <path d="M12 200V84H20V92H25V84H33V92H38V84H46V122H52V114H57V122H63V114H68V122H74V84H82V92H87V84H95V92H100V84H108V200Z" />,
    lights: [...grid([20, 33, 82, 95], [104, 126, 148], 5, 11), [52, 164, 16, 36]],
  },
  { // Biblioteca da Memória: frontão e colunas
    body: <path d="M6 200V190H14V122H6V112L60 78L114 112V122H106V190H114V200Z" />,
    lights: [[55, 98, 10, 8], ...grid([22, 40, 58, 76, 92], [130], 7, 54)],
  },
  { // Muralha Sensorial: muro com torre de vigia
    body: <path d="M0 200V136H10V146H20V136H32V146H42V100H50V108H56V100H64V108H70V100H78V146H88V136H100V146H110V136H120V200Z" />,
    lights: [[52, 118, 16, 8], ...grid([12, 28, 44, 70, 86, 102], [162], 5, 12), [54, 176, 12, 24]],
  },
  { // Parque das Recompensas: roda-gigante e árvores
    body: <>
      <g className="life-city-ring"><circle cx="60" cy="106" r="38" /><path d="M60 68V144M22 106H98M33 79L87 133M87 79L33 133" /></g>
      <path d="M57 104L40 200H47L60 122L73 200H80L63 104Z" />
      <path d="M12 200V186A13 13 0 1 1 18 186V200ZM102 200V188A12 12 0 1 1 108 188V200Z" />
    </>,
    lights: [[56, 64, 8, 8], [83, 75, 8, 8], [94, 102, 8, 8], [83, 129, 8, 8], [56, 140, 8, 8], [29, 129, 8, 8], [18, 102, 8, 8], [29, 75, 8, 8]],
  },
  { // Cidade Reconstruída: conjunto com o prédio mais alto
    body: <path d="M8 200V112H32V72H48V40L58 8L68 40V88H82V58H110V200Z" />,
    lights: [...grid([14, 23], [122, 138, 154, 170], 5, 8), ...grid([38, 48, 58], [82, 98, 114, 130, 146, 162], 6, 8), ...grid([88, 99], [70, 86, 102, 118, 134, 150, 166], 6, 8)],
  },
];

const dayWord = (n: number) => (n === 1 ? "dia" : "dias");

/** A cidade dos distritos: aceso = desbloqueado, em obra = o próximo, planta = os que ainda vêm. */
export const BrainCity = memo(function BrainCity({ regions, days }: { regions: CityRegion[]; days: number }) {
  const nextIndex = regions.findIndex(region => days < region.day);
  const [picked, setPicked] = useState<number | null>(null);
  const current = picked ?? (nextIndex === -1 ? regions.length - 1 : nextIndex);
  const trackRef = useRef<HTMLDivElement>(null);
  /* No celular a cidade rola para o lado: abre com o distrito atual no centro. */
  useEffect(() => {
    const track = trackRef.current;
    const active = track?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (track && active) track.scrollLeft = active.offsetLeft - (track.clientWidth - active.offsetWidth) / 2;
  }, []);

  const region = regions[current];
  const statusOf = (index: number) => days >= regions[index].day ? "Desbloqueado"
    : index === nextIndex ? `Em reconstrução: ${regions[index].day - days === 1 ? "falta" : "faltam"} ${regions[index].day - days} ${dayWord(regions[index].day - days)}`
      : `Dia ~${regions[index].day}`;

  return <>
    <div className="life-city" ref={trackRef}>
      <div className="life-city-track" role="group" aria-label="Distritos da cidade">
        {regions.map((item, index) => {
          const unlocked = days >= item.day;
          const building = index === nextIndex;
          const from = index > 0 ? regions[index - 1].day : 0;
          /* Altura já construída: sempre deixa ver o alicerce. */
          const built = Math.max(0.08, Math.min(1, (days - from) / (item.day - from)));
          const top = 200 - 180 * built;
          const { body, lights } = BUILDINGS[index % BUILDINGS.length];
          return <button type="button" key={item.day} aria-pressed={index === current} onClick={() => setPicked(index)}
            className={unlocked ? "is-lit" : building ? "is-building" : "is-planned"} aria-label={`${item.name}, dia ${item.day}. ${statusOf(index)}`}>
            <svg viewBox="0 0 120 200" aria-hidden="true">
              {!unlocked && <g className="life-city-plan">{body}</g>}
              {building && <>
                <defs><clipPath id="life-city-built"><rect x="-4" y={top} width="128" height={204 - top} /></clipPath></defs>
                <g clipPath="url(#life-city-built)"><g className="life-city-body">{body}</g></g>
                <path className="life-city-crane" d={`M114 200V${Math.max(8, top - 26)}M118 ${Math.max(12, top - 20)}H62M72 ${Math.max(12, top - 20)}v12`} />
              </>}
              {unlocked && <g className="life-city-body">{body}</g>}
              {(unlocked || building) && <g className="life-city-lights" style={{ animationDelay: `${index * 110}ms` }}>
                {lights.map(([x, y, w, h], light) => (unlocked || y >= top + 4) && <rect key={light} x={x} y={y} width={w} height={h} className={light % 5 === 3 ? "is-dim" : undefined} />)}
              </g>}
            </svg>
            <span className="life-city-label"><strong>{item.name}</strong><small>Dia ~{item.day}</small></span>
          </button>;
        })}
      </div>
    </div>
    <div className="life-city-detail" aria-live="polite">
      <div><h3>{region.name}</h3><p>{region.effect}</p></div>
      <dl>
        <div><dt>Distrito</dt><dd>{region.district}</dd></div>
        <div><dt>Situação</dt><dd>{statusOf(current)}</dd></div>
      </dl>
    </div>
  </>;
});
