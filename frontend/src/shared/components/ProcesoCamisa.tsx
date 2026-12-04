import React, { useEffect, useRef, useState } from 'react';
import { FileText, ClipboardCheck, Factory, Truck, Check } from 'lucide-react';

const GOLD = '#C9A227';
const GOLD_LIGHT = '#E6B84A';
const FONT = 'Montserrat, sans-serif';
const DEGRADADO = `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`;

/** El taller no corta: las piezas llegan cortadas del cliente y aquí se confeccionan. */
const pasos = [
  { Icono: FileText, titulo: 'Envías tu remisión', texto: 'Registras en línea las prendas, tallas, cantidades, la ficha técnica y los insumos, y nos envías las piezas ya cortadas.' },
  { Icono: ClipboardCheck, titulo: 'La revisamos y aprobamos', texto: 'Validamos la información, aprobamos la remisión y separamos las piezas por talla para iniciar la producción.' },
  { Icono: Factory, titulo: 'Confeccionamos', texto: 'Asignamos cada pieza a nuestros operarios y registramos el avance diario de la producción.' },
  { Icono: Truck, titulo: 'Entregamos', texto: 'Entregamos tus prendas con la remisión de entrega firmada por ambas partes.' },
];

/**
 * Piezas de la camisa (viewBox 0 0 400 440) en su posición final, ya confeccionada.
 * `pila`: desplazamiento cuando llegan sueltas y desordenadas; `separada`: cuando se ordenan por talla.
 */
const piezas = [
  { id: 'manga-izq', d: 'M130 72 L86 96 L58 190 L104 204 L126 150 Z', pila: [-24, -100, -12], separada: [-82, 22, -6] },
  { id: 'manga-der', d: 'M270 72 L314 96 L342 190 L296 204 L274 150 Z', pila: [26, -96, 12], separada: [82, 22, 6] },
  { id: 'delantero-izq', d: 'M200 80 Q184 80 170 66 L130 72 L126 150 L132 392 L200 392 Z', pila: [-58, 26, -6], separada: [-44, 8, 0] },
  { id: 'delantero-der', d: 'M200 80 Q216 80 230 66 L270 72 L274 150 L268 392 L200 392 Z', pila: [60, 22, 7], separada: [44, 8, 0] },
  { id: 'cuello', d: 'M166 64 Q200 88 234 64 L242 50 Q200 74 158 50 Z', pila: [-6, 328, -14], separada: [0, -46, 0] },
] as const;

/** Costuras que se dibujan mientras se confecciona. */
const costuras = [
  'M200 82 L200 390',
  'M131 74 L127 150',
  'M269 74 L273 150',
  'M172 68 L131 73',
  'M228 68 L269 73',
  'M166 66 Q200 90 234 66',
];

const limitar = (v: number, min = 0, max = 1) => Math.min(Math.max(v, min), max);
/** Avance (0 a 1) dentro de un tramo [desde, hasta] del progreso total. */
const tramo = (p: number, desde: number, hasta: number) => limitar((p - desde) / (hasta - desde));
const suave = (t: number) => t * t * (3 - 2 * t);
const mezclar = (a: number, b: number, t: number) => a + (b - a) * t;

interface ProcesoCamisaProps {
  dark: boolean;
  c: Record<string, string>;
}

/**
 * "Cómo trabajamos": la sección se queda fija y, con el scroll, la camisa se confecciona.
 *  0–25 %  llegan las piezas ya cortadas (Envías tu remisión)
 *  25–50 % se separan por talla (La revisamos y aprobamos)
 *  50–80 % se unen y se dibujan las costuras (Confeccionamos)
 *  80–100 % camisa terminada con botones y etiqueta (Entregamos)
 * La sección mide 300vh (250vh en celular): la animación se recorre en unas 2 pantallas de scroll.
 */
