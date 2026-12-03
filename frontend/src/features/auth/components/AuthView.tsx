import React, { useEffect, useState } from 'react';
import {
  Mail, Lock, User, Hash, MapPin, Phone,
  UserPlus, KeyRound, ArrowLeft, CheckCircle,
  AlertTriangle, Eye, EyeOff, LogOut, Sun, Moon, Info, ShieldCheck, RotateCw, Timer,
  FileText, Factory, Truck, Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';

import logo_blanco from '../../../../public/images/logo blanco.png';
import logo_negro from '../../../../public/images/logo negro.png';

import {
  authService, guardarSesion, TIPOS_DOCUMENTO,
  type Sesion, type Usuario, type TipoDocumento, type TipoTelefono,
} from '../services/authService';
import {
  limpiarDocumento, soloDigitos, validarConfirmacion, validarContacto, validarContrasenaNueva,
  validarCorreo, validarDireccion, validarDocumento, validarNombre, validarTelefono,
} from '../utils/validaciones';
import { mensajeError } from '../../../shared/utils/api';
import { DocumentoLegalModal } from './DocumentoLegalModal';
import { POLITICA_DATOS, TERMINOS_Y_CONDICIONES, VERSION_DOCUMENTOS, type DocumentoLegal } from '../utils/documentosLegales';

const GOLD = "#C9A227";
const GOLD_LIGHT = "#E6B84A";
const DANGER = "#DC3545";
const SUCCESS = "#28A745";
const INFO = "#4A90E2";
const FONT = 'Montserrat, sans-serif';

interface AuthViewProps {
  onLoginSuccess: (usuario: Usuario) => void;
  /** Mensaje al llegar (ej. "Tu sesión se cerró porque la contraseña cambió"). */
  mensajeInicial?: string;
  /** Volver a la página de inicio (landing). */
  onVolver?: () => void;
}

type Vista = 'login' | 'register' | 'recover' | 'primer';
type PasoRecuperar = 'correo' | 'codigo' | 'nueva';
type CampoRegistro = 'documento' | 'nombre' | 'contacto' | 'correo' | 'telefono' | 'direccion' | 'contrasena' | 'confirmar';

// Imagen y detalles del panel izquierdo
const FOTO_PANEL = 'https://images.unsplash.com/photo-1673201229733-69d19c5c4a87?auto=format&fit=crop&w=1400&q=80';
const DETALLES_PANEL = [
  { Icono: FileText, titulo: 'Envía tus remisiones en línea', texto: 'Prendas, tallas, ficha técnica e insumos en un solo lugar.' },
  { Icono: Factory, titulo: 'Revisa el avance de tu pedido', texto: 'Desde la aprobación hasta la confección de cada pieza.' },
  { Icono: Truck, titulo: 'Recibe tus prendas a tiempo', texto: 'Con la remisión de entrega firmada por ambas partes.' },
];

const mmss = (seg: number) => `${String(Math.floor(seg / 60)).padStart(2, '0')}:${String(seg % 60).padStart(2, '0')}`;

export const AuthView: React.FC<AuthViewProps> = ({ onLoginSuccess, mensajeInicial, onVolver }) => {
  const [view, setView] = useState<Vista>('login');
  const [isDark, setIsDark] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState(mensajeInicial ?? '');

  // ---------- Login ----------
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [erroresLogin, setErroresLogin] = useState<{ correo?: string | null; contrasena?: string | null }>({});
  const [bloqMayus, setBloqMayus] = useState(false);

  // ---------- Primer ingreso de un empleado (contraseña temporal) ----------
  const [sesionTemporal, setSesionTemporal] = useState<Sesion | null>(null);
  const [primerNueva, setPrimerNueva] = useState('');
  const [primerConfirmar, setPrimerConfirmar] = useState('');
  const [showPrimerNueva, setShowPrimerNueva] = useState(false);
  const [showPrimerConfirmar, setShowPrimerConfirmar] = useState(false);
  const [errorPrimer, setErrorPrimer] = useState('');

  // ---------- Registro ----------
  const [regTipoDoc, setRegTipoDoc] = useState<TipoDocumento>('NIT');
  const [regDoc, setRegDoc] = useState('');
  const [regName, setRegName] = useState('');
  const [regContacto, setRegContacto] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regTipoTel, setRegTipoTel] = useState<TipoTelefono>('Empresarial');
  const [regPhone, setRegPhone] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regPass, setRegPass] = useState('');
  const [regConfirmPass, setRegConfirmPass] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [showRegConfirm, setShowRegConfirm] = useState(false);
  const [erroresReg, setErroresReg] = useState<Partial<Record<CampoRegistro, string | null>>>({});
  const [registerSuccess, setRegisterSuccess] = useState(false);
  // Términos y condiciones + política de datos: el cliente los acepta al registrarse (CA_02.2.3-02)
  const [regAcepta, setRegAcepta] = useState(false);
  const [errorAcepta, setErrorAcepta] = useState('');
  const [leyendoDoc, setLeyendoDoc] = useState<DocumentoLegal | null>(null);

  // ---------- Recuperación ----------
  const [paso, setPaso] = useState<PasoRecuperar>('correo');
  const [recEmail, setRecEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [tokenRestablecer, setTokenRestablecer] = useState('');
  const [segReenvio, setSegReenvio] = useState(0);
  const [venceEn, setVenceEn] = useState(0);
  const [nueva, setNueva] = useState('');
  const [confirmarNueva, setConfirmarNueva] = useState('');
  const [showNueva, setShowNueva] = useState(false);
  const [showConfirmarNueva, setShowConfirmarNueva] = useState(false);
  const [errorRec, setErrorRec] = useState('');

  // Cuentas regresivas: reenviar (15 s) y vigencia del código (5 min)
  useEffect(() => {
    if (view !== 'recover' || paso !== 'codigo') return;
    const t = window.setInterval(() => {
      setSegReenvio((s) => (s > 0 ? s - 1 : 0));
      setVenceEn((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [view, paso]);

  // ---------- Colores ----------
  const bg = isDark ? "#121212" : "#F8F9FA";
  const cardBg = isDark ? "#1E1E1E" : "#FFFFFF";
  const inputBg = isDark ? "#242424" : "#FFFFFF";
  const fg = isDark ? "#F8F9FA" : "#121212";
  const subtle = isDark ? "#9A9A9A" : "#6B6B6B";
  const borderNormal = isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.12)";

  const irA = (v: Vista) => {
    setView(v);
    setErrorMsg('');
    setErrorRec('');
    if (v === 'login') { setSesionTemporal(null); setPrimerNueva(''); setPrimerConfirmar(''); setErrorPrimer(''); }
    if (v === 'recover') { setPaso('correo'); setCodigo(''); setRecEmail(email); }
  };

  // ==========================================
  // COMPONENTES DE FORMULARIO
  // ==========================================
  const enlaceDocStyle: React.CSSProperties = {
    background: 'none', border: 'none', padding: 0, color: GOLD, fontWeight: 700, cursor: 'pointer',
    textDecoration: 'underline', fontSize: 'inherit', fontFamily: FONT, display: 'inline', lineHeight: 'inherit',
  };
  const labelStyle: React.CSSProperties = { fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: subtle, display: 'block', marginBottom: 4 };
  const inputStyle = (error?: string | null, conIcono = true, derecha = false): React.CSSProperties => ({
    width: '100%', padding: `9px ${derecha ? 36 : 10}px 9px ${conIcono ? 32 : 10}px`, borderRadius: 8,
    border: `1px solid ${error ? DANGER : borderNormal}`, background: inputBg, color: fg, fontSize: 13, outline: 'none',
    boxSizing: 'border-box', fontFamily: FONT,
  });
  const ErrorTxt = ({ msg }: { msg?: string | null }) =>
    msg ? <div style={{ color: DANGER, fontSize: 11, fontWeight: 600, marginTop: 4 }}>{msg}</div> : null;

  const Banner = ({ tipo, texto }: { tipo: 'error' | 'info' | 'success'; texto: string }) => {
    const color = tipo === 'error' ? DANGER : tipo === 'success' ? SUCCESS : INFO;
    const Icono = tipo === 'error' ? AlertTriangle : tipo === 'success' ? CheckCircle : Info;
    return (
      <div style={{ background: `${color}15`, border: `1px solid ${color}30`, borderRadius: 8, padding: '10px 12px', display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 16 }}>
        <Icono size={14} color={color} style={{ flexShrink: 0, marginTop: 1 }} />
        <span style={{ fontSize: 12, fontWeight: 600, color }}>{texto}</span>
      </div>
    );
  };

  const BotonOjo = ({ visible, onClick }: { visible: boolean; onClick: () => void }) => (
    <button type="button" onClick={onClick} title={visible ? 'Ocultar contraseña' : 'Ver contraseña'} aria-label={visible ? 'Ocultar contraseña' : 'Ver contraseña'}
      style={{ position: 'absolute', right: 10, background: 'none', border: 'none', cursor: 'pointer', display: 'flex', padding: 2 }}>
      {visible ? <EyeOff size={15} color={subtle} /> : <Eye size={15} color={subtle} />}
    </button>
  );

  const BotonPrincipal = ({ children, deshabilitado }: { children: React.ReactNode; deshabilitado?: boolean }) => (
    <button type="submit" disabled={cargando || deshabilitado} style={{
      width: '100%', padding: 12, borderRadius: 10, border: 'none', background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`,
      color: '#121212', fontWeight: 700, fontSize: 14, cursor: cargando || deshabilitado ? 'not-allowed' : 'pointer',
      opacity: cargando || deshabilitado ? 0.6 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: FONT,
    }}>
      {cargando ? 'Procesando...' : children}
    </button>
  );

  const Volver = () => (
    <button type="button" onClick={() => irA('login')} style={{ background: 'none', border: 'none', display: 'flex', alignItems: 'center', gap: 6, color: subtle, fontSize: 13, fontWeight: 600, cursor: 'pointer', marginBottom: 14, padding: 0, fontFamily: FONT }}>
      <ArrowLeft size={13} /> Volver al inicio de sesión
    </button>
  );

  // ==========================================
  // LOGIN (PBI-13)
  // ==========================================
  const validarLogin = () => {
    const errs = { correo: validarCorreo(email), contrasena: password ? null : 'Ingresa tu contraseña.' };
    setErroresLogin(errs);
    return !errs.correo && !errs.contrasena;
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAviso('');
    if (!validarLogin()) return;
    setCargando(true);
    setErrorMsg('');
    try {
      const sesion = await authService.login(email.trim().toLowerCase(), password);
      if (sesion.usuario.debe_cambiar_contrasena) {
        // Entró con la contraseña temporal del correo: primero crea la suya (la sesión aún no se guarda)
        setSesionTemporal(sesion);
        setPrimerNueva('');
        setPrimerConfirmar('');
        setErrorPrimer('');
        setView('primer');
        return;
      }
      guardarSesion(sesion);
      toast.success(`¡Bienvenido, ${sesion.usuario.nombre}!`);
      onLoginSuccess(sesion.usuario);
    } catch (err) {
      setErrorMsg(mensajeError(err));
      setPassword('');
    } finally {
      setCargando(false);
    }
  };

  // ==========================================
  // PRIMER INGRESO DE UN EMPLEADO: crea su contraseña
  // ==========================================
  const guardarPrimera = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sesionTemporal) { irA('login'); return; }
    const problema = validarContrasenaNueva(primerNueva) ?? validarConfirmacion(primerNueva, primerConfirmar);
    if (problema) { setErrorPrimer(problema); return; }
    if (primerNueva === password) { setErrorPrimer('La nueva contraseña debe ser diferente a la temporal.'); return; }
    setCargando(true);
    setErrorPrimer('');
    try {
      const sesion = await authService.primerCambio(sesionTemporal.access_token, password, primerNueva, primerConfirmar);
      guardarSesion(sesion);
      setSesionTemporal(null);
      setPassword('');
      toast.success(`¡Listo, ${sesion.usuario.nombre}! Tu contraseña quedó creada.`);
      onLoginSuccess(sesion.usuario);
    } catch (err) {
      setErrorPrimer(mensajeError(err));
    } finally {
      setCargando(false);
    }
  };

  // ==========================================
  // REGISTRO DE CLIENTES (PBI-14, 15, 16, 17)
  // ==========================================
  const validarCampoReg = (campo: CampoRegistro): string | null => {
    switch (campo) {
      case 'documento': return validarDocumento(regTipoDoc, regDoc);
      case 'nombre': return validarNombre(regName, regTipoDoc);
      case 'contacto': return validarContacto(regTipoDoc, regContacto);
      case 'correo': return validarCorreo(regEmail);
      case 'telefono': return validarTelefono(regTipoTel, regPhone);
      case 'direccion': return validarDireccion(regAddress);
      case 'contrasena': return validarContrasenaNueva(regPass);
      case 'confirmar': return validarConfirmacion(regPass, regConfirmPass);
    }
  };
  const salirReg = (campo: CampoRegistro) => setErroresReg((x) => ({ ...x, [campo]: validarCampoReg(campo) }));

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const campos: CampoRegistro[] = ['documento', 'nombre', 'contacto', 'correo', 'telefono', 'direccion', 'contrasena', 'confirmar'];
    const errs = Object.fromEntries(campos.map((c) => [c, validarCampoReg(c)])) as Partial<Record<CampoRegistro, string | null>>;
    setErroresReg(errs);
    if (Object.values(errs).some(Boolean)) { toast.error('Revisa los campos marcados en rojo.'); return; }
    if (!regAcepta) {
      setErrorAcepta('Debes aceptar los términos y condiciones y la política de tratamiento de datos para crear tu cuenta.');
      toast.error('Debes aceptar los términos y condiciones para crear tu cuenta.');
      return;
    }

    setCargando(true);
    try {
      // La cuenta se crea pero NO se inicia sesión: el cliente vuelve al login y entra él mismo
      await authService.registro({
        tipo_documento: regTipoDoc,
        numero_documento: limpiarDocumento(regTipoDoc, regDoc),
        nombre: regName.trim(),
        nombre_contacto: regTipoDoc === 'NIT' ? regContacto.trim() : null,
        correo: regEmail.trim().toLowerCase(),
        tipo_telefono: regTipoTel,
        telefono: regPhone,
        direccion: regAddress.trim() || null,
        contrasena: regPass,
        confirmar_contrasena: regConfirmPass,
        acepta_terminos: regAcepta,
        version_terminos: VERSION_DOCUMENTOS,
      });
      const correoNuevo = regEmail.trim().toLowerCase();
      setRegisterSuccess(true);
      toast.success('Cuenta creada con éxito');
      window.setTimeout(() => {
        setRegisterSuccess(false);
        setRegDoc(''); setRegName(''); setRegContacto(''); setRegEmail(''); setRegPhone('');
        setRegAddress(''); setRegPass(''); setRegConfirmPass(''); setErroresReg({});
        setRegAcepta(false); setErrorAcepta('');
        setEmail(correoNuevo);
        setPassword('');
        setView('login');
        setAviso('Tu cuenta fue creada. Inicia sesión con tu correo y contraseña.');
      }, 1800);
    } catch (err) {
      toast.error(mensajeError(err), { duration: 7000 });
    } finally {
      setCargando(false);
    }
  };

  // ==========================================
  // RECUPERACIÓN (PBI-18, 19, 20)
  // ==========================================
  const pedirCodigo = async (e: React.FormEvent) => {
    e.preventDefault();
    const problema = validarCorreo(recEmail);
    if (problema) { setErrorRec(problema); return; }
    setCargando(true);
    setErrorRec('');
    try {
      const r = await authService.recuperar(recEmail.trim().toLowerCase());
      setSegReenvio(r.segundos_reenvio);
      setVenceEn(r.minutos_vigencia * 60);
      setCodigo('');
      setPaso('codigo');
      toast.success(r.mensaje, { duration: 6000 });
    } catch (err) {
      setErrorRec(mensajeError(err));
    } finally {
      setCargando(false);
    }
  };

  const reenviar = async () => {
    setCargando(true);
    setErrorRec('');
    try {
      const r = await authService.reenviarCodigo(recEmail.trim().toLowerCase());
      setSegReenvio(r.segundos_reenvio);
      setVenceEn(r.minutos_vigencia * 60);
      setCodigo('');
      toast.success('Te enviamos un código nuevo. El anterior ya no funciona.');
    } catch (err) {
      setErrorRec(mensajeError(err));
    } finally {
      setCargando(false);
    }
  };

  const verificar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(codigo)) { setErrorRec('El código tiene 6 números.'); return; }
    if (venceEn === 0) { setErrorRec('El código venció. Reenvía uno nuevo.'); return; }
    setCargando(true);
    setErrorRec('');
    try {
      const r = await authService.verificarCodigo(recEmail.trim().toLowerCase(), codigo);
      setTokenRestablecer(r.token_restablecer);
      setNueva('');
      setConfirmarNueva('');
      setPaso('nueva');
    } catch (err) {
      setErrorRec(mensajeError(err));
      setCodigo('');
    } finally {
      setCargando(false);
    }
  };

  const guardarNueva = async (e: React.FormEvent) => {
    e.preventDefault();
    const problema = validarContrasenaNueva(nueva) ?? validarConfirmacion(nueva, confirmarNueva);
    if (problema) { setErrorRec(problema); return; }
    setCargando(true);
    setErrorRec('');
    try {
      const r = await authService.restablecer(tokenRestablecer, nueva, confirmarNueva);
      setTokenRestablecer('');
      setEmail(recEmail.trim().toLowerCase());
      setPassword('');
      setView('login');
      setAviso(r.mensaje);
      toast.success('Contraseña actualizada');
    } catch (err) {
      setErrorRec(mensajeError(err));
    } finally {
      setCargando(false);
    }
  };

  // ==========================================
  // RENDER
  // ==========================================
  return (
    <div style={{
      height: '100vh', overflow: 'hidden', backgroundColor: bg, display: 'flex', position: 'relative', fontFamily: FONT, transition: 'background-color 0.3s ease',
    }}>
      <style>{`
        @media (max-width: 960px) { .auth-panel { display: none !important; } }
        .auth-form-scroll { scrollbar-width: thin; scrollbar-color: ${GOLD}55 transparent; }
      `}</style>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, background: `linear-gradient(to right, ${GOLD}, ${GOLD_LIGHT})`, zIndex: 11 }} />

      {/* ================= PANEL IZQUIERDO: IMAGEN Y DETALLES ================= */}
      <aside className="auth-panel" style={{
        flex: '1.1 1 0', height: '100%', position: 'relative',
        overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', background: '#121212',
      }}>
        <img src={FOTO_PANEL} alt="Confección en máquina industrial" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        <div aria-hidden style={{ position: 'absolute', inset: 0,
          background: 'linear-gradient(to top, rgba(10,10,10,0.92) 0%, rgba(10,10,10,0.7) 45%, rgba(10,10,10,0.25) 100%)' }} />
        <div aria-hidden style={{ position: 'absolute', inset: 0, background: `radial-gradient(520px 320px at 0% 100%, ${GOLD}33, transparent 70%)` }} />
        {/* El borde derecho de la foto se oscurece para continuar en el degradado del formulario */}
        <div aria-hidden style={{ position: 'absolute', inset: 0,
          background: 'linear-gradient(to right, transparent 0%, transparent 60%, rgba(10,10,10,0.6) 86%, rgba(10,10,10,0.94) 100%)' }} />

        <div style={{ position: 'relative', padding: '84px 56px clamp(24px, 5vh, 48px)', color: '#FFFFFF', maxWidth: 600, width: '70%', minWidth: 460, boxSizing: 'border-box' }}>
          <img src={logo_negro} alt="Eslabón" style={{ height: 'clamp(80px, 21vh, 220px)', width: 'auto', maxWidth: '100%', objectFit: 'contain', marginBottom: 'clamp(10px, 2.5vh, 24px)', display: 'block' }} />
          <div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(201,162,39,0.22)', color: GOLD_LIGHT,
              border: `1px solid ${GOLD}88`, fontWeight: 800, fontSize: 11, padding: '6px 12px', borderRadius: 999, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              <Sparkles size={13} /> Taller de Confección
            </span>
          </div>
          <h2 style={{ fontSize: 'clamp(24px, 4vh, 34px)', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.02em', margin: 'clamp(8px, 1.6vh, 16px) 0 clamp(6px, 1.2vh, 12px)', textShadow: '0 2px 18px rgba(0,0,0,0.35)' }}>
            Confección de{' '}
            <span style={{ background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
              uniformes, dotaciones y fast fashion
            </span>
          </h2>
          <p style={{ fontSize: 15, lineHeight: 1.7, color: 'rgba(255,255,255,0.82)', margin: '0 0 clamp(12px, 3vh, 28px)' }}>
            Gestiona tus pedidos con Taller y Confecciones CDS desde cualquier lugar.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'clamp(8px, 1.8vh, 16px)' }}>
            {DETALLES_PANEL.map(({ Icono, titulo, texto }) => (
              <div key={titulo} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <div style={{ width: 40, height: 40, flexShrink: 0, borderRadius: 12, background: 'rgba(201,162,39,0.18)', border: `1px solid ${GOLD}55`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Icono size={19} color={GOLD_LIGHT} />
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{titulo}</div>
                  <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 2 }}>{texto}</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 'clamp(14px, 3.5vh, 32px)', paddingTop: 'clamp(10px, 2vh, 18px)', borderTop: '1px solid rgba(255,255,255,0.12)', fontSize: 12, color: 'rgba(255,255,255,0.6)' }}>
            Taller y Confecciones CDS · Medellín, Antioquia
          </div>
        </div>
      </aside>

      {/* ================= PANEL DERECHO: FORMULARIO ================= */}
      <main className="auth-form-scroll" style={{ flex: '1 1 0', minWidth: 0, height: '100%', overflowY: 'auto', display: 'flex', flexDirection: 'column',
        padding: view === 'register' ? '20px 40px' : '72px 40px 32px', position: 'relative', boxSizing: 'border-box',
        background: isDark
          ? `linear-gradient(to right, rgba(10,10,10,0.94) 0%, rgba(10,10,10,0.45) 12%, transparent 30%), radial-gradient(700px 480px at 100% 0%, ${GOLD}1F, transparent 70%), radial-gradient(600px 420px at 100% 100%, ${GOLD}12, transparent 70%)`
          : `linear-gradient(to right, rgba(10,10,10,0.94) 0%, rgba(10,10,10,0.4) 9%, rgba(10,10,10,0.08) 20%, transparent 30%), radial-gradient(700px 480px at 100% 0%, ${GOLD}26, transparent 70%), radial-gradient(600px 420px at 100% 100%, ${GOLD_LIGHT}1A, transparent 70%)` }}>

      <button onClick={() => setIsDark(!isDark)} title="Cambiar modo" style={{
        position: 'fixed', top: 20, right: 20, background: cardBg, border: `1px solid ${borderNormal}`, borderRadius: '50%',
        width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 4px 6px rgba(0,0,0,0.1)', zIndex: 10,
      }}>
        {isDark ? <Sun size={18} color={GOLD} /> : <Moon size={18} color="#333" />}
      </button>

      {/* Tarjeta: el formulario va sobre una tarjeta con fondo propio */}
      <div style={{
        width: '100%', maxWidth: view === 'register' ? 620 : 480, margin: 'auto', boxSizing: 'border-box',
        background: isDark ? 'rgba(24,24,24,0.82)' : 'rgba(255,255,255,0.9)', backdropFilter: 'blur(8px)',
        border: `1px solid ${borderNormal}`, borderTop: `3px solid ${GOLD}`, borderRadius: 20,
        boxShadow: isDark ? '0 20px 50px rgba(0,0,0,0.45)' : '0 20px 50px rgba(0,0,0,0.12)',
        padding: view === 'register' ? '16px clamp(18px, 2.5vw, 32px) 18px' : 'clamp(22px, 4vh, 36px) clamp(20px, 3vw, 40px)',
      }}>
        <div className="auth-logo-form" style={{ textAlign: 'center', marginBottom: view === 'register' ? 8 : 'clamp(16px, 3vh, 26px)' }}>
          {/* Clic en el logo: vuelve a la página de inicio */}
          <button type="button" onClick={onVolver} disabled={!onVolver} title={onVolver ? 'Ir a la página de inicio' : undefined}
            style={{ background: 'none', border: 'none', padding: 0, cursor: onVolver ? 'pointer' : 'default', display: 'inline-block' }}>
            <img src={isDark ? logo_negro : logo_blanco} alt="Eslabón - ir al inicio" style={{ height: view === 'register' ? 'clamp(64px, 11vh, 96px)' : 'clamp(72px, 13vh, 112px)', width: 'auto', display: 'block', objectFit: 'contain' }} />
          </button>
          {view !== 'register' && (<>
          <div style={{ fontSize: 11, fontWeight: 700, color: subtle, textTransform: 'uppercase', letterSpacing: '0.12em', marginTop: 10 }}>
            Sistema de Gestión — Eslabón
          </div>
          {/* Delimitador dorado */}
          <div aria-hidden style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 'clamp(12px, 2.4vh, 20px)' }}>
            <div style={{ flex: 1, height: 1.5, background: `linear-gradient(90deg, transparent, ${GOLD})` }} />
            <div style={{ width: 8, height: 8, transform: 'rotate(45deg)', background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`, borderRadius: 1 }} />
            <div style={{ flex: 1, height: 1.5, background: `linear-gradient(90deg, ${GOLD}, transparent)` }} />
          </div>
          </>)}
        </div>

        {/* Formulario */}
        <div style={{ position: 'relative' }}>

          {/* ================= LOGIN ================= */}
          {view === 'login' && (
            <div style={{ padding: '8px 0' }}>
              <h1 style={{ fontSize: 26, fontWeight: 800, color: fg, margin: '0 0 4px', textAlign: 'center' }}>Bienvenido de nuevo</h1>
              <p style={{ fontSize: 13, color: subtle, margin: '0 0 24px', textAlign: 'center' }}>Inicia sesión con tu correo y contraseña</p>

              {aviso && <Banner tipo="info" texto={aviso} />}
              {errorMsg && <Banner tipo="error" texto={errorMsg} />}

              <form onSubmit={handleLoginSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label style={labelStyle}>Correo electrónico</label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <Mail size={15} color={subtle} style={{ position: 'absolute', left: 10 }} />
                    <input type="email" autoComplete="email" autoFocus placeholder="nombre@gmail.com" value={email} maxLength={100}
                      onChange={(e) => { setEmail(e.target.value); setErrorMsg(''); if (erroresLogin.correo) setErroresLogin((x) => ({ ...x, correo: validarCorreo(e.target.value) })); }}
                      onBlur={() => email && setErroresLogin((x) => ({ ...x, correo: validarCorreo(email) }))}
                      style={inputStyle(erroresLogin.correo)} />
                  </div>
                  <ErrorTxt msg={erroresLogin.correo} />
                </div>

                <div>
                  <label style={labelStyle}>Contraseña</label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <Lock size={15} color={subtle} style={{ position: 'absolute', left: 10 }} />
                    <input type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••" value={password} maxLength={64}
                      onChange={(e) => { setPassword(e.target.value); setErrorMsg(''); if (erroresLogin.contrasena) setErroresLogin((x) => ({ ...x, contrasena: null })); }}
                      onKeyUp={(e) => setBloqMayus(e.getModifierState('CapsLock'))}
                      style={inputStyle(erroresLogin.contrasena, true, true)} />
                    <BotonOjo visible={showPassword} onClick={() => setShowPassword(!showPassword)} />
                  </div>
                  <ErrorTxt msg={erroresLogin.contrasena} />
                  {bloqMayus && <div style={{ color: GOLD, fontSize: 11, fontWeight: 600, marginTop: 4 }}>Bloq Mayús está activado</div>}
                </div>

                <div style={{ textAlign: 'right' }}>
                  <button type="button" onClick={() => irA('recover')} style={{ background: 'none', border: 'none', color: GOLD, fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: 0, fontFamily: FONT }}>
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>

                <BotonPrincipal><LogOut size={15} style={{ transform: 'rotate(180deg)' }} /> Iniciar Sesión</BotonPrincipal>
              </form>

              <div style={{ marginTop: 24, textAlign: 'center', fontSize: 13, color: subtle }}>
                ¿Eres cliente y no tienes cuenta?{' '}
                <button onClick={() => irA('register')} style={{ background: 'none', border: 'none', color: GOLD, fontWeight: 700, cursor: 'pointer', padding: 0, fontFamily: FONT }}>
                  Regístrate
                </button>
              </div>
            </div>
          )}

          {/* ================= REGISTRO ================= */}
          {view === 'register' && (
            <div>
              {/* Encabezado compacto: volver a la izquierda y título al centro en la misma línea */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', marginBottom: 12 }}>
                <button type="button" onClick={() => irA('login')} title="Volver al inicio de sesión" style={{ justifySelf: 'start', background: 'none', border: 'none', display: 'flex', alignItems: 'center', gap: 4, color: subtle, fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: 0, fontFamily: FONT }}>
                  <ArrowLeft size={13} /> Volver
                </button>
                <h1 style={{ fontSize: 18, fontWeight: 800, color: fg, margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <UserPlus size={16} color={GOLD} /> Crear cuenta
                </h1>
                <span />
              </div>

              {registerSuccess ? (
                <div style={{ textAlign: 'center', padding: '30px 0' }}>
                  <CheckCircle size={40} color={SUCCESS} style={{ margin: '0 auto 12px' }} />
                  <div style={{ fontSize: 18, fontWeight: 800, color: fg, marginBottom: 6 }}>¡Cuenta creada con éxito!</div>
                  <div style={{ fontSize: 13, color: subtle }}>Te llevamos al inicio de sesión para que entres con tu cuenta...</div>
                </div>
              ) : (
                <form onSubmit={handleRegisterSubmit} noValidate style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 12px' }}>
                  {/* Documento (PBI-15) */}
                  <div>
                    <label style={labelStyle}>Tipo de documento *</label>
                    <select value={regTipoDoc} onChange={(e) => { setRegTipoDoc(e.target.value as TipoDocumento); setRegDoc(''); setErroresReg((x) => ({ ...x, documento: null, contacto: null })); }}
                      style={inputStyle(null, false)}>
                      {TIPOS_DOCUMENTO.map((t) => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={labelStyle}>{regTipoDoc === 'NIT' ? 'NIT *' : 'Número de documento *'}</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <Hash size={14} color={subtle} style={{ position: 'absolute', left: 10 }} />
                      <input type="text" inputMode={regTipoDoc === 'PA' ? 'text' : 'numeric'}
                        maxLength={regTipoDoc === 'NIT' ? 12 : regTipoDoc === 'CC' || regTipoDoc === 'CE' ? 10 : 15}
                        placeholder={{ NIT: '900123456-1', CC: '1025760798', CE: '1234567', PA: 'AB123456', PPT: '1234567' }[regTipoDoc]} value={regDoc}
                        onChange={(e) => setRegDoc(limpiarDocumento(regTipoDoc, e.target.value))}
                        onBlur={() => salirReg('documento')} style={inputStyle(erroresReg.documento)} />
                    </div>
                    <ErrorTxt msg={erroresReg.documento} />
                  </div>

                  <div style={{ gridColumn: regTipoDoc === 'NIT' ? 'auto' : 'span 2' }}>
                    <label style={labelStyle}>{regTipoDoc === 'NIT' ? 'Razón social *' : 'Nombre completo *'}</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <User size={14} color={subtle} style={{ position: 'absolute', left: 10 }} />
                      <input type="text" maxLength={100} placeholder={regTipoDoc === 'NIT' ? 'Seguridad Atlas S.A.S' : 'Juan Pérez'} value={regName}
                        onChange={(e) => setRegName(e.target.value)} onBlur={() => salirReg('nombre')} style={inputStyle(erroresReg.nombre)} />
                    </div>
                    <ErrorTxt msg={erroresReg.nombre} />
                  </div>

                  {/* Empresa: persona a contactar (corrección de la instructora) */}
                  {regTipoDoc === 'NIT' && (
                    <div>
                      <label style={labelStyle}>Persona de contacto *</label>
                      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                        <User size={14} color={subtle} style={{ position: 'absolute', left: 10 }} />
                        <input type="text" maxLength={100} placeholder="Ej. María Gómez" value={regContacto}
                          onChange={(e) => setRegContacto(e.target.value)} onBlur={() => salirReg('contacto')} style={inputStyle(erroresReg.contacto)} />
                      </div>
                      <ErrorTxt msg={erroresReg.contacto} />
                    </div>
                  )}

                  <div style={{ gridColumn: 'span 2' }}>
                    <label style={labelStyle}>Correo electrónico *</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <Mail size={14} color={subtle} style={{ position: 'absolute', left: 10 }} />
                      <input type="email" autoComplete="email" maxLength={100} placeholder="nombre@gmail.com" value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)} onBlur={() => salirReg('correo')} style={inputStyle(erroresReg.correo)} />
                    </div>
                    <ErrorTxt msg={erroresReg.correo} />
                  </div>

                  {/* Teléfono: uno solo, el cliente elige el tipo (PBI-16) */}
                  <div>
                    <label style={labelStyle}>Tipo de teléfono *</label>
                    <select value={regTipoTel} onChange={(e) => { setRegTipoTel(e.target.value as TipoTelefono); setErroresReg((x) => ({ ...x, telefono: null })); }}
                      style={inputStyle(null, false)}>
                      <option value="Empresarial">Empresarial</option>
                      <option value="Personal">Personal</option>
                    </select>
                  </div>
                  <div>
                    <label style={labelStyle}>Teléfono {regTipoTel.toLowerCase()} *</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <Phone size={14} color={subtle} style={{ position: 'absolute', left: 10 }} />
                      <input type="tel" inputMode="numeric" maxLength={10} placeholder={regTipoTel === 'Personal' ? '3001234567' : '6044440000'} value={regPhone}
                        onChange={(e) => setRegPhone(soloDigitos(e.target.value))} onBlur={() => salirReg('telefono')} style={inputStyle(erroresReg.telefono)} />
                    </div>
                    <ErrorTxt msg={erroresReg.telefono} />
                  </div>

                  <div style={{ gridColumn: 'span 2' }}>
                    <label style={labelStyle}>Dirección (opcional)</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <MapPin size={14} color={subtle} style={{ position: 'absolute', left: 10 }} />
                      <input type="text" maxLength={150} placeholder="Calle 50 # 45-67, Medellín" value={regAddress}
                        onChange={(e) => setRegAddress(e.target.value)} onBlur={() => salirReg('direccion')} style={inputStyle(erroresReg.direccion)} />
                    </div>
                    <ErrorTxt msg={erroresReg.direccion} />
                  </div>

                  {/* Contraseñas con ojo (PBI-17) */}
                  <div>
                    <label style={labelStyle}>Contraseña *</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <Lock size={14} color={subtle} style={{ position: 'absolute', left: 10 }} />
                      <input type={showRegPass ? 'text' : 'password'} autoComplete="new-password" maxLength={64} placeholder="••••••••" value={regPass}
                        onChange={(e) => {
                          setRegPass(e.target.value);
                          // En tiempo real: apenas se tocó el campo, el mensaje se actualiza mientras escribe
                          if (erroresReg.contrasena !== undefined) setErroresReg((x) => ({ ...x, contrasena: validarContrasenaNueva(e.target.value) }));
                        }}
                        onBlur={() => salirReg('contrasena')} style={inputStyle(erroresReg.contrasena, true, true)} />
                      <BotonOjo visible={showRegPass} onClick={() => setShowRegPass(!showRegPass)} />
                    </div>
                    <ErrorTxt msg={erroresReg.contrasena} />
                  </div>
                  <div>
                    <label style={labelStyle}>Confirmar contraseña *</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <Lock size={14} color={subtle} style={{ position: 'absolute', left: 10 }} />
                      <input type={showRegConfirm ? 'text' : 'password'} autoComplete="new-password" maxLength={64} placeholder="••••••••" value={regConfirmPass}
                        onChange={(e) => setRegConfirmPass(e.target.value)} onBlur={() => salirReg('confirmar')} onPaste={(e) => e.preventDefault()}
                        style={inputStyle(erroresReg.confirmar, true, true)} />
                      <BotonOjo visible={showRegConfirm} onClick={() => setShowRegConfirm(!showRegConfirm)} />
                    </div>
                    <ErrorTxt msg={erroresReg.confirmar} />
                  </div>

                  {/* CU_02.2.3: casilla desmarcada por defecto, con enlaces para leer cada documento */}
                  <div style={{ gridColumn: 'span 2', marginTop: 2 }}>
                    <label style={{ display: 'block', textAlign: 'center', fontSize: 12, lineHeight: 1.5, color: fg, cursor: 'pointer' }}>
                      <input type="checkbox" checked={regAcepta} onChange={(e) => { setRegAcepta(e.target.checked); setErrorAcepta(''); }}
                        style={{ width: 15, height: 15, accentColor: GOLD, verticalAlign: 'middle', margin: '0 6px 2px 0' }} />
                      Acepto los{' '}
                      <button type="button" onClick={() => setLeyendoDoc(TERMINOS_Y_CONDICIONES)} style={enlaceDocStyle}>términos</button>
                      {' '}y la{' '}
                      <button type="button" onClick={() => setLeyendoDoc(POLITICA_DATOS)} style={enlaceDocStyle}>política de datos personales</button>.
                    </label>
                    {errorAcepta && <ErrorTxt msg={errorAcepta} />}
                  </div>

                  <div style={{ gridColumn: 'span 2', marginTop: 2 }}>
                    <BotonPrincipal deshabilitado={!regAcepta}><UserPlus size={15} /> Crear cuenta</BotonPrincipal>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* ================= RECUPERAR CONTRASEÑA ================= */}
          {/* ================= PRIMER INGRESO: CREAR CONTRASEÑA ================= */}
          {view === 'primer' && sesionTemporal && (
            <div style={{ padding: '8px 0' }}>
              <Volver />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 4 }}>
                <ShieldCheck size={20} color={GOLD} />
                <h1 style={{ fontSize: 22, fontWeight: 800, color: fg, margin: 0 }}>Crea tu contraseña</h1>
              </div>
              <p style={{ fontSize: 13, color: subtle, margin: '0 0 18px', textAlign: 'center' }}>
                Hola {sesionTemporal.usuario.nombre}. Entraste con la contraseña temporal que te llegó al correo.
                Por seguridad, crea ahora tu propia contraseña para usar el sistema.
              </p>
              {errorPrimer && <Banner tipo="error" texto={errorPrimer} />}
              <form onSubmit={guardarPrimera} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label style={labelStyle}>Nueva contraseña *</label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <Lock size={15} color={subtle} style={{ position: 'absolute', left: 10 }} />
                    <input type={showPrimerNueva ? 'text' : 'password'} autoComplete="new-password" autoFocus maxLength={64} placeholder="••••••••" value={primerNueva}
                      onChange={(e) => { setPrimerNueva(e.target.value); setErrorPrimer(''); }}
                      style={inputStyle(primerNueva && validarContrasenaNueva(primerNueva), true, true)} />
                    <BotonOjo visible={showPrimerNueva} onClick={() => setShowPrimerNueva(!showPrimerNueva)} />
                  </div>
                  {primerNueva && <ErrorTxt msg={validarContrasenaNueva(primerNueva)} />}
                </div>
                <div>
                  <label style={labelStyle}>Confirmar contraseña *</label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <Lock size={15} color={subtle} style={{ position: 'absolute', left: 10 }} />
                    <input type={showPrimerConfirmar ? 'text' : 'password'} autoComplete="new-password" maxLength={64} placeholder="••••••••" value={primerConfirmar}
                      onChange={(e) => { setPrimerConfirmar(e.target.value); setErrorPrimer(''); }} onPaste={(e) => e.preventDefault()}
                      style={inputStyle(primerConfirmar && validarConfirmacion(primerNueva, primerConfirmar), true, true)} />
                    <BotonOjo visible={showPrimerConfirmar} onClick={() => setShowPrimerConfirmar(!showPrimerConfirmar)} />
                  </div>
                  {primerConfirmar && <ErrorTxt msg={validarConfirmacion(primerNueva, primerConfirmar)} />}
                </div>
                <BotonPrincipal deshabilitado={Boolean(validarContrasenaNueva(primerNueva) || validarConfirmacion(primerNueva, primerConfirmar))}>
                  <KeyRound size={15} /> Guardar mi contraseña y entrar
                </BotonPrincipal>
              </form>
            </div>
          )}

          {view === 'recover' && (
            <div style={{ padding: '8px 0' }}>
              <Volver />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 4 }}>
                <KeyRound size={18} color={GOLD} />
                <h1 style={{ fontSize: 24, fontWeight: 800, color: fg, margin: 0 }}>
                  {paso === 'nueva' ? 'Nueva contraseña' : 'Recuperar contraseña'}
                </h1>
              </div>
              <p style={{ fontSize: 13, color: subtle, margin: '0 0 24px', textAlign: 'center' }}>
                {paso === 'correo' && 'Escribe el correo de tu cuenta y te enviaremos un código de 6 dígitos.'}
                {paso === 'codigo' && <>Enviamos el código a <b style={{ color: fg }}>{recEmail.trim().toLowerCase()}</b>.</>}
                {paso === 'nueva' && 'Crea una contraseña nueva. Al guardarla se cerrará tu sesión en todos los dispositivos.'}
              </p>

              {errorRec && <Banner tipo="error" texto={errorRec} />}

              {paso === 'correo' && (
                <form onSubmit={pedirCodigo} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <label style={labelStyle}>Correo electrónico</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <Mail size={15} color={subtle} style={{ position: 'absolute', left: 10 }} />
                      <input type="email" autoComplete="email" autoFocus maxLength={100} placeholder="nombre@gmail.com" value={recEmail}
                        onChange={(e) => { setRecEmail(e.target.value); setErrorRec(''); }} style={inputStyle(null)} />
                    </div>
                  </div>
                  <BotonPrincipal><Mail size={15} /> Enviar código</BotonPrincipal>
                </form>
              )}

              {paso === 'codigo' && (
                <form onSubmit={verificar} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <input type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} placeholder="------" value={codigo}
                    onChange={(e) => { setCodigo(soloDigitos(e.target.value).slice(0, 6)); setErrorRec(''); }}
                    style={{ ...inputStyle(null, false), textAlign: 'center', fontSize: 28, letterSpacing: '0.5em', fontWeight: 800, padding: '12px 10px' }} />

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: venceEn > 0 ? subtle : DANGER }}>
                    <Timer size={14} />
                    {venceEn > 0 ? <>El código vence en <b style={{ color: venceEn <= 60 ? DANGER : fg }}>{mmss(venceEn)}</b></> : 'El código venció. Reenvía uno nuevo.'}
                  </div>

                  <BotonPrincipal deshabilitado={codigo.length !== 6 || venceEn === 0}><ShieldCheck size={15} /> Verificar código</BotonPrincipal>

                  <div style={{ textAlign: 'center', fontSize: 13, color: subtle }}>
                    ¿No te llegó?{' '}
                    <button type="button" onClick={reenviar} disabled={segReenvio > 0 || cargando} style={{
                      background: 'none', border: 'none', color: segReenvio > 0 ? subtle : GOLD, fontWeight: 700, padding: 0, fontFamily: FONT,
                      cursor: segReenvio > 0 ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4,
                    }}>
                      <RotateCw size={12} /> {segReenvio > 0 ? `Reenviar código en ${segReenvio}s` : 'Reenviar código'}
                    </button>
                  </div>
                  <button type="button" onClick={() => { setPaso('correo'); setCodigo(''); setErrorRec(''); }}
                    style={{ background: 'none', border: 'none', color: subtle, fontSize: 12, cursor: 'pointer', textDecoration: 'underline', fontFamily: FONT }}>
                    Usar otro correo
                  </button>
                </form>
              )}

              {paso === 'nueva' && (
                <form onSubmit={guardarNueva} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div>
                    <label style={labelStyle}>Nueva contraseña</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <Lock size={15} color={subtle} style={{ position: 'absolute', left: 10 }} />
                      <input type={showNueva ? 'text' : 'password'} autoComplete="new-password" autoFocus maxLength={64} placeholder="••••••••" value={nueva}
                        onChange={(e) => { setNueva(e.target.value); setErrorRec(''); }} style={inputStyle(nueva ? validarContrasenaNueva(nueva) : null, true, true)} />
                      <BotonOjo visible={showNueva} onClick={() => setShowNueva(!showNueva)} />
                    </div>
                    {nueva && <ErrorTxt msg={validarContrasenaNueva(nueva)} />}
                  </div>
                  <div>
                    <label style={labelStyle}>Confirmar nueva contraseña</label>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <Lock size={15} color={subtle} style={{ position: 'absolute', left: 10 }} />
                      <input type={showConfirmarNueva ? 'text' : 'password'} autoComplete="new-password" maxLength={64} placeholder="••••••••" value={confirmarNueva}
                        onChange={(e) => { setConfirmarNueva(e.target.value); setErrorRec(''); }} onPaste={(e) => e.preventDefault()} style={inputStyle(null, true, true)} />
                      <BotonOjo visible={showConfirmarNueva} onClick={() => setShowConfirmarNueva(!showConfirmarNueva)} />
                    </div>
                    {confirmarNueva && <ErrorTxt msg={validarConfirmacion(nueva, confirmarNueva)} />}
                  </div>
                  <BotonPrincipal><KeyRound size={15} /> Guardar contraseña</BotonPrincipal>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
      </main>

      {/* Leer los términos o la política de datos desde el registro */}
      {leyendoDoc && <DocumentoLegalModal doc={leyendoDoc} dark={isDark} onClose={() => setLeyendoDoc(null)} />}
    </div>
  );
};
