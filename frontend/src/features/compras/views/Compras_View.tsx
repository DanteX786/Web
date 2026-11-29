import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Search, Pencil, Trash2, Eye, X, AlertTriangle, Ban, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { BotonExcel } from '../../../shared/components/BotonExcel';
import { exportarExcel, subtituloExportacion } from '../../../shared/utils/excel';
import {
  compraService, TARIFAS_IVA,
  type Compra as CompraApi, type EstadoCompra, type InsumoCompra, type TarifaIva,
} from '../services/compraService';
import { proveedorService, type Proveedor } from '../services/proveedorService';

// ==========================================
// CONSTANTES DE DISEÑO - SISTEMA STITCHER
// ==========================================
const GOLD = "#C9A227";
const GOLD_LIGHT = "#E6B84A";
const BLUE_ACCENT = "#3182CE";
const DANGER = "#DC3545";
const DANGER_BG = "#FDECEA";
const DANGER_TXT = "#721c24";
const SUCCESS = "#28A745";
const SUCCESS_BG = "#DCF7E6";
const SUCCESS_TXT = "#155724";
const FONT = 'Montserrat, sans-serif';

/** Columnas de las filas de insumos (formulario y detalle usan las mismas). */
const COLUMNAS_INSUMOS = 'minmax(140px, 2fr) 80px 70px 110px 70px 100px 28px';

interface DetalleItem {
  idInsumo: string;
  nombreInsumo: string;
  unidadMedida: string;
  cantidad: number;
  valorUnitario: number; // sin IVA
  ivaPorcentaje: number;
  subtotal: number;
  valorIva: number;
  total: number;
}

interface Compra {
  id: string;
  fecha: string;
  idProveedor: string;
  nombreProveedor: string;
  descripcion: string;
  estado: EstadoCompra;
  fechaAnulacion: string | null;
  subtotal: number; // sin IVA
  iva: number;
  total: number;    // con IVA
  detalles: DetalleItem[];
}

/** Fila del formulario "Nueva compra" (cantidad y valor como texto para poder validar el campo vacío). */
interface FilaForm {
  idInsumo: string;
  cantidad: string;
  valorUnitario: string;
  iva: TarifaIva;
}

interface Props {
  dark?: boolean;
}

/** Convierte la compra que llega de la API al formato que usa esta pantalla. */
const aCompraVista = (c: CompraApi): Compra => ({
  id: c.id,
  fecha: c.fecha,
  idProveedor: c.id_proveedor ?? '',
  nombreProveedor: c.nombre_proveedor ?? 'Proveedor',
  descripcion: c.descripcion ?? '',
  estado: c.estado ?? 'Registrada',
  fechaAnulacion: c.fecha_anulacion,
  subtotal: c.subtotal,
  iva: c.iva,
  total: c.total,
  detalles: c.detalles.map(d => ({
    idInsumo: d.id_insumo,
    nombreInsumo: d.nombre_insumo ?? 'Insumo',
    unidadMedida: d.unidad_medida ?? 'Unidad',
    cantidad: d.cantidad,
    valorUnitario: d.valor_unitario,
    ivaPorcentaje: d.iva_porcentaje,
    subtotal: d.subtotal,
    valorIva: d.valor_iva,
    total: d.total,
  })),
});

