import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Pencil, Trash2, Package, Power, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { exportarExcel, subtituloExportacion } from '../../../shared/utils/excel';

import { mensajeError } from '../../../shared/utils/api';
import { EstadoSelect } from '../../../shared/components/EstadoSelect';
import {
  insumoService,
  UNIDADES_MEDIDA,
  type EstadoInsumo,
  type Insumo,
  type TipoInsumo,
} from '../services/insumoService';
import {
  GOLD, SUCCESS, DANGER, FONT,
  tema, estiloInput, coincide, useAutoRefresco,
  IdBadge, ActionCircleBtn, TableShell, FilaMensaje, Modal, Field, ModuleHeader, Paginacion, ConfirmDialog,
} from '../../produccion/components/ui';

interface Props {
  dark?: boolean;
}

const POR_PAGINA = 8;

/** "Unidad" -> "unidades", "Metro" -> "metros", "Cono" -> "conos" */
export const unidadPlural = (unidad: string) => {
  const u = (unidad || 'Unidad').toLowerCase();
  return /[aeiou]$/.test(u) ? `${u}s` : `${u}es`;
};

/** Stock bajo: el insumo está en su stock mínimo o por debajo. */
const stockBajo = (i: Insumo) => i.stock <= i.stock_minimo;

// ==========================================
// FORMULARIO Y VALIDACIONES (las mismas reglas del backend)
// ==========================================
type Campo = 'nombre' | 'tipo_id' | 'descripcion' | 'unidad_medida' | 'stock' | 'stock_minimo' | 'stock_maximo';

interface Formulario {
  nombre: string;
  tipo_id: string;
  descripcion: string;
  unidad_medida: string;
  stock: string;
  stock_minimo: string;
  stock_maximo: string;
}

const formularioVacio = (tipo = ''): Formulario => ({
  nombre: '', tipo_id: tipo, descripcion: '', unidad_medida: 'Unidad', stock: '', stock_minimo: '', stock_maximo: '',
});

/** Valida un número entero 0 o mayor escrito en un campo. */
const errorEntero = (valor: string, etiqueta: string): string | null => {
  if (valor.trim() === '') return `Escribe el ${etiqueta}.`;
  const n = Number(valor);
  if (!Number.isInteger(n)) return `El ${etiqueta} debe ser un número entero.`;
  if (n < 0) return `El ${etiqueta} no puede ser negativo.`;
  return null;
};

