import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, ChevronDown } from 'lucide-react';
import { LOGO_DURACION_TOTAL, LOGO_TRAZOS, LOGO_VIEWBOX } from '../data/logoTrazos';

const GOLD = '#C9A227';
const GOLD_LIGHT = '#E6B84A';
const FONT = 'Montserrat, sans-serif';
const DEGRADADO = `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`;

/** Recorrido del hilo dorado de fondo (viewBox 0 0 1440 800): uno principal y uno fino que lo acompaña. */
const HILOS = [
  { d: 'M-40 690 C 140 640, 210 520, 300 430 S 520 170, 690 250 S 760 520, 560 520 S 360 360, 520 230 S 980 90, 1120 210 S 1300 470, 1480 380', grueso: true },
  { d: 'M-40 720 C 160 680, 240 560, 330 470 S 540 210, 700 290 S 790 560, 580 560 S 340 390, 500 250 S 990 120, 1140 250 S 1320 510, 1480 430', grueso: false },
];

/** Si ya se vio la animación en esta visita, el logo aparece completo de una vez. */
const CLAVE_VISTA = 'eslabon-portada-vista';

interface PortadaLogoProps {
  dark: boolean;
  onIngresar: () => void;
  onComoFunciona: () => void;
}

/**
 * Portada de la landing: el logo de Eslabón se "cose" al entrar.
 *  1. La aguja y su hilo se dibujan.
 *  2. El hilo cose la cadena de eslabones de derecha a izquierda (contorno dorado y luego relleno).
 *  3. Se escribe ESLABÓN letra por letra y cae la tilde.
 *  4. Aparecen el eslogan, el texto y los botones.
 * Detrás, un hilo dorado atraviesa la portada: se dibuja al entrar, pasa por detrás del logo
 * y queda con puntadas que avanzan despacio. El logo sigue levemente el cursor y el hilo se
 * mueve al revés (profundidad). Solo se anima la primera vez de cada visita y respeta
 * "reducir movimiento" del sistema.
 */
