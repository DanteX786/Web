import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Search, Pencil, Trash2, X, AlertTriangle, RefreshCw, Power } from 'lucide-react';
import { toast } from 'sonner';
import {
  tipoInsumoService,
  type EstadoTipoInsumo,
  type TipoInsumo,
} from '../services/tipoInsumoService';

// ==========================================
// CONSTANTES DE DISEÑO - SISTEMA STITCHER
// ==========================================
const GOLD = "#C9A227";
const GOLD_LIGHT = "#E6B84A";
const DANGER = "#DC3545";
const DANGER_BG = "#FDECEA";
const DANGER_TXT = "#721c24";
const SUCCESS = "#28A745";
const SUCCESS_BG = "#DCF7E6";
const SUCCESS_TXT = "#155724";
const FONT = 'Montserrat, sans-serif';

const ESTILO_OK = { background: SUCCESS_BG, border: `1px solid ${SUCCESS}`, color: SUCCESS_TXT, fontFamily: FONT };
const ESTILO_ERROR = { background: DANGER_BG, border: `1px solid ${DANGER}`, color: DANGER_TXT, fontFamily: FONT };

const MAX_NOMBRE = 50;
const MAX_DESCRIPCION = 255;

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

/** Quita tildes y mayúsculas para que "telas" encuentre "Telás" y viceversa. */
const normalizar = (v: unknown) =>
  String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Busca el texto en TODOS los valores que se le pasan. */
const coincide = (busqueda: string, valores: unknown[]) => {
  const q = normalizar(busqueda).trim();
  if (!q) return true;
  return valores.some(v => normalizar(v).includes(q));
};

type Campo = 'nombre' | 'descripcion';

interface Props {
  dark?: boolean;
}

