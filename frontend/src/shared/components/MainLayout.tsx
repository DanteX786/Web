/// <reference types="vite/client" />

import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard, Tag, Package, ShoppingCart,
  Factory, Scissors, Wrench, Users, FileText,
  SlidersHorizontal, Key, Truck, ShoppingBag, ClipboardList,
  ChevronDown, ChevronUp, ChevronLeft, ChevronRight,
  Sun, Moon, Bell, LogOut, User, Send, UserCheck, ListChecks, CalendarCheck, UsersRound,
  CheckCheck, AlertTriangle
} from "lucide-react";

import logo_blanco from '../../../public/images/logo blanco.png';
import logo_negro from '../../../public/images/logo negro.png';
import { Footer } from './Footer';
import {
  notificacionService, obtenerLeidas, estaLeida, marcarLeida, marcarTodasLeidas, haceCuanto,
  type Notificacion
} from '../services/notificacionService';

/** Cada cuánto se buscan notificaciones nuevas (también al volver a la pestaña). */
const MS_NOTIFICACIONES = 30000;

interface MainLayoutProps {
  children: React.ReactNode;
  currentView: string;
  setCurrentView: (view: string) => void;
  dark: boolean;
  setDark: (dark: boolean) => void;
  onLogout?: () => void;
  userName?: string;
  userRole?: string;
  /** Id del usuario con sesión: separa las notificaciones leídas de cada usuario. */
  userId?: string;
  /** Decide qué opciones del menú se muestran según los permisos del usuario. */
  puedeVer?: (vista: string) => boolean;
}

