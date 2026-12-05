import React, { useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import MainLayout from './shared/components/MainLayout';
import { AuthView } from './features/auth/components/AuthView';
import { ActivarCuentaView } from './features/auth/components/ActivarCuentaView';
import LandingPage from './shared/components/LandingPage';
import LicenciasView from './shared/components/LicenciasView';
import { EVENTO_SESION_CERRADA } from './shared/utils/api';
import { EVENTO_USUARIO_ACTUALIZADO, cerrarSesionLocal, obtenerUsuario, vigilarSesion, vistaInicial, type Usuario } from './features/auth/services/authService';
import { puedeVer } from './features/auth/utils/permisos';

// MÓDULO PRODUCCIÓN
import { ProduccionView } from './features/produccion/views/ProduccionView';
import { RegistroDiarioEmpleadoView } from './features/produccion/views/RegistroDiarioEmpleadoView';

// MÓDULO INVENTARIO
import { TipoInsumoView } from './features/compras/views/Tipo_Insumo_view';
import { InsumosView } from './features/compras/views/Insumo_view';
import { ComprasView } from './features/compras/views/Compras_View';
import { InsumosEnviadosView } from './features/compras/views/InsumosEnviadosView';

// MÓDULO COMERCIAL
import OrdenesPedido from './features/ventas/views/producciones';
import { ClientesView } from './features/usuarios/views/ClientesView';
import { RegistroDiarioView } from './features/produccion/views/RegistroDiarioView';
import { AsistenciaView } from './features/produccion/views/AsistenciaView';
import { RemisionesView } from './features/ventas/views/RemisionesView';
import { RemisionEntregaView } from './features/ventas/views/RemisionEntregaView';

// MÓDULO CONFIGURACIÓN Y PARÁMETROS
import Proveedores from './features/compras/views/Proveedores';
import TiposPieza from './features/parametros/views/TiposPieza';
import TiposMaquinaria from './features/parametros/views/TiposMaquinaria';
import Procesos from './features/parametros/views/Procesos';
import EmpleadosView from './features/usuarios/views/Empleados';
import UsuariosView from './features/usuarios/views/UsuariosView';
import Roles from './features/configuracion/views/Roles';

// MÓDULO PRINCIPAL Y AUTH
import { DashboardPage } from './features/medicion/views/Dashboard';
import MiPerfil from './features/usuarios/views/MiPerfil';

export default function App() {
  // La sesión se recupera del navegador: al recargar la página no se pierde.
  const [usuario, setUsuario] = useState<Usuario | null>(() => obtenerUsuario());
  const isAuthenticated = usuario !== null;
  const [currentView, setCurrentView] = useState<string>(() => {
    const u = obtenerUsuario();
    return u ? vistaInicial(u) : 'landing';
  });
  // Al entrar al aplicativo se arranca con el mismo modo (claro/oscuro) que traía la landing y el inicio de sesión
  const [dark, setDark] = useState<boolean>(() => {
    try { return localStorage.getItem('landing-oscuro') === '1'; } catch { return false; }
  });
  // Un solo modo claro/oscuro para todo: landing, inicio de sesión y aplicativo.
  // Se guarda al cambiarlo dentro del aplicativo...
  useEffect(() => {
    try { localStorage.setItem('landing-oscuro', dark ? '1' : '0'); } catch { /* sin almacenamiento */ }
  }, [dark]);
  // ...y se vuelve a leer al cambiar de pantalla, por si se cambió en la landing o en el inicio de sesión.
  useEffect(() => {
    try { setDark(localStorage.getItem('landing-oscuro') === '1'); } catch { /* sin almacenamiento */ }
  }, [currentView, isAuthenticated]);
  const [mensajeLogin, setMensajeLogin] = useState<string>('');
  // Enlace del correo de invitación: http://.../?activar=<token> (cliente registrado por el taller)
  const [tokenActivacion, setTokenActivacion] = useState<string | null>(
    () => new URLSearchParams(window.location.search).get('activar'));
  const quitarTokenDeLaUrl = () => {
    setTokenActivacion(null);
    window.history.replaceState(null, '', window.location.pathname);
  };

  // Si la sesión termina (token vencido o contraseña cambiada en cualquier dispositivo),
  // se sale del aplicativo de inmediato y se muestra el motivo en el inicio de sesión.
  useEffect(() => {
    const alCerrarse = (e: Event) => {
      setUsuario(null);
      setMensajeLogin((e as CustomEvent<string>).detail || '');
      setCurrentView('login');
    };
    window.addEventListener(EVENTO_SESION_CERRADA, alCerrarse);
    return () => window.removeEventListener(EVENTO_SESION_CERRADA, alCerrarse);
  }, []);

  // Mientras haya sesión, se verifica cada 15 s y al volver a la pestaña (PBI-21)
  useEffect(() => (isAuthenticated ? vigilarSesion() : undefined), [isAuthenticated]);

  // Si el administrador cambia los permisos del rol, se actualizan el usuario y el menú
  useEffect(() => {
    const alActualizar = (e: Event) => setUsuario((e as CustomEvent<Usuario>).detail);
    window.addEventListener(EVENTO_USUARIO_ACTUALIZADO, alActualizar);
    return () => window.removeEventListener(EVENTO_USUARIO_ACTUALIZADO, alActualizar);
  }, []);

  // Nadie puede quedarse en una vista para la que no tiene permiso
  const vistaPermitida = !usuario || ['landing', 'login', 'licencias'].includes(currentView) || puedeVer(usuario, currentView);
  useEffect(() => {
    if (usuario && !vistaPermitida) setCurrentView(vistaInicial(usuario));
  }, [usuario, vistaPermitida]);

  // 0. ACTIVAR CUENTA (enlace del correo de invitación; no necesita sesión)
  if (tokenActivacion) {
    return (
      <>
        <Toaster position="top-right" richColors theme={dark ? 'dark' : 'light'} />
        <ActivarCuentaView
          token={tokenActivacion}
          onActivada={(u) => { quitarTokenDeLaUrl(); setUsuario(u); setMensajeLogin(''); setCurrentView(vistaInicial(u)); }}
          onIrALogin={() => { quitarTokenDeLaUrl(); setCurrentView(usuario ? vistaInicial(usuario) : 'login'); }}
        />
      </>
    );
  }

  // 1. SI LA VISTA ES 'landing', MUESTRA LA LANDING PAGE
  if (currentView === 'landing') {
    return (
      <>
        <Toaster position="top-right" richColors theme={dark ? 'dark' : 'light'} />
        <LandingPage
          onNavigateToLogin={() => setCurrentView('login')}
          onNavigateToLicencias={() => { setCurrentView('licencias'); window.scrollTo({ top: 0 }); }}
        />
      </>
    );
  }

  // 1.1 LICENCIAS DESDE LA PÁGINA PÚBLICA (sin sesión)
  if (currentView === 'licencias' && !isAuthenticated) {
    return <LicenciasView onVolver={() => setCurrentView('landing')} />;
  }

  // 2. SI NO ESTÁ AUTENTICADO, MUESTRA LA VISTA DE INICIO DE SESIÓN
  if (!isAuthenticated) {
    return (
      <>
        <Toaster position="top-right" richColors theme={dark ? 'dark' : 'light'} />
        <AuthView
          key={mensajeLogin}
          mensajeInicial={mensajeLogin}
          onVolver={() => { setMensajeLogin(''); setCurrentView('landing'); window.scrollTo({ top: 0 }); }}
          onLoginSuccess={(u) => {
            setUsuario(u);
            setMensajeLogin('');
            setCurrentView(vistaInicial(u));
          }}
        />
      </>
    );
  }

  // 3. VISTAS DEL SISTEMA DENTRO DEL MAINLAYOUT AL INICIAR SESIÓN
  return (
    <MainLayout
      currentView={currentView}
      setCurrentView={setCurrentView}
      dark={dark}
      setDark={setDark}
      onLogout={() => {
        cerrarSesionLocal();
        setUsuario(null);
        setMensajeLogin('');
        setCurrentView('landing');
      }}
      userName={usuario?.nombre ?? ''}
      userRole={usuario?.rol ?? usuario?.tipo ?? ''}
      userId={usuario?.id ?? ''}
      puedeVer={(vista) => puedeVer(usuario, vista)}
    >
      <Toaster position="top-right" richColors theme={dark ? 'dark' : 'light'} />

      {vistaPermitida && (<>
      {/* MÓDULO PRINCIPAL */}
      {currentView === 'dashboard' && <DashboardPage dark={dark} onNavegar={setCurrentView} />}

      {/* MÓDULO PRODUCCIÓN */}
      {currentView === 'produccion' && <ProduccionView dark={dark} />}
      {currentView === 'registroDiarioEmpleado' && <RegistroDiarioEmpleadoView dark={dark} />}

      {/* MÓDULO INVENTARIO */}
      {currentView === 'tipoInsumos' && <TipoInsumoView dark={dark} />}
      {currentView === 'insumos' && <InsumosView dark={dark} />}
      {currentView === 'compras' && <ComprasView dark={dark} />}
      {currentView === 'insumosEnviados' && <InsumosEnviadosView dark={dark} />}

      {/* MÓDULO COMERCIAL */}
      {currentView === 'ordenPedido' && <OrdenesPedido dark={dark} />}
      {currentView === 'clientes' && <ClientesView dark={dark} />}
      {currentView === 'registroDiario' && <RegistroDiarioView dark={dark} />}
      {currentView === 'remisiones' && <RemisionesView dark={dark} />}
      {currentView === 'remisionEntrega' && <RemisionEntregaView dark={dark} />}

      {/* MÓDULO CONFIGURACIÓN Y PARÁMETROS */}
      {currentView === 'proveedores' && <Proveedores dark={dark} />}
      {currentView === 'catalogoPiezas' && <TiposPieza dark={dark} />}
      {currentView === 'tiposMaquinaria' && <TiposMaquinaria dark={dark} />}
      {currentView === 'procesos' && <Procesos dark={dark} />}
      {currentView === 'asistencia' && <AsistenciaView dark={dark} />}
      {currentView === 'empleados' && <EmpleadosView dark={dark} />}
      {currentView === 'usuarios' && <UsuariosView dark={dark} onNavegar={setCurrentView} />}
      {currentView === 'roles' && <Roles dark={dark} />}

      {/* LICENCIAS DE SOFTWARE (todos los usuarios) */}
      {currentView === 'licencias' && <LicenciasView dark={dark} />}

      {/* MI PERFIL */}
      {currentView === 'miPerfil' && (
        <MiPerfil dark={dark} />
      )}
      </>)}
    </MainLayout>
  );
}
