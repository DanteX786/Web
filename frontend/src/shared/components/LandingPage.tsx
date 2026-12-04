import React, { useEffect, useRef, useState } from 'react';
import {
  Target, Eye, Award, Clock3, Users, MapPin,
  Sun, Moon, ArrowRight, Menu, X, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { Footer } from './Footer';
import { PortadaLogo } from './PortadaLogo';
import { ProcesoCamisa } from './ProcesoCamisa';

import logo_blanco from '../../../public/images/logo blanco.png';
import logo_negro from '../../../public/images/logo negro.png';

// ==========================================
// MISMA PALETA DEL APLICATIVO (dorado Eslabón + Montserrat)
// ==========================================
const GOLD = '#C9A227';
const GOLD_LIGHT = '#E6B84A';
const FONT = 'Montserrat, sans-serif';
const DEGRADADO = `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`;

interface LandingPageProps {
  onNavigateToLogin?: () => void;
  onNavigateToLicencias?: () => void;
}

const uniformGallery = [
  {
    title: 'Uniformes Industriales y Operativos',
    desc: 'Confección de alta durabilidad con costuras reforzadas y telas de alta resistencia para trabajo pesado.',
    tag: 'Industrial',
    image: '/images/dotacion_industrial_1.webp',
    productos: [
      { nombre: 'Camisas de trabajo reflectivas', image: '/images/dotacion_industrial_1.webp' },
      { nombre: 'Camisas de dotación en jean', image: '/images/dotacion_industrial_2.jpg' },
      { nombre: 'Conjuntos de trabajo', image: '/images/dotacion_industrial_3.jpg' },
      { nombre: 'Uniformes de alta visibilidad', image: '/images/dotacion_industrial_4.jpg' },
    ],
  },
  {
    title: 'Dotación Empresarial y Ejecutiva',
    desc: 'Diseños modernos y elegantes ajustados a la línea corporativa e identidad visual de su organización.',
    tag: 'Corporativo',
    image: '/images/dotacion_empresarial_1.jpg',
    productos: [
      { nombre: 'Camisas corporativas', image: '/images/dotacion_empresarial_1.jpg' },
      { nombre: 'Uniformes institucionales', image: '/images/dotacion_empresarial_2.jpg' },
      { nombre: 'Camisas formales', image: '/images/dotacion_empresarial_3.jpg' },
      { nombre: 'Camisas ejecutivas', image: '/images/dotacion_empresarial_4.jpg' },
    ],
  },
  {
    title: 'Uniformes Médicos y Sanitarios',
    desc: 'Prendas antifluido con acabado ergonómico para garantizar el máximo confort y protección biomédica.',
    tag: 'Salud',
    image: '/images/salud_1.jpeg',
    productos: [
      { nombre: 'Uniformes antifluido', image: '/images/salud_1.jpeg' },
      { nombre: 'Uniformes de enfermería', image: '/images/salud_2.jpeg' },
      { nombre: 'Ropa quirúrgica', image: '/images/salud_3.jpeg' },
      { nombre: 'Conjuntos para clínicas', image: '/images/salud_4.jpg' },
    ],
  },
  {
    title: 'Fast Fashion y Línea Casual',
    desc: 'Producción ágil de colecciones de moda en tendencia para marcas y tiendas, con tiempos cortos y lotes flexibles.',
    tag: 'Fast Fashion',
    image: '/images/fast_fashion_1.jpg',
    productos: [
      { nombre: 'Busos y sacos', image: '/images/fast_fashion_1.jpg' },
      { nombre: 'Pantalones', image: '/images/fast_fashion_2.jpg' },
      { nombre: 'Pantalonetas estampadas', image: '/images/fast_fashion_3.jpg' },
      { nombre: 'Enterizos y overoles de moda', image: '/images/fast_fashion_4.jpeg' },
    ],
  },
];

/** Misma foto en alta resolución para la portada a todo lo ancho. */

const pilares = [
  { Icono: Target, titulo: 'Misión', texto: 'Confeccionar uniformes, dotaciones y prendas de moda de alta calidad, cumpliendo los tiempos pactados y siguiendo con precisión las especificaciones de cada cliente.' },
  { Icono: Eye, titulo: 'Visión', texto: 'Ser en 2030 un taller de confección reconocido en Antioquia por su cumplimiento, su calidad y el uso de tecnología en la gestión de sus procesos.' },
  { Icono: Award, titulo: 'Valores', texto: 'Calidad en cada costura, puntualidad, compromiso con el cliente, trabajo en equipo y responsabilidad.' },
];

const cifras = [
  { Icono: Clock3, valor: '+2 años', texto: 'de experiencia' },
  { Icono: Users, valor: 'Empresas', texto: 'y marcas aliadas' },
  { Icono: MapPin, valor: 'Medellín', texto: 'Antioquia' },
];

const enlacesMenu = [
  { id: 'catalogo', texto: 'Servicios' },
  { id: 'proceso', texto: 'Cómo trabajamos' },
  { id: 'nosotros', texto: 'Sobre nosotros' },
];

/** Aparece suavemente (sube y se aclara) cuando entra en pantalla. Respeta "reducir movimiento". */
const Aparecer: React.FC<{ children: React.ReactNode; retraso?: number; style?: React.CSSProperties }> = ({ children, retraso = 0, style }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } }, { threshold: 0.12 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return (
    <div ref={ref} style={{
      ...style,
      opacity: visible ? 1 : 0,
      transform: visible ? 'none' : 'translateY(24px)',
      transition: `opacity 0.6s ease ${retraso}ms, transform 0.6s ease ${retraso}ms`,
    }}>
      {children}
    </div>
  );
};