export const InsumosView: React.FC<Props> = ({ dark = false }) => {
  const t = tema(dark);

  const [insumos, setInsumos] = useState<Insumo[]>([]);
  const [tipos, setTipos] = useState<TipoInsumo[]>([]);
  const [cargando, setCargando] = useState(true);

  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<'' | EstadoInsumo>('');
  const [pagina, setPagina] = useState(1);

  // Formulario (crear / editar)
  const [modal, setModal] = useState<{ insumo: Insumo | null } | null>(null);
  const [form, setForm] = useState<Formulario>(formularioVacio());
  const [tocados, setTocados] = useState<Partial<Record<Campo, boolean>>>({});
  const [guardando, setGuardando] = useState(false);

  // Otras ventanas
  const [detalle, setDetalle] = useState<Insumo | null>(null);
  const [cambioEstado, setCambioEstado] = useState<{ insumo: Insumo; nuevo: EstadoInsumo } | null>(null);
  const [confirmEliminar, setConfirmEliminar] = useState<Insumo | null>(null);
  const [procesando, setProcesando] = useState(false);

  const avisoStockMostrado = useRef(false);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    try {
      const [lista, listaTipos] = await Promise.all([insumoService.listar(), insumoService.listarTipos()]);
      setInsumos(lista);
      setTipos(listaTipos);
      // Aviso de stock bajo (solo la primera vez que se abre el módulo)
      const bajos = lista.filter((i) => i.estado === 'Activo' && stockBajo(i));
      if (!avisoStockMostrado.current && bajos.length > 0) {
        toast.warning(`¡Atención! Hay ${bajos.length} insumo(s) en su stock mínimo o por debajo.`);
      }
      avisoStockMostrado.current = true;
    } catch (e) {
      if (!silencioso) toast.error(mensajeError(e));
    } finally {
      if (!silencioso) setCargando(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);
  useAutoRefresco(() => { if (!modal) cargar(true); });

  // Tipos que se pueden elegir: los activos (y el que ya tiene el insumo, aunque esté inactivo)
  const tiposElegibles = tipos.filter((tp) => tp.estado !== 'Inactivo' || tp.id === modal?.insumo?.tipo_id);
  // Unidades: Unidad y Metro (y la que ya tenga el insumo si es otra, ej. "Cono")
  const unidades = useMemo(() => {
    const actual = modal?.insumo?.unidad_medida;
    return actual && !(UNIDADES_MEDIDA as readonly string[]).includes(actual) ? [...UNIDADES_MEDIDA, actual] : [...UNIDADES_MEDIDA];
  }, [modal]);

  // ---------- Validación en vivo (se recalcula con cada tecla) ----------
  const errores = useMemo(() => {
    const e: Partial<Record<Campo, string | null>> = {};
    const nombre = form.nombre.trim();
    if (!nombre) e.nombre = 'Escribe el nombre del insumo.';
    else if (nombre.length < 2) e.nombre = 'El nombre debe tener al menos 2 caracteres.';
    else if (insumos.some((i) => i.id !== modal?.insumo?.id && i.nombre.trim().toLowerCase() === nombre.toLowerCase())) {
      e.nombre = 'Ya existe un insumo con ese nombre.';
    }
    if (!form.tipo_id) e.tipo_id = 'Selecciona el tipo de insumo.';
    if (form.descripcion.length > 255) e.descripcion = 'La descripción no puede pasar de 255 caracteres.';
    if (!form.unidad_medida) e.unidad_medida = 'Selecciona la unidad de medida.';
    if (!modal?.insumo) e.stock = errorEntero(form.stock, 'stock inicial');
    e.stock_minimo = errorEntero(form.stock_minimo, 'stock mínimo');
    e.stock_maximo = errorEntero(form.stock_maximo, 'stock máximo');
    if (!e.stock_minimo && !e.stock_maximo && Number(form.stock_maximo) < Number(form.stock_minimo)) {
      e.stock_maximo = 'El stock máximo no puede ser menor que el mínimo.';
    }
    return e;
  }, [form, insumos, modal]);

  const hayErrores = Object.values(errores).some(Boolean);
  const errorVisible = (c: Campo) => (tocados[c] ? errores[c] ?? null : null);

  // Al escribir se marca el campo como tocado, así el error aparece de inmediato
  const cambiar = (c: Campo, valor: string) => {
    setForm((f) => ({ ...f, [c]: valor }));
    setTocados((tc) => ({ ...tc, [c]: true }));
  };
  const salir = (c: Campo) => setTocados((tc) => ({ ...tc, [c]: true }));

  const abrirNuevo = () => {
    setForm(formularioVacio(tipos.find((tp) => tp.estado !== 'Inactivo')?.id ?? ''));
    setTocados({});
    setModal({ insumo: null });
  };

  const abrirEditar = (i: Insumo) => {
    setForm({
      nombre: i.nombre, tipo_id: i.tipo_id ?? '', descripcion: i.descripcion ?? '', unidad_medida: i.unidad_medida || 'Unidad',
      stock: String(i.stock), stock_minimo: String(i.stock_minimo), stock_maximo: String(i.stock_maximo),
    });
    setTocados({});
    setModal({ insumo: i });
  };

  const guardar = async () => {
    if (!modal || guardando) return;
    if (hayErrores) {
      // Muestra todos los errores que falten
      setTocados({ nombre: true, tipo_id: true, descripcion: true, unidad_medida: true, stock: true, stock_minimo: true, stock_maximo: true });
      toast.error('Revisa los campos marcados en rojo.');
      return;
    }
    const datos = {
      nombre: form.nombre.trim(),
      descripcion: form.descripcion.trim() || null,
      tipo_id: form.tipo_id,
      unidad_medida: form.unidad_medida,
      stock_minimo: Number(form.stock_minimo),
      stock_maximo: Number(form.stock_maximo),
    };
    setGuardando(true);
    try {
      if (modal.insumo) {
        // El stock no se envía: lo modifican las compras y la producción
        await insumoService.actualizar(modal.insumo.id, datos);
        toast.success('Insumo actualizado correctamente.');
      } else {
        await insumoService.crear({ ...datos, stock: Number(form.stock) });
        toast.success('Insumo creado correctamente.');
      }
      setModal(null);
      await cargar(true);
    } catch (e) {
      toast.error(mensajeError(e), { duration: 8000 });
    } finally {
      setGuardando(false);
    }
  };

  // ---------- Cambiar estado y eliminar (siempre con confirmación) ----------
  const ejecutar = async (accion: () => Promise<unknown>, ok: string, cerrar: () => void) => {
    setProcesando(true);
    try {
      await accion();
      toast.success(ok);
      cerrar();
      await cargar(true);
    } catch (e) {
      toast.error(mensajeError(e), { duration: 8000 });
    } finally {
      setProcesando(false);
    }
  };

  // ---------- Búsqueda (por cualquier dato del insumo), filtro y paginación ----------
  const filtrados = useMemo(() => insumos
    .filter((i) => !filtroEstado || i.estado === filtroEstado)
    .filter((i) => coincide(busqueda, [
      i.id, i.nombre, i.descripcion, i.stock, i.tipo_id, i.tipo_nombre, i.unidad_medida, unidadPlural(i.unidad_medida),
      i.stock_minimo, i.stock_maximo, i.estado, stockBajo(i) ? 'Stock bajo' : '',
    ])), [insumos, busqueda, filtroEstado]);

  useEffect(() => { setPagina(1); }, [busqueda, filtroEstado]);
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const visibles = filtrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  /** Exporta los insumos de la tabla (con la búsqueda y el filtro aplicados, todas las páginas). */
  const descargarExcel = () => exportarExcel({
    archivo: 'insumos', hoja: 'Insumos', titulo: 'Insumos del taller',
    subtitulo: subtituloExportacion(busqueda, filtrados.length) + (filtroEstado ? ` · Estado: ${filtroEstado}` : ''),
    filas: filtrados,
    columnas: [
      { titulo: 'ID insumo', valor: (i) => i.id },
      { titulo: 'Nombre', valor: (i) => i.nombre },
      { titulo: 'Tipo', valor: (i) => i.tipo_nombre },
      { titulo: 'Descripción', valor: (i) => i.descripcion, ancho: 40 },
      { titulo: 'Unidad', valor: (i) => i.unidad_medida },
      { titulo: 'Stock', valor: (i) => i.stock, tipo: 'numero' },
      { titulo: 'Stock mínimo', valor: (i) => i.stock_minimo, tipo: 'numero' },
      { titulo: 'Stock máximo', valor: (i) => i.stock_maximo, tipo: 'numero' },
      { titulo: 'Estado', valor: (i) => i.estado },
    ],
  });

  const celda: React.CSSProperties = { padding: '12px 14px' };

  // Campos del formulario: borde rojo con error, verde cuando ya está bien
  const bordeDe = (c: Campo) => {
    if (errorVisible(c)) return DANGER;
    if (tocados[c] && !errores[c]) return SUCCESS;
    return t.border;
  };
  const entrada = (c: Campo, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input {...props} value={form[c]} onChange={(ev) => cambiar(c, ev.target.value)} onBlur={() => salir(c)}
      style={estiloInput(dark, { border: `1px solid ${bordeDe(c)}`, ...(props.style ?? {}) })} />
  );
  // Campo numérico con la unidad al lado (ej. "50 metros")
  const entradaStock = (c: Campo) => (
    <div style={{ position: 'relative' }}>
      {entrada(c, { type: 'number', min: 0, step: 1, inputMode: 'numeric', placeholder: '0', style: { paddingRight: 84 } })}
      <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 12, fontWeight: 700, color: GOLD, pointerEvents: 'none' }}>
        {unidadPlural(form.unidad_medida)}
      </span>
    </div>
  );

  return (
    <div style={{ backgroundColor: t.bg, color: t.fg, minHeight: '100vh', padding: 24, fontFamily: FONT }}>
      <ModuleHeader
        title="Insumos"
        subtitle="Materiales e insumos disponibles en el taller"
        search={busqueda}
        onSearch={setBusqueda}
        onAdd={abrirNuevo}
        addLabel="Nuevo insumo"
        dark={dark}
        extra={
          <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value as '' | EstadoInsumo)}
            style={estiloInput(dark, { width: 160, padding: '8px 10px' })}>
            <option value="">Todos los estados</option>
            <option value="Activo">Activo</option>
            <option value="Inactivo">Inactivo</option>
          </select>
        }
        excel={{ onClick: descargarExcel, cantidad: filtrados.length }}
      />

      <TableShell headers={['ID', 'Insumo', 'Descripción', 'Tipo', 'Stock', 'Estado', 'Acciones']} dark={dark}>
        {cargando || visibles.length === 0 ? (
          <FilaMensaje colSpan={7} dark={dark} cargando={cargando}
            texto={insumos.length === 0 ? 'Todavía no hay insumos registrados.' : 'No se encontraron insumos con ese filtro.'} />
        ) : visibles.map((i) => (
          <tr key={i.id} style={{ borderBottom: `1px solid ${t.border}`, opacity: i.estado === 'Inactivo' ? 0.7 : 1 }}>
            <td style={celda}><IdBadge id={i.id} /></td>
            <td style={{ ...celda, fontSize: 13, fontWeight: 700 }}>{i.nombre}</td>
            <td style={{ ...celda, fontSize: 12, color: t.subtle, maxWidth: 260 }}>{i.descripcion || '—'}</td>
            <td style={{ ...celda, fontSize: 12 }}>{i.tipo_nombre ?? '—'}</td>
            <td style={{ ...celda, fontSize: 13, whiteSpace: 'nowrap' }}>
              <span style={{ fontWeight: 800, color: stockBajo(i) ? DANGER : t.fg }}>{i.stock}</span>{' '}
              <span style={{ fontSize: 11, color: t.subtle }}>{unidadPlural(i.unidad_medida)}</span>
              {stockBajo(i) && (
                <span title={`Stock mínimo: ${i.stock_minimo}`} style={{ marginLeft: 6, verticalAlign: 'middle' }}>
                  <AlertTriangle size={13} color={DANGER} />
                </span>
              )}
            </td>
            <td style={celda}>
              <EstadoSelect estado={i.estado} onCambiar={(nuevo) => setCambioEstado({ insumo: i, nuevo })} />
            </td>
            <td style={celda}>
              <div style={{ display: 'flex', gap: 6 }}>
                <ActionCircleBtn variant="blue" onClick={() => setDetalle(i)} title="Ver detalle"><Eye size={14} /></ActionCircleBtn>
                <ActionCircleBtn variant="gold" onClick={() => abrirEditar(i)} title="Editar"><Pencil size={14} /></ActionCircleBtn>
                <ActionCircleBtn variant="danger" onClick={() => setConfirmEliminar(i)} title="Eliminar"><Trash2 size={14} /></ActionCircleBtn>
              </div>
            </td>
          </tr>
        ))}
      </TableShell>

      <Paginacion pagina={pagina} total={totalPaginas} registros={filtrados.length} porPagina={POR_PAGINA} onCambiar={setPagina} dark={dark} />

      {/* ============ CREAR / EDITAR ============ */}
      {modal && (
        <Modal title={modal.insumo ? `Editar insumo ${modal.insumo.id}` : 'Nuevo insumo'} icon={<Package size={16} color={GOLD} />}
          onClose={() => setModal(null)} onSave={guardar} saveLabel={modal.insumo ? 'Guardar cambios' : 'Crear insumo'}
          saving={guardando} dark={dark}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Field label="Nombre *" dark={dark} error={errorVisible('nombre')}>
              {entrada('nombre', { maxLength: 100, placeholder: 'Ej. Tela dril azul' })}
            </Field>
            <Field label="Tipo de insumo *" dark={dark} error={errorVisible('tipo_id')}>
              <select value={form.tipo_id} onChange={(e) => cambiar('tipo_id', e.target.value)} onBlur={() => salir('tipo_id')}
                style={estiloInput(dark, { border: `1px solid ${bordeDe('tipo_id')}` })}>
                <option value="">Selecciona...</option>
                {tiposElegibles.map((tp) => (
                  <option key={tp.id} value={tp.id}>{tp.nombre}{tp.estado === 'Inactivo' ? ' (inactivo)' : ''}</option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Descripción" dark={dark} error={errorVisible('descripcion')}>
            <textarea value={form.descripcion} maxLength={255} rows={2} placeholder="Opcional"
              onChange={(e) => cambiar('descripcion', e.target.value)} onBlur={() => salir('descripcion')}
              style={estiloInput(dark, { border: `1px solid ${bordeDe('descripcion')}`, resize: 'vertical' })} />
          </Field>

          <Field label="Unidad de medida *" dark={dark} error={errorVisible('unidad_medida')}>
            <div style={{ display: 'flex', gap: 8 }}>
              {unidades.map((u) => {
                const sel = form.unidad_medida === u;
                return (
                  <button key={u} type="button" onClick={() => cambiar('unidad_medida', u)} style={{
                    flex: 1, padding: '9px 12px', borderRadius: 8, cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 700,
                    border: `1.5px solid ${sel ? GOLD : t.border}`, background: sel ? `${GOLD}1F` : t.inputBg, color: sel ? GOLD : t.subtle,
                  }}>
                    {u === 'Unidad' ? 'Unidades' : u === 'Metro' ? 'Metros' : u}
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: 11, color: t.subtle, marginTop: 4 }}>
              El stock de este insumo se cuenta en {unidadPlural(form.unidad_medida)}.
            </div>
          </Field>

          <div style={{ display: 'grid', gridTemplateColumns: modal.insumo ? '1fr 1fr' : '1fr 1fr 1fr', gap: 16 }}>
            {!modal.insumo && (
              <Field label="Stock inicial *" dark={dark} error={errorVisible('stock')}>
                {entradaStock('stock')}
              </Field>
            )}
            <Field label="Stock mínimo *" dark={dark} error={errorVisible('stock_minimo')}>
              {entradaStock('stock_minimo')}
            </Field>
            <Field label="Stock máximo *" dark={dark} error={errorVisible('stock_maximo')}>
              {entradaStock('stock_maximo')}
            </Field>
          </div>
          <div style={{ fontSize: 11, color: t.subtle, marginTop: -8 }}>
            {modal.insumo
              ? `Stock actual: ${modal.insumo.stock} ${unidadPlural(form.unidad_medida)}. El stock no se edita aquí: lo mueven las compras y la producción.`
              : 'Cuando el stock llegue al mínimo, el insumo se marca con stock bajo.'}
          </div>
        </Modal>
      )}

      {/* ============ VER DETALLE ============ */}
      {detalle && (
        <Modal title={`Insumo ${detalle.id}`} icon={<Eye size={16} color={GOLD} />} onClose={() => setDetalle(null)} dark={dark} maxWidth="560px">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {([
              ['Nombre', detalle.nombre],
              ['Tipo', detalle.tipo_nombre ?? '—'],
              ['Descripción', detalle.descripcion || '—'],
              ['Estado', detalle.estado],
              ['Stock actual', `${detalle.stock} ${unidadPlural(detalle.unidad_medida)}${stockBajo(detalle) ? ' (stock bajo)' : ''}`],
              ['Unidad de medida', detalle.unidad_medida],
              ['Stock mínimo', `${detalle.stock_minimo} ${unidadPlural(detalle.unidad_medida)}`],
              ['Stock máximo', `${detalle.stock_maximo} ${unidadPlural(detalle.unidad_medida)}`],
            ] as [string, string][]).map(([label, valor]) => (
              <div key={label} style={{ background: t.surface, borderRadius: 8, padding: '10px 14px', minWidth: 0 }}>
                <div style={{ fontSize: 10, letterSpacing: '0.05em', color: t.subtle, marginBottom: 4, textTransform: 'uppercase' }}>{label}</div>
                <div style={{ fontSize: 13, fontWeight: 600, overflowWrap: 'anywhere' }}>{valor}</div>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {/* ============ CONFIRMACIONES ============ */}
      {cambioEstado && (
        <ConfirmDialog
          titulo={cambioEstado.nuevo === 'Inactivo'
            ? `¿Inactivar el insumo ${cambioEstado.insumo.nombre}?`
            : `¿Activar el insumo ${cambioEstado.insumo.nombre}?`}
          mensaje={cambioEstado.nuevo === 'Inactivo'
            ? 'No se podrá asignar a nuevas tareas de producción mientras esté inactivo. Su stock y su historial se conservan.'
            : 'Se podrá volver a asignar a las tareas de producción.'}
          confirmarLabel={cambioEstado.nuevo === 'Inactivo' ? 'Sí, inactivar' : 'Sí, activar'}
          variante={cambioEstado.nuevo === 'Inactivo' ? 'danger' : 'success'}
          icono={<Power size={28} color={cambioEstado.nuevo === 'Inactivo' ? DANGER : SUCCESS} />}
          procesando={procesando}
          onCancel={() => setCambioEstado(null)}
          onConfirm={() => ejecutar(() => insumoService.cambiarEstado(cambioEstado.insumo.id, cambioEstado.nuevo),
            `Insumo ${cambioEstado.nuevo === 'Inactivo' ? 'inactivado' : 'activado'}.`, () => setCambioEstado(null))}
          dark={dark}
        />
      )}
      {confirmEliminar && (
        <ConfirmDialog
          titulo={`¿Eliminar el insumo ${confirmEliminar.nombre}?`}
          mensaje="Se eliminará de forma permanente. Si ya aparece en compras o en producción no se podrá eliminar: en ese caso inactívalo."
          confirmarLabel="Sí, eliminar"
          variante="danger"
          icono={<Trash2 size={28} color={DANGER} />}
          procesando={procesando}
          onCancel={() => setConfirmEliminar(null)}
          onConfirm={() => ejecutar(() => insumoService.eliminar(confirmEliminar.id), 'Insumo eliminado.', () => setConfirmEliminar(null))}
          dark={dark}
        />
      )}
    </div>
  );
};