export const ProcesoCamisa: React.FC<ProcesoCamisaProps> = ({ dark, c }) => {
  const seccion = useRef<HTMLElement>(null);
  const [p, setP] = useState(0);
  const [sinMovimiento] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

  useEffect(() => {
    if (sinMovimiento) { setP(1); return; }
    let cuadro = 0;
    const medir = () => {
      cuadro = 0;
      const el = seccion.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const recorrido = r.height - window.innerHeight;
      setP(recorrido > 0 ? limitar(-r.top / recorrido) : 0);
    };
    const alMover = () => { if (!cuadro) cuadro = requestAnimationFrame(medir); };
    medir();
    window.addEventListener('scroll', alMover, { passive: true });
    window.addEventListener('resize', alMover);
    return () => {
      window.removeEventListener('scroll', alMover);
      window.removeEventListener('resize', alMover);
      if (cuadro) cancelAnimationFrame(cuadro);
    };
  }, [sinMovimiento]);

  const llegada = suave(tramo(p, 0, 0.2));      // las piezas caen al taller
  const separar = suave(tramo(p, 0.25, 0.45));   // se ordenan por talla
  const unir = suave(tramo(p, 0.5, 0.72));       // se juntan
  const coser = tramo(p, 0.58, 0.82);            // costuras
  const final = suave(tramo(p, 0.8, 0.95));      // prenda terminada
  const activo = Math.min(Math.floor(p * 4), 3);

  const tela = dark ? '#2B2A26' : '#EFE8D8';
  const telaFinal = dark ? '#34322C' : '#F6F1E4';
  const borde = dark ? '#8C7A44' : '#B9A26A';


  return (
    <section ref={seccion} id="proceso" className="pc-seccion" style={{ position: 'relative', height: sinMovimiento ? 'auto' : '300vh', scrollMarginTop: 0 }}>
      <style>{`
        .pc-fijo { position: sticky; top: 0; height: 100vh; }
        @media (max-width: 900px) {
          .pc-seccion { height: ${sinMovimiento ? 'auto' : '250vh'} !important; }
          .pc-grid { grid-template-columns: 1fr !important; gap: 8px !important; padding-top: 84px !important; align-content: start !important; }
          .pc-camisa { max-height: 36vh; }
          .pc-paso:not(.pc-activo) { display: none !important; }
          .pc-titulo { font-size: 24px !important; }
        }
      `}</style>

      <div className="pc-fijo" style={{ overflow: 'hidden' }}>
        <div className="pc-grid" style={{
          maxWidth: 1200, height: '100%', margin: '0 auto', padding: '90px 24px 32px',
          display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 48, alignItems: 'center',
        }}>
          {/* ---------- Camisa ---------- */}
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <svg className="pc-camisa" viewBox="0 0 400 440" width="100%" style={{ maxWidth: 440, maxHeight: '66vh', overflow: 'visible' }}
              role="img" aria-label="Las piezas de una camisa se confeccionan hasta formar la prenda terminada">
              <defs>
                {costuras.map((d, i) => (
                  <mask key={i} id={`pc-mascara-${i}`} maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="440">
                    <path d={d} pathLength={100} fill="none" stroke="#fff" strokeWidth={8}
                      strokeDasharray="100" strokeDashoffset={100 * (1 - limitar(coser * costuras.length - i))} />
                  </mask>
                ))}
              </defs>

              {/* Sombra en el piso del taller */}
              <ellipse cx="200" cy="420" rx={mezclar(70, 120, unir)} ry="8" fill="#000" opacity={0.12 * llegada} />

              {piezas.map((pz) => {
                const [px, py, pr] = pz.pila;
                const [sx, sy, sr] = pz.separada;
                // sueltas → separadas por talla → ensambladas
                let x = mezclar(px, sx, separar);
                let y = mezclar(py, sy, separar);
                let r = mezclar(pr, sr, separar);
                x = mezclar(x, 0, unir); y = mezclar(y, 0, unir); r = mezclar(r, 0, unir);
                y += (1 - llegada) * -120;
                return (
                  <path key={pz.id} d={pz.d}
                    fill={final > 0 ? telaFinal : tela} stroke={borde} strokeWidth={1.6} strokeLinejoin="round"
                    strokeDasharray={unir < 1 ? '5 4' : undefined}
                    opacity={llegada}
                    style={{ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${r.toFixed(1)}deg)`, transformBox: 'fill-box', transformOrigin: 'center', transition: 'fill .4s ease' }} />
                );
              })}

              {/* Etiquetas de talla mientras se separan */}
              {['S', 'M', 'L'].map((t, i) => (
                <g key={t} opacity={separar * (1 - unir)} transform={`translate(${140 + i * 60} 420)`}>
                  <rect x="-16" y="-12" width="32" height="22" rx="5" fill={dark ? '#1E1E1E' : '#FFFFFF'} stroke={GOLD} strokeWidth="1" />
                  <text x="0" y="3" textAnchor="middle" fontFamily={FONT} fontSize="11" fontWeight="800" fill={GOLD}>{t}</text>
                </g>
              ))}

              {/* Costuras que se van cosiendo */}
              {costuras.map((d, i) => (
                <path key={i} d={d} fill="none" stroke={GOLD} strokeWidth={2} strokeDasharray="5 4" strokeLinecap="round"
                  mask={`url(#pc-mascara-${i})`} opacity={unir} />
              ))}

              {/* Terminación: botones y etiqueta del taller */}
              <g opacity={final}>
                {[130, 180, 230, 280, 330].map((y) => (
                  <circle key={y} cx="210" cy={y} r="4.5" fill={GOLD} stroke={dark ? '#121212' : '#FFFFFF'} strokeWidth="1.5" />
                ))}
                <rect x="232" y="356" width="30" height="16" rx="3" fill={dark ? '#121212' : '#1E1E1E'} />
                <text x="247" y="367.5" textAnchor="middle" fontFamily={FONT} fontSize="8" fontWeight="800" fill={GOLD_LIGHT}>CDS</text>
              </g>

              {/* Sello de entrega */}
              <g opacity={final} transform={`translate(330 70) scale(${mezclar(0.6, 1, final)})`}>
                <circle r="26" fill={GOLD} />
                <path d="M-10 0 L-3 8 L11 -8" fill="none" stroke="#121212" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            </svg>
          </div>

          {/* ---------- Texto ---------- */}
          <div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, color: GOLD, textTransform: 'uppercase', letterSpacing: '0.12em', fontFamily: FONT }}>
              <span style={{ width: 18, height: 2, background: DEGRADADO, borderRadius: 2 }} /> Cómo trabajamos
            </span>
            <h2 className="pc-titulo" style={{ fontFamily: FONT, fontSize: 34, fontWeight: 800, color: c.fg, margin: '10px 0 26px', letterSpacing: '-0.02em' }}>
              De tu remisión a la entrega
            </h2>

            <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Hilo de progreso */}
              <div aria-hidden style={{ position: 'absolute', left: 21, top: 8, bottom: 8, width: 2, background: c.borde, borderRadius: 2 }}>
                <div style={{ width: '100%', height: `${p * 100}%`, background: DEGRADADO, borderRadius: 2 }} />
              </div>

              {pasos.map((paso, i) => {
                const hecho = i < activo || p >= 0.999;
                const esActivo = i === activo;
                return (
                  <div key={paso.titulo} className={`pc-paso ${esActivo ? 'pc-activo' : ''}`} style={{
                    position: 'relative', display: 'flex', gap: 16, alignItems: 'flex-start',
                    opacity: esActivo ? 1 : hecho ? 0.6 : 0.35, transition: 'opacity .35s ease',
                  }}>
                    <div style={{
                      width: 44, height: 44, flexShrink: 0, borderRadius: '50%', zIndex: 1,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: esActivo || hecho ? DEGRADADO : c.card, color: esActivo || hecho ? '#121212' : GOLD,
                      border: `2px solid ${GOLD}`, boxShadow: `0 0 0 5px ${c.bg}`, transition: 'background .35s ease',
                    }}>
                      {hecho && !esActivo ? <Check size={20} /> : <paso.Icono size={20} />}
                    </div>
                    <div style={{ paddingTop: 2 }}>
                      <div style={{ fontFamily: FONT, fontSize: 12, fontWeight: 700, color: GOLD }}>Paso {i + 1}</div>
                      <h3 style={{ fontFamily: FONT, margin: '2px 0 4px', fontSize: 17, fontWeight: 800, color: c.fg }}>{paso.titulo}</h3>
                      <p style={{ fontFamily: FONT, margin: 0, fontSize: 14, lineHeight: 1.65, color: c.subtle, maxWidth: 460 }}>{paso.texto}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