/** Tarjeta de una línea de confección: carrusel interno de productos y zoom al pasar el cursor. */
const TarjetaLinea: React.FC<{
  item: (typeof uniformGallery)[number];
  paso: number;                       // contador compartido: todas las tarjetas cambian a la vez
  onPaso: (n: number) => void;
  c: Record<string, string>;
  indice: number;
}> = ({ item, paso, onPaso, c, indice }) => {
  const [encima, setEncima] = useState(false);
  const total = item.productos.length;
  const actual = paso % total;
  const ir = (i: number) => onPaso(paso + (i - actual));

  const flecha = (lado: 'izq' | 'der') => (
    <button
      onClick={(e) => { e.stopPropagation(); ir(actual + (lado === 'izq' ? -1 : 1)); }}
      aria-label={lado === 'izq' ? 'Producto anterior' : 'Producto siguiente'}
      style={{
        position: 'absolute', top: '50%', [lado === 'izq' ? 'left' : 'right']: 10, transform: 'translateY(-50%)',
        width: 32, height: 32, borderRadius: '50%', border: 'none', cursor: 'pointer', zIndex: 2,
        background: 'rgba(255,255,255,0.92)', color: '#121212', boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        opacity: encima ? 1 : 0, transition: 'opacity 0.25s ease',
      }}
    >
      {lado === 'izq' ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
    </button>
  );

  return (
    <article
      className="lp-linea"
      onMouseEnter={() => setEncima(true)}
      onMouseLeave={() => setEncima(false)}
      style={{ height: '100%', borderRadius: 24, border: `1px solid ${c.borde}`, background: c.cardDegradado, position: 'relative',
        padding: 10, display: 'flex', flexDirection: 'column', boxShadow: c.sombra }}
    >
      {/* Foto enmarcada dentro de la tarjeta */}
      <div style={{ position: 'relative', height: 330, overflow: 'hidden', borderRadius: 18, background: '#FFFFFF',
        boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.05)' }}>
        {/* Pista de fotos */}
        <div style={{ display: 'flex', height: '100%', width: `${total * 100}%`, transform: `translateX(-${(actual * 100) / total}%)`,
          transition: 'transform 0.7s cubic-bezier(0.65, 0, 0.35, 1)' }}>
          {item.productos.map((pr) => (
            <div key={pr.nombre} style={{ width: `${100 / total}%`, height: '100%', overflow: 'hidden', background: '#FFFFFF' }}>
              <img className="lp-linea-img" src={pr.image} alt={pr.nombre} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'center', display: 'block' }} />
            </div>
          ))}
        </div>
        {/* Categoría */}
        <span style={{ position: 'absolute', left: 12, top: 12, background: DEGRADADO, color: '#121212', fontSize: 10.5, fontWeight: 800,
          padding: '6px 11px', borderRadius: 999, letterSpacing: '0.08em', textTransform: 'uppercase', boxShadow: '0 4px 12px rgba(201,162,39,0.35)' }}>{item.tag}</span>
        {/* Número de la línea */}
        <span aria-hidden style={{ position: 'absolute', right: 14, top: 8, fontSize: 30, fontWeight: 800, letterSpacing: '-0.04em',
          color: 'rgba(18,18,18,0.10)', lineHeight: 1 }}>{String(indice + 1).padStart(2, '0')}</span>
        {flecha('izq')}
        {flecha('der')}
        {/* Nombre del producto en una píldora de vidrio */}
        <div style={{ position: 'absolute', left: 12, right: 12, bottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
          padding: '7px 8px 7px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.82)', backdropFilter: 'blur(8px)',
          border: '1px solid rgba(0,0,0,0.06)', boxShadow: '0 6px 18px rgba(0,0,0,0.08)' }}>
          <span key={actual} style={{ color: '#121212', fontSize: 12.5, fontWeight: 700, animation: 'lp-entrar 0.4s ease', lineHeight: 1.25 }}>
            {item.productos[actual].nombre}
          </span>
          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
            {item.productos.map((pr, i) => (
              <button key={pr.nombre} onClick={() => ir(i)} aria-label={`Ver ${pr.nombre}`} style={{
                width: i === actual ? 16 : 6, height: 6, borderRadius: 6, border: 'none', padding: 0, cursor: 'pointer',
                background: i === actual ? DEGRADADO : 'rgba(18,18,18,0.22)', transition: 'width 0.3s ease',
              }} />
            ))}
          </div>
        </div>
      </div>

      {/* Texto */}
      <div style={{ padding: '18px 12px 8px', display: 'flex', flexDirection: 'column', flex: 1 }}>
        <div style={{ width: 28, height: 3, borderRadius: 3, background: DEGRADADO, marginBottom: 12 }} />
        <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 800, color: c.fg, letterSpacing: '-0.01em', lineHeight: 1.3 }}>{item.title}</h3>
        <p style={{ margin: '0 0 16px', fontSize: 13.5, lineHeight: 1.7, color: c.subtle }}>{item.desc}</p>
        {/* Pie: prenda actual y barra que avanza hasta el siguiente cambio */}
        <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: `1px dashed ${c.bordeFuerte}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, fontWeight: 700, color: c.subtle,
            textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
            <span>{total} prendas</span>
            <span style={{ color: GOLD }}>{String(actual + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}</span>
          </div>
          <div style={{ height: 3, borderRadius: 3, background: c.suave, overflow: 'hidden' }}>
            <div key={paso} style={{ height: '100%', background: DEGRADADO, borderRadius: 3, animation: 'lp-barra-tiempo 4s linear forwards' }} />
          </div>
        </div>
      </div>
    </article>
  );
};

/** Las tarjetas de "Lo que confeccionamos" comparten un mismo contador para cambiar sincronizadas. */
const GaleriaLineas: React.FC<{ c: Record<string, string> }> = ({ c }) => {
  const CICLO = 12; // múltiplo común de 3 y 4 productos, para que el contador nunca sea negativo
  const [paso, setPaso] = useState(0);
  const cambiar = (n: number) => setPaso(((n % CICLO) + CICLO) % CICLO);

  useEffect(() => {
    const t = window.setTimeout(() => setPaso((p) => (p + 1) % CICLO), 4000);
    return () => window.clearTimeout(t);
  }, [paso]);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 22 }}>
      {uniformGallery.map((item, i) => (
        <Aparecer key={item.title} retraso={i * 120}>
          <TarjetaLinea item={item} paso={paso} onPaso={cambiar} c={c} indice={i} />
        </Aparecer>
      ))}
    </div>
  );
};

export default function LandingPage({ onNavigateToLogin, onNavigateToLicencias }: LandingPageProps) {
  const [dark, setDark] = useState<boolean>(() => {
    try { return localStorage.getItem('landing-oscuro') === '1'; } catch { return false; }
  });
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [conScroll, setConScroll] = useState(false);

  useEffect(() => {
    try { localStorage.setItem('landing-oscuro', dark ? '1' : '0'); } catch { /* sin almacenamiento */ }
  }, [dark]);

  useEffect(() => {
    const alMover = () => setConScroll(window.scrollY > 8);
    alMover();
    window.addEventListener('scroll', alMover, { passive: true });
    return () => window.removeEventListener('scroll', alMover);
  }, []);

  const c = {
    bg: dark ? '#121212' : '#F8F9FA',
    card: dark ? '#1E1E1E' : '#FFFFFF',
    alt: dark ? '#181818' : '#FFFFFF',
    fg: dark ? '#F8F9FA' : '#121212',
    subtle: dark ? '#9A9A9A' : '#6B6B6B',
    borde: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
    suave: dark ? 'rgba(201,162,39,0.14)' : 'rgba(201,162,39,0.12)',
    bordeFuerte: dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)',
    cardDegradado: dark ? 'linear-gradient(180deg, #232320 0%, #1A1A18 100%)' : 'linear-gradient(180deg, #FFFFFF 0%, #FBF8F1 100%)',
    sombra: dark ? '0 14px 34px rgba(0,0,0,0.45)' : '0 14px 34px rgba(60,45,10,0.08)',
  };

  const irALogin = () => onNavigateToLogin?.();
  const navegar = (destino: string) => {
    setMenuAbierto(false);
    if (destino === 'login') { irALogin(); return; }
    if (destino === 'licencias') { onNavigateToLicencias?.(); return; }
    if (destino === 'inicio') { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    document.getElementById(destino)?.scrollIntoView({ behavior: 'smooth' });
  };

  const titulo = (etiqueta: string, texto: string, descripcion?: string) => (
    <Aparecer style={{ textAlign: 'center', marginBottom: 44 }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, color: GOLD, textTransform: 'uppercase', letterSpacing: '0.12em' }}>
        <span style={{ width: 18, height: 2, background: DEGRADADO, borderRadius: 2 }} /> {etiqueta} <span style={{ width: 18, height: 2, background: DEGRADADO, borderRadius: 2 }} />
      </span>
      <h2 className="lp-h2" style={{ fontSize: 34, fontWeight: 800, color: c.fg, margin: '10px 0 0', letterSpacing: '-0.02em' }}>{texto}</h2>
      {descripcion && <p style={{ fontSize: 15, color: c.subtle, margin: '12px auto 0', maxWidth: 620, lineHeight: 1.7 }}>{descripcion}</p>}
    </Aparecer>
  );

  const botonPrincipal = (texto: string, onClick: () => void, grande = false) => (
    <button className="lp-btn-dorado" onClick={onClick} style={{
      background: DEGRADADO, color: '#121212', border: 'none', borderRadius: 12, cursor: 'pointer', fontFamily: FONT,
      fontWeight: 800, fontSize: grande ? 15 : 14, padding: grande ? '14px 26px' : '10px 18px',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: '0 8px 20px rgba(201,162,39,0.30)',
    }}>
      {texto} <ArrowRight size={grande ? 18 : 16} />
    </button>
  );

  return (
    <div style={{ backgroundColor: c.bg, color: c.fg, minHeight: '100vh', fontFamily: FONT, overflowX: 'clip', transition: 'background-color 0.3s ease, color 0.3s ease' }}>
      <style>{`
        html, body { margin: 0; padding: 0; background: ${c.bg}; }
        *, *::before, *::after { box-sizing: border-box; }
        html { scroll-behavior: smooth; }
        .lp-enlace { position: relative; }
        .lp-enlace::after { content: ''; position: absolute; left: 12px; right: 12px; bottom: 4px; height: 2px; border-radius: 2px;
          background: ${DEGRADADO}; transform: scaleX(0); transform-origin: center; transition: transform 0.25s ease; }
        .lp-enlace:hover { color: ${c.fg} !important; }
        .lp-enlace:hover::after { transform: scaleX(1); }
        .lp-btn-dorado { transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease; }
        .lp-btn-dorado:hover { transform: translateY(-2px); box-shadow: 0 12px 28px rgba(201,162,39,0.40) !important; filter: brightness(1.03); }
        .lp-btn-borde { transition: background-color 0.2s ease, transform 0.2s ease; }
        .lp-btn-borde:hover { background-color: ${c.suave} !important; transform: translateY(-2px); }
        .lp-card { transition: transform 0.3s ease, box-shadow 0.3s ease, border-color 0.3s ease; }
        .lp-card:hover { transform: translateY(-6px); border-color: ${GOLD}66 !important;
          box-shadow: ${dark ? '0 18px 40px rgba(0,0,0,0.5)' : '0 18px 40px rgba(0,0,0,0.10)'} !important; }
        .lp-card img { transition: transform 0.6s ease; }
        .lp-card:hover img { transform: scale(1.07); }
        .lp-linea { transition: transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.35s ease, border-color 0.35s ease; will-change: transform; }
        .lp-linea:hover { transform: translateY(-8px); z-index: 5; border-color: ${GOLD}99 !important;
          box-shadow: ${dark ? '0 28px 56px rgba(0,0,0,0.6), 0 0 0 4px rgba(201,162,39,0.10)' : '0 28px 56px rgba(60,45,10,0.16), 0 0 0 4px rgba(201,162,39,0.10)'} !important; }
        .lp-linea-img { transition: transform 0.8s ease; }
        .lp-linea:hover .lp-linea-img { transform: scale(1.05); }
        @media (hover: none) { .lp-linea:hover { transform: none; } }
        .lp-paso:hover .lp-num { background: ${DEGRADADO} !important; color: #121212 !important; }
        @keyframes lp-flotar { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
        @keyframes lp-barra-tiempo { from { width: 0; } to { width: 100%; } }
        @keyframes lp-entrar { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        .lp-flecha { transition: background-color 0.2s ease; }
        .lp-flecha:hover { background-color: rgba(201,162,39,0.85) !important; color: #121212 !important; }
        .lp-btn-claro { transition: background-color 0.2s ease, transform 0.2s ease; }
        .lp-btn-claro:hover { background-color: rgba(255,255,255,0.22) !important; transform: translateY(-2px); }
        @media (prefers-reduced-motion: reduce) { .lp-flota { animation: none !important; } }
        @media (max-width: 900px) {
          .lp-hero { grid-template-columns: 1fr !important; text-align: center; padding: 64px 20px 90px !important; }
          .lp-info-slide { display: none !important; }
          .lp-flecha { top: auto !important; bottom: 22px; transform: none !important; width: 38px !important; height: 38px !important; }
          .lp-hero-acciones, .lp-hero-confianza { justify-content: center; }
          .lp-nosotros { grid-template-columns: 1fr !important; }
          .lp-menu-escritorio { display: none !important; }
          .lp-menu-boton { display: inline-flex !important; }
          .lp-pasos-linea { display: none; }
        }
        @media (max-width: 600px) {
          .lp-h1 { font-size: 32px !important; }
          .lp-h2 { font-size: 26px !important; }
          .lp-login-nav { display: none !important; }
          .lp-cifras { grid-template-columns: 1fr !important; }
        }
      `}</style>

      {/* ================= 1. BARRA DE NAVEGACIÓN ================= */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 50,
        backgroundColor: dark ? 'rgba(18,18,18,0.82)' : 'rgba(255,255,255,0.85)',
        backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
        borderBottom: `1px solid ${conScroll ? c.borde : 'transparent'}`,
        boxShadow: conScroll ? (dark ? '0 6px 20px rgba(0,0,0,0.35)' : '0 6px 20px rgba(0,0,0,0.05)') : 'none',
        transition: 'box-shadow 0.3s ease, border-color 0.3s ease, background-color 0.3s ease',
      }}>
        <div style={{ height: 3, background: DEGRADADO }} />
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: '10px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <button onClick={() => navegar('inicio')} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
            <img src={dark ? logo_negro : logo_blanco} alt="Eslabón" style={{ height: 50, width: 'auto', objectFit: 'contain' }} />
          </button>

          <nav className="lp-menu-escritorio" style={{ display: 'flex', gap: 4 }}>
            {enlacesMenu.map((e) => (
              <button key={e.id} className="lp-enlace" onClick={() => navegar(e.id)} style={{
                background: 'none', border: 'none', cursor: 'pointer', padding: '10px 12px', fontFamily: FONT,
                fontSize: 14, fontWeight: 600, color: c.subtle, transition: 'color 0.2s ease',
              }}>
                {e.texto}
              </button>
            ))}
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button onClick={() => setDark(!dark)} title={dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} style={{
              width: 40, height: 40, borderRadius: '50%', border: `1px solid ${c.borde}`, background: c.card, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            }}>
              {dark ? <Sun size={18} color={GOLD} /> : <Moon size={18} color={c.fg} />}
            </button>
            <span className="lp-login-nav">{botonPrincipal('Iniciar Sesión', irALogin)}</span>
            <button className="lp-menu-boton" onClick={() => setMenuAbierto(!menuAbierto)} title="Menú" style={{
              display: 'none', width: 40, height: 40, borderRadius: 10, border: `1px solid ${c.borde}`, background: c.card,
              cursor: 'pointer', alignItems: 'center', justifyContent: 'center',
            }}>
              {menuAbierto ? <X size={18} color={c.fg} /> : <Menu size={18} color={c.fg} />}
            </button>
          </div>
        </div>

        {/* Menú en celular */}
        {menuAbierto && (
          <div style={{ borderTop: `1px solid ${c.borde}`, padding: '10px 20px 16px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {enlacesMenu.map((e) => (
              <button key={e.id} onClick={() => navegar(e.id)} style={{ textAlign: 'left', background: 'none', border: 'none', padding: '12px 4px', fontSize: 15, fontWeight: 600, color: c.fg, cursor: 'pointer', fontFamily: FONT }}>
                {e.texto}
              </button>
            ))}
            <div style={{ marginTop: 6 }}>{botonPrincipal('Iniciar Sesión', irALogin)}</div>
          </div>
        )}
      </header>

      {/* ================= 2. PORTADA: EL LOGO SE COSE AL ENTRAR ================= */}
      <PortadaLogo dark={dark} onIngresar={irALogin} onComoFunciona={() => navegar('proceso')} />

      {/* ================= 3. GALERÍA ================= */}
      <section id="catalogo" style={{ scrollMarginTop: 80, padding: '80px 20px', background: c.alt, borderTop: `1px solid ${c.borde}`, borderBottom: `1px solid ${c.borde}` }}>
        <div style={{ maxWidth: 1200, margin: '0 auto' }}>
          {titulo('Nuestra Experiencia', 'Lo que confeccionamos')}
          <GaleriaLineas c={c} />
        </div>
      </section>

      {/* ================= 4. CÓMO TRABAJAMOS ================= */}
      <ProcesoCamisa dark={dark} c={c} />

      {/* ================= 5. SOBRE NOSOTROS ================= */}
      <section id="nosotros" style={{ scrollMarginTop: 80, padding: '80px 20px', background: c.alt, borderTop: `1px solid ${c.borde}` }}>
        <div className="lp-nosotros" style={{ maxWidth: 1200, margin: '0 auto', display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', gap: 48, alignItems: 'center' }}>
          <Aparecer>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, color: GOLD, textTransform: 'uppercase', letterSpacing: '0.12em' }}>
              <span style={{ width: 18, height: 2, background: DEGRADADO, borderRadius: 2 }} /> Sobre nosotros
            </span>
            <h2 className="lp-h2" style={{ fontSize: 34, fontWeight: 800, color: c.fg, margin: '10px 0 18px', letterSpacing: '-0.02em' }}>Taller y Confecciones CDS</h2>
            <p style={{ color: c.subtle, lineHeight: 1.8, margin: '0 0 14px', fontSize: 15 }}>
              Somos una microempresa de Medellín dedicada a la confección de uniformes empresariales, dotaciones
              y prendas de fast fashion. Trabajamos con empresas de sectores como el automotriz y la seguridad privada,
              y con marcas de ropa que necesitan producir sus colecciones en tiempos cortos, siempre a partir de
              sus telas cortadas y fichas técnicas.
            </p>
            <p style={{ color: c.subtle, lineHeight: 1.8, margin: '0 0 26px', fontSize: 15 }}>
              Nuestro diferencial es el <b style={{ color: c.fg }}>cumplimiento estricto de los tiempos de entrega</b> y
              los altos estándares de calidad en cada acabado. Con <b style={{ color: c.fg }}>Eslabón</b>, nuestros clientes
              envían sus remisiones en línea de forma rápida y organizada.
            </p>
            <div className="lp-cifras" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
              {cifras.map((cf) => (
                <div key={cf.texto} className="lp-card" style={{ position: 'relative', overflow: 'hidden', padding: '20px 14px 16px', borderRadius: 18,
                  border: `1px solid ${c.borde}`, background: c.cardDegradado, boxShadow: c.sombra, textAlign: 'center' }}>
                  <div aria-hidden style={{ position: 'absolute', top: 0, left: '22%', right: '22%', height: 3, borderRadius: '0 0 3px 3px', background: DEGRADADO }} />
                  <div style={{ width: 44, height: 44, margin: '0 auto 10px', borderRadius: '50%', background: DEGRADADO, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    boxShadow: '0 6px 16px rgba(201,162,39,0.35)' }}>
                    <cf.Icono size={20} color="#121212" />
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 18, color: c.fg }}>{cf.valor}</div>
                  <div style={{ fontSize: 12, color: c.subtle }}>{cf.texto}</div>
                </div>
              ))}
            </div>
          </Aparecer>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {pilares.map((p, i) => (
              <Aparecer key={p.titulo} retraso={i * 120}>
                <div className="lp-card" style={{ position: 'relative', overflow: 'hidden', display: 'flex', gap: 16, padding: 22, borderRadius: 20,
                  border: `1px solid ${c.borde}`, background: c.cardDegradado, boxShadow: c.sombra }}>
                  <div aria-hidden style={{ position: 'absolute', left: 0, top: 18, bottom: 18, width: 4, borderRadius: '0 4px 4px 0', background: DEGRADADO }} />
                  {/* Ícono grande de fondo, como marca de agua */}
                  <p.Icono aria-hidden size={110} color={GOLD} strokeWidth={1} style={{ position: 'absolute', right: -18, bottom: -22, opacity: dark ? 0.07 : 0.08, pointerEvents: 'none' }} />
                  <div style={{ width: 48, height: 48, flexShrink: 0, borderRadius: 14, background: DEGRADADO, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    boxShadow: '0 6px 16px rgba(201,162,39,0.35)' }}>
                    <p.Icono size={22} color="#121212" />
                  </div>
                  <div style={{ position: 'relative' }}>
                    <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 800, color: c.fg }}>{p.titulo}</h3>
                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7, color: c.subtle }}>{p.texto}</p>
                  </div>
                </div>
              </Aparecer>
            ))}
          </div>
        </div>
      </section>

      {/* ================= 6. LLAMADO A LA ACCIÓN ================= */}
      <section style={{ padding: '0 20px 80px', background: c.alt }}>
        <Aparecer style={{ maxWidth: 1200, margin: '0 auto' }}>
          <div style={{ position: 'relative', overflow: 'hidden', borderRadius: 24, padding: '44px 32px', textAlign: 'center',
            background: dark ? '#1E1E1E' : 'linear-gradient(135deg, #FFF8E4, #FCEFC9)', border: `1px solid ${dark ? c.borde : `${GOLD}40`}` }}>
            <div aria-hidden style={{ position: 'absolute', inset: 0, background: `radial-gradient(500px 220px at 50% 0%, ${GOLD}${dark ? '40' : '30'}, transparent 70%)` }} />
            <div style={{ position: 'relative' }}>
              <h2 className="lp-h2" style={{ margin: '0 0 10px', fontSize: 30, fontWeight: 800, color: c.fg, letterSpacing: '-0.02em' }}>
                ¿Listo para tu próxima producción?
              </h2>
              <p style={{ margin: '0 auto 24px', maxWidth: 560, color: dark ? '#BDBDBD' : '#5A5A5A', fontSize: 15, lineHeight: 1.7 }}>
                Uniformes, dotaciones o tu nueva colección: crea tu cuenta, envía tu remisión en línea y nosotros nos encargamos de la confección.
              </p>
              {botonPrincipal('Comenzar Pedido', irALogin, true)}
            </div>
          </div>
        </Aparecer>
      </section>

      {/* ================= 7. PIE DE PÁGINA ================= */}
      <Footer variant="landing" dark={dark} onNavegar={navegar} />
    </div>
  );
}