/** Saca el mensaje de error que manda el backend (detail) para mostrarlo en el toast. */
const mensajeError = (error: unknown, porDefecto: string): string => {
  const detalle = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof detalle === 'string') return detalle;
  if (Array.isArray(detalle) && detalle.length > 0) {
    return detalle.map((d: { loc?: unknown[]; msg?: string }) =>
      `${String(d.loc?.[d.loc.length - 1] ?? '')}: ${d.msg ?? ''}`).join(' | ');
  }
  return porDefecto;
};

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** "2026-11-09" -> "09/11/2026" sin correr el día por la zona horaria. */
const fechaCorta = (yyyyMmDd: string) => {
  if (!yyyyMmDd) return '—';
  const [y, m, d] = yyyyMmDd.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

const redondear = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const pesos = (n: number) => `$ ${redondear(n).toLocaleString('es-CO', { maximumFractionDigits: 2 })}`;

/** Quita tildes y mayúsculas para que "anulacion" encuentre "Anulación". */
const normalizar = (v: unknown) =>
  String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Busca el texto en TODOS los valores que se le pasan (texto, números y fechas). */
const coincide = (busqueda: string, valores: unknown[]) => {
  const q = normalizar(busqueda).trim();
  if (!q) return true;
  return valores.some(v => normalizar(v).includes(q));
};

const filaVacia = (): FilaForm => ({ idInsumo: '', cantidad: '1', valorUnitario: '', iva: 19 });

/** Subtotal, IVA y total de una fila del formulario. */
const calcularFila = (f: FilaForm) => {
  const subtotal = redondear((Number(f.cantidad) || 0) * (Number(f.valorUnitario) || 0));
  const iva = redondear(subtotal * f.iva / 100);
  return { subtotal, iva, total: redondear(subtotal + iva) };
};

export const ComprasView: React.FC<Props> = ({ dark = false }) => {
  const [busqueda, setBusqueda] = useState('');

  // Datos que vienen de la API
  const [compras, setCompras] = useState<Compra[]>([]);
  const [insumos, setInsumos] = useState<InsumoCompra[]>([]);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    const cargar = async () => {
      try {
        const [listaCompras, listaInsumos, listaProveedores] = await Promise.all([
          compraService.listar(),
          compraService.listarInsumos(),
          proveedorService.listar('Activo'),
        ]);
        setCompras(listaCompras.map(aCompraVista));
        setInsumos(listaInsumos);
        setProveedores(listaProveedores);
      } catch (error) {
        toast.error(mensajeError(error, 'No se pudieron cargar las compras. ¿Está encendido el backend?'));
      } finally {
        setCargando(false);
      }
    };
    cargar();
  }, []);

  /** Reemplaza en la lista la compra que devolvió la API después de un cambio. */
  const actualizarEnLista = (c: CompraApi) => {
    const vista = aCompraVista(c);
    setCompras(prev => prev.map(x => x.id === vista.id ? vista : x));
  };

  /** Recarga los insumos (el stock cambia al registrar o anular una compra). */
  const recargarInsumos = () => {
    compraService.listarInsumos().then(setInsumos).catch(() => undefined);
  };

  // Modales
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [detalleCompra, setDetalleCompra] = useState<Compra | null>(null);
  const [editCompra, setEditCompra] = useState<Compra | null>(null);
  const [confirmarEdicion, setConfirmarEdicion] = useState(false);
  const [anularItem, setAnularItem] = useState<Compra | null>(null);
  const [anulando, setAnulando] = useState(false);

  // Formulario cabecera (crear y editar)
  const [formFecha, setFormFecha] = useState('');
  const [formProveedor, setFormProveedor] = useState('');
  const [formDescripcion, setFormDescripcion] = useState('');

  // Filas de insumos del modal "Nueva compra"
  const [formDetalles, setFormDetalles] = useState<FilaForm[]>([filaVacia()]);

  // Validación en tiempo real: el error de un campo se muestra apenas se toca
  const [tocados, setTocados] = useState<Set<string>>(new Set());
  const tocar = (campo: string) => setTocados(prev => prev.has(campo) ? prev : new Set(prev).add(campo));

  const bg = dark ? "#121212" : "#F8F9FA";
  const cardBg = dark ? "#1E1E1E" : "#FFFFFF";
  const inputBg = dark ? "#2A2A2A" : "#F3F3F5";
  const disabledBg = dark ? "#222" : "#EFEFEF";
  const rowBg = dark ? '#252525' : '#F9F9F9';
  const fg = dark ? "#F8F9FA" : "#121212";
  const subtle = dark ? "#9A9A9A" : "#6B6B6B";
  const borderNormal = dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";

  const insumoPorId = useMemo(() => new Map(insumos.map(i => [i.id, i])), [insumos]);

  // ==========================================
  // VALIDACIÓN
  // ==========================================
  const erroresCabecera = (): Record<string, string> => {
    const e: Record<string, string> = {};
    if (!formFecha) e.fecha = 'La fecha es obligatoria.';
    else if (formFecha > hoy()) e.fecha = 'La fecha no puede ser futura.';
    if (!formProveedor) e.proveedor = 'Seleccione un proveedor.';
    if (formDescripcion.length > 255) e.descripcion = 'Máximo 255 caracteres.';
    return e;
  };

  const erroresFilas = (): Record<string, string> => {
    const e: Record<string, string> = {};
    const usados = formDetalles.map(f => f.idInsumo);
    formDetalles.forEach((f, i) => {
      if (!f.idInsumo) e[`ins-${i}`] = 'Obligatorio.';
      else if (usados.indexOf(f.idInsumo) !== i) e[`ins-${i}`] = 'Insumo repetido.';
      const cant = Number(f.cantidad);
      if (f.cantidad.trim() === '') e[`cant-${i}`] = 'Obligatorio.';
      else if (!Number.isInteger(cant) || cant <= 0) e[`cant-${i}`] = 'Entero > 0.';
      const valor = Number(f.valorUnitario);
      if (f.valorUnitario.trim() === '') e[`val-${i}`] = 'Obligatorio.';
      else if (!(valor > 0)) e[`val-${i}`] = 'Mayor que 0.';
    });
    return e;
  };

  const errores = { ...erroresCabecera(), ...(isCreateOpen ? erroresFilas() : {}) };
  const errorVisible = (campo: string) => (tocados.has(campo) ? errores[campo] : undefined);
  const borde = (campo: string) => `1px solid ${errorVisible(campo) ? DANGER : borderNormal}`;

  const estiloCampo = (campo: string, extra: React.CSSProperties = {}): React.CSSProperties => ({
    width: '100%', padding: '10px 12px', borderRadius: 8, fontSize: 14, backgroundColor: inputBg, color: fg,
    border: borde(campo), outline: 'none', boxSizing: 'border-box', fontFamily: FONT, ...extra,
  });
  const estiloSoloLectura: React.CSSProperties = {
    width: '100%', padding: '10px 12px', borderRadius: 8, fontSize: 14, backgroundColor: disabledBg, color: fg,
    border: `1px solid ${borderNormal}`, boxSizing: 'border-box', fontFamily: FONT,
  };
  const estiloCelda = (campo: string, extra: React.CSSProperties = {}): React.CSSProperties => ({
    width: '100%', padding: '8px', borderRadius: 6, border: borde(campo), background: inputBg, color: fg,
    fontSize: 12, outline: 'none', fontFamily: FONT, boxSizing: 'border-box', ...extra,
  });

  const Etiqueta: React.FC<{ texto: string; obligatorio?: boolean }> = ({ texto, obligatorio }) => (
    <label style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: subtle, display: 'block', marginBottom: 6 }}>
      {texto} {obligatorio && <span style={{ color: DANGER }}>*</span>}
    </label>
  );

  const MensajeError: React.FC<{ campo: string; chico?: boolean }> = ({ campo, chico }) => {
    const msg = errorVisible(campo);
    if (!msg) return null;
    return (
      <div style={{ color: DANGER, fontSize: chico ? 10 : 11, marginTop: 4, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
        {!chico && <AlertTriangle size={12} />} {msg}
      </div>
    );
  };

  // ==========================================
  // NUEVA COMPRA
  // ==========================================
  const handleOpenCreate = () => {
    setFormFecha(hoy());
    setFormProveedor('');
    setFormDescripcion('');
    setFormDetalles([filaVacia()]);
    setTocados(new Set());
    setIsCreateOpen(true);
  };

  const agregarFilaDetalle = () => setFormDetalles([...formDetalles, filaVacia()]);

  const actualizarFilaDetalle = <K extends keyof FilaForm>(index: number, campo: K, valor: FilaForm[K]) => {
    const nuevas = [...formDetalles];
    nuevas[index] = { ...nuevas[index], [campo]: valor };
    setFormDetalles(nuevas);
  };

  const eliminarFilaDetalle = (index: number) => {
    setFormDetalles(formDetalles.filter((_, i) => i !== index));
    setTocados(new Set()); // los índices cambian; se vuelve a validar al tocar
  };

  const totalesForm = formDetalles.reduce((acc, f) => {
    const t = calcularFila(f);
    return { subtotal: acc.subtotal + t.subtotal, iva: acc.iva + t.iva, total: acc.total + t.total };
  }, { subtotal: 0, iva: 0, total: 0 });

  const handleSaveCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    // Al intentar guardar se muestran todos los errores pendientes
    const todos = ['fecha', 'proveedor', 'descripcion', ...formDetalles.flatMap((_, i) => [`ins-${i}`, `cant-${i}`, `val-${i}`])];
    setTocados(new Set(todos));
    if (Object.keys(errores).length > 0) {
      toast.error('Revise los campos marcados en rojo.');
      return;
    }

    setGuardando(true);
    try {
      const nueva = await compraService.crear({
        fecha: formFecha || undefined,
        id_proveedor: formProveedor,
        descripcion: formDescripcion.trim() || null,
        detalles: formDetalles.map(d => ({
          id_insumo: d.idInsumo,
          cantidad: Number(d.cantidad),
          valor_unitario: Number(d.valorUnitario),
          iva_porcentaje: d.iva,
        })),
      });
      const vista = aCompraVista(nueva);
      setCompras([vista, ...compras]);
      setIsCreateOpen(false);
      recargarInsumos();
      toast.success(`Compra ${vista.id} registrada correctamente. El stock de los insumos se actualizó.`, {
        style: { background: SUCCESS_BG, border: `1px solid ${SUCCESS}`, color: SUCCESS_TXT }
      });
    } catch (error) {
      toast.error(mensajeError(error, 'No se pudo registrar la compra.'));
    } finally {
      setGuardando(false);
    }
  };

  // ==========================================
  // EDITAR CABECERA (solo compras registradas)
  // ==========================================
  const handleOpenEdit = (compra: Compra) => {
    setEditCompra(compra);
    setFormFecha(compra.fecha);
    setFormProveedor(compra.idProveedor);
    setFormDescripcion(compra.descripcion);
    setTocados(new Set());
  };

  const nombreProveedor = (id: string) =>
    proveedores.find(p => p.id === id)?.nombre ?? (editCompra?.idProveedor === id ? editCompra.nombreProveedor : id);

  const cambiosEdicion = (): { campo: string; antes: string; despues: string }[] => {
    if (!editCompra) return [];
    const cambios: { campo: string; antes: string; despues: string }[] = [];
    if (formFecha !== editCompra.fecha) cambios.push({ campo: 'Fecha', antes: fechaCorta(editCompra.fecha), despues: fechaCorta(formFecha) });
    if (formProveedor !== editCompra.idProveedor) cambios.push({ campo: 'Proveedor', antes: editCompra.nombreProveedor, despues: nombreProveedor(formProveedor) });
    if (formDescripcion.trim() !== editCompra.descripcion.trim()) cambios.push({ campo: 'Descripción', antes: editCompra.descripcion || '—', despues: formDescripcion.trim() || '—' });
    return cambios;
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setTocados(new Set(['fecha', 'proveedor', 'descripcion']));
    if (Object.keys(erroresCabecera()).length > 0) {
      toast.error('Revise los campos marcados en rojo.');
      return;
    }
    if (cambiosEdicion().length === 0) {
      toast.info('No hay cambios para guardar.');
      return;
    }
    setConfirmarEdicion(true);
  };

  const guardarEdicion = async () => {
    if (!editCompra) return;
    setGuardando(true);
    try {
      const actualizada = await compraService.actualizar(editCompra.id, {
        fecha: formFecha,
        id_proveedor: formProveedor,
        descripcion: formDescripcion.trim() || null,
      });
      actualizarEnLista(actualizada);
      setConfirmarEdicion(false);
      setEditCompra(null);
      toast.success('Compra actualizada correctamente');
    } catch (error) {
      toast.error(mensajeError(error, 'No se pudo actualizar la compra.'));
    } finally {
      setGuardando(false);
    }
  };

  // ==========================================
  // ANULAR
  // ==========================================
  const handleConfirmAnular = async () => {
    if (!anularItem) return;
    setAnulando(true);
    try {
      const anulada = await compraService.anular(anularItem.id);
      actualizarEnLista(anulada);
      recargarInsumos();
      setAnularItem(null);
      toast.success(`Compra ${anulada.id} anulada. Se descontó del stock lo que se había comprado.`);
    } catch (error) {
      toast.error(mensajeError(error, 'No se pudo anular la compra.'));
    } finally {
      setAnulando(false);
    }
  };

  // ==========================================
  // BÚSQUEDA Y PAGINACIÓN
  // ==========================================
  const comprasFiltradas = useMemo(() => compras.filter(c => coincide(busqueda, [
    c.id, c.fecha, fechaCorta(c.fecha), c.idProveedor, c.nombreProveedor, c.descripcion, c.estado,
    c.subtotal, c.iva, c.total, pesos(c.total),
    ...c.detalles.flatMap(d => [d.idInsumo, d.nombreInsumo, d.unidadMedida, d.cantidad, d.valorUnitario, `${d.ivaPorcentaje}%`]),
  ])), [compras, busqueda]);

  const [currentPage, setCurrentPage] = useState(1);
  useEffect(() => { setCurrentPage(1); }, [busqueda]);
  const itemsPerPage = 5;
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = comprasFiltradas.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(comprasFiltradas.length / itemsPerPage);

  const totalGeneralItems = compras.reduce((acc, c) => acc + c.detalles.length, 0);

  /** Exporta las compras de la tabla (con la búsqueda aplicada, todas las páginas). */
  const descargarExcel = () => exportarExcel({
    archivo: 'compras', hoja: 'Compras', titulo: 'Compras de insumos',
    subtitulo: subtituloExportacion(busqueda, comprasFiltradas.length),
    filas: comprasFiltradas,
    columnas: [
      { titulo: 'ID compra', valor: c => c.id },
      { titulo: 'Fecha', valor: c => c.fecha, tipo: 'fecha' },
      { titulo: 'Estado', valor: c => c.estado },
      { titulo: 'ID proveedor', valor: c => c.idProveedor },
      { titulo: 'Proveedor', valor: c => c.nombreProveedor },
      { titulo: 'Descripción', valor: c => c.descripcion, ancho: 36 },
      { titulo: 'Insumos (cantidad × valor unitario + IVA)', valor: c => c.detalles.map(d => `${d.nombreInsumo}: ${d.cantidad} ${d.unidadMedida} × ${pesos(d.valorUnitario)} + IVA ${d.ivaPorcentaje}%`).join('\n'), ancho: 50 },
      { titulo: 'N.º de insumos', valor: c => c.detalles.length, tipo: 'numero' },
      { titulo: 'Subtotal (sin IVA)', valor: c => c.subtotal, tipo: 'pesos' },
      { titulo: 'IVA', valor: c => c.iva, tipo: 'pesos' },
      { titulo: 'Total', valor: c => c.total, tipo: 'pesos' },
    ],
  });

  // ==========================================
  // PIEZAS REUTILIZADAS
  // ==========================================
  const EstadoPill: React.FC<{ estado: EstadoCompra }> = ({ estado }) => {
    const anulada = estado === 'Anulada';
    return (
      <span style={{
        fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 999, whiteSpace: 'nowrap',
        backgroundColor: anulada ? DANGER_BG : SUCCESS_BG, color: anulada ? DANGER_TXT : SUCCESS_TXT,
      }}>{estado}</span>
    );
  };

  const encabezadoFilas = (
    <div style={{ display: 'grid', gridTemplateColumns: COLUMNAS_INSUMOS, gap: 8, padding: '0 8px', fontSize: 10, fontWeight: 700, color: GOLD, textTransform: 'uppercase' }}>
      <span>Insumo</span><span>Unidad</span><span>Cant.</span><span>V. unit. sin IVA</span><span>IVA</span><span style={{ textAlign: 'right' }}>Total</span><span />
    </div>
  );

  const ResumenTotales: React.FC<{ subtotal: number; iva: number; total: number }> = ({ subtotal, iva, total }) => (
    <div style={{ marginLeft: 'auto', width: 260, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, background: rowBg, border: `1px solid ${GOLD}40`, borderRadius: 10, padding: '10px 14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', color: subtle }}><span>Subtotal (sin IVA)</span><span>{pesos(subtotal)}</span></div>
      <div style={{ display: 'flex', justifyContent: 'space-between', color: subtle }}><span>IVA</span><span>{pesos(iva)}</span></div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, color: GOLD, borderTop: `1px solid ${GOLD}40`, paddingTop: 6, marginTop: 2 }}><span>TOTAL</span><span>{pesos(total)}</span></div>
    </div>
  );

  const UnidadBadge: React.FC<{ unidad?: string | null }> = ({ unidad }) => (
    <span style={{
      fontSize: 11, fontWeight: 600, padding: '7px 6px', borderRadius: 6, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
      background: unidad ? `${GOLD}14` : 'transparent', color: unidad ? GOLD : subtle, border: `1px dashed ${unidad ? `${GOLD}60` : borderNormal}`,
    }} title={unidad ?? 'Seleccione un insumo'}>{unidad ?? '—'}</span>
  );

  const botonCircular = (color: string, deshabilitado = false): React.CSSProperties => ({
    width: 32, height: 32, borderRadius: '50%', backgroundColor: 'transparent', border: `1.5px solid ${color}`,
    cursor: deshabilitado ? 'not-allowed' : 'pointer', opacity: deshabilitado ? 0.35 : 1,
    display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background-color 0.15s',
  });

  const fondoModal: React.CSSProperties = { position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 };
  const cajaModal = (maxWidth: number): React.CSSProperties => ({ width: '100%', maxWidth, maxHeight: '92vh', display: 'flex', flexDirection: 'column', borderRadius: 16, backgroundColor: cardBg, border: `1px solid ${GOLD}40`, boxShadow: '0 20px 60px rgba(0,0,0,0.2)', overflow: 'hidden', fontFamily: FONT });
  const barraOro = <div style={{ height: 2, flexShrink: 0, background: `linear-gradient(to right, ${GOLD}, ${GOLD_LIGHT}, transparent)` }} />;
  const piePagina: React.CSSProperties = { padding: '16px 24px', flexShrink: 0, borderTop: `1px solid ${GOLD}25`, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12, backgroundColor: dark ? '#252525' : '#FAFAFA' };
  const botonCancelar: React.CSSProperties = { padding: '8px 20px', borderRadius: 8, border: 'none', background: dark ? '#2A2A2A' : '#E8E8E8', color: fg, fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: FONT };
  const botonOro = (ocupado: boolean): React.CSSProperties => ({ padding: '8px 24px', borderRadius: 8, border: 'none', background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`, color: '#121212', fontWeight: 700, fontSize: 13, cursor: ocupado ? 'wait' : 'pointer', opacity: ocupado ? 0.7 : 1, fontFamily: FONT });

  return (
    <div style={{ backgroundColor: bg, color: fg, minHeight: '100vh', padding: 24, fontFamily: FONT, boxSizing: 'border-box' }}>

      {/* ENCABEZADO */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: 24, fontWeight: 800, margin: '0 0 4px', color: fg }}>Compras</h2>
          <p style={{ fontSize: 13, color: subtle, margin: 0 }}>Maestro de compras con detalle de insumos por compra</p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginLeft: 'auto' }}>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Search size={14} color={subtle} style={{ position: 'absolute', left: 12 }} />
            <input
              type="text"
              placeholder="Buscar..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              style={{
                width: 220, padding: '8px 12px 8px 36px', borderRadius: 8,
                border: `1px solid ${borderNormal}`, background: cardBg, color: fg,
                fontSize: 13, outline: 'none', fontFamily: FONT, boxSizing: 'border-box'
              }}
            />
          </div>

          <BotonExcel onClick={descargarExcel} cantidad={comprasFiltradas.length} dark={dark} />

          <button
            onClick={handleOpenCreate}
            style={{
              background: `linear-gradient(135deg, #C9A227, ${GOLD}, ${GOLD_LIGHT})`,
              color: '#121212', fontWeight: 700, fontSize: 14, borderRadius: 10,
              padding: '8px 16px', border: 'none', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 6, fontFamily: FONT
            }}
          >
            <Plus size={14} /> Nueva compra
          </button>
        </div>
      </div>

      {/* TABLA MAESTRA DE COMPRAS */}
      <div style={{
        borderRadius: 12, overflowX: 'auto',
        border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
        background: cardBg
      }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: dark ? '#252525' : '#FAFAFA', borderBottom: `2px solid ${GOLD}` }}>
              {['ID COMPRA', 'FECHA', 'PROVEEDOR', 'DESCRIPCIÓN', 'TOTAL (CON IVA)', 'ESTADO'].map(h => (
                <th key={h} style={{ textTransform: 'uppercase', fontSize: 10, fontWeight: 700, color: GOLD, padding: '12px 16px', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
              <th style={{ textTransform: 'uppercase', fontSize: 10, fontWeight: 700, color: GOLD, padding: '12px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>ACCIONES</th>
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 24, color: subtle, fontSize: 13 }}>Cargando compras...</td>
              </tr>
            ) : comprasFiltradas.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 24, color: subtle, fontSize: 13 }}>
                  {busqueda ? 'Ninguna compra coincide con la búsqueda.' : 'No se encontraron compras registradas.'}
                </td>
              </tr>
            ) : (
              currentItems.map((compra) => {
                const anulada = compra.estado === 'Anulada';
                return (
                  <tr key={compra.id} style={{ borderBottom: `1px solid ${dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)'}`, opacity: anulada ? 0.75 : 1 }}>
                    <td style={{ padding: '12px 16px', verticalAlign: 'middle' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', background: `${GOLD}1F`, color: GOLD, fontFamily: 'monospace', fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6 }}>
                          {compra.id}
                        </span>
                        <span style={{ fontSize: 10, fontWeight: 600, background: dark ? '#333' : '#F0EAD6', color: subtle, padding: '2px 6px', borderRadius: 4, whiteSpace: 'nowrap' }}>
                          {compra.detalles.length} {compra.detalles.length === 1 ? 'ítem' : 'ítems'}
                        </span>
                      </div>
                    </td>

                    <td style={{ padding: '12px 16px', verticalAlign: 'middle', fontSize: 13, color: fg, whiteSpace: 'nowrap' }}>
                      {fechaCorta(compra.fecha)}
                    </td>

                    <td style={{ padding: '12px 16px', verticalAlign: 'middle' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', background: `${GOLD}14`, color: GOLD, fontFamily: 'monospace', fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6 }} title={compra.nombreProveedor}>
                        {compra.idProveedor}
                      </span>
                      <span style={{ fontSize: 12, color: fg, marginLeft: 6 }}>{compra.nombreProveedor}</span>
                    </td>

                    <td style={{ padding: '12px 16px', verticalAlign: 'middle', fontSize: 12, color: subtle, maxWidth: 280 }}>
                      {compra.descripcion || '—'}
                    </td>

                    <td style={{ padding: '12px 16px', verticalAlign: 'middle', fontWeight: 700, fontSize: 13, color: fg, whiteSpace: 'nowrap', textDecoration: anulada ? 'line-through' : 'none' }}>
                      {compra.total > 0 ? pesos(compra.total) : '—'}
                    </td>

                    {/* Estado: igual que Activo/Inactivo en clientes, pero anular es definitivo */}
                    <td style={{ padding: '12px 16px', verticalAlign: 'middle' }}>
                      {anulada ? (
                        <EstadoPill estado="Anulada" />
                      ) : (
                        <select
                          value={compra.estado}
                          onChange={(e) => { if (e.target.value === 'Anulada') setAnularItem(compra); }}
                          title="Cambiar estado"
                          style={{
                            padding: '4px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700, cursor: 'pointer',
                            background: SUCCESS_BG, color: SUCCESS_TXT, border: `1px solid ${SUCCESS}55`, outline: 'none', fontFamily: FONT,
                          }}
                        >
                          <option value="Registrada">Registrada</option>
                          <option value="Anulada">Anulada</option>
                        </select>
                      )}
                    </td>

                    <td style={{ padding: '12px 16px', verticalAlign: 'middle', textAlign: 'right' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
                        <button onClick={() => setDetalleCompra(compra)} title="Ver detalle" style={botonCircular(BLUE_ACCENT)}>
                          <Eye size={14} color={BLUE_ACCENT} />
                        </button>
                        <button
                          onClick={() => { if (!anulada) handleOpenEdit(compra); }}
                          disabled={anulada}
                          title={anulada ? 'Una compra anulada no se puede editar' : 'Editar fecha, proveedor o descripción'}
                          style={botonCircular(GOLD, anulada)}
                        >
                          <Pencil size={14} color={fg} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* CONTROLES DE PAGINACIÓN */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, padding: '0 8px', flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontSize: 12, color: subtle }}>
          Mostrando de {comprasFiltradas.length === 0 ? 0 : indexOfFirstItem + 1} a {Math.min(indexOfLastItem, comprasFiltradas.length)} de {comprasFiltradas.length} compras · {totalGeneralItems} detalles en total
        </span>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {[
            { texto: 'Anterior', deshabilitado: currentPage === 1, ir: () => setCurrentPage(prev => Math.max(prev - 1, 1)) },
            null,
            { texto: 'Siguiente', deshabilitado: currentPage === totalPages || totalPages === 0, ir: () => setCurrentPage(prev => Math.min(prev + 1, totalPages)) },
          ].map((b, i) => b === null ? (
            <span key={i} style={{ fontSize: 13, fontWeight: 700, color: fg, padding: '0 8px' }}>Página {currentPage} de {totalPages || 1}</span>
          ) : (
            <button key={i} onClick={b.ir} disabled={b.deshabilitado} style={{
              padding: '6px 12px', borderRadius: 6, border: `1px solid ${borderNormal}`,
              background: b.deshabilitado ? (dark ? '#1a1a1a' : '#f5f5f5') : 'transparent',
              color: b.deshabilitado ? subtle : fg, cursor: b.deshabilitado ? 'not-allowed' : 'pointer',
              fontFamily: FONT, fontSize: 13, fontWeight: 600
            }}>{b.texto}</button>
          ))}
        </div>
      </div>

      {/* ============ MODAL NUEVA COMPRA ============ */}
      {isCreateOpen && (
        <div style={fondoModal}>
          <div style={cajaModal(820)}>
            {barraOro}
            <div style={{ padding: '16px 24px', flexShrink: 0, borderBottom: `1px solid ${GOLD}25`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: fg }}>Nueva Compra</h3>
              <button onClick={() => setIsCreateOpen(false)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: subtle }}><X size={18} /></button>
            </div>

            <form onSubmit={handleSaveCreate} noValidate style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
              <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16, overflowY: 'auto' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <div>
                    <Etiqueta texto="ID (auto)" />
                    <input type="text" value="Se genera al guardar" disabled style={{ ...estiloSoloLectura, color: subtle }} />
                  </div>
                  <div>
                    <Etiqueta texto="Fecha" obligatorio />
                    <input type="date" max={hoy()} value={formFecha} onChange={(e) => { setFormFecha(e.target.value); tocar('fecha'); }} onBlur={() => tocar('fecha')} style={estiloCampo('fecha')} />
                    <MensajeError campo="fecha" />
                  </div>
                </div>

                <div>
                  <Etiqueta texto="Proveedor" obligatorio />
                  <select value={formProveedor} onChange={(e) => { setFormProveedor(e.target.value); tocar('proveedor'); }} onBlur={() => tocar('proveedor')} style={estiloCampo('proveedor')}>
                    <option value="">— Seleccionar proveedor —</option>
                    {proveedores.map(p => (
                      <option key={p.id} value={p.id}>{p.id} — {p.nombre}</option>
                    ))}
                  </select>
                  <MensajeError campo="proveedor" />
                </div>

                <div>
                  <Etiqueta texto="Descripción" />
                  <input type="text" placeholder="Descripción general de la compra (opcional)" value={formDescripcion} onChange={(e) => { setFormDescripcion(e.target.value); tocar('descripcion'); }} style={estiloCampo('descripcion')} />
                  <MensajeError campo="descripcion" />
                </div>

                {/* === INSUMOS DE LA COMPRA === */}
                <div style={{ marginTop: 4, borderTop: `1px solid ${GOLD}40`, paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <label style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: subtle }}>
                      Insumos de la compra <span style={{ color: DANGER }}>*</span>
                    </label>
                    <button
                      type="button"
                      onClick={agregarFilaDetalle}
                      style={{ background: `${GOLD}20`, border: `1px solid ${GOLD}`, color: GOLD, fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontFamily: FONT }}
                    >
                      <Plus size={12} /> Añadir fila
                    </button>
                  </div>

                  {encabezadoFilas}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 240, overflowY: 'auto', paddingRight: 4 }}>
                    {formDetalles.map((fila, index) => {
                      const t = calcularFila(fila);
                      const insumo = insumoPorId.get(fila.idInsumo);
                      return (
                        <div key={index} style={{ display: 'grid', gridTemplateColumns: COLUMNAS_INSUMOS, gap: 8, alignItems: 'start', background: rowBg, padding: 8, borderRadius: 8, border: `1px solid ${borderNormal}` }}>
                          <div>
                            <select
                              value={fila.idInsumo}
                              onChange={(e) => { actualizarFilaDetalle(index, 'idInsumo', e.target.value); tocar(`ins-${index}`); }}
                              onBlur={() => tocar(`ins-${index}`)}
                              style={estiloCelda(`ins-${index}`)}
                            >
                              <option value="">Seleccionar insumo...</option>
                              {insumos.map(ins => (
                                <option key={ins.id} value={ins.id}>{ins.nombre}</option>
                              ))}
                            </select>
                            <MensajeError campo={`ins-${index}`} chico />
                          </div>

                          <UnidadBadge unidad={insumo ? (insumo.unidad_medida ?? 'Unidad') : null} />

                          <div>
                            <input
                              type="number" min="1" step="1" placeholder="Cant."
                              value={fila.cantidad}
                              onChange={(e) => { actualizarFilaDetalle(index, 'cantidad', e.target.value); tocar(`cant-${index}`); }}
                              onBlur={() => tocar(`cant-${index}`)}
                              style={estiloCelda(`cant-${index}`)}
                            />
                            <MensajeError campo={`cant-${index}`} chico />
                          </div>

                          <div>
                            <input
                              type="number" min="0" step="any" placeholder="$ sin IVA"
                              value={fila.valorUnitario}
                              onChange={(e) => { actualizarFilaDetalle(index, 'valorUnitario', e.target.value); tocar(`val-${index}`); }}
                              onBlur={() => tocar(`val-${index}`)}
                              style={estiloCelda(`val-${index}`)}
                            />
                            <MensajeError campo={`val-${index}`} chico />
                          </div>

                          <select
                            value={fila.iva}
                            onChange={(e) => actualizarFilaDetalle(index, 'iva', Number(e.target.value) as TarifaIva)}
                            title="Tarifa de IVA"
                            style={estiloCelda(`iva-${index}`, { padding: '8px 4px' })}
                          >
                            {TARIFAS_IVA.map(tarifa => <option key={tarifa} value={tarifa}>{tarifa}%</option>)}
                          </select>

                          <div style={{ fontSize: 12, fontWeight: 700, color: GOLD, textAlign: 'right', paddingTop: 8 }} title={`Subtotal ${pesos(t.subtotal)} + IVA ${pesos(t.iva)}`}>
                            {pesos(t.total)}
                          </div>

                          <button
                            type="button"
                            onClick={() => eliminarFilaDetalle(index)}
                            disabled={formDetalles.length === 1}
                            title="Quitar esta fila"
                            style={{ background: 'transparent', border: 'none', color: formDetalles.length === 1 ? subtle : DANGER, cursor: formDetalles.length === 1 ? 'not-allowed' : 'pointer', padding: '6px 0', display: 'flex', alignItems: 'center' }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <ResumenTotales {...totalesForm} />
                </div>
              </div>

              <div style={{ ...piePagina, justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11, color: subtle }}><span style={{ color: DANGER }}>*</span> Campos obligatorios · Precios sin IVA</span>
                <div style={{ display: 'flex', gap: 12 }}>
                  <button type="button" onClick={() => setIsCreateOpen(false)} style={botonCancelar}>Cancelar</button>
                  <button type="submit" disabled={guardando} style={botonOro(guardando)}>{guardando ? 'Guardando...' : 'Guardar Compra'}</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============ MODAL DETALLE (solo lectura, mismo formato que Nueva compra) ============ */}
      {detalleCompra && (
        <div style={fondoModal}>
          <div style={cajaModal(820)}>
            {barraOro}
            <div style={{ padding: '16px 24px', flexShrink: 0, borderBottom: `1px solid ${GOLD}25`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: fg }}>Detalle de compra</h3>
                <EstadoPill estado={detalleCompra.estado} />
              </div>
              <button onClick={() => setDetalleCompra(null)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: subtle }}><X size={18} /></button>
            </div>

            <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16, overflowY: 'auto' }}>
              {detalleCompra.estado === 'Anulada' && (
                <div style={{ background: DANGER_BG, border: `1px solid ${DANGER}4D`, borderRadius: 10, padding: '10px 14px', fontSize: 12, color: DANGER_TXT, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Ban size={14} color={DANGER} style={{ flexShrink: 0 }} />
                  <span>
                    Esta compra fue anulada{detalleCompra.fechaAnulacion ? ` el ${new Date(detalleCompra.fechaAnulacion).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}` : ''}.
                    Lo comprado ya se descontó del stock.
                  </span>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <div>
                  <Etiqueta texto="ID compra" />
                  <input type="text" value={detalleCompra.id} readOnly style={{ ...estiloSoloLectura, fontFamily: 'monospace', fontWeight: 700, color: GOLD }} />
                </div>
                <div>
                  <Etiqueta texto="Fecha" />
                  <input type="text" value={fechaCorta(detalleCompra.fecha)} readOnly style={estiloSoloLectura} />
                </div>
              </div>

              <div>
                <Etiqueta texto="Proveedor" />
                <input type="text" value={`${detalleCompra.idProveedor} — ${detalleCompra.nombreProveedor}`} readOnly style={estiloSoloLectura} />
              </div>

              <div>
                <Etiqueta texto="Descripción" />
                <input type="text" value={detalleCompra.descripcion || '—'} readOnly style={estiloSoloLectura} />
              </div>

              <div style={{ marginTop: 4, borderTop: `1px solid ${GOLD}40`, paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: subtle, marginBottom: 4 }}>
                  Insumos de la compra ({detalleCompra.detalles.length})
                </label>

                {encabezadoFilas}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto', paddingRight: 4 }}>
                  {detalleCompra.detalles.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 16, color: subtle, fontSize: 12 }}>No hay ítems registrados en esta compra.</div>
                  ) : detalleCompra.detalles.map(d => (
                    <div key={d.idInsumo} style={{ display: 'grid', gridTemplateColumns: COLUMNAS_INSUMOS, gap: 8, alignItems: 'center', background: rowBg, padding: 8, borderRadius: 8, border: `1px solid ${borderNormal}`, fontSize: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span style={{ background: `${GOLD}14`, color: GOLD, fontFamily: 'monospace', fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, flexShrink: 0 }}>{d.idInsumo}</span>
                        <span style={{ fontWeight: 600, color: fg, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d.nombreInsumo}>{d.nombreInsumo}</span>
                      </div>
                      <UnidadBadge unidad={d.unidadMedida} />
                      <span style={{ fontWeight: 600, color: fg }}>{d.cantidad}</span>
                      <span style={{ color: subtle }}>{pesos(d.valorUnitario)}</span>
                      <span style={{ color: subtle }} title={`IVA: ${pesos(d.valorIva)}`}>{d.ivaPorcentaje}%</span>
                      <span style={{ fontWeight: 700, color: GOLD, textAlign: 'right' }} title={`Subtotal ${pesos(d.subtotal)} + IVA ${pesos(d.valorIva)}`}>{pesos(d.total)}</span>
                      <span />
                    </div>
                  ))}
                </div>

                <ResumenTotales subtotal={detalleCompra.subtotal} iva={detalleCompra.iva} total={detalleCompra.total} />
              </div>
            </div>

            <div style={piePagina}>
              <button type="button" onClick={() => setDetalleCompra(null)} style={botonCancelar}>Cerrar</button>
            </div>
          </div>
        </div>
      )}

      {/* ============ MODAL EDITAR CABECERA ============ */}
      {editCompra && (
        <div style={fondoModal}>
          <div style={cajaModal(500)}>
            {barraOro}
            <div style={{ padding: '16px 24px', flexShrink: 0, borderBottom: `1px solid ${GOLD}25`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: fg }}>Editar Compra</h3>
              <button onClick={() => setEditCompra(null)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: subtle }}><X size={18} /></button>
            </div>

            <form onSubmit={handleSaveEdit} noValidate style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
              <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16, overflowY: 'auto' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <div>
                    <Etiqueta texto="ID compra" />
                    <input type="text" value={editCompra.id} disabled style={{ ...estiloSoloLectura, color: subtle }} />
                  </div>
                  <div>
                    <Etiqueta texto="Fecha" obligatorio />
                    <input type="date" max={hoy()} value={formFecha} onChange={(e) => { setFormFecha(e.target.value); tocar('fecha'); }} onBlur={() => tocar('fecha')} style={estiloCampo('fecha')} />
                    <MensajeError campo="fecha" />
                  </div>
                </div>

                <div>
                  <Etiqueta texto="Proveedor" obligatorio />
                  <select value={formProveedor} onChange={(e) => { setFormProveedor(e.target.value); tocar('proveedor'); }} onBlur={() => tocar('proveedor')} style={estiloCampo('proveedor')}>
                    <option value="">— Seleccionar proveedor —</option>
                    {proveedores.map(p => (
                      <option key={p.id} value={p.id}>{p.id} — {p.nombre}</option>
                    ))}
                    {editCompra.idProveedor && !proveedores.some(p => p.id === editCompra.idProveedor) && (
                      <option value={editCompra.idProveedor}>{editCompra.idProveedor} — {editCompra.nombreProveedor} (inactivo)</option>
                    )}
                  </select>
                  <MensajeError campo="proveedor" />
                </div>

                <div>
                  <Etiqueta texto="Descripción" />
                  <input type="text" value={formDescripcion} onChange={(e) => { setFormDescripcion(e.target.value); tocar('descripcion'); }} style={estiloCampo('descripcion')} />
                  <MensajeError campo="descripcion" />
                </div>

                <div style={{ background: `${GOLD}12`, border: `1px solid ${GOLD}40`, borderRadius: 8, padding: '8px 12px', fontSize: 11, color: subtle }}>
                  Los insumos, cantidades y precios de una compra registrada no se pueden cambiar. Si hay un error, anule la compra y regístrela de nuevo.
                </div>
              </div>

              <div style={{ ...piePagina, justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11, color: subtle }}><span style={{ color: DANGER }}>*</span> Campos obligatorios</span>
                <div style={{ display: 'flex', gap: 12 }}>
                  <button type="button" onClick={() => setEditCompra(null)} style={botonCancelar}>Cancelar</button>
                  <button type="submit" style={botonOro(false)}>Guardar cambios</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============ CONFIRMAR CAMBIOS DE LA EDICIÓN ============ */}
      {confirmarEdicion && editCompra && (
        <div style={{ ...fondoModal, zIndex: 1100 }}>
          <div style={{ width: '100%', maxWidth: 420, borderRadius: 16, backgroundColor: cardBg, boxShadow: '0 20px 60px rgba(0,0,0,0.3)', overflow: 'hidden', textAlign: 'center', paddingBottom: 24, fontFamily: FONT }}>
            <div style={{ height: 4, background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})` }} />
            <div style={{ padding: '24px 24px 0' }}>
              <div style={{ width: 64, height: 64, borderRadius: '50%', background: `${GOLD}20`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                <RefreshCw size={28} color={GOLD} />
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: fg, margin: '0 0 8px' }}>¿Guardar los cambios?</h3>
              <p style={{ fontSize: 13, color: subtle, margin: '0 0 16px' }}>Se actualizará la compra <strong>{editCompra.id}</strong>:</p>
              <div style={{ background: `${GOLD}12`, border: `1px solid ${GOLD}4D`, borderRadius: 10, padding: '10px 14px', fontSize: 12, color: fg, marginBottom: 20, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {cambiosEdicion().map(c => (
                  <div key={c.campo}>
                    <strong>{c.campo}:</strong> <span style={{ color: subtle, textDecoration: 'line-through' }}>{c.antes}</span> → <span style={{ fontWeight: 700 }}>{c.despues}</span>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 12 }}>
                <button onClick={() => setConfirmarEdicion(false)} disabled={guardando} style={{ ...botonCancelar, flex: 1, padding: 10, borderRadius: 10 }}>Cancelar</button>
                <button onClick={guardarEdicion} disabled={guardando} style={{ ...botonOro(guardando), flex: 1, padding: 10, borderRadius: 10 }}>{guardando ? 'Guardando...' : 'Sí, guardar'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============ CONFIRMAR ANULACIÓN ============ */}
      {anularItem && (
        <div style={{ ...fondoModal, zIndex: 1100 }}>
          <div style={{ width: '100%', maxWidth: 440, borderRadius: 16, backgroundColor: cardBg, boxShadow: '0 20px 60px rgba(0,0,0,0.3)', overflow: 'hidden', textAlign: 'center', paddingBottom: 24, fontFamily: FONT }}>
            <div style={{ height: 4, background: `linear-gradient(135deg, ${DANGER}, #f56565)` }} />
            <div style={{ padding: '24px 24px 0' }}>
              <div style={{ width: 64, height: 64, borderRadius: '50%', background: DANGER_BG, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                <Ban size={28} color={DANGER} />
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: fg, margin: '0 0 8px' }}>¿Anular compra?</h3>
              <p style={{ fontSize: 13, color: subtle, margin: '0 0 16px' }}>
                La anulación es <strong>definitiva</strong>: la compra queda en el historial como Anulada y se descuenta del stock lo que se había comprado.
              </p>

              <div style={{ background: DANGER_BG, border: `1px solid ${DANGER}4D`, borderRadius: 10, padding: '10px 14px', fontSize: 12, color: DANGER_TXT, fontWeight: 600, marginBottom: 20, textAlign: 'left' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <AlertTriangle size={14} color={DANGER} style={{ flexShrink: 0 }} />
                  <span>Compra <strong>{anularItem.id}</strong> · {anularItem.nombreProveedor} · {pesos(anularItem.total)}</span>
                </div>
                <ul style={{ margin: 0, paddingLeft: 30, fontWeight: 500 }}>
                  {anularItem.detalles.map(d => (
                    <li key={d.idInsumo}>−{d.cantidad} {d.unidadMedida} de {d.nombreInsumo}</li>
                  ))}
                </ul>
              </div>

              <div style={{ display: 'flex', gap: 12 }}>
                <button onClick={() => setAnularItem(null)} disabled={anulando} style={{ ...botonCancelar, flex: 1, padding: 10, borderRadius: 10 }}>Cancelar</button>
                <button onClick={handleConfirmAnular} disabled={anulando} style={{ flex: 1, padding: '10px', borderRadius: 10, border: 'none', background: DANGER, color: '#FFFFFF', fontWeight: 700, fontSize: 13, cursor: anulando ? 'wait' : 'pointer', opacity: anulando ? 0.7 : 1, fontFamily: FONT }}>
                  {anulando ? 'Anulando...' : 'Sí, anular'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