export default function MainLayout({
  children,
  currentView,
  setCurrentView,
  dark,
  setDark,
  onLogout,
  userName = "Juan Valle",
  userRole = "Administrador",
  userId = "",
  puedeVer = () => true
}: MainLayoutProps) {
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);
  
  // Estado inicial de los menús (todos cerrados por defecto)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    configuracion: false,
    usuarios: false,
    ventas: false,
    compras: false,
    produccion: false
  });

  const [notifOpen, setNotifOpen] = useState<boolean>(false);
  const [profileOpen, setProfileOpen] = useState<boolean>(false);
  const [tooltipText, setTooltipText] = useState<string | null>(null);
  const [tooltipY, setTooltipY] = useState<number>(0);

  const notifRef = useRef<HTMLDivElement>(null);

  // ---------- NOTIFICACIONES (campanita) ----------
  const [notificaciones, setNotificaciones] = useState<Notificacion[]>([]);
  const [leidas, setLeidas] = useState(() => obtenerLeidas(userId));
  const [errorNotif, setErrorNotif] = useState(false);

  useEffect(() => { setLeidas(obtenerLeidas(userId)); }, [userId]);

  useEffect(() => {
    let activo = true;
    const cargar = () => {
      if (document.visibilityState !== 'visible') return;
      notificacionService.listar()
        .then((lista) => { if (activo) { setNotificaciones(lista); setErrorNotif(false); } })
        .catch(() => { if (activo) setErrorNotif(true); });
    };
    cargar();
    const intervalo = window.setInterval(cargar, MS_NOTIFICACIONES);
    window.addEventListener('focus', cargar);
    document.addEventListener('visibilitychange', cargar);
    return () => {
      activo = false;
      window.clearInterval(intervalo);
      window.removeEventListener('focus', cargar);
      document.removeEventListener('visibilitychange', cargar);
    };
  }, [userId]);

  const sinLeer = notificaciones.filter((n) => !estaLeida(n, leidas)).length;

  const abrirNotificacion = (n: Notificacion) => {
    setLeidas(marcarLeida(userId, leidas, n.id));
    if (puedeVer(n.vista)) setCurrentView(n.vista);
    setNotifOpen(false);
  };
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const GOLD = "#C9A227";
  const GOLD_LIGHT = "#E6B84A";
  const DANGER = "#DC3545";
  const SUCCESS = "#28A745";
  const INFO = "#4A90E2";
  const WARNING = "#F0AD4E";
  const COLOR_NIVEL: Record<string, string> = { info: INFO, success: SUCCESS, danger: DANGER, warning: WARNING, gold: GOLD };

  const sidebarBg = dark ? "#1A1A1A" : "#FFFFFF";
  const headerBg = dark ? "rgba(18,18,18,0.85)" : "rgba(255,255,255,0.85)";
  const borderCol = dark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.07)";
  const cardBg = dark ? "#1E1E1E" : "#FFFFFF";
  const fg = dark ? "#F8F9FA" : "#121212";
  const subtle = dark ? "#9A9A9A" : "#6B6B6B";
  const surfaceBg = dark ? "#252525" : "#F8F8F8";

  // LÓGICA DE ACORDEÓN: Cierra todos los demás al abrir uno nuevo
  const toggleGroup = (groupKey: string) => {
    setOpenGroups(prev => {
      const newState: Record<string, boolean> = {};
      Object.keys(prev).forEach(key => {
        newState[key] = false;
      });
      newState[groupKey] = !prev[groupKey];
      return newState;
    });
  };

  const renderNavBtn = (id: string, label: string, Icon: any) => {
    if (!puedeVer(id)) return null; // sin permiso: no aparece en el menú
    const isActive = currentView === id;
    return (
      <button
        key={id}
        onClick={() => {
          setCurrentView(id);
          setMobileOpen(false);
        }}
        onMouseEnter={(e) => {
          if (collapsed) {
            const rect = e.currentTarget.getBoundingClientRect();
            setTooltipText(label);
            setTooltipY(rect.top + rect.height / 2);
          }
        }}
        onMouseLeave={() => setTooltipText(null)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          // Siempre con propiedades separadas (no mezclar "padding" con "paddingLeft"): si se mezclan,
          // al cambiar de opción el navegador pisa el paddingLeft y las opciones "se corren".
          // El borde izquierdo mide siempre 3px (dorado o transparente), así nada se mueve al seleccionar.
          paddingTop: 10,
          paddingBottom: 10,
          paddingRight: 12,
          paddingLeft: 9,
          borderRadius: 10,
          background: isActive ? `linear-gradient(135deg, ${GOLD}20, ${GOLD}12)` : 'transparent',
          border: 'none',
          borderLeft: isActive ? `3px solid ${GOLD}` : '3px solid transparent',
          cursor: 'pointer',
          color: isActive ? fg : subtle,
          fontWeight: isActive ? 700 : 600,
          fontSize: 13,
          fontFamily: 'Montserrat, sans-serif',
          textAlign: 'left',
          transition: 'background 0.15s ease, color 0.15s ease',
          position: 'relative'
        }}
      >
        <Icon size={16} color={isActive ? GOLD : subtle} style={{ flexShrink: 0 }} />
        {!collapsed && (
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {label}
          </span>
        )}
      </button>
    );
  };

  /** `seccion` muestra un subtítulo pequeño antes de esas opciones (ej. "Parámetros" dentro de Producción). */
  const renderAccordionGroup = (groupKey: string, groupLabel: string, ParentIcon: any, todos: { id: string, label: string, icon: any, seccion?: string }[]) => {
    const items = todos.filter(i => puedeVer(i.id)); // solo las opciones permitidas
    if (items.length === 0) return null;              // grupo sin opciones: se oculta
    const isOpen = openGroups[groupKey];
    const isChildActive = items.some(i => i.id === currentView);

    return (
      <div key={groupKey} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <button
          onClick={() => toggleGroup(groupKey)}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '10px 12px', borderRadius: 10, background: isChildActive ? `${GOLD}0D` : 'transparent',
            border: 'none', cursor: 'pointer', color: isChildActive ? fg : subtle,
            fontWeight: 600, fontSize: 13, fontFamily: 'Montserrat, sans-serif'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ParentIcon size={16} color={isChildActive ? GOLD : subtle} style={{ flexShrink: 0 }} />
            {!collapsed && <span style={{ whiteSpace: 'nowrap' }}>{groupLabel}</span>}
          </div>
          {!collapsed && (
            isOpen ? <ChevronUp size={14} color={subtle} /> : <ChevronDown size={14} color={subtle} />
          )}
        </button>

        {isOpen && !collapsed && (
          <div style={{
            display: 'flex', flexDirection: 'column', gap: 4,
            marginLeft: 18, paddingLeft: 12, borderLeft: `2px solid ${GOLD}30`
          }}
        >
            {items.map((sub, i) => (
              <React.Fragment key={sub.id}>
                {sub.seccion && sub.seccion !== items[i - 1]?.seccion && (
                  <div style={{
                    fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em',
                    color: `${GOLD}B0`, padding: '8px 0 2px 12px', fontFamily: 'Montserrat, sans-serif'
                  }}>
                    {sub.seccion}
                  </div>
                )}
                {renderNavBtn(sub.id, sub.label, sub.icon)}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: dark ? '#121212' : '#F8F9FA', fontFamily: 'Montserrat, sans-serif', overflowX: 'hidden' }}>
      
      {/* ESTILOS DE BARRA DE NAVEGACIÓN PERSONALIZADA (Scrollbar) */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 5px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background-color: ${GOLD}80;
          border-radius: 10px;
        }
        .custom-scrollbar:hover::-webkit-scrollbar-thumb {
          background-color: ${GOLD};
        }
        /* Cada vista trae minHeight: 100vh, pero aquí ya está debajo del encabezado y encima
           del pie de página: eso sumaba más alto que la pantalla y salía un scroll vacío.
           Dentro del layout la vista solo ocupa lo que tenga (registros, paginación, etc.). */
        .eslabon-contenido > * {
          min-height: 0 !important;
        }
      `}</style>

      <aside className="custom-scrollbar" style={{
        width: collapsed ? 72 : 256,
        background: sidebarBg,
        borderRight: `1px solid ${borderCol}`,
        display: 'flex',
        flexDirection: 'column',
        position: 'fixed',
        top: 0,
        bottom: 0,
        left: 0,
        zIndex: 50,
        transition: 'width 0.25s ease',
        boxShadow: mobileOpen ? '5px 0 25px rgba(0,0,0,0.3)' : 'none'
      }}>
        
        <button
          onClick={() => setCollapsed(!collapsed)}
          style={{
            position: 'absolute', right: -12, top: 28, width: 24, height: 24,
            borderRadius: '50%', background: cardBg, border: `1px solid ${borderCol}`,
            boxShadow: '0 2px 6px rgba(0,0,0,0.1)', display: 'flex', alignItems: 'center',
            justifyContent: 'center', cursor: 'pointer', zIndex: 60, color: subtle
          }}
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
        
        <div style={{ padding: '16px 8px', borderBottom: `1px solid ${GOLD}20`, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 85 }}>
          {collapsed ? (
            <div style={{
              width: 40, height: 40, borderRadius: '50%', background: `${GOLD}15`,
              color: GOLD, fontWeight: 800, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              E
            </div>
          ) : (
            <div style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              {dark ? (
                <img src={logo_negro} alt="Stitcher Taller CDS" style={{ width: '100%', maxHeight: 65, objectFit: 'contain' }} />
              ) : (
                <img src={logo_blanco} alt="Stitcher Taller CDS" style={{ width: '100%', maxHeight: 65, objectFit: 'contain' }} />
              )}
            </div>
          )}
        </div>

        {/* CONTENEDOR DE MENÚS CON SCROLLBAR PERSONALIZADO */}
        <div className="custom-scrollbar" style={{ padding: '8px', display: 'flex', flexDirection: 'column', gap: 4, flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
          
        {!collapsed && <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: `${GOLD}80`, paddingLeft: 12, marginTop: 4, marginBottom: 4 }}>Principal</div>}
          
          {/* PROCESO DE MEDICIÓN Y DESEMPEÑO */}
          {renderNavBtn("dashboard", "Dashboard", LayoutDashboard)}

          {/* PROCESO DE VENTAS */}
          {renderAccordionGroup("ventas", "Ventas", ShoppingCart, [
            { id: "remisiones", label: "Remisiones", icon: FileText },
            { id: "remisionEntrega", label: "Remisiones de Entrega", icon: Truck }
          ])}

          {/* PROCESO DE COMPRAS */}
          {renderAccordionGroup("compras", "Compras e Inventario", Package, [
            { id: "compras", label: "Compras", icon: ShoppingBag },
            { id: "proveedores", label: "Proveedores", icon: Truck },
            { id: "insumos", label: "Insumos", icon: Package },
            { id: "tipoInsumos", label: "Categorías de Insumos", icon: Tag },
            { id: "insumosEnviados", label: "Insumos Enviados", icon: Send }
          ])}

          {/* PROCESO DE PRODUCCIÓN (incluye los Parámetros) */}
          {renderAccordionGroup("produccion", "Producción", Factory, [
            { id: "produccion", label: "Producciones en curso", icon: Factory },
            { id: "registroDiario", label: "Registro Diario", icon: ClipboardList },
            { id: "registroDiarioEmpleado", label: "Registro Empleado", icon: UserCheck },
            { id: "asistencia", label: "Asistencia", icon: CalendarCheck },
            { id: "tiposMaquinaria", label: "Máquinas", icon: Wrench, seccion: "Parámetros" },
            { id: "procesos", label: "Procesos", icon: ListChecks, seccion: "Parámetros" },
            { id: "catalogoPiezas", label: "Tipos de Pieza", icon: Scissors, seccion: "Parámetros" }
          ])}

          {/* PROCESO DE USUARIOS (módulo propio: listado maestro, empleados y clientes) */}
          {renderAccordionGroup("usuarios", "Usuarios", UsersRound, [
            { id: "usuarios", label: "Usuarios", icon: UsersRound },
            { id: "empleados", label: "Empleados", icon: Users },
            { id: "clientes", label: "Clientes", icon: User }
          ])}

          {/* PROCESO DE CONFIGURACIÓN (al final) */}
          {renderAccordionGroup("configuracion", "Configuración", SlidersHorizontal, [
            { id: "roles", label: "Roles y Permisos", icon: Key }
          ])}

          <div style={{ borderTop: `4px solid ${GOLD}90`, marginTop: 8, paddingTop: 8 }}></div>
        </div>

      </aside>

      <div style={{
        flex: 1,
        marginLeft: collapsed ? 72 : 256,
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100vh',
        transition: 'margin-left 0.25s ease'
      }}>
        
        <header style={{
          position: 'sticky', top: 0, zIndex: 40,
          background: headerBg, backdropFilter: 'blur(12px)',
          borderBottom: `1px solid ${borderCol}`, height: 56, padding: '0 24px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between'
        }}>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: fg, textTransform: 'capitalize' }}>
              {currentView === 'miPerfil' ? 'Mi Perfil' : currentView === 'licencias' ? 'Licencias de software' : currentView.replace(/([A-Z])/g, ' $1')}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={() => setDark(!dark)}
              style={{
                width: 36, height: 36, borderRadius: '50%', background: surfaceBg,
                border: `1px solid ${borderCol}`, display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', transition: 'all 0.15s ease'
              }}
            >
              {dark ? <Sun size={16} color={GOLD} /> : <Moon size={16} color={subtle} />}
            </button>

            <div style={{ position: 'relative' }} ref={notifRef}>
              <button
                onClick={() => setNotifOpen(!notifOpen)}
                style={{
                  width: 36, height: 36, borderRadius: '50%', background: surfaceBg,
                  border: `1px solid ${borderCol}`, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer', position: 'relative'
                }}
              >
                <Bell size={16} color={sinLeer > 0 ? GOLD : subtle} />
                {sinLeer > 0 && (
                  <span style={{
                    position: 'absolute', top: -2, right: -2, minWidth: 16, height: 16, padding: '0 4px',
                    borderRadius: 99, background: DANGER, color: '#FFFFFF', boxSizing: 'border-box',
                    fontSize: 9, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}>
                    {sinLeer > 9 ? '9+' : sinLeer}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div style={{
                  position: 'absolute', top: 48, right: 0, width: 360,
                  background: cardBg, border: `1px solid ${GOLD}30`, borderRadius: 14,
                  boxShadow: '0 8px 32px rgba(0,0,0,0.15)', zIndex: 100, overflow: 'hidden'
                }}>
                  <div style={{ padding: '14px 16px', borderBottom: `1px solid ${borderCol}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: fg }}>Notificaciones</span>
                      {sinLeer > 0 && (
                        <span style={{ fontSize: 11, fontWeight: 700, color: GOLD, background: `${GOLD}15`, padding: '2px 8px', borderRadius: 99 }}>
                          {sinLeer} {sinLeer === 1 ? 'nueva' : 'nuevas'}
                        </span>
                      )}
                    </div>
                    {sinLeer > 0 && (
                      <button
                        onClick={() => setLeidas(marcarTodasLeidas(userId, leidas, notificaciones))}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 4, background: 'transparent', border: 'none',
                          color: subtle, fontSize: 11, fontWeight: 600, cursor: 'pointer', padding: 4, borderRadius: 6,
                          fontFamily: 'Montserrat, sans-serif'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.color = GOLD}
                        onMouseLeave={(e) => e.currentTarget.style.color = subtle}
                      >
                        <CheckCheck size={14} /> Marcar como leídas
                      </button>
                    )}
                  </div>

                  <div className="custom-scrollbar" style={{ display: 'flex', flexDirection: 'column', maxHeight: 380, overflowY: 'auto' }}>
                    {notificaciones.length === 0 && (
                      <div style={{ padding: '28px 16px', textAlign: 'center', color: subtle, fontSize: 12 }}>
                        <Bell size={22} color={`${GOLD}80`} style={{ marginBottom: 6 }} />
                        <div>{errorNotif ? 'No se pudieron cargar las notificaciones.' : 'No tienes notificaciones.'}</div>
                      </div>
                    )}
                    {notificaciones.map((n, i) => {
                      const color = COLOR_NIVEL[n.nivel] ?? INFO;
                      const leida = estaLeida(n, leidas);
                      const Icono = n.tipo === 'stock' ? AlertTriangle : n.tipo === 'entrega' ? Truck : n.tipo === 'produccion' ? Factory : FileText;
                      return (
                        <button
                          key={n.id}
                          onClick={() => abrirNotificacion(n)}
                          style={{
                            padding: '12px 16px', border: 'none', textAlign: 'left', width: '100%', cursor: 'pointer',
                            borderBottom: i < notificaciones.length - 1 ? `1px solid ${borderCol}` : 'none',
                            display: 'flex', gap: 12, alignItems: 'flex-start', fontFamily: 'Montserrat, sans-serif',
                            background: leida ? 'transparent' : `${GOLD}0A`, transition: 'background 0.15s ease'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = `${GOLD}15`}
                          onMouseLeave={(e) => e.currentTarget.style.background = leida ? 'transparent' : `${GOLD}0A`}
                        >
                          <div style={{ width: 32, height: 32, borderRadius: '50%', background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <Icono size={15} color={color} />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: leida ? 600 : 700, color: fg }}>{n.titulo}</div>
                            <div style={{ fontSize: 11, color: subtle, marginTop: 2, lineHeight: 1.4 }}>{n.detalle}</div>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
                            <span style={{ fontSize: 10, color: subtle, whiteSpace: 'nowrap' }}>{haceCuanto(n.fecha)}</span>
                            {!leida && <span style={{ width: 8, height: 8, borderRadius: '50%', background: GOLD }} />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div style={{ position: 'relative' }} ref={profileRef}>
              <div
                onClick={() => setProfileOpen(!profileOpen)}
                style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: '4px 8px', borderRadius: 8 }}
              >
                <div style={{
                  width: 36, height: 36, borderRadius: '50%', background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`,
                  color: '#FFFFFF', fontSize: 14, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  {userName.charAt(0)}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: fg }}>{userName}</span>
                  <span style={{ fontSize: 10, textTransform: 'uppercase', color: GOLD, fontWeight: 700 }}>{userRole}</span>
                </div>
                <ChevronDown size={14} color={subtle} />
              </div>

              {profileOpen && (
                <div style={{
                  position: 'absolute', top: 48, right: 0, width: 240,
                  background: cardBg, border: `1px solid ${GOLD}30`, borderRadius: 14,
                  boxShadow: '0 8px 32px rgba(0,0,0,0.15)', zIndex: 100, overflow: 'hidden'
                }}>
                  <div style={{ padding: 16, borderBottom: `1px solid ${borderCol}`, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{
                        width: 44, height: 44, borderRadius: '50%', background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`,
                        color: '#FFFFFF', fontSize: 16, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}>
                        {userName.charAt(0)}
                      </div>
                      <div>
                        <div style={{ fontSize: 15, fontWeight: 700, color: fg }}>{userName}</div>
                        <div style={{ fontSize: 11, textTransform: 'uppercase', color: GOLD, fontWeight: 600 }}>{userRole}</div>
                      </div>
                    </div>
                  </div>

                  {puedeVer('miPerfil') && <div style={{ padding: 8 }}>
                    <button
                      onClick={() => {
                        setCurrentView('miPerfil');
                        setProfileOpen(false);
                      }}
                      style={{
                        width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                        padding: '8px 12px', background: 'transparent', border: 'none', borderRadius: 8,
                        color: fg, fontSize: 13, fontWeight: 600, cursor: 'pointer', textAlign: 'left',
                        transition: 'background 0.2s'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = `${GOLD}15`}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <User size={15} color={GOLD} /> Mi Perfil
                    </button>
                  </div>}

                  <div style={{ borderTop: `1px solid ${borderCol}`, padding: 8 }}>
                    <button
                      onClick={onLogout}
                      style={{
                        width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                        padding: '8px 12px', background: 'transparent', border: 'none', borderRadius: 8,
                        color: DANGER, fontSize: 13, fontWeight: 600, cursor: 'pointer', textAlign: 'left',
                        transition: 'background 0.2s'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = `${DANGER}15`}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <LogOut size={15} color={DANGER} /> Cerrar Sesión
                    </button>
                  </div>
                </div>
              )}
            </div>

          </div>
        </header>

        <main className="eslabon-contenido" style={{ flex: 1, padding: 24 }}>
          {children}
        </main>

        {/* Pie de página del aplicativo */}
        <Footer variant="app" dark={dark} onNavegar={(destino) => { if (destino === 'licencias') setCurrentView('licencias'); }} />

      </div>

      {tooltipText && collapsed && (
        <div style={{
          position: 'fixed', left: 82, top: tooltipY, transform: 'translateY(-50%)',
          background: cardBg, border: `1px solid ${GOLD}30`, borderRadius: 8,
          padding: '4px 10px', fontSize: 11, fontWeight: 600, color: fg,
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)', zIndex: 1000, whiteSpace: 'nowrap'
        }}>
          {tooltipText}
        </div>
      )}

    </div>
  );
}
