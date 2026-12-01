import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText, Plus, Trash2, UploadCloud, Save, ArrowLeft, ToggleLeft, ToggleRight, Box, Search, Eye, Pencil, X, AlertTriangle,
  CheckCircle2, XCircle, History, Loader2, Factory, Truck, Clock
} from 'lucide-react';
import { toast } from 'sonner';
import { mensajeError } from '../../../shared/utils/api';
import { coincideBusqueda } from '../../../shared/utils/busqueda';
import { exportarExcel, subtituloExportacion } from '../../../shared/utils/excel';
import { ACEPTA_ARCHIVOS, errorArchivo, urlArchivo } from '../../../shared/utils/archivos';
import {
  remisionService,
  type EstadoRemision,
  type Remision,
} from '../services/remisionService';
import { seguimientoService, type Seguimiento } from '../../produccion/services/seguimientoService';
import { clienteService, type Cliente } from '../../usuarios/services/clienteService';
import { obtenerUsuario } from '../../auth/services/authService';
import { puedeVer } from '../../auth/utils/permisos';
import { ConfirmDialog, Modal as ModalUi, ModuleHeader, fechaHora } from '../../produccion/components/ui';
import { entregaService } from '../services/entregaService';
import {
  UNIDADES_INSUMO, cargarSugerenciasInsumos, requiereEspecificacion, MAX_INSUMOS_POR_REMISION, MAX_CANTIDAD_INSUMO, separarNombre, unirNombre,
} from '../../compras/utils/insumosEnviados';

// ==========================================
// PALETA DE COLORES Y ESTILOS BASE
// ==========================================
const GOLD         = "#C9A227";
const GOLD_LIGHT   = "#E6B84A";
const DANGER       = "#DC3545";
const DANGER_BG    = "#FDECEA";
const SUCCESS      = "#28A745";
const INFO         = "#4A90E2";
const WARNING      = "#FD7E14";
const WARNING_BG   = "#FFF3E0";
const PURPLE       = "#7C4DFF";

// Mismos estados que la base de datos (tb_remision.estado)
const ESTADOS_STYLES: Record<EstadoRemision, { bg: string; color: string }> = {
  "Pendiente":     { bg: WARNING_BG, color: WARNING },
  "Aprobada":      { bg: `${INFO}20`, color: INFO },
  "Rechazada":     { bg: DANGER_BG, color: DANGER },
  "En producción": { bg: `${PURPLE}20`, color: PURPLE },
  "Terminada":     { bg: `${SUCCESS}20`, color: SUCCESS },
  "Entregada":     { bg: `${GOLD}25`, color: GOLD },
};
const estiloEstado = (estado: string) => ESTADOS_STYLES[estado as EstadoRemision] ?? { bg: '#EEE', color: '#555' };

const TALLAS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Única'];

// TEMPORAL mientras no hay login de clientes: el NIT del "cliente actual" se guarda aquí

// ==========================================
// INTERFACES (formulario)
// ==========================================
interface RemisionProps {
  dark?: boolean;
  rolInicial?: 'ADMIN' | 'CLIENTE';
}

interface DetallePieza {
  nombre: string;
  talla: string;
  cantidad: number;
}

interface InsumoForm {
  nombre: string;          // insumo (ej. "Hilo")
  especificacion: string;  // color, tamaño, metros... (ej. "negro 45 m")
  cantidad: number;
  unidad: string;
}

const hoy = () => new Date().toISOString().split('T')[0];
const pesos = (n: number) => `$${Number(n || 0).toLocaleString('es-CO')}`;


// ==========================================
// COMPONENTES REUTILIZABLES
// ==========================================
export const IdBadge: React.FC<{ id: string }> = ({ id }) => (
  <span style={{
    background: GOLD + "1F", color: GOLD,
    fontFamily: "monospace", fontWeight: 700, fontSize: 11,
    padding: "3px 8px", borderRadius: 6, display: "inline-flex"
  }}>
    {id}
  </span>
);

export const ActionCircleBtn: React.FC<{
  variant?: 'blue' | 'gold' | 'danger' | 'success';
  onClick: () => void;
  children: React.ReactNode;
  title?: string;
  disabled?: boolean;
}> = ({ variant = 'gold', onClick, children, title, disabled = false }) => {
  let borderColor = disabled ? '#9A9A9A' : GOLD;
  let iconColor = disabled ? '#9A9A9A' : GOLD;

  if (variant === 'blue' && !disabled) { borderColor = INFO; iconColor = INFO; } 
  else if (variant === 'danger' && !disabled) { borderColor = DANGER; iconColor = DANGER; }
  else if (variant === 'success' && !disabled) { borderColor = '#28A745'; iconColor = '#28A745'; }

  return (
    <button
      onClick={onClick} title={title} disabled={disabled}
      style={{
        width: 32, height: 32, borderRadius: '50%', backgroundColor: 'transparent', 
        border: `1.5px solid ${borderColor}`, color: iconColor, 
        cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        transition: 'all 0.2s'
      }}
    >
      {children}
    </button>
  );
};

export const Modal: React.FC<{
  title: string; icon?: React.ReactNode; onClose: () => void; dark?: boolean; maxWidth?: string; children: React.ReactNode;
}> = ({ title, icon, onClose, dark, maxWidth = "650px", children }) => {
  const cardBg = dark ? '#1E1E1E' : '#FFFFFF';
  const fg = dark ? '#F8F9FA' : '#121212';
  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 24 }}>
      <div style={{ width: '100%', maxWidth, borderRadius: 16, backgroundColor: cardBg, border: `1px solid ${GOLD}40`, boxShadow: '0 25px 50px rgba(0,0,0,0.25)', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ height: 3, background: `linear-gradient(to right, ${GOLD}, ${GOLD_LIGHT}, transparent)` }} />
        <div style={{ padding: '16px 24px', borderBottom: `1px solid ${GOLD}25`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {icon}
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: fg, fontFamily: 'Montserrat, sans-serif' }}>{title}</h3>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B6B6B' }}><X size={18} /></button>
        </div>
        <div style={{ padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>{children}</div>
      </div>
    </div>
  );
};

