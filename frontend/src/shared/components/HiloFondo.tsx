import React, { forwardRef } from 'react';

const GOLD = '#C9A227';
const GOLD_LIGHT = '#E6B84A';

/** Recorrido del hilo dorado (viewBox 0 0 1440 800): uno principal y uno fino que lo acompaña. */
const HILOS = [
  { d: 'M-40 690 C 140 640, 210 520, 300 430 S 520 170, 690 250 S 760 520, 560 520 S 360 360, 520 230 S 980 90, 1120 210 S 1300 470, 1480 380', grueso: true },
  { d: 'M-40 720 C 160 680, 240 560, 330 470 S 540 210, 700 290 S 790 560, 580 560 S 340 390, 500 250 S 990 120, 1140 250 S 1320 510, 1480 430', grueso: false },
];

interface HiloFondoProps {
  dark: boolean;
  /** true: el hilo se dibuja al entrar; false: aparece completo. */
  animar: boolean;
}

/**
 * Hilo dorado que atraviesa el fondo, con puntadas que avanzan despacio.
 * Es el mismo de la portada de la landing, para que el inicio de sesión se sienta parte de ella.
 * Se ubica en position absolute y ocupa todo su contenedor; el ref permite moverlo con el cursor.
 */
export const HiloFondo = forwardRef<SVGSVGElement, HiloFondoProps>(({ dark, animar }, ref) => {
  const colorHilo = dark ? GOLD : '#B0861A';
  const colorPuntada = dark ? GOLD_LIGHT : '#8E6A0F';
  return (
    <>
      <style>{`
        .hf-hilo { transition: transform .4s ease-out; }
        .hf-trazo { stroke-dasharray: 1; stroke-dashoffset: 0; }
        .hf-animar .hf-trazo { stroke-dashoffset: 1; animation: hf-dibujar 2.6s cubic-bezier(.45,0,.25,1) .1s forwards; }
        .hf-puntadas { animation: hf-coser 6s linear infinite; }
        .hf-animar .hf-puntadas { opacity: 0; animation: hf-coser 6s linear infinite, hf-mostrar 1s ease 2.6s forwards; }
        @keyframes hf-dibujar { to { stroke-dashoffset: 0; } }
        @keyframes hf-coser { to { stroke-dashoffset: -140; } }
        @keyframes hf-mostrar { to { opacity: 1; } }
        @media (prefers-reduced-motion: reduce) {
          .hf-animar .hf-trazo { animation: none; stroke-dashoffset: 0; }
          .hf-puntadas, .hf-animar .hf-puntadas { animation: none; opacity: 1; }
          .hf-hilo { transition: none; }
        }
      `}</style>
      <svg ref={ref} className={`hf-hilo ${animar ? 'hf-animar' : ''}`} aria-hidden viewBox="0 0 1440 800" preserveAspectRatio="xMidYMid slice"
        style={{ position: 'absolute', inset: '-20px', width: 'calc(100% + 40px)', height: 'calc(100% + 40px)', pointerEvents: 'none' }}>
        {/* Sombra suave (solo en modo claro): le da relieve sobre el fondo claro */}
        {!dark && HILOS.map((h, i) => (
          <path key={`s${i}`} className="hf-trazo" pathLength={1} d={h.d} fill="none" stroke="#6B4E0E" strokeOpacity={0.16}
            strokeWidth={h.grueso ? 4 : 2.4} strokeLinecap="round" transform="translate(1.5 2.5)" style={{ filter: 'blur(1.5px)' }} />
        ))}
        {HILOS.map((h, i) => (
          <g key={i}>
            <path className="hf-trazo" pathLength={1} d={h.d} fill="none" stroke={colorHilo} strokeLinecap="round"
              strokeWidth={h.grueso ? (dark ? 1.6 : 2.4) : (dark ? 0.8 : 1.3)}
              strokeOpacity={h.grueso ? (dark ? 0.55 : 0.85) : (dark ? 0.3 : 0.5)} />
            <path className="hf-puntadas" d={h.d} fill="none" stroke={colorPuntada} strokeLinecap="round"
              strokeWidth={h.grueso ? (dark ? 2.8 : 3.4) : (dark ? 2 : 2.4)}
              strokeOpacity={h.grueso ? (dark ? 0.5 : 0.9) : (dark ? 0.27 : 0.55)} strokeDasharray="10 60" />
          </g>
        ))}
      </svg>
    </>
  );
});
HiloFondo.displayName = 'HiloFondo';