export const PortadaLogo: React.FC<PortadaLogoProps> = ({ dark, onIngresar, onComoFunciona }) => {
  const [yaVista] = useState<boolean>(() => {
    try { return sessionStorage.getItem(CLAVE_VISTA) === '1'; } catch { return false; }
  });
  const escena = useRef<HTMLDivElement>(null);
  const logo = useRef<SVGSVGElement>(null);
  const hilo = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (yaVista) return;
    const t = window.setTimeout(() => {
      try { sessionStorage.setItem(CLAVE_VISTA, '1'); } catch { /* sin almacenamiento */ }
    }, LOGO_DURACION_TOTAL * 1000);
    return () => window.clearTimeout(t);
  }, [yaVista]);

  // Parallax suave: el logo sigue el cursor unos pocos píxeles
  const alMover = (e: React.MouseEvent) => {
    const zona = escena.current?.getBoundingClientRect();
    if (!zona || !logo.current) return;
    const x = (e.clientX - zona.left) / zona.width - 0.5;
    const y = (e.clientY - zona.top) / zona.height - 0.5;
    logo.current.style.transform = `translate(${(x * 16).toFixed(1)}px, ${(y * 10).toFixed(1)}px)`;
    if (hilo.current) hilo.current.style.transform = `translate(${(-x * 22).toFixed(1)}px, ${(-y * 14).toFixed(1)}px)`;
  };
  const alSalir = () => {
    if (logo.current) logo.current.style.transform = 'none';
    if (hilo.current) hilo.current.style.transform = 'none';
  };

  const fondo = dark ? '#0E0E0C' : '#FAF6EC';
  const texto = dark ? '#F8F9FA' : '#121212';
  const suave = dark ? 'rgba(248,249,250,0.72)' : '#3A362D';
  const retrasoTexto = yaVista ? 0 : LOGO_DURACION_TOTAL;
  // En modo claro el dorado claro se pierde sobre el fondo: se usa un dorado más profundo (tipo bronce)
  const colorHilo = dark ? GOLD : '#B0861A';
  const colorPuntada = dark ? GOLD_LIGHT : '#8E6A0F';

  return (
    <section
      id="inicio"
      className={`pl-portada ${yaVista ? 'pl-vista' : 'pl-animar'}`}
      style={{
        position: 'relative', overflow: 'hidden', minHeight: 'min(88vh, 760px)', display: 'flex', alignItems: 'center',
        background: fondo, transition: 'background-color 0.3s ease',
      }}
    >
      <style>{`
        .pl-trazo { fill: ${GOLD}; stroke: ${GOLD_LIGHT}; stroke-width: 3; stroke-linejoin: round; }
        .pl-animar .pl-trazo { fill-opacity: 0; stroke-dasharray: 1; stroke-dashoffset: 1;
          animation: pl-dibujar var(--u) cubic-bezier(.6,0,.3,1) var(--d) forwards,
                     pl-rellenar .5s ease calc(var(--d) + var(--u) - .05s) forwards; }
        .pl-vista .pl-trazo { stroke-opacity: 0; }
        .pl-aparecer { opacity: 0; transform: translateY(10px); animation: pl-subir .8s ease var(--d) forwards; }
        .pl-vista .pl-aparecer { opacity: 1; transform: none; animation: none; }
        .pl-logo { transition: transform .3s ease-out; will-change: transform; }
        .pl-brillo { opacity: 0; }
        .pl-animar .pl-brillo { animation: pl-brillar 1.4s ease ${LOGO_DURACION_TOTAL}s forwards; }
        .pl-flecha { animation: pl-rebote 1.8s ease-in-out infinite; }
        .pl-hilo { transition: transform .4s ease-out; }
        .pl-hilo-trazo { stroke-dasharray: 1; stroke-dashoffset: 0; }
        .pl-animar .pl-hilo-trazo { stroke-dashoffset: 1; animation: pl-dibujar 2.6s cubic-bezier(.45,0,.25,1) .1s forwards; }
        .pl-puntadas { animation: pl-coser 6s linear infinite; opacity: 0; }
        .pl-animar .pl-puntadas { animation: pl-coser 6s linear infinite, pl-mostrar 1s ease 2.6s forwards; }
        .pl-vista .pl-puntadas { opacity: 1; }
        @keyframes pl-coser { to { stroke-dashoffset: -140; } }
        @keyframes pl-mostrar { to { opacity: 1; } }
        .pl-grid { display: grid; grid-template-columns: 1.05fr 0.95fr; gap: 56px; align-items: center; text-align: left; }
        .pl-acciones, .pl-confianza { justify-content: flex-start; }
        @media (max-width: 900px) {
          .pl-grid { grid-template-columns: 1fr; gap: 8px; text-align: center; }
          .pl-acciones, .pl-confianza { justify-content: center; }
          .pl-texto p { margin-left: auto !important; margin-right: auto !important; }
        }
        @keyframes pl-dibujar { to { stroke-dashoffset: 0; } }
        @keyframes pl-rellenar { to { fill-opacity: 1; stroke-opacity: 0; } }
        @keyframes pl-subir { to { opacity: 1; transform: none; } }
        @keyframes pl-brillar { 0% { opacity: 0; transform: translateX(-60%); } 30% { opacity: .55; } 100% { opacity: 0; transform: translateX(60%); } }
        @keyframes pl-rebote { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(6px); } }
        @media (prefers-reduced-motion: reduce) {
          .pl-animar .pl-trazo { animation: none; fill-opacity: 1; stroke-opacity: 0; stroke-dashoffset: 0; }
          .pl-aparecer { animation: none; opacity: 1; transform: none; }
          .pl-brillo, .pl-flecha, .pl-puntadas { animation: none !important; opacity: 1 !important; }
          .pl-animar .pl-hilo-trazo { animation: none; stroke-dashoffset: 0; }
          .pl-logo { transition: none; }
        }
        @media (max-width: 600px) {
          .pl-titulo { font-size: 30px !important; }
          .pl-contenido { padding: 48px 20px 70px !important; }
        }
      `}</style>

      {/* Halo dorado muy suave detrás del logo */}
      <div aria-hidden style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        background: `radial-gradient(620px 360px at 50% 38%, ${GOLD}${dark ? '1F' : '17'}, transparent 70%)`,
      }} />

      {/* Hilo dorado de fondo: entra por la izquierda, da una vuelta por detrás del logo y sale por la derecha */}
      <svg ref={hilo} className="pl-hilo" aria-hidden viewBox="0 0 1440 800" preserveAspectRatio="xMidYMid slice"
        style={{ position: 'absolute', inset: '-20px', width: 'calc(100% + 40px)', height: 'calc(100% + 40px)', pointerEvents: 'none', zIndex: 1 }}>
        {/* Sombra muy suave del hilo (solo en modo claro): le da relieve sobre el fondo claro */}
        {!dark && HILOS.map((h, i) => (
          <path key={`s${i}`} className="pl-hilo-trazo" pathLength={1} d={h.d} fill="none" stroke="#6B4E0E" strokeOpacity={0.16}
            strokeWidth={h.grueso ? 4 : 2.4} strokeLinecap="round" transform="translate(1.5 2.5)" style={{ filter: 'blur(1.5px)' }} />
        ))}
        {HILOS.map((h, i) => (
          <g key={i}>
            <path className="pl-hilo-trazo" pathLength={1} d={h.d} fill="none" stroke={colorHilo} strokeLinecap="round"
              strokeWidth={h.grueso ? (dark ? 1.6 : 2.4) : (dark ? 0.8 : 1.3)}
              strokeOpacity={h.grueso ? (dark ? 0.55 : 0.85) : (dark ? 0.3 : 0.5)} />
            <path className="pl-puntadas" d={h.d} fill="none" stroke={colorPuntada} strokeLinecap="round"
              strokeWidth={h.grueso ? (dark ? 2.8 : 3.4) : (dark ? 2 : 2.4)}
              strokeOpacity={h.grueso ? (dark ? 0.5 : 0.9) : (dark ? 0.27 : 0.55)} strokeDasharray="10 60" />
          </g>
        ))}
      </svg>

      <div className="pl-contenido" style={{ position: 'relative', zIndex: 2, width: '100%', maxWidth: 1200, margin: '0 auto', padding: '56px 32px 96px' }}>
        <div className="pl-grid">
        {/* Logo que se cose */}
        <div ref={escena} onMouseMove={alMover} onMouseLeave={alSalir}
          style={{ position: 'relative', width: 'min(600px, 88vw)', margin: '0 auto', overflow: 'hidden' }}>
          <svg ref={logo} className="pl-logo" viewBox={LOGO_VIEWBOX} width="100%" role="img" aria-label="Eslabón" style={{ display: 'block' }}>
            {LOGO_TRAZOS.map((t, i) => (
              <path key={i} className="pl-trazo" pathLength={1} d={t.d}
                style={{ ['--d' as string]: `${t.retraso}s`, ['--u' as string]: `${t.duracion}s` } as React.CSSProperties} />
            ))}
          </svg>
          {/* Reflejo de metal que recorre el logo una sola vez al terminar */}
          <div aria-hidden className="pl-brillo" style={{
            position: 'absolute', inset: 0, pointerEvents: 'none', mixBlendMode: dark ? 'screen' : 'soft-light',
            background: 'linear-gradient(105deg, transparent 35%, rgba(255,240,200,0.9) 50%, transparent 65%)',
          }} />
        </div>

        {/* Texto: aparece cuando el logo termina */}
        <div className="pl-texto">
        <h1 className="pl-titulo pl-aparecer" style={{
          ['--d' as string]: `${retrasoTexto}s`,
          fontFamily: FONT, fontSize: 46, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.12, color: texto, margin: '0 0 16px',
        } as React.CSSProperties}>
          Tus piezas,<br />
          <span style={{ background: DEGRADADO, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>nuestra confección.</span>
        </h1>
        <p className="pl-aparecer" style={{
          ['--d' as string]: `${retrasoTexto + 0.25}s`,
          fontFamily: FONT, fontSize: 16, lineHeight: 1.7, color: suave, margin: '0 0 28px', maxWidth: 480,
        } as React.CSSProperties}>
          Envía tus remisiones en línea, nosotros confeccionamos tus piezas y te entregamos tus prendas a tiempo,
          con la calidad que tu empresa o tu marca necesita.
        </p>
        <div style={{
          ['--d' as string]: `${retrasoTexto + 0.5}s`, display: 'flex', gap: 12, flexWrap: 'wrap',
        } as React.CSSProperties} className="pl-aparecer pl-acciones">
          <button className="lp-btn-dorado" onClick={onIngresar} style={{
            background: DEGRADADO, color: '#121212', border: 'none', borderRadius: 12, cursor: 'pointer', fontFamily: FONT,
            fontWeight: 800, fontSize: 15, padding: '14px 26px', display: 'inline-flex', alignItems: 'center', gap: 8,
            boxShadow: '0 8px 20px rgba(201,162,39,0.30)',
          }}>
            Comenzar pedido <ArrowRight size={18} />
          </button>
          <button className="lp-btn-borde" onClick={onComoFunciona} style={{
            background: 'transparent', color: texto, border: `1.5px solid ${GOLD}99`, borderRadius: 12, cursor: 'pointer',
            fontFamily: FONT, fontWeight: 700, fontSize: 15, padding: '13px 24px',
          }}>
            Cómo funciona
          </button>
        </div>
        <div style={{
          ['--d' as string]: `${retrasoTexto + 0.7}s`, display: 'flex', gap: 20, flexWrap: 'wrap', marginTop: 26,
        } as React.CSSProperties} className="pl-aparecer pl-confianza">
          {['Entregas a tiempo', 'Calidad en cada costura'].map((t) => (
            <span key={t} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: FONT, fontSize: 13, fontWeight: 600, color: suave }}>
              <CheckCircle2 size={16} color={GOLD} /> {t}
            </span>
          ))}
        </div>
        </div>
        </div>
      </div>

      {/* Invitación a deslizar */}
      <button className="pl-aparecer" onClick={onComoFunciona} aria-label="Desliza para ver más" style={{
        ['--d' as string]: `${retrasoTexto + 1}s`,
        position: 'absolute', bottom: 20, left: '50%', marginLeft: -40, width: 80, zIndex: 3, background: 'none', border: 'none',
        cursor: 'pointer', fontFamily: FONT, fontSize: 11, fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase', color: suave,
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
      } as React.CSSProperties}>
        Desliza
        <ChevronDown className="pl-flecha" size={18} color={GOLD} />
      </button>
    </section>
  );
};