// ==========================================
// COMPONENTE PRINCIPAL: RemisionesView
// ==========================================
export const RemisionesView: React.FC<RemisionProps> = ({ dark = false, rolInicial }) => {
  // El modo sale de la sesión: un cliente solo ve y crea SUS remisiones; el personal del taller las gestiona todas.
  const usuarioSesion = obtenerUsuario();
  const esCliente = usuarioSesion?.tipo === 'Cliente';
  const [rolActivo] = useState<'ADMIN' | 'CLIENTE'>(rolInicial ?? (esCliente ? 'CLIENTE' : 'ADMIN'));
  const [vistaActual, setVistaActual] = useState<'listado' | 'formulario'>('listado');
  const [modalDetalle, setModalDetalle] = useState<Remision | null>(null);
  // Línea de tiempo del seguimiento de estados (botón "Seguimiento" de cada fila)
  const [lineaTiempo, setLineaTiempo] = useState<{ id: string; pasos: Seguimiento[] | null } | null>(null);

  // Modales de confirmación
  const [idParaEliminar, setIdParaEliminar] = useState<string | null>(null);
  const [rechazo, setRechazo] = useState<{ id: string; motivo: string } | null>(null);
  // Aprobar = enviar a producción: al confirmar, la producción se crea sola en "Por asignar"
  const [confirmAprobar, setConfirmAprobar] = useState<Remision | null>(null);
  const [enviando, setEnviando] = useState(false);
  // "Enviar a remisión de entrega": cuando producción la deja Terminada
  const [enviarEntrega, setEnviarEntrega] = useState<Remision | null>(null);
  const puedeEntregar = !esCliente && puedeVer(usuarioSesion, 'remisionEntrega');

  const [remisionEnEdicion, setRemisionEnEdicion] = useState<string | null>(null);

  const bg = dark ? "#121212" : "#F8F9FA";
  const fg = dark ? "#F8F9FA" : "#121212";
  const cardBg = dark ? "#1E1E1E" : "#FFFFFF";
  const inputBg = dark ? "#2A2A2A" : "#F3F3F5";
  const borderNormal = dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
  const subtle = dark ? "#9A9A9A" : "#6B6B6B";

  // ---------- Datos de la API ----------
  const [remisiones, setRemisiones] = useState<Remision[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  // NIT del cliente con sesión (ya no se elige a mano)
  const nitSesion = esCliente ? usuarioSesion?.id ?? '' : '';

  useEffect(() => {
    const cargar = async () => {
      try {
        // La lista de clientes solo la necesita el personal (para registrar remisiones a nombre de un cliente)
        const [lista, listaClientes] = await Promise.all([
          remisionService.listar(),
          esCliente ? Promise.resolve([] as Cliente[]) : clienteService.listar('Activo'),
        ]);
        setRemisiones(lista);
        setClientes(listaClientes);
      } catch (error) {
        toast.error(`No se pudieron cargar las remisiones: ${mensajeError(error)}`);
      } finally {
        setCargando(false);
      }
    };
    cargar();
  }, []);

  const reemplazarEnLista = (rem: Remision) =>
    setRemisiones(prev => prev.some(r => r.id_remision === rem.id_remision)
      ? prev.map(r => r.id_remision === rem.id_remision ? rem : r)
      : [rem, ...prev]);

  // ---------- Formulario ----------
  const [busqueda, setBusqueda] = useState('');

  const [fichaTecnica, setFichaTecnica] = useState<File | null>(null);
  const [nombreArchivoFicha, setNombreArchivoFicha] = useState<string>('');

  const [fechaRecibo, setFechaRecibo] = useState(hoy());
  const [fechaEntrega, setFechaEntrega] = useState('');
  const [nit, setNit] = useState('');
  const [costoPrenda, setCostoPrenda] = useState<number | ''>('');
  const [habilitarInsumos, setHabilitarInsumos] = useState(false);
  const [detalles, setDetalles] = useState<DetallePieza[]>([{ nombre: '', talla: 'S', cantidad: 0 }]);
  const [insumosEnviados, setInsumosEnviados] = useState<InsumoForm[]>([]);
  const [sugerenciasInsumos, setSugerenciasInsumos] = useState<string[]>([]);

  // Sugerencias para el buscador de insumos (catálogo del taller + insumos comunes)
  useEffect(() => {
    if (habilitarInsumos && sugerenciasInsumos.length === 0) cargarSugerenciasInsumos().then(setSugerenciasInsumos);
  }, [habilitarInsumos]);

  // El total lo vuelve a calcular la base de datos; aquí solo se muestra
  const totalPrendas = detalles.reduce((s, d) => s + (Number(d.cantidad) || 0), 0);

  // ---------- Validaciones en tiempo real ----------
  // Cada campo se revisa mientras se escribe: apenas se toca, si algo está mal se marca en rojo
  // con el motivo debajo. Al pulsar "Enviar" se marcan de una vez todos los que falten.
  const [tocados, setTocados] = useState<Record<string, boolean>>({});
  const [intentoEnviar, setIntentoEnviar] = useState(false);
  const [errorFicha, setErrorFicha] = useState<string | null>(null);
  const tocar = (campo: string) => setTocados(prev => (prev[campo] ? prev : { ...prev, [campo]: true }));
  const limpiarValidaciones = () => { setTocados({}); setIntentoEnviar(false); setErrorFicha(null); };

  const errores = useMemo(() => {
    const e: Record<string, string> = {};

    // Información general
    if (!nit) e.cliente = 'Seleccione el cliente de la remisión.';
    const costo = Number(costoPrenda);
    if (costoPrenda === '') e.costo = 'Ingrese el costo por prenda.';
    else if (!Number.isFinite(costo) || costo <= 0) e.costo = 'El costo debe ser mayor a 0.';
    else if (costo >= 100000000) e.costo = 'El costo máximo es $99.999.999.';
    else if (Math.abs(Math.round(costo * 100) - costo * 100) > 1e-6) e.costo = 'Use máximo 2 decimales.';
    if (!fechaRecibo) e.fechaRecibo = 'Ingrese la fecha de creación.';
    else if (!remisionEnEdicion && fechaRecibo > hoy()) e.fechaRecibo = 'La fecha de creación no puede ser futura.';
    if (!fechaEntrega) e.fechaEntrega = 'Ingrese la fecha de entrega esperada.';
    else if (fechaRecibo && fechaEntrega < fechaRecibo) e.fechaEntrega = 'Debe ser igual o posterior a la fecha de creación.';
    if (errorFicha) e.ficha = errorFicha;
    else if (!fichaTecnica && !nombreArchivoFicha) e.ficha = 'La ficha técnica es obligatoria (PDF o imagen, máx. 5 MB).';

    // Detalle de prendas
    const clave = (d: DetallePieza) => `${d.nombre.trim().toLowerCase()}|${d.talla.toLowerCase()}`;
    const repetidas: Record<string, number> = {};
    detalles.forEach(d => { if (d.nombre.trim()) repetidas[clave(d)] = (repetidas[clave(d)] ?? 0) + 1; });
    detalles.forEach((d, i) => {
      const nombre = d.nombre.trim();
      if (!nombre) e[`det-${i}-nombre`] = 'Escriba el nombre de la prenda.';
      else if (nombre.length < 2) e[`det-${i}-nombre`] = 'Mínimo 2 caracteres.';
      else if (!/[a-záéíóúüñ]/i.test(nombre)) e[`det-${i}-nombre`] = 'El nombre debe tener letras.';
      else if (repetidas[clave(d)] > 1) e[`det-${i}-talla`] = `«${nombre}» talla ${d.talla} está repetida: sume las cantidades en una sola línea.`;
      const cantidad = Number(d.cantidad);
      if (!cantidad) e[`det-${i}-cantidad`] = 'Ingrese la cantidad.';
      else if (!Number.isInteger(cantidad) || cantidad <= 0) e[`det-${i}-cantidad`] = 'Debe ser un número entero mayor a 0.';
      else if (cantidad > 100000) e[`det-${i}-cantidad`] = 'Máximo 100.000 prendas por línea.';
    });

    // Insumos enviados (solo si se habilitaron)
    if (habilitarInsumos) {
      if (insumosEnviados.length === 0) e.insumos = 'Agregue al menos un insumo o desactive esta opción.';
      else if (insumosEnviados.length > MAX_INSUMOS_POR_REMISION) e.insumos = `Máximo ${MAX_INSUMOS_POR_REMISION} insumos por remisión.`;
      insumosEnviados.forEach((ins, i) => {
        const nombre = ins.nombre.trim();
        if (!nombre) e[`ins-${i}-nombre`] = 'Escriba o elija el insumo.';
        else if (!/[a-záéíóúüñ]/i.test(nombre)) e[`ins-${i}-nombre`] = 'El insumo debe tener letras.';
        if (requiereEspecificacion(ins.unidad) && !ins.especificacion.trim())
          e[`ins-${i}-espec`] = `Obligatoria cuando la unidad es ${ins.unidad} (color, tamaño...).`;
        else if (unirNombre(ins.nombre, ins.especificacion).length > 100)
          e[`ins-${i}-espec`] = 'Insumo y especificación: máximo 100 caracteres en total.';
        const cantidad = Number(ins.cantidad);
        if (!cantidad) e[`ins-${i}-cantidad`] = 'Ingrese la cantidad.';
        else if (!Number.isInteger(cantidad) || cantidad <= 0) e[`ins-${i}-cantidad`] = 'Entero mayor a 0.';
        else if (cantidad > MAX_CANTIDAD_INSUMO) e[`ins-${i}-cantidad`] = `Máximo ${MAX_CANTIDAD_INSUMO.toLocaleString('es-CO')} por insumo.`;
      });
    }
    return e;
  }, [nit, costoPrenda, fechaRecibo, fechaEntrega, fichaTecnica, nombreArchivoFicha, errorFicha,
      detalles, habilitarInsumos, insumosEnviados, remisionEnEdicion]);

  /** Error del campo, solo si ya se tocó o si ya se intentó enviar. */
  const errorDe = (campo: string) => (intentoEnviar || tocados[campo] ? errores[campo] : undefined);
  /** Estilo del campo: borde rojo si tiene error. */
  const conError = (estilo: React.CSSProperties, ...campos: string[]): React.CSSProperties =>
    campos.some(c => errorDe(c)) ? { ...estilo, border: `1px solid ${DANGER}`, boxShadow: `0 0 0 3px ${DANGER}22` } : estilo;
  /** Mensaje en rojo debajo del campo. */
  const mensajeDe = (...campos: string[]) => {
    const mensaje = campos.map(c => errorDe(c)).find(Boolean);
    return mensaje ? (
      <div role="alert" style={{ color: DANGER, fontSize: 11, fontWeight: 600, marginTop: 5, display: 'flex', alignItems: 'flex-start', gap: 4, lineHeight: 1.35 }}>
        <AlertTriangle size={12} style={{ flexShrink: 0, marginTop: 1 }} /> <span>{mensaje}</span>
      </div>
    ) : null;
  };
  /** Marca para ubicar el primer campo con error al enviar. */
  const marca = (...campos: string[]) => ({ 'data-error': campos.some(c => errorDe(c)) ? 'true' : undefined });

  const resetForm = () => {
    limpiarValidaciones();
    setRemisionEnEdicion(null);
    setFechaEntrega('');
    setCostoPrenda('');
    setDetalles([{ nombre: '', talla: 'S', cantidad: 0 }]);
    setHabilitarInsumos(false);
    setInsumosEnviados([]);
    setFichaTecnica(null);
    setNombreArchivoFicha('');
  };

  const handleNuevaRemision = () => {
    resetForm();
    setNit(rolActivo === 'CLIENTE' ? nitSesion : '');
    setFechaRecibo(hoy());
    setVistaActual('formulario');
  };

  const handleEditarRemision = (remision: Remision) => {
    limpiarValidaciones();
    setRemisionEnEdicion(remision.id_remision);
    setNit(remision.nit_cliente);
    setFechaRecibo(remision.fecha_recibo);
    setFechaEntrega(remision.fecha_entrega ?? '');
    setCostoPrenda(remision.costo_prenda);
    setHabilitarInsumos(remision.insumos.length > 0);
    setDetalles(remision.detalles.map(d => ({ nombre: d.nombre_de_la_pieza, talla: d.talla, cantidad: d.cantidad })));
    setInsumosEnviados(remision.insumos.map(i => {
      const { insumo, especificacion } = separarNombre(i.nombre);
      return { nombre: insumo, especificacion, cantidad: i.cantidad, unidad: i.unidad };
    }));
    setNombreArchivoFicha(remision.ficha_tecnica_url ? remision.ficha_tecnica_nombre : '');
    setFichaTecnica(null);
    setVistaActual('formulario');
  };

  const seleccionarFicha = (archivo: File | null) => {
    tocar('ficha');
    if (archivo) {
      const error = errorArchivo(archivo);
      setErrorFicha(error ? `${archivo.name}: ${error}` : null);
      if (error) { setFichaTecnica(null); return; }
    } else {
      setErrorFicha(null);
    }
    setFichaTecnica(archivo);
  };

  const handleSaveRemision = async () => {
    // Si algo está mal no se envía: se marcan en rojo todos los campos y se lleva al primero
    const pendientes = Object.keys(errores).length;
    if (pendientes > 0) {
      setIntentoEnviar(true);
      toast.error(pendientes === 1
        ? 'Hay 1 campo por corregir. Está marcado en rojo.'
        : `Hay ${pendientes} campos por corregir. Están marcados en rojo.`);
      window.setTimeout(() => {
        const primero = document.querySelector<HTMLElement>('[data-error="true"]');
        primero?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (primero && 'focus' in primero) primero.focus({ preventScroll: true });
      }, 60);
      return;
    }
    const insumos = habilitarInsumos ? insumosEnviados : [];

    const datos = {
      ficha_tecnica_nombre: fichaTecnica ? fichaTecnica.name : nombreArchivoFicha,
      fecha_recibo: fechaRecibo,
      fecha_entrega: fechaEntrega,
      costo_prenda: Number(costoPrenda),
      detalles: detalles.map(d => ({ nombre_de_la_pieza: d.nombre.trim(), talla: d.talla, cantidad: Number(d.cantidad) })),
      insumos: insumos.map(i => ({ nombre: unirNombre(i.nombre, i.especificacion), cantidad: Number(i.cantidad), unidad: i.unidad })),
    };

    setGuardando(true);
    try {
      let rem = remisionEnEdicion
        ? await remisionService.actualizar(remisionEnEdicion, datos)
        : await remisionService.crear({ ...datos, nit_cliente: nit });

      // La ficha se sube después de guardar los datos (va como archivo, no como JSON)
      if (fichaTecnica) {
        try {
          rem = await remisionService.subirFicha(rem.id_remision, fichaTecnica, true);
        } catch (error) {
          toast.warning(`La remisión ${rem.id_remision} se guardó, pero la ficha no se pudo subir: ${mensajeError(error)}. Edítela para intentarlo de nuevo.`);
        }
      }
      reemplazarEnLista(rem);
      toast.success(remisionEnEdicion
        ? `Remisión ${rem.id_remision} actualizada correctamente.`
        : `Remisión ${rem.id_remision} creada. Queda Pendiente de aprobación.`);
      setVistaActual('listado');
      resetForm();
    } catch (error) {
      toast.error(mensajeError(error));
    } finally {
      setGuardando(false);
    }
  };

  // ---------- Acciones del administrador ----------
  /**
   * Aprobar la remisión la envía directo a producción: la base de datos crea la producción
   * "Por asignar" con sus tallas y la remisión queda "En producción".
   */
  const aprobar = async () => {
    if (!confirmAprobar) return;
    const id = confirmAprobar.id_remision;
    setEnviando(true);
    try {
      await remisionService.aprobar(id);
      reemplazarEnLista(await remisionService.obtener(id));
      toast.success(`Remisión ${id} aprobada y enviada a producción: ya está lista para asignar (Por asignar).`);
      setConfirmAprobar(null);
    } catch (error) {
      toast.error(mensajeError(error));
    } finally {
      setEnviando(false);
    }
  };

  /** Crea la remisión de entrega (precio y fecha los pone el sistema); la remisión pasa a "Entregada". */
  const confirmarEnviarEntrega = async () => {
    if (!enviarEntrega) return;
    setEnviando(true);
    try {
      const ent = await entregaService.crear({ id_remision: enviarEntrega.id_remision });
      reemplazarEnLista(await remisionService.obtener(enviarEntrega.id_remision));
      toast.success(`Remisión ${ent.id_remision} enviada a remisión de entrega (${ent.id_entrega}). Ya puede subir la remisión firmada y la factura.`);
      setEnviarEntrega(null);
    } catch (error) {
      toast.error(mensajeError(error));
    } finally {
      setEnviando(false);
    }
  };

  const confirmarRechazo = async () => {
    if (!rechazo) return;
    if (rechazo.motivo.trim().length < 3) {
      toast.error('Escriba el motivo del rechazo.');
      return;
    }
    try {
      reemplazarEnLista(await remisionService.rechazar(rechazo.id, rechazo.motivo.trim()));
      toast.success(`Remisión ${rechazo.id} rechazada.`);
      setRechazo(null);
    } catch (error) {
      toast.error(mensajeError(error));
    }
  };

  const confirmarEliminacion = async () => {
    if (!idParaEliminar) return;
    try {
      await remisionService.eliminar(idParaEliminar);
      setRemisiones(prev => prev.filter(r => r.id_remision !== idParaEliminar));
      toast.success('Remisión eliminada.');
    } catch (error) {
      toast.error(mensajeError(error));
    } finally {
      setIdParaEliminar(null);
    }
  };

  const verDetalle = (rem: Remision) => setModalDetalle(rem);

  const verSeguimiento = async (rem: Remision) => {
    setLineaTiempo({ id: rem.id_remision, pasos: null });
    try {
      const pasos = await seguimientoService.historialRemision(rem.id_remision);
      setLineaTiempo(actual => actual?.id === rem.id_remision ? { id: rem.id_remision, pasos } : actual);
    } catch (error) {
      toast.error(`No se pudo cargar el seguimiento: ${mensajeError(error)}`);
      setLineaTiempo(null);
    }
  };

  // ---------- Filtro y paginación ----------
  const datosMostrar = rolActivo === 'CLIENTE' ? remisiones.filter(r => r.nit_cliente === nitSesion) : remisiones;
  const remisionesFiltradas = useMemo(() => {
    // Busca en todos los campos de la remisión (columnas de la tabla y lo que se ve en el detalle)
    return datosMostrar.filter(r => coincideBusqueda(busqueda, [
      r.id_remision, r.cliente, r.nit_cliente,
      r.fecha_recibo, r.fecha_entrega,
      r.total_prendas, r.costo_prenda, r.costo_total,
      r.insumos_enviados ? 'Sí' : 'No', r.estado,
      r.ficha_tecnica_nombre, r.observaciones,
      r.detalles.map(d => `${d.nombre_de_la_pieza} ${d.talla} ${d.cantidad}`),
      r.insumos.map(i => `${i.nombre} ${i.cantidad} ${i.unidad}`),
    ]));
  }, [datosMostrar, busqueda]);

  /** Exporta las remisiones de la tabla (con la búsqueda aplicada, todas las páginas). */
  const descargarExcel = () => exportarExcel({
    archivo: rolActivo === 'ADMIN' ? 'remisiones' : 'mis_remisiones',
    hoja: 'Remisiones',
    titulo: rolActivo === 'ADMIN' ? 'Remisiones' : 'Mis remisiones',
    subtitulo: subtituloExportacion(busqueda, remisionesFiltradas.length),
    filas: remisionesFiltradas,
    columnas: [
      { titulo: 'ID remisión', valor: r => r.id_remision },
      ...(rolActivo === 'ADMIN' ? [
        { titulo: 'Cliente', valor: (r: Remision) => r.cliente },
        { titulo: 'NIT', valor: (r: Remision) => r.nit_cliente },
      ] : []),
      { titulo: 'Fecha de recibo', valor: r => r.fecha_recibo, tipo: 'fecha' },
      { titulo: 'Fecha de entrega', valor: r => r.fecha_entrega, tipo: 'fecha' },
      { titulo: 'Ficha técnica', valor: r => r.ficha_tecnica_nombre },
      { titulo: 'Prendas (pieza · talla · cantidad)', valor: r => r.detalles.map(d => `${d.nombre_de_la_pieza} · ${d.talla} · ${d.cantidad}`).join('\n'), ancho: 40 },
      { titulo: 'Total prendas', valor: r => r.total_prendas, tipo: 'numero' },
      { titulo: 'Costo por prenda', valor: r => r.costo_prenda, tipo: 'pesos' },
      { titulo: 'Costo total', valor: r => r.costo_total, tipo: 'pesos' },
      { titulo: 'Insumos enviados', valor: r => r.insumos.length ? r.insumos.map(i => `${i.nombre}: ${i.cantidad} ${i.unidad}`).join('\n') : 'No', ancho: 36 },
      { titulo: 'Estado', valor: r => r.estado },
      { titulo: 'Observaciones', valor: r => r.observaciones, ancho: 40 },
    ],
  });

  const [currentPage, setCurrentPage] = useState(1);
  useEffect(() => { setCurrentPage(1); }, [busqueda, rolActivo, nitSesion]);
  const itemsPerPage = 8;
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = remisionesFiltradas.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(remisionesFiltradas.length / itemsPerPage);
  // Si se borran registros y la página actual queda vacía, vuelve a la última que tenga datos
  useEffect(() => { if (currentPage > Math.max(totalPages, 1)) setCurrentPage(Math.max(totalPages, 1)); }, [totalPages, currentPage]);

  const inputEstilo: React.CSSProperties = { width: '100%', padding: '10px 14px', borderRadius: 8, fontSize: 13, backgroundColor: inputBg, color: fg, border: `1px solid ${borderNormal}`, outline: 'none', boxSizing: 'border-box' };

  // ==========================================
  // RENDER DE VISTA 1: LISTADO
  // ==========================================
  if (vistaActual === 'listado') {
    return (
      <div style={{ backgroundColor: bg, color: fg, minHeight: '100vh', padding: 24, fontFamily: 'Montserrat, sans-serif' }}>

        <ModuleHeader
          title={rolActivo === 'ADMIN' ? 'Remisiones' : 'Mis remisiones'}
          subtitle={rolActivo === 'ADMIN' ? 'Aprueba o rechaza las remisiones de todos los clientes.' : 'Consulta el estado de tus envíos y crea nuevas remisiones.'}
          search={busqueda}
          onSearch={setBusqueda}
          excel={{ onClick: descargarExcel, cantidad: remisionesFiltradas.length }}
          onAdd={handleNuevaRemision}
          addLabel="Nueva remisión"
          addDisabled={rolActivo === 'CLIENTE' && !nitSesion}
          dark={dark}
        />

        <div style={{ borderRadius: 12, overflow: 'auto', border: `1px solid ${borderNormal}`, background: cardBg }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: dark ? '#252525' : '#FAFAFA', borderBottom: `2px solid ${GOLD}` }}>
                {['ID', rolActivo === 'ADMIN' ? 'CLIENTE' : '', 'FECHA CREACIÓN', 'FECHA ENTREGA', 'TOTAL PRENDAS', 'COSTO TOTAL', 'INSUMOS ENVIADOS', 'ESTADO', 'ACCIONES'].filter(Boolean).map(h => (
                  <th key={h} style={{ fontSize: 10, fontWeight: 700, color: GOLD, padding: '12px 14px' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: 32, color: subtle }}><Loader2 size={18} style={{ verticalAlign: 'middle', marginRight: 8 }} />Cargando remisiones...</td></tr>
              ) : remisionesFiltradas.length === 0 ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: 32, color: subtle }}>No hay remisiones registradas.</td></tr>
              ) : (
                currentItems.map(rem => {
                  const st = estiloEstado(rem.estado);
                  return (
                  <tr key={rem.id_remision} style={{ borderBottom: `1px solid ${borderNormal}` }}>
                    <td style={{ padding: '12px 14px' }}><IdBadge id={rem.id_remision} /></td>
                    {rolActivo === 'ADMIN' && (
                      <td style={{ padding: '12px 14px', fontSize: 12 }}>
                        <div style={{ fontWeight: 700 }}>{rem.cliente}</div>
                        <div style={{ fontSize: 11, color: subtle }}>{rem.nit_cliente}</div>
                      </td>
                    )}
                    <td style={{ padding: '12px 14px', fontSize: 11, color: subtle }}>{rem.fecha_recibo}</td>
                    <td style={{ padding: '12px 14px', fontSize: 11, color: subtle }}>{rem.fecha_entrega ?? '—'}</td>
                    <td style={{ padding: '12px 14px', fontSize: 12, fontWeight: 700 }}>{rem.total_prendas}</td>
                    <td style={{ padding: '12px 14px', fontSize: 12, fontWeight: 600 }}>{pesos(rem.costo_total)}</td>
                    <td style={{ padding: '12px 14px', fontSize: 12 }}>{rem.insumos_enviados ? 'Sí' : 'No'}</td>
                    <td style={{ padding: '12px 14px' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 999, backgroundColor: st.bg, color: st.color, whiteSpace: 'nowrap' }}>{rem.estado}</span>
                    </td>

                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <ActionCircleBtn variant="blue" onClick={() => verDetalle(rem)} title="Ver Detalle"><Eye size={14} /></ActionCircleBtn>
                        <ActionCircleBtn variant="gold" onClick={() => verSeguimiento(rem)} title="Seguimiento de estados"><History size={14} /></ActionCircleBtn>
                        <ActionCircleBtn variant="gold" onClick={() => handleEditarRemision(rem)} title="Editar (solo Pendiente)" disabled={rem.estado !== 'Pendiente'}><Pencil size={14} /></ActionCircleBtn>
                        {rolActivo === 'ADMIN' && (
                          <>
                            <ActionCircleBtn variant="blue" onClick={() => setConfirmAprobar(rem)} title="Aprobar y enviar a producción" disabled={rem.estado !== 'Pendiente'}><CheckCircle2 size={14} /></ActionCircleBtn>
                            {puedeEntregar && (
                              <ActionCircleBtn variant="success" onClick={() => setEnviarEntrega(rem)} title={rem.estado === 'Entregada' ? 'Ya se envió a remisión de entrega' : 'Enviar a remisión de entrega (solo Terminada)'} disabled={rem.estado !== 'Terminada'}><Truck size={14} /></ActionCircleBtn>
                            )}
                            <ActionCircleBtn variant="danger" onClick={() => setRechazo({ id: rem.id_remision, motivo: '' })} title="Rechazar" disabled={rem.estado !== 'Pendiente' && rem.estado !== 'Aprobada'}><XCircle size={14} /></ActionCircleBtn>
                            <ActionCircleBtn variant="danger" onClick={() => setIdParaEliminar(rem.id_remision)} title="Eliminar (Pendiente o Rechazada)" disabled={rem.estado !== 'Pendiente' && rem.estado !== 'Rechazada'}><Trash2 size={14} /></ActionCircleBtn>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )})
              )}
            </tbody>
          </table>
        </div>

        {/* CONTROLES DE PAGINACIÓN */}
        {/* La paginación solo aparece cuando hay más registros de los que caben en una página (8) */}
        {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, padding: '0 8px' }}>
          <span style={{ fontSize: 12, color: subtle, fontFamily: 'Montserrat, sans-serif' }}>
            Mostrando de {remisionesFiltradas.length === 0 ? 0 : indexOfFirstItem + 1} a {Math.min(indexOfLastItem, remisionesFiltradas.length)} de {remisionesFiltradas.length} registros
          </span>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              style={{
                padding: '6px 12px', borderRadius: 6, border: `1px solid ${borderNormal}`,
                background: currentPage === 1 ? (dark ? '#1a1a1a' : '#f5f5f5') : 'transparent',
                color: currentPage === 1 ? subtle : fg,
                cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                fontFamily: 'Montserrat, sans-serif', fontSize: 13, fontWeight: 600
              }}
            >
              Anterior
            </button>

            <span style={{ fontSize: 13, fontWeight: 700, color: fg, fontFamily: 'Montserrat, sans-serif', padding: '0 8px' }}>
              Página {currentPage} de {totalPages || 1}
            </span>

            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              disabled={currentPage === totalPages || totalPages === 0}
              style={{
                padding: '6px 12px', borderRadius: 6, border: `1px solid ${borderNormal}`,
                background: (currentPage === totalPages || totalPages === 0) ? (dark ? '#1a1a1a' : '#f5f5f5') : 'transparent',
                color: (currentPage === totalPages || totalPages === 0) ? subtle : fg,
                cursor: (currentPage === totalPages || totalPages === 0) ? 'not-allowed' : 'pointer',
                fontFamily: 'Montserrat, sans-serif', fontSize: 13, fontWeight: 600
              }}
            >
              Siguiente
            </button>
          </div>
        </div>
        )}

        {/* MODAL DE CONFIRMACIÓN DE ELIMINACIÓN */}
        {idParaEliminar && (
          <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 24 }}>
            <div style={{ background: '#1E1E1E', borderRadius: 16, width: '100%', maxWidth: 420, padding: 32, textAlign: 'center', border: `1px solid rgba(255,255,255,0.08)`, boxShadow: '0 20px 40px rgba(0,0,0,0.6)' }}>
              <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#FEE2E2', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', color: DANGER }}>
                <AlertTriangle size={32} />
              </div>
              <h3 style={{ fontSize: 20, fontWeight: 800, color: '#F8F9FA', margin: '0 0 12px' }}>¿Eliminar la remisión {idParaEliminar}?</h3>
              <div style={{ background: '#FDEDED', color: DANGER, padding: '12px 16px', borderRadius: 10, fontSize: 13, fontWeight: 600, marginBottom: 24, border: '1px solid #FCA5A5' }}>
                Se eliminarán también sus prendas, los insumos enviados y su historial de estados.
              </div>
              <div style={{ display: 'flex', gap: 12 }}>
                <button onClick={() => setIdParaEliminar(null)} style={{ flex: 1, backgroundColor: '#2A2A2A', color: '#F8F9FA', border: 'none', borderRadius: 10, padding: '12px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                  Cancelar
                </button>
                <button onClick={confirmarEliminacion} style={{ flex: 1, backgroundColor: DANGER, color: '#FFF', border: 'none', borderRadius: 10, padding: '12px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                  Sí, eliminar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL DE RECHAZO (pide el motivo) */}
        {rechazo && (
          <Modal title={`Rechazar remisión ${rechazo.id}`} icon={<XCircle size={18} color={DANGER} />} onClose={() => setRechazo(null)} dark={dark} maxWidth="480px">
            <label style={{ fontSize: 11, fontWeight: 700, color: subtle }}>MOTIVO DEL RECHAZO <span style={{ color: DANGER }}>*</span></label>
            <textarea value={rechazo.motivo} onChange={(e) => setRechazo({ ...rechazo, motivo: e.target.value })} rows={4} maxLength={500} placeholder="Ej. Faltan piezas de la talla M / La ficha técnica no es legible" style={{ ...inputEstilo, resize: 'vertical', fontFamily: 'inherit' }} />
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button onClick={() => setRechazo(null)} style={{ backgroundColor: inputBg, color: fg, border: 'none', borderRadius: 10, padding: '10px 18px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Cancelar</button>
              <button onClick={confirmarRechazo} style={{ backgroundColor: DANGER, color: '#FFF', border: 'none', borderRadius: 10, padding: '10px 18px', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Rechazar remisión</button>
            </div>
          </Modal>
        )}

        {/* MODAL DE VER DETALLE */}
        {modalDetalle && (
          <Modal title={`Detalle de Remisión ${modalDetalle.id_remision}`} icon={<FileText size={18} color={INFO} />} onClose={() => setModalDetalle(null)} dark={dark} maxWidth="750px">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              {[
                ['ESTADO', <span style={{ fontSize: 12, fontWeight: 700, padding: '2px 8px', borderRadius: 6, backgroundColor: estiloEstado(modalDetalle.estado).bg, color: estiloEstado(modalDetalle.estado).color }}>{modalDetalle.estado}</span>],
                ['CLIENTE', <span style={{ fontSize: 13, fontWeight: 800, color: fg }}>{modalDetalle.cliente} <span style={{ color: subtle, fontWeight: 600 }}>({modalDetalle.nit_cliente})</span></span>],
                ['COSTO POR PRENDA', <span style={{ fontSize: 13, fontWeight: 800, color: fg }}>{pesos(modalDetalle.costo_prenda)}</span>],
                ['FECHA CREACIÓN', <span style={{ fontSize: 13, fontWeight: 600, color: fg }}>{modalDetalle.fecha_recibo}</span>],
                ['FECHA ENTREGA ESPERADA', <span style={{ fontSize: 13, fontWeight: 600, color: fg }}>{modalDetalle.fecha_entrega ?? '—'}</span>],
                ['TOTAL PRENDAS / COSTO TOTAL', <span style={{ fontSize: 16, fontWeight: 800, color: GOLD }}>{modalDetalle.total_prendas} · {pesos(modalDetalle.costo_total)}</span>],
              ].map(([titulo, valor]) => (
                <div key={String(titulo)} style={{ background: inputBg, padding: '12px 16px', borderRadius: 10, border: `1px solid ${borderNormal}` }}>
                  <span style={{ fontSize: 10, color: subtle, fontWeight: 700, display: 'block', marginBottom: 4 }}>{titulo}</span>
                  {valor}
                </div>
              ))}
            </div>

            {modalDetalle.observaciones && (
              <div style={{ padding: 12, borderRadius: 8, backgroundColor: modalDetalle.estado === 'Rechazada' ? DANGER_BG : inputBg, color: modalDetalle.estado === 'Rechazada' ? DANGER : fg, fontSize: 12, fontWeight: 600 }}>
                {modalDetalle.estado === 'Rechazada' ? 'Motivo del rechazo: ' : 'Observaciones: '}{modalDetalle.observaciones}
              </div>
            )}

            {/* Ficha Técnica */}
            <div style={{ marginTop: 8, padding: 12, backgroundColor: `${INFO}15`, borderRadius: 8, border: `1px solid ${INFO}40`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <FileText size={20} color={INFO} />
                <div>
                  <span style={{ fontSize: 11, fontWeight: 700, color: INFO, display: 'block' }}>Ficha Técnica Asociada</span>
                  <span style={{ fontSize: 13, fontWeight: 800, color: fg }}>{modalDetalle.ficha_tecnica_nombre}{!modalDetalle.ficha_tecnica_url && ' (sin archivo adjunto)'}</span>
                </div>
              </div>
              {modalDetalle.ficha_tecnica_url && (
                <a href={urlArchivo(modalDetalle.ficha_tecnica_url) ?? '#'} target="_blank" rel="noreferrer" style={{ background: INFO, color: '#FFF', textDecoration: 'none', padding: '6px 12px', borderRadius: 6, fontSize: 11, fontWeight: 700 }}>Ver / Descargar</a>
              )}
            </div>

            <div style={{ marginTop: 8 }}>
              <h4 style={{ fontSize: 13, fontWeight: 800, color: fg, margin: '0 0 10px 0' }}>Prendas a Confeccionar</h4>
              <div style={{ borderRadius: 8, overflow: 'hidden', border: `1px solid ${borderNormal}` }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: inputBg }}>
                      <th style={{ padding: '8px 12px', color: subtle, fontWeight: 700 }}>PRENDA</th>
                      <th style={{ padding: '8px 12px', color: subtle, fontWeight: 700 }}>TALLA</th>
                      <th style={{ padding: '8px 12px', color: subtle, fontWeight: 700 }}>CANTIDAD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {modalDetalle.detalles.map(d => (
                      <tr key={d.id_detalle_de_remision} style={{ borderTop: `1px solid ${borderNormal}` }}>
                        <td style={{ padding: '8px 12px', color: fg, fontWeight: 600 }}>{d.nombre_de_la_pieza}</td>
                        <td style={{ padding: '8px 12px', color: fg }}>{d.talla}</td>
                        <td style={{ padding: '8px 12px', color: fg, fontWeight: 700 }}>{d.cantidad}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {modalDetalle.insumos.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <h4 style={{ fontSize: 13, fontWeight: 800, color: fg, margin: '0 0 10px 0', display: 'flex', gap: 6, alignItems: 'center' }}>
                  <Box size={14} color={INFO}/> Insumos Enviados por el Cliente
                </h4>
                <div style={{ borderRadius: 8, overflow: 'hidden', border: `1px solid ${borderNormal}` }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                    <thead>
                      <tr style={{ background: inputBg }}>
                        <th style={{ padding: '8px 12px', color: subtle, fontWeight: 700 }}>INSUMO</th>
                        <th style={{ padding: '8px 12px', color: subtle, fontWeight: 700 }}>ENVIADO</th>
                        <th style={{ padding: '8px 12px', color: subtle, fontWeight: 700 }}>DISPONIBLE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {modalDetalle.insumos.map(ins => (
                        <tr key={ins.id_insumo_enviado} style={{ borderTop: `1px solid ${borderNormal}` }}>
                          <td style={{ padding: '8px 12px', color: fg, fontWeight: 600 }}>{ins.nombre}</td>
                          <td style={{ padding: '8px 12px', color: fg }}>{ins.cantidad} {ins.unidad}</td>
                          <td style={{ padding: '8px 12px', color: fg }}>{ins.cantidad_disponible} {ins.unidad}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </Modal>
        )}
      {confirmAprobar && (
        <ConfirmDialog
          titulo={`¿Seguro que quieres aprobar ${confirmAprobar.id_remision}?`}
          mensaje={`Al aprobarla se envía automáticamente a producción: se crea la producción en "Por asignar" con las ${confirmAprobar.total_prendas} prendas de la remisión (sus tallas pasan solas) y la remisión queda "En producción".`}
          confirmarLabel="Sí, aprobar y enviar"
          variante="success"
          icono={<Factory size={28} color="#28A745" />}
          procesando={enviando}
          onCancel={() => setConfirmAprobar(null)}
          onConfirm={aprobar}
          dark={dark}
        />
      )}
      {enviarEntrega && (
        <ConfirmDialog
          titulo={`¿Enviar ${enviarEntrega.id_remision} a remisión de entrega?`}
          mensaje={`Se registrará la entrega completa: ${enviarEntrega.total_prendas} prendas por ${`$${Number(enviarEntrega.costo_total).toLocaleString('es-CO')}`} (prendas × costo por prenda), con fecha de hoy. La remisión quedará "Entregada" y la entrega no se podrá editar.`}
          confirmarLabel="Sí, enviar a entrega"
          variante="success"
          icono={<Truck size={28} color="#28A745" />}
          procesando={enviando}
          onCancel={() => setEnviarEntrega(null)}
          onConfirm={confirmarEnviarEntrega}
          dark={dark}
        />
      )}
      {lineaTiempo && (
        <ModalUi title={`Línea de tiempo — ${lineaTiempo.id}`} icon={<History size={16} color={GOLD} />} onClose={() => setLineaTiempo(null)} dark={dark} maxWidth="560px">
          {lineaTiempo.pasos === null ? (
            <div style={{ textAlign: 'center', padding: 24, color: subtle, fontSize: 13 }}><Loader2 size={16} style={{ verticalAlign: 'middle', marginRight: 8 }} />Cargando seguimiento...</div>
          ) : lineaTiempo.pasos.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 24, color: subtle, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><Search size={14} /> Sin registros de seguimiento.</div>
          ) : (
            <div style={{ position: 'relative', paddingLeft: 28 }}>
              <div style={{ position: 'absolute', left: 9, top: 6, bottom: 6, width: 2, background: `${GOLD}40` }} />
              {lineaTiempo.pasos.map((p, i, pasos) => {
                const color = estiloEstado(p.estado_nuevo).color;
                const ultimo = i === pasos.length - 1;
                return (
                  <div key={p.id_seguimiento} style={{ position: 'relative', paddingBottom: ultimo ? 0 : 20 }}>
                    <div style={{ position: 'absolute', left: -25, top: 2, width: 16, height: 16, borderRadius: '50%', background: color, border: `3px solid ${cardBg}`, boxShadow: ultimo ? `0 0 0 4px ${color}33` : 'none' }} />
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 999, backgroundColor: estiloEstado(p.estado_nuevo).bg, color }}>{p.estado_nuevo}</span>
                      {ultimo && <span style={{ fontSize: 10, fontWeight: 700, color, textTransform: 'uppercase' }}>Estado actual</span>}
                    </div>
                    <div style={{ fontSize: 12, color: subtle, marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}><Clock size={12} /> {fechaHora(p.fecha_hora)}</div>
                    <div style={{ fontSize: 12, marginTop: 2, color: fg }}>
                      {p.estado_anterior ? <>Desde <b>{p.estado_anterior}</b> · </> : <>Remisión creada · </>}
                      por <b>{p.responsable}</b> <span style={{ color: subtle }}>({p.tipo_responsable})</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ModalUi>
      )}
      </div>
    );
  }

  // ==========================================
  // RENDER DE VISTA 2: FORMULARIO (CREAR O EDITAR)
  // ==========================================
  return (
    <div style={{ backgroundColor: bg, color: fg, minHeight: '100vh', padding: 24, fontFamily: 'Montserrat, sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button onClick={() => setVistaActual('listado')} style={{ width: 40, height: 40, borderRadius: 12, border: `1px solid ${borderNormal}`, background: cardBg, color: fg, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <ArrowLeft size={20} />
          </button>
          <div>
            <h2 style={{ fontSize: 24, fontWeight: 800, margin: '0 0 4px', color: fg }}>
              {remisionEnEdicion ? `Editar Remisión ${remisionEnEdicion}` : 'Crear Remisión'}
            </h2>
            <p style={{ fontSize: 13, color: subtle, margin: 0 }}>
              {remisionEnEdicion ? 'Actualiza los datos de la remisión pendiente.' : 'Diligencia la información general y detalles de las prendas a confeccionar.'}
            </p>
          </div>
        </div>
        <button onClick={handleSaveRemision} disabled={guardando} style={{ background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`, color: '#121212', fontWeight: 700, fontSize: 14, borderRadius: 10, padding: '10px 20px', border: 'none', cursor: guardando ? 'wait' : 'pointer', display: 'flex', alignItems: 'center', gap: 8, opacity: guardando ? 0.7 : 1 }}>
          {guardando ? <Loader2 size={18} /> : <Save size={18} />} {guardando ? 'Guardando...' : remisionEnEdicion ? 'Actualizar Remisión' : 'Enviar Remisión'}
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 24 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ background: cardBg, borderRadius: 16, padding: 24, border: `1px solid ${borderNormal}` }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 20px', display: 'flex', alignItems: 'center', gap: 8 }}><FileText size={18} color={GOLD} /> Información General</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: subtle, display: 'block', marginBottom: 6 }}>CLIENTE</label>
                {rolActivo === 'ADMIN' && !remisionEnEdicion ? (
                  <select value={nit} {...marca('cliente')} onChange={(e) => { setNit(e.target.value); tocar('cliente'); }} onBlur={() => tocar('cliente')} style={conError(inputEstilo, 'cliente')}>
                    <option value="">Seleccione...</option>
                    {clientes.map(c => <option key={c.nit} value={c.nit}>{c.nombre} ({c.nit})</option>)}
                  </select>
                ) : (
                  <input type="text" value={clientes.find(c => c.nit === nit)?.nombre ? `${clientes.find(c => c.nit === nit)?.nombre} (${nit})` : nit} disabled style={{ ...inputEstilo, color: subtle }} />
                )}
                {mensajeDe('cliente')}
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: subtle, display: 'block', marginBottom: 6 }}>COSTO POR PRENDA PACTADO ($)</label>
                <input type="number" min={1} step="any" value={costoPrenda} {...marca('costo')} onChange={(e) => { setCostoPrenda(e.target.value === '' ? '' : Number(e.target.value)); tocar('costo'); }} onBlur={() => tocar('costo')} style={conError(inputEstilo, 'costo')} placeholder="Ej. 13400" />
                {mensajeDe('costo')}
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: subtle, display: 'block', marginBottom: 6 }}>FECHA DE CREACIÓN</label>
                <input type="date" value={fechaRecibo} max={remisionEnEdicion ? undefined : hoy()} {...marca('fechaRecibo')} onChange={(e) => { setFechaRecibo(e.target.value); tocar('fechaRecibo'); }} onBlur={() => tocar('fechaRecibo')} disabled={rolActivo === 'CLIENTE'} style={conError({ ...inputEstilo, color: rolActivo === 'CLIENTE' ? subtle : fg, opacity: rolActivo === 'CLIENTE' ? 0.7 : 1 }, 'fechaRecibo')} />
                {mensajeDe('fechaRecibo')}
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: subtle, display: 'block', marginBottom: 6 }}>FECHA DE ENTREGA ESPERADA</label>
                <input type="date" value={fechaEntrega} min={fechaRecibo} {...marca('fechaEntrega')} onChange={(e) => { setFechaEntrega(e.target.value); tocar('fechaEntrega'); }} onBlur={() => tocar('fechaEntrega')} style={conError(inputEstilo, 'fechaEntrega')} />
                {mensajeDe('fechaEntrega')}
              </div>

              {/* FICHA TÉCNICA OBLIGATORIA */}
              <div style={{ gridColumn: 'span 2' }}>
                <label style={{ fontSize: 11, fontWeight: 700, color: subtle, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  FICHA TÉCNICA <span style={{ color: DANGER, fontSize: 14 }}>*</span>
                </label>
                <div {...marca('ficha')} tabIndex={-1} style={{ border: `2px dashed ${errorDe('ficha') ? DANGER : `${GOLD}60`}`, borderRadius: 10, padding: 20, textAlign: 'center', backgroundColor: errorDe('ficha') ? `${DANGER}0A` : `${GOLD}0A`, cursor: 'pointer', outline: 'none' }}>
                  <input type="file" onChange={(e) => seleccionarFicha(e.target.files?.[0] || null)} style={{ display: 'none' }} id="ficha-upload" accept={ACEPTA_ARCHIVOS} />
                  <label htmlFor="ficha-upload" style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                    <UploadCloud size={24} color={GOLD} />
                    <span style={{ fontSize: 13, color: fg, fontWeight: 600 }}>
                      {fichaTecnica ? fichaTecnica.name : (nombreArchivoFicha ? `Archivo actual: ${nombreArchivoFicha} (Clic para cambiar)` : "Clic para subir Ficha Técnica (PDF o imagen, máx. 5 MB)")}
                    </span>
                  </label>
                  {fichaTecnica && (
                    <button onClick={() => seleccionarFicha(null)} style={{ marginTop: 8, background: 'none', border: 'none', color: DANGER, fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}><X size={12} /> Quitar archivo</button>
                  )}
                </div>
                {mensajeDe('ficha')}
              </div>
            </div>
          </div>

          <div style={{ background: cardBg, borderRadius: 16, padding: 24, border: `1px solid ${borderNormal}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: habilitarInsumos ? 20 : 0 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 4px', display: 'flex', alignItems: 'center', gap: 8 }}><Box size={18} color={INFO} /> Habilitar insumos enviados</h3>
                <p style={{ fontSize: 11, color: subtle, margin: 0 }}>¿Se enviarán insumos propios para esta producción?</p>
              </div>
              <button onClick={() => { setHabilitarInsumos(!habilitarInsumos); if (habilitarInsumos) setInsumosEnviados([]); tocar('insumos'); }} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                {habilitarInsumos ? <ToggleRight size={36} color={SUCCESS} /> : <ToggleLeft size={36} color={subtle} />}
              </button>
            </div>

            {habilitarInsumos && (
              <div style={{ borderTop: `1px solid ${borderNormal}`, paddingTop: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: fg }}>
                    Listado de Insumos <span style={{ fontWeight: 600, color: insumosEnviados.length >= MAX_INSUMOS_POR_REMISION ? DANGER : subtle }}>({insumosEnviados.length}/{MAX_INSUMOS_POR_REMISION})</span>
                  </span>
                  {(() => {
                    const lleno = insumosEnviados.length >= MAX_INSUMOS_POR_REMISION;
                    return (
                      <button
                        onClick={() => { if (!lleno) setInsumosEnviados([...insumosEnviados, { nombre: '', especificacion: '', cantidad: 0, unidad: 'Unidad' }]); }}
                        disabled={lleno}
                        title={lleno ? `Máximo ${MAX_INSUMOS_POR_REMISION} insumos por remisión` : 'Agregar insumo'}
                        style={{ background: lleno ? `${subtle}15` : `${INFO}15`, color: lleno ? subtle : INFO, border: 'none', padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: lleno ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Plus size={12} /> Agregar Insumo
                      </button>
                    );
                  })()}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {insumosEnviados.length === 0 ? (
                    <div {...marca('insumos')} tabIndex={-1} style={{ textAlign: 'center', padding: 16, color: subtle, fontSize: 12, backgroundColor: inputBg, borderRadius: 8, outline: 'none', border: errorDe('insumos') ? `1px solid ${DANGER}` : '1px solid transparent' }}>
                      Aún no has agregado insumos.
                      {mensajeDe('insumos')}
                    </div>
                  ) : (
                    <>
                      <datalist id="sugerencias-insumos">
                        {sugerenciasInsumos.map(n => <option key={n} value={n} />)}
                      </datalist>
                      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1.6fr 0.8fr 1fr auto', gap: 8, fontSize: 10, fontWeight: 700, color: subtle, textTransform: 'uppercase' }}>
                        <span>Insumo</span><span>Especificación</span><span>Cantidad</span><span>Unidad</span><span style={{ width: 16 }} />
                      </div>
                      {insumosEnviados.map((ins, idx) => {
                        const cambiar = (cambios: Partial<InsumoForm>, campo: string) => {
                          setInsumosEnviados(insumosEnviados.map((x, i) => i === idx ? { ...x, ...cambios } : x));
                          tocar(`ins-${idx}-${campo}`);
                        };
                        const chico = { ...inputEstilo, padding: '8px 10px', fontSize: 12 };
                        const obligatoria = requiereEspecificacion(ins.unidad);
                        return (
                          <div key={idx}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1.6fr 0.8fr 1fr auto', gap: 8, alignItems: 'center' }}>
                              <input type="text" list="sugerencias-insumos" placeholder="Buscar o escribir (ej. Hilo)" maxLength={60}
                                value={ins.nombre} {...marca(`ins-${idx}-nombre`)} onChange={(e) => cambiar({ nombre: e.target.value }, 'nombre')}
                                onBlur={() => tocar(`ins-${idx}-nombre`)}
                                style={conError(chico, `ins-${idx}-nombre`)} />
                              <input type="text" maxLength={60}
                                placeholder={obligatoria ? 'Obligatoria (ej. negro 45 m)' : 'Opcional (ej. negro)'}
                                value={ins.especificacion} {...marca(`ins-${idx}-espec`)} onChange={(e) => cambiar({ especificacion: e.target.value }, 'espec')}
                                onBlur={() => tocar(`ins-${idx}-espec`)}
                                title="Color, tamaño, calibre, metros por cono..."
                                style={conError(chico, `ins-${idx}-espec`)} />
                              <input type="number" min={1} max={MAX_CANTIDAD_INSUMO} step={1} placeholder="Cant." value={ins.cantidad || ''}
                                {...marca(`ins-${idx}-cantidad`)} onChange={(e) => cambiar({ cantidad: Number(e.target.value) }, 'cantidad')}
                                onBlur={() => tocar(`ins-${idx}-cantidad`)}
                                style={conError(chico, `ins-${idx}-cantidad`)} />
                              <select value={ins.unidad} onChange={(e) => cambiar({ unidad: e.target.value }, 'espec')} style={chico}>
                                {(UNIDADES_INSUMO.includes(ins.unidad) ? UNIDADES_INSUMO : [ins.unidad, ...UNIDADES_INSUMO]).map(u => <option key={u} value={u}>{u}</option>)}
                              </select>
                              <button onClick={() => setInsumosEnviados(insumosEnviados.filter((_, i) => i !== idx))} style={{ background: 'transparent', border: 'none', color: DANGER, cursor: 'pointer' }}><Trash2 size={16} /></button>
                            </div>
                            {mensajeDe(`ins-${idx}-nombre`, `ins-${idx}-espec`, `ins-${idx}-cantidad`)}
                          </div>
                        );
                      })}
                      <div style={{ fontSize: 11, color: subtle }}>
                        La especificación es obligatoria si la unidad es Unidad, Paquete o Carrete. Se guarda como «Hilo · negro 45 m».
                        Máximo {MAX_INSUMOS_POR_REMISION} insumos por remisión y {MAX_CANTIDAD_INSUMO.toLocaleString('es-CO')} de cada uno.
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div style={{ background: cardBg, borderRadius: 16, padding: 24, border: `1px solid ${borderNormal}`, display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}><FileText size={18} color={GOLD} /> Detalle de Prendas</h3>
            <button onClick={() => setDetalles([...detalles, { nombre: '', talla: 'S', cantidad: 0 }])} style={{ background: 'transparent', color: GOLD, border: `1px solid ${GOLD}`, padding: '6px 12px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}><Plus size={14} /> Añadir Prenda</button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto', flex: 1, paddingRight: 4 }}>
            {detalles.map((det, index) => {
              const cambiar = (cambios: Partial<DetallePieza>, campo: string) => {
                setDetalles(detalles.map((x, i) => i === index ? { ...x, ...cambios } : x));
                tocar(`det-${index}-${campo}`);
                // Prenda y talla van juntas: así se avisa de inmediato si quedan repetidas
                if (campo === 'nombre' || campo === 'talla') { tocar(`det-${index}-nombre`); tocar(`det-${index}-talla`); }
              };
              const chico = { ...inputEstilo, padding: '8px 10px', fontSize: 12, backgroundColor: cardBg };
              const filaConError = ['nombre', 'talla', 'cantidad'].some(c => errorDe(`det-${index}-${c}`));
              return (
              <div key={index} style={{ background: inputBg, borderRadius: 10, padding: 14, border: `1px solid ${filaConError ? `${DANGER}80` : borderNormal}` }}>
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto', gap: 12, alignItems: 'end' }}>
                  <div>
                    <label style={{ fontSize: 10, fontWeight: 700, color: subtle, display: 'block', marginBottom: 6 }}>PRENDA <span style={{ color: DANGER }}>*</span></label>
                    <input type="text" maxLength={100} value={det.nombre} {...marca(`det-${index}-nombre`)}
                      onChange={(e) => cambiar({ nombre: e.target.value }, 'nombre')} onBlur={() => tocar(`det-${index}-nombre`)}
                      placeholder="Ej. Camisa polo" style={conError(chico, `det-${index}-nombre`)} />
                  </div>
                  <div>
                    <label style={{ fontSize: 10, fontWeight: 700, color: subtle, display: 'block', marginBottom: 6 }}>TALLA <span style={{ color: DANGER }}>*</span></label>
                    <select value={det.talla} {...marca(`det-${index}-talla`)}
                      onChange={(e) => cambiar({ talla: e.target.value }, 'talla')}
                      style={conError(chico, `det-${index}-talla`)}>
                      {(TALLAS.includes(det.talla) ? TALLAS : [det.talla, ...TALLAS]).map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 10, fontWeight: 700, color: subtle, display: 'block', marginBottom: 6 }}>CANTIDAD <span style={{ color: DANGER }}>*</span></label>
                    <input type="number" min={1} step={1} value={det.cantidad || ''} {...marca(`det-${index}-cantidad`)}
                      onChange={(e) => cambiar({ cantidad: Number(e.target.value) }, 'cantidad')} onBlur={() => tocar(`det-${index}-cantidad`)}
                      placeholder="0" style={conError(chico, `det-${index}-cantidad`)} />
                  </div>
                  <div style={{ paddingBottom: 4 }}>
                    <button onClick={() => { setDetalles(detalles.filter((_, i) => i !== index)); setTocados({}); }} disabled={detalles.length === 1} title={detalles.length === 1 ? 'La remisión necesita al menos una prenda' : 'Quitar prenda'} style={{ background: 'transparent', border: 'none', color: detalles.length === 1 ? subtle : DANGER, cursor: detalles.length === 1 ? 'not-allowed' : 'pointer' }}><Trash2 size={18} /></button>
                  </div>
                </div>
                {mensajeDe(`det-${index}-nombre`, `det-${index}-talla`, `det-${index}-cantidad`)}
              </div>
              );
            })}
          </div>

          <div style={{ marginTop: 20, paddingTop: 16, borderTop: `2px dashed ${borderNormal}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: subtle }}>Total de prendas a confeccionar:</span>
              <span style={{ fontSize: 20, fontWeight: 800, color: GOLD }}>{totalPrendas}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: subtle }}>Costo total estimado:</span>
              <span style={{ fontSize: 16, fontWeight: 800, color: fg }}>{pesos(totalPrendas * (Number(costoPrenda) || 0))}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