export const TipoInsumoView: React.FC<Props> = ({ dark = false }) => {
  const [busqueda, setBusqueda] = useState('');

  const [tipos, setTipos] = useState<TipoInsumo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [estado, setEstado] = useState<EstadoTipoInsumo>('Activo');

  // Cargar los tipos de insumo desde la API al abrir la pantalla
  useEffect(() => {
    tipoInsumoService.listar()
      .then(setTipos)
      .catch((error) => toast.error(mensajeError(error, 'No se pudieron cargar los tipos de insumo. ¿Está encendido el backend?'), { style: ESTILO_ERROR }))
      .finally(() => setCargando(false));
  }, []);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formId, setFormId] = useState('');
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [deleteItem, setDeleteItem] = useState<TipoInsumo | null>(null);
  const [eliminando, setEliminando] = useState(false);

  // Confirmaciones
  const [confirmarEdicion, setConfirmarEdicion] = useState(false);
  const [cambioEstado, setCambioEstado] = useState<{ tipo: TipoInsumo; nuevo: EstadoTipoInsumo } | null>(null);
  const [cambiandoEstado, setCambiandoEstado] = useState(false);

  // Validación en tiempo real: el error de un campo se muestra apenas se toca
  const [tocados, setTocados] = useState<Set<Campo>>(new Set());
  const tocar = (campo: Campo) => setTocados(prev => prev.has(campo) ? prev : new Set(prev).add(campo));

  const bg = dark ? "#121212" : "#F8F9FA";
  const cardBg = dark ? "#1E1E1E" : "#FFFFFF";
  const inputBg = dark ? "#2A2A2A" : "#F3F3F5";
  const fg = dark ? "#F8F9FA" : "#121212";
  const subtle = dark ? "#9A9A9A" : "#6B6B6B";
  const borderNormal = dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";

  const tipoEditando = editingId ? tipos.find(t => t.id === editingId) ?? null : null;

  // ==========================================
  // VALIDACIÓN
  // ==========================================
  const errores: Partial<Record<Campo, string>> = {};
  const nombreLimpio = nombre.trim();
  if (!nombreLimpio) errores.nombre = 'El nombre es obligatorio.';
  else if (nombreLimpio.length < 2) errores.nombre = 'Mínimo 2 caracteres.';
  else if (nombreLimpio.length > MAX_NOMBRE) errores.nombre = `Máximo ${MAX_NOMBRE} caracteres.`;
  else if (tipos.some(t => t.id !== editingId && normalizar(t.nombre).trim() === normalizar(nombreLimpio))) {
    errores.nombre = 'Ya existe un tipo de insumo con ese nombre.';
  }
  if (descripcion.trim().length > MAX_DESCRIPCION) errores.descripcion = `Máximo ${MAX_DESCRIPCION} caracteres.`;

  const errorVisible = (campo: Campo) => (tocados.has(campo) ? errores[campo] : undefined);

  const estiloCampo = (campo?: Campo): React.CSSProperties => ({
    width: '100%', padding: '10px 12px', borderRadius: 8, fontSize: 14,
    backgroundColor: inputBg, color: fg, border: `1px solid ${campo && errorVisible(campo) ? DANGER : borderNormal}`,
    outline: 'none', fontFamily: FONT, boxSizing: 'border-box', transition: 'border-color 0.2s'
  });

  const etiqueta = (texto: string, obligatorio = false) => (
    <label style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: subtle, display: 'block', marginBottom: 6 }}>
      {texto} {obligatorio && <span style={{ color: DANGER }}>*</span>}
    </label>
  );

  const mensajeCampo = (campo: Campo) => {
    const msg = errorVisible(campo);
    return msg ? (
      <div style={{ color: DANGER, fontSize: 11, marginTop: 4, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
        <AlertTriangle size={12} /> {msg}
      </div>
    ) : null;
  };

  // ==========================================
  // CREAR / EDITAR
  // ==========================================
  const handleOpenCreate = () => {
    setEditingId(null);
    setFormId('Se genera al guardar');
    setNombre('');
    setDescripcion('');
    setEstado('Activo');
    setTocados(new Set());
    setIsModalOpen(true);
  };

  const handleOpenEdit = (tipo: TipoInsumo) => {
    setEditingId(tipo.id);
    setFormId(tipo.id);
    setNombre(tipo.nombre);
    setDescripcion(tipo.descripcion ?? '');
    setEstado(tipo.estado);
    setTocados(new Set());
    setIsModalOpen(true);
  };

  /** Lista de lo que cambió (antes → después) para mostrarla en la confirmación. */
  const cambiosEdicion = (): { campo: string; antes: string; despues: string }[] => {
    if (!tipoEditando) return [];
    const cambios: { campo: string; antes: string; despues: string }[] = [];
    if (nombreLimpio !== tipoEditando.nombre) cambios.push({ campo: 'Nombre', antes: tipoEditando.nombre, despues: nombreLimpio });
    const descAntes = (tipoEditando.descripcion ?? '').trim();
    if (descripcion.trim() !== descAntes) cambios.push({ campo: 'Descripción', antes: descAntes || '—', despues: descripcion.trim() || '—' });
    if (estado !== tipoEditando.estado) cambios.push({ campo: 'Estado', antes: tipoEditando.estado, despues: estado });
    return cambios;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setTocados(new Set<Campo>(['nombre', 'descripcion']));
    if (Object.keys(errores).length > 0) {
      toast.error('Revise los campos marcados en rojo.', { style: ESTILO_ERROR });
      return;
    }
    if (editingId) {
      if (cambiosEdicion().length === 0) {
        toast.info('No hay cambios para guardar.');
        return;
      }
      setConfirmarEdicion(true);
      return;
    }
    await guardar();
  };

  const guardar = async () => {
    const datos = { nombre: nombreLimpio, descripcion: descripcion.trim() || null, estado };
    setGuardando(true);
    try {
      if (editingId) {
        const actualizado = await tipoInsumoService.actualizar(editingId, datos);
        setTipos(prev => prev.map(t => t.id === editingId ? actualizado : t));
        toast.success('Tipo de insumo actualizado correctamente', { style: ESTILO_OK });
      } else {
        const nuevo = await tipoInsumoService.crear(datos);
        setTipos(prev => [...prev, nuevo]);
        toast.success(`Tipo de insumo ${nuevo.id} creado correctamente`, { style: ESTILO_OK });
      }
      setConfirmarEdicion(false);
      setIsModalOpen(false);
    } catch (error) {
      toast.error(mensajeError(error, 'No se pudo guardar el tipo de insumo.'), { style: ESTILO_ERROR });
    } finally {
      setGuardando(false);
    }
  };

  // ==========================================
  // CAMBIO DE ESTADO DESDE LA TABLA
  // ==========================================
  const confirmarCambioEstado = async () => {
    if (!cambioEstado) return;
    setCambiandoEstado(true);
    try {
      const actualizado = await tipoInsumoService.actualizar(cambioEstado.tipo.id, { estado: cambioEstado.nuevo });
      setTipos(prev => prev.map(t => t.id === actualizado.id ? actualizado : t));
      toast.success(`${actualizado.nombre} quedó ${actualizado.estado.toLowerCase()}`, { style: ESTILO_OK });
      setCambioEstado(null);
    } catch (error) {
      toast.error(mensajeError(error, 'No se pudo cambiar el estado.'), { style: ESTILO_ERROR });
    } finally {
      setCambiandoEstado(false);
    }
  };

  // ==========================================
  // ELIMINAR
  // ==========================================
  const handleConfirmDelete = async () => {
    if (!deleteItem) return;
    setEliminando(true);
    try {
      await tipoInsumoService.eliminar(deleteItem.id);
      setTipos(prev => prev.filter(t => t.id !== deleteItem.id));
      toast.success('Tipo de insumo eliminado', { style: ESTILO_OK });
      setDeleteItem(null);
    } catch (error) {
      toast.error(mensajeError(error, 'No se pudo eliminar el tipo de insumo.'), { style: ESTILO_ERROR });
      setDeleteItem(null);
    } finally {
      setEliminando(false);
    }
  };

  // ==========================================
  // BÚSQUEDA Y PAGINACIÓN
  // ==========================================
  const tiposFiltrados = useMemo(
    () => tipos.filter(t => coincide(busqueda, [t.id, t.nombre, t.descripcion, t.estado])),
    [tipos, busqueda],
  );

  const [currentPage, setCurrentPage] = useState(1);
  useEffect(() => { setCurrentPage(1); }, [busqueda]);
  const itemsPerPage = 5;
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = tiposFiltrados.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(tiposFiltrados.length / itemsPerPage);

  const fondoModal: React.CSSProperties = {
    position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
  };
  const botonCancelar: React.CSSProperties = {
    flex: 1, padding: '10px', borderRadius: 10, border: 'none',
    background: dark ? '#2A2A2A' : '#E8E8E8', color: fg, fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: FONT
  };
  const botonCircular: React.CSSProperties = {
    width: 32, height: 32, borderRadius: '50%', backgroundColor: 'transparent', border: `1.5px solid ${GOLD}`,
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: fg, transition: 'background-color 0.15s'
  };

  return (
    <div style={{ backgroundColor: bg, color: fg, minHeight: '100vh', padding: 24, fontFamily: FONT, boxSizing: 'border-box' }}>

      {/* ENCABEZADO DEL MÓDULO */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: 24, fontWeight: 800, margin: '0 0 4px', color: fg }}>Tipos de Insumos</h2>
          <p style={{ fontSize: 13, color: subtle, margin: 0 }}>Clasificación y categorización de materiales</p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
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
                fontSize: 13, outline: 'none', fontFamily: FONT, transition: 'border-color 0.2s', boxSizing: 'border-box'
              }}
              onFocus={(e) => { e.target.style.borderColor = GOLD; }}
              onBlur={(e) => { e.target.style.borderColor = borderNormal; }}
            />
          </div>

          <button
            onClick={handleOpenCreate}
            style={{
              background: `linear-gradient(135deg, #C9A227, ${GOLD}, ${GOLD_LIGHT})`,
              color: '#121212', fontWeight: 700, fontSize: 14, borderRadius: 10,
              padding: '8px 16px', border: 'none', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 6, fontFamily: FONT
            }}
          >
            <Plus size={14} /> Nuevo tipo
          </button>
        </div>
      </div>

      {/* TABLA PRINCIPAL */}
      <div style={{
        borderRadius: 12, overflowX: 'auto',
        border: `1px solid ${dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
        background: cardBg
      }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: dark ? '#252525' : '#FAFAFA', borderBottom: `2px solid ${GOLD}` }}>
              {['ID Tip. Insumo', 'Nombre', 'Descripción', 'Estado'].map(h => (
                <th key={h} style={{ textTransform: 'uppercase', fontSize: 10, fontWeight: 700, color: GOLD, letterSpacing: '0.05em', padding: '12px 16px', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
              <th style={{ textTransform: 'uppercase', fontSize: 10, fontWeight: 700, color: GOLD, letterSpacing: '0.05em', padding: '12px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', padding: 24, color: subtle, fontSize: 13 }}>Cargando tipos de insumo...</td>
              </tr>
            ) : tiposFiltrados.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', padding: 24, color: subtle, fontSize: 13 }}>
                  {busqueda ? 'Ningún tipo de insumo coincide con la búsqueda.' : 'No se encontraron registros.'}
                </td>
              </tr>
            ) : (
              currentItems.map((tipo) => {
                const activo = tipo.estado === 'Activo';
                return (
                  <tr key={tipo.id} style={{ borderBottom: `1px solid ${dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)'}` }}>
                    <td style={{ padding: '12px 16px', verticalAlign: 'middle' }}>
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', background: `${GOLD}1F`, color: GOLD,
                        fontFamily: 'monospace', fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6
                      }}>
                        {tipo.id}
                      </span>
                    </td>

                    <td style={{ padding: '12px 16px', verticalAlign: 'middle', fontWeight: 600, fontSize: 13, color: fg }}>
                      {tipo.nombre}
                    </td>

                    <td style={{ padding: '12px 16px', verticalAlign: 'middle', fontSize: 12, color: subtle, maxWidth: 450 }}>
                      {tipo.descripcion || '—'}
                    </td>

                    {/* Estado: se cambia aquí mismo, con confirmación */}
                    <td style={{ padding: '12px 16px', verticalAlign: 'middle' }}>
                      <select
                        value={tipo.estado}
                        onChange={(e) => {
                          const nuevo = e.target.value as EstadoTipoInsumo;
                          if (nuevo !== tipo.estado) setCambioEstado({ tipo, nuevo });
                        }}
                        title="Cambiar estado"
                        style={{
                          padding: '4px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700, cursor: 'pointer', outline: 'none', fontFamily: FONT,
                          background: activo ? SUCCESS_BG : DANGER_BG, color: activo ? SUCCESS_TXT : DANGER_TXT,
                          border: `1px solid ${activo ? `${SUCCESS}55` : `${DANGER}55`}`,
                        }}
                      >
                        <option value="Activo">Activo</option>
                        <option value="Inactivo">Inactivo</option>
                      </select>
                    </td>

                    <td style={{ padding: '12px 16px', verticalAlign: 'middle', textAlign: 'right' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
                        <button
                          onClick={() => handleOpenEdit(tipo)}
                          title="Editar"
                          style={botonCircular}
                          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${GOLD}1A`; }}
                          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                        >
                          <Pencil size={14} color={fg} />
                        </button>

                        <button
                          onClick={() => setDeleteItem(tipo)}
                          title="Eliminar"
                          style={botonCircular}
                          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${GOLD}1A`; }}
                          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                        >
                          <Trash2 size={14} color={fg} />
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
          Mostrando de {tiposFiltrados.length === 0 ? 0 : indexOfFirstItem + 1} a {Math.min(indexOfLastItem, tiposFiltrados.length)} de {tiposFiltrados.length} registros
        </span>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
            disabled={currentPage === 1}
            style={{
              padding: '6px 12px', borderRadius: 6, border: `1px solid ${borderNormal}`,
              background: currentPage === 1 ? (dark ? '#1a1a1a' : '#f5f5f5') : 'transparent',
              color: currentPage === 1 ? subtle : fg, cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
              fontFamily: FONT, fontSize: 13, fontWeight: 600
            }}
          >
            Anterior
          </button>

          <span style={{ fontSize: 13, fontWeight: 700, color: fg, padding: '0 8px' }}>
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
              fontFamily: FONT, fontSize: 13, fontWeight: 600
            }}
          >
            Siguiente
          </button>
        </div>
      </div>

      {/* MODAL DE CREACIÓN / EDICIÓN */}
      {isModalOpen && (
        <div style={{ ...fondoModal, zIndex: 1000 }}>
          <div style={{
            width: '100%', maxWidth: 500, borderRadius: 16, backgroundColor: cardBg,
            border: `1px solid ${GOLD}40`, boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
            display: 'flex', flexDirection: 'column', overflow: 'hidden'
          }}>
            <div style={{ height: 2, background: `linear-gradient(to right, ${GOLD}, ${GOLD_LIGHT}, transparent)` }} />

            <div style={{ padding: '16px 24px', borderBottom: `1px solid ${GOLD}25`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: fg }}>
                {editingId ? 'Editar Tipo de Insumo' : 'Nuevo Tipo de Insumo'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: subtle }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} noValidate style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <div>
                  {etiqueta(editingId ? 'ID' : 'ID (Auto)')}
                  <input
                    type="text"
                    value={formId}
                    disabled
                    style={{
                      width: '100%', padding: '10px 12px', borderRadius: 8, fontSize: 14,
                      backgroundColor: dark ? '#222222' : '#EFEFEF', color: subtle, border: `1px solid ${borderNormal}`,
                      outline: 'none', fontFamily: FONT, boxSizing: 'border-box', cursor: 'not-allowed'
                    }}
                  />
                </div>

                <div>
                  {etiqueta('Nombre', true)}
                  <input
                    type="text"
                    value={nombre}
                    onChange={(e) => { setNombre(e.target.value); tocar('nombre'); }}
                    onBlur={() => tocar('nombre')}
                    placeholder="Ej: Telas"
                    maxLength={MAX_NOMBRE + 10}
                    style={estiloCampo('nombre')}
                  />
                  {mensajeCampo('nombre')}
                </div>
              </div>

              <div>
                {etiqueta('Descripción')}
                <input
                  type="text"
                  value={descripcion}
                  onChange={(e) => { setDescripcion(e.target.value); tocar('descripcion'); }}
                  placeholder="Descripción del tipo de insumo (opcional)"
                  style={estiloCampo('descripcion')}
                />
                {mensajeCampo('descripcion')}
              </div>

              <div>
                {etiqueta('Estado', true)}
                <select
                  value={estado}
                  onChange={(e) => setEstado(e.target.value as EstadoTipoInsumo)}
                  style={estiloCampo()}
                >
                  <option value="Activo">Activo</option>
                  <option value="Inactivo">Inactivo</option>
                </select>
                <div style={{ fontSize: 11, color: subtle, marginTop: 4 }}>
                  Un tipo inactivo no aparece al crear insumos nuevos, pero los insumos que ya lo tienen lo conservan.
                </div>
              </div>

              <div style={{ padding: '16px 24px', margin: '-20px -24px -20px', marginTop: 12, borderTop: `1px solid ${GOLD}25`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, backgroundColor: dark ? '#252525' : '#FAFAFA' }}>
                <span style={{ fontSize: 11, color: subtle }}><span style={{ color: DANGER }}>*</span> Campos obligatorios</span>
                <div style={{ display: 'flex', gap: 12 }}>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: dark ? '#2A2A2A' : '#E8E8E8', color: fg, fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: FONT }}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardando}
                    style={{
                      padding: '8px 24px', borderRadius: 8, border: 'none',
                      background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`, color: '#121212',
                      fontWeight: 700, fontSize: 13, fontFamily: FONT,
                      cursor: guardando ? 'wait' : 'pointer', opacity: guardando ? 0.7 : 1
                    }}
                  >
                    {guardando ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Guardar'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRMAR CAMBIOS DE LA EDICIÓN */}
      {confirmarEdicion && tipoEditando && (
        <div style={{ ...fondoModal, zIndex: 1100 }}>
          <div style={{ width: '100%', maxWidth: 420, borderRadius: 16, backgroundColor: cardBg, boxShadow: '0 20px 60px rgba(0,0,0,0.3)', overflow: 'hidden', textAlign: 'center', paddingBottom: 24 }}>
            <div style={{ height: 4, background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})` }} />
            <div style={{ padding: '24px 24px 0' }}>
              <div style={{ width: 64, height: 64, borderRadius: '50%', background: `${GOLD}20`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                <RefreshCw size={28} color={GOLD} />
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: fg, margin: '0 0 8px' }}>¿Guardar los cambios?</h3>
              <p style={{ fontSize: 13, color: subtle, margin: '0 0 16px' }}>Se actualizará el tipo de insumo <strong>{tipoEditando.id}</strong>:</p>
              <div style={{ background: `${GOLD}12`, border: `1px solid ${GOLD}4D`, borderRadius: 10, padding: '10px 14px', fontSize: 12, color: fg, marginBottom: 20, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {cambiosEdicion().map(c => (
                  <div key={c.campo}>
                    <strong>{c.campo}:</strong> <span style={{ color: subtle, textDecoration: 'line-through' }}>{c.antes}</span> → <span style={{ fontWeight: 700 }}>{c.despues}</span>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 12 }}>
                <button onClick={() => setConfirmarEdicion(false)} disabled={guardando} style={botonCancelar}>Cancelar</button>
                <button onClick={guardar} disabled={guardando} style={{
                  flex: 1, padding: '10px', borderRadius: 10, border: 'none', background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`,
                  color: '#121212', fontWeight: 700, fontSize: 13, cursor: guardando ? 'wait' : 'pointer', opacity: guardando ? 0.7 : 1, fontFamily: FONT
                }}>
                  {guardando ? 'Guardando...' : 'Sí, guardar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMAR CAMBIO DE ESTADO */}
      {cambioEstado && (() => {
        const activar = cambioEstado.nuevo === 'Activo';
        const color = activar ? SUCCESS : DANGER;
        return (
          <div style={{ ...fondoModal, zIndex: 1100 }}>
            <div style={{ width: '100%', maxWidth: 420, borderRadius: 16, backgroundColor: cardBg, boxShadow: '0 20px 60px rgba(0,0,0,0.3)', overflow: 'hidden', textAlign: 'center', paddingBottom: 24 }}>
              <div style={{ height: 4, background: color }} />
              <div style={{ padding: '24px 24px 0' }}>
                <div style={{ width: 64, height: 64, borderRadius: '50%', background: activar ? SUCCESS_BG : DANGER_BG, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                  <Power size={28} color={color} />
                </div>
                <h3 style={{ fontSize: 18, fontWeight: 800, color: fg, margin: '0 0 8px' }}>
                  {activar ? '¿Activar tipo de insumo?' : '¿Inactivar tipo de insumo?'}
                </h3>
                <p style={{ fontSize: 13, color: subtle, margin: '0 0 16px' }}>
                  {activar
                    ? 'Volverá a aparecer para elegirlo al crear insumos nuevos.'
                    : 'Ya no aparecerá al crear insumos nuevos. Los insumos que ya lo tienen lo conservan y no se pierde nada.'}
                </p>
                <div style={{ background: activar ? SUCCESS_BG : DANGER_BG, border: `1px solid ${color}4D`, borderRadius: 10, padding: '10px 14px', fontSize: 12, color: activar ? SUCCESS_TXT : DANGER_TXT, fontWeight: 600, marginBottom: 20 }}>
                  {cambioEstado.tipo.nombre} ({cambioEstado.tipo.id}): {cambioEstado.tipo.estado} → {cambioEstado.nuevo}
                </div>
                <div style={{ display: 'flex', gap: 12 }}>
                  <button onClick={() => setCambioEstado(null)} disabled={cambiandoEstado} style={botonCancelar}>Cancelar</button>
                  <button onClick={confirmarCambioEstado} disabled={cambiandoEstado} style={{
                    flex: 1, padding: '10px', borderRadius: 10, border: 'none', background: color, color: '#FFFFFF',
                    fontWeight: 700, fontSize: 13, cursor: cambiandoEstado ? 'wait' : 'pointer', opacity: cambiandoEstado ? 0.7 : 1, fontFamily: FONT
                  }}>
                    {cambiandoEstado ? 'Guardando...' : activar ? 'Sí, activar' : 'Sí, inactivar'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL DE CONFIRMACIÓN DE ELIMINACIÓN */}
      {deleteItem && (
        <div style={{ ...fondoModal, zIndex: 1100 }}>
          <div style={{ width: '100%', maxWidth: 400, borderRadius: 16, backgroundColor: cardBg, boxShadow: '0 20px 60px rgba(0,0,0,0.3)', overflow: 'hidden', textAlign: 'center', paddingBottom: 24 }}>
            <div style={{ height: 4, background: `linear-gradient(135deg, ${DANGER}, #f56565)` }} />

            <div style={{ padding: '24px 24px 0' }}>
              <div style={{ width: 64, height: 64, borderRadius: '50%', background: DANGER_BG, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                <AlertTriangle size={28} color={DANGER} />
              </div>

              <h3 style={{ fontSize: 18, fontWeight: 800, color: fg, margin: '0 0 8px' }}>¿Eliminar tipo de insumo?</h3>
              <p style={{ fontSize: 13, color: subtle, margin: '0 0 16px' }}>
                Esta acción no se puede deshacer. Si hay insumos con este tipo, no se podrá eliminar: en ese caso inactívelo.
              </p>

              <div style={{
                background: DANGER_BG, border: `1px solid ${DANGER}4D`, borderRadius: 10, padding: '10px 14px', fontSize: 12,
                color: DANGER_TXT, fontWeight: 600, marginBottom: 20, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 8
              }}>
                <AlertTriangle size={14} color={DANGER} style={{ flexShrink: 0 }} />
                <span>Se eliminará el registro <strong>{deleteItem.nombre}</strong> permanentemente.</span>
              </div>

              <div style={{ display: 'flex', gap: 12 }}>
                <button onClick={() => setDeleteItem(null)} disabled={eliminando} style={botonCancelar}>Cancelar</button>
                <button onClick={handleConfirmDelete} disabled={eliminando} style={{
                  flex: 1, padding: '10px', borderRadius: 10, border: 'none', background: DANGER, color: '#FFFFFF',
                  fontWeight: 700, fontSize: 13, cursor: eliminando ? 'wait' : 'pointer', opacity: eliminando ? 0.7 : 1, fontFamily: FONT
                }}>
                  {eliminando ? 'Eliminando...' : 'Sí, eliminar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};