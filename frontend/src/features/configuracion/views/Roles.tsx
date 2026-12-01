import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Pencil, Power, Trash2, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { exportarExcel, subtituloExportacion } from '../../../shared/utils/excel';

import { mensajeError } from '../../../shared/utils/api';
import { EstadoSelect } from '../../../shared/components/EstadoSelect';
import {
  rolService,
  type AsignacionPrivilegios,
  type EstadoRol,
  type Permiso,
  type Privilegio,
  type Rol,
} from '../services/rolService';
import {
  GOLD, SUCCESS, DANGER, FONT,
  tema, estiloInput, coincide, useAutoRefresco,
  IdBadge, Pill, ActionCircleBtn, TableShell, FilaMensaje, Modal, Field, ModuleHeader, Paginacion, ConfirmDialog,
} from '../../produccion/components/ui';

interface RolesViewProps {
  dark?: boolean;
}

const POR_PAGINA = 8;

/** El rol Administrador no se puede eliminar, inactivar ni renombrar (reglas del backend). */
const esRolAdmin = (rol: Pick<Rol, 'descripcion'>) =>
  ['admin', 'administrador'].includes(rol.descripcion.trim().toLowerCase());

/** { id_permiso: [id_privilegio, ...] } a partir de los permisos de un rol. */
const asignacionDe = (rol: Rol): AsignacionPrivilegios =>
  Object.fromEntries(rol.permisos.map((p) => [p.id, [...(p.privilegios ?? [])]]));

// ==========================================
// MATRIZ PERMISOS × PRIVILEGIOS
// ==========================================
interface MatrizPrivilegiosProps {
  permisos: Permiso[];
  privilegios: Privilegio[];
  asignacion: AsignacionPrivilegios;
  dark: boolean;
  soloLectura?: boolean;
  onToggle?: (idPermiso: string, idPrivilegio: string) => void;
  onToggleFila?: (idPermiso: string) => void;
}

/** Casilla nativa con color dorado y estado "a medias" (indeterminate). */
const Casilla: React.FC<{
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  onChange?: () => void;
  label: string;
}> = ({ checked, indeterminate = false, disabled, onChange, label }) => {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = indeterminate; }, [indeterminate]);
  return (
    <input
      ref={ref} type="checkbox" checked={checked} disabled={disabled} onChange={onChange} aria-label={label}
      style={{ width: 16, height: 16, accentColor: GOLD, cursor: disabled ? 'default' : 'pointer', margin: 0 }}
    />
  );
};

/** Un permiso por fila y un privilegio (Ver, Crear, Editar, Eliminar) por columna. */
function MatrizPrivilegios({
  permisos, privilegios, asignacion, dark, soloLectura = false, onToggle, onToggleFila,
}: MatrizPrivilegiosProps) {
  const t = tema(dark);
  const celda: React.CSSProperties = { padding: '8px 12px', borderBottom: `1px solid ${t.border}` };
  const encabezado: React.CSSProperties = {
    ...celda, textTransform: 'uppercase', fontSize: 10, fontWeight: 700, color: GOLD, letterSpacing: '0.05em',
    whiteSpace: 'nowrap', borderBottom: `2px solid ${GOLD}`,
  };
  return (
    <div style={{ borderRadius: 12, overflowX: 'auto', border: `1px solid ${t.border}`, background: t.cardBg }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: FONT }}>
        <thead>
          <tr style={{ background: dark ? '#252525' : '#FAFAFA' }}>
            <th style={{ ...encabezado, textAlign: 'left' }}>Permiso</th>
            {privilegios.map((pr) => <th key={pr.id} style={{ ...encabezado, textAlign: 'center', width: 76 }}>{pr.descripcion}</th>)}
            {!soloLectura && <th style={{ ...encabezado, textAlign: 'center', width: 76 }}>Todos</th>}
          </tr>
        </thead>
        <tbody>
          {permisos.map((perm) => {
            const marcados = asignacion[perm.id] ?? [];
            const completo = privilegios.length > 0 && marcados.length === privilegios.length;
            return (
              <tr key={perm.id} style={{ opacity: soloLectura && marcados.length === 0 ? 0.4 : 1 }}>
                <td style={{ ...celda, fontSize: 13, fontWeight: 600, color: t.fg }}>{perm.descripcion}</td>
                {privilegios.map((pr) => (
                  <td key={pr.id} style={{ ...celda, textAlign: 'center' }}>
                    <Casilla checked={marcados.includes(pr.id)} disabled={soloLectura}
                      onChange={() => onToggle?.(perm.id, pr.id)} label={`${pr.descripcion} en ${perm.descripcion}`} />
                  </td>
                ))}
                {!soloLectura && (
                  <td style={{ ...celda, textAlign: 'center' }}>
                    <Casilla checked={completo} indeterminate={marcados.length > 0 && !completo}
                      onChange={() => onToggleFila?.(perm.id)} label={`Todos los privilegios en ${perm.descripcion}`} />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ==========================================
// VISTA PRINCIPAL
// ==========================================
export default function RolesView({ dark = false }: RolesViewProps) {
  const t = tema(dark);

  const [roles, setRoles] = useState<Rol[]>([]);
  const [permisos, setPermisos] = useState<Permiso[]>([]);
  const [privilegios, setPrivilegios] = useState<Privilegio[]>([]);
  const [cargando, setCargando] = useState(true);

  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<'' | EstadoRol>('');
  const [pagina, setPagina] = useState(1);

  // Formulario (crear / editar)
  const [modal, setModal] = useState<{ rol: Rol | null } | null>(null);
  const [formDesc, setFormDesc] = useState('');
  const [formPerms, setFormPerms] = useState<AsignacionPrivilegios>({});
  // Campos tocados: el error aparece apenas se escribe o se marca algo (validación en vivo)
  const [tocados, setTocados] = useState<{ nombre?: boolean; permisos?: boolean }>({});
  const [guardando, setGuardando] = useState(false);

  // Otras ventanas
  const [detalle, setDetalle] = useState<Rol | null>(null);
  const [cambioEstado, setCambioEstado] = useState<{ rol: Rol; nuevo: EstadoRol } | null>(null);
  const [confirmEliminar, setConfirmEliminar] = useState<Rol | null>(null);
  const [procesando, setProcesando] = useState(false);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    try {
      const [listaRoles, listaPermisos, listaPrivilegios] = await Promise.all([
        rolService.listar(), rolService.listarPermisos(), rolService.listarPrivilegios(),
      ]);
      setRoles(listaRoles);
      setPermisos(listaPermisos);
      setPrivilegios(listaPrivilegios);
    } catch (e) {
      if (!silencioso) toast.error(mensajeError(e));
    } finally {
      if (!silencioso) setCargando(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);
  useAutoRefresco(() => { if (!modal) cargar(true); });

  const nombrePrivilegio = useMemo(
    () => Object.fromEntries(privilegios.map((pr) => [pr.id, pr.descripcion])), [privilegios]);

  /** "Gestionar clientes: Ver, Crear" por cada permiso del rol (para buscar y exportar). */
  const resumenPermisos = useCallback((rol: Rol) => rol.permisos.map((p) =>
    `${p.descripcion}: ${(p.privilegios ?? []).map((id) => nombrePrivilegio[id] ?? id).join(', ')}`), [nombrePrivilegio]);

  // ---------- Formulario ----------
  const abrirNuevo = () => {
    setFormDesc('');
    setFormPerms({});
    setTocados({});
    setModal({ rol: null });
  };

  const abrirEditar = (rol: Rol) => {
    setFormDesc(rol.descripcion);
    setFormPerms(asignacionDe(rol));
    setTocados({});
    setModal({ rol });
  };

  // Ver es la base: al marcar Crear, Editar o Eliminar se marca Ver; al quitar Ver se quita todo el permiso
  const idVer = privilegios.find((pr) => pr.descripcion === 'Ver')?.id;
  const ordenar = (lista: string[]) => privilegios.map((pr) => pr.id).filter((id) => lista.includes(id));

  const togglePrivilegio = (idPermiso: string, idPrivilegio: string) => {
    setTocados((tc) => ({ ...tc, permisos: true }));
    setFormPerms((prev) => {
      const actuales = prev[idPermiso] ?? [];
      let nuevos: string[];
      if (actuales.includes(idPrivilegio)) {
        nuevos = idPrivilegio === idVer ? [] : actuales.filter((id) => id !== idPrivilegio);
      } else {
        nuevos = [...actuales, idPrivilegio];
        if (idVer && !nuevos.includes(idVer)) nuevos.push(idVer);
      }
      const resto = { ...prev };
      delete resto[idPermiso];
      return nuevos.length ? { ...resto, [idPermiso]: ordenar(nuevos) } : resto;
    });
  };

  const toggleFila = (idPermiso: string) => {
    setTocados((tc) => ({ ...tc, permisos: true }));
    setFormPerms((prev) => {
      const completo = (prev[idPermiso] ?? []).length === privilegios.length;
      const resto = { ...prev };
      delete resto[idPermiso];
      return completo ? resto : { ...resto, [idPermiso]: privilegios.map((pr) => pr.id) };
    });
  };

  const totalCasillas = permisos.length * privilegios.length;
  const casillasMarcadas = Object.values(formPerms).reduce((n, lista) => n + lista.length, 0);
  const permisosMarcados = Object.keys(formPerms).length;

  const toggleTodos = () => {
    setTocados((tc) => ({ ...tc, permisos: true }));
    if (casillasMarcadas === totalCasillas) setFormPerms({});
    else setFormPerms(Object.fromEntries(permisos.map((p) => [p.id, privilegios.map((pr) => pr.id)])));
  };

  // ---------- Validación en vivo (las mismas reglas del backend) ----------
  const nombreLimpio = formDesc.trim();
  const errorNombre = !nombreLimpio ? 'Escribe el nombre del rol.'
    : nombreLimpio.length < 3 ? 'El nombre debe tener al menos 3 caracteres.'
    : roles.some((r) => r.id !== modal?.rol?.id && r.descripcion.trim().toLowerCase() === nombreLimpio.toLowerCase())
      ? 'Ya existe un rol con ese nombre.'
      : null;
  const errorPermisos = permisosMarcados === 0 ? 'Selecciona al menos un permiso con un privilegio.' : null;
  const errorNombreVisible = tocados.nombre ? errorNombre : null;
  const errorPermisosVisible = tocados.permisos ? errorPermisos : null;

  const guardar = async () => {
    if (!modal || guardando) return;
    if (errorNombre || errorPermisos) {
      setTocados({ nombre: true, permisos: true });
      toast.error('Revisa los campos marcados en rojo.');
      return;
    }
    const datos = {
      descripcion: formDesc.trim(),
      permisos: Object.entries(formPerms).map(([id, lista]) => ({ id, privilegios: lista })),
    };
    setGuardando(true);
    try {
      if (modal.rol) {
        await rolService.actualizar(modal.rol.id, datos);
        toast.success('Rol actualizado correctamente.');
      } else {
        await rolService.crear({ ...datos, estado: 'Activo' });
        toast.success('Rol creado correctamente.');
      }
      setModal(null);
      await cargar(true);
    } catch (e) {
      toast.error(mensajeError(e), { duration: 8000 });
    } finally {
      setGuardando(false);
    }
  };

  // ---------- Inactivar / activar y eliminar (siempre con confirmación) ----------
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

  // ---------- Búsqueda (por cualquier dato del rol), filtro y paginación ----------
  const filtrados = useMemo(() => roles
    .filter((r) => !filtroEstado || r.estado === filtroEstado)
    .filter((r) => coincide(busqueda, [
      r.id, r.descripcion, r.estado, `${r.permisos.length} módulos`, ...resumenPermisos(r),
    ])), [roles, busqueda, filtroEstado, resumenPermisos]);

  useEffect(() => { setPagina(1); }, [busqueda, filtroEstado]);
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const visibles = filtrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  /** Exporta los roles de la tabla (con la búsqueda y el filtro aplicados, todas las páginas). */
  const descargarExcel = () => exportarExcel({
    archivo: 'roles', hoja: 'Roles', titulo: 'Roles y permisos',
    subtitulo: subtituloExportacion(busqueda, filtrados.length) + (filtroEstado ? ` · Estado: ${filtroEstado}` : ''),
    filas: filtrados,
    columnas: [
      { titulo: 'ID', valor: (r) => r.id },
      { titulo: 'Rol', valor: (r) => r.descripcion },
      { titulo: 'Estado', valor: (r) => r.estado },
      { titulo: 'Módulos', valor: (r) => r.permisos.length },
      { titulo: 'Permisos y privilegios', valor: (r) => resumenPermisos(r).join(' · '), ancho: 80 },
    ],
  });

  const celda: React.CSSProperties = { padding: '12px 14px' };

  return (
    <div style={{ backgroundColor: t.bg, color: t.fg, minHeight: '100vh', padding: 24, fontFamily: FONT }}>
      <ModuleHeader
        title="Roles"
        subtitle="Define qué puede ver y hacer cada rol en cada módulo del sistema."
        search={busqueda}
        onSearch={setBusqueda}
        onAdd={abrirNuevo}
        addLabel="Nuevo rol"
        dark={dark}
        extra={
          <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value as '' | EstadoRol)}
            style={estiloInput(dark, { width: 160, padding: '8px 10px' })}>
            <option value="">Todos los estados</option>
            <option value="Activo">Activo</option>
            <option value="Inactivo">Inactivo</option>
          </select>
        }
        excel={{ onClick: descargarExcel, cantidad: filtrados.length }}
      />

      <TableShell headers={['ID', 'Rol', 'Permisos', 'Estado', 'Acciones']} dark={dark}>
        {cargando || visibles.length === 0 ? (
          <FilaMensaje colSpan={5} dark={dark} cargando={cargando}
            texto={roles.length === 0 ? 'Todavía no hay roles registrados.' : 'No se encontraron roles con ese filtro.'} />
        ) : visibles.map((r) => {
          const admin = esRolAdmin(r);
          return (
            <tr key={r.id} style={{ borderBottom: `1px solid ${t.border}` }}>
              <td style={celda}><IdBadge id={r.id} /></td>
              <td style={{ ...celda, fontSize: 13, fontWeight: 700 }}>{r.descripcion}</td>
              <td style={celda}>
                <Pill texto={`${r.permisos.length} ${r.permisos.length === 1 ? 'módulo' : 'módulos'}`} color={GOLD} bg={`${GOLD}1F`} />
              </td>
              <td style={celda}>
                <EstadoSelect estado={r.estado} onCambiar={(nuevo) => setCambioEstado({ rol: r, nuevo })}
                  bloqueado={admin} tituloBloqueado="El rol Administrador no se puede inactivar" />
              </td>
              <td style={celda}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <ActionCircleBtn variant="blue" onClick={() => setDetalle(r)} title="Ver detalle"><Eye size={14} /></ActionCircleBtn>
                  <ActionCircleBtn variant="gold" onClick={() => abrirEditar(r)} title="Editar"><Pencil size={14} /></ActionCircleBtn>
                  {/* El rol Administrador no tiene botón de eliminar */}
                  {!admin && (
                    <ActionCircleBtn variant="danger" onClick={() => setConfirmEliminar(r)} title="Eliminar">
                      <Trash2 size={14} />
                    </ActionCircleBtn>
                  )}
                </div>
              </td>
            </tr>
          );
        })}
      </TableShell>

      <Paginacion pagina={pagina} total={totalPaginas} registros={filtrados.length} porPagina={POR_PAGINA} onCambiar={setPagina} dark={dark} />

      {/* ============ CREAR / EDITAR ============ */}
      {modal && (
        <Modal title={modal.rol ? `Editar rol ${modal.rol.id}` : 'Nuevo rol'} icon={<KeyRound size={16} color={GOLD} />}
          onClose={() => setModal(null)} onSave={guardar} saveLabel={modal.rol ? 'Guardar cambios' : 'Crear rol'}
          saving={guardando} dark={dark} maxWidth="760px">
          <Field label="Nombre del rol *" dark={dark} error={errorNombreVisible}>
            <input value={formDesc} maxLength={100}
              onChange={(e) => { setFormDesc(e.target.value); setTocados((tc) => ({ ...tc, nombre: true })); }}
              onBlur={() => setTocados((tc) => ({ ...tc, nombre: true }))}
              disabled={!!modal.rol && esRolAdmin(modal.rol)}
              title={modal.rol && esRolAdmin(modal.rol) ? 'El nombre del rol Administrador no se puede cambiar' : undefined}
              placeholder="Ej. Vendedor"
              style={estiloInput(dark, {
                border: `1px solid ${errorNombreVisible ? DANGER : tocados.nombre && !errorNombre ? SUCCESS : t.border}`,
              })} />
          </Field>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 12 }}>
              <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: t.subtle }}>
                Permisos y privilegios <span style={{ color: DANGER }}>*</span>
                <span style={{ marginLeft: 8, color: GOLD }}>{permisosMarcados}/{permisos.length} módulos</span>
              </span>
              <button type="button" onClick={toggleTodos} style={{
                padding: '6px 12px', borderRadius: 8, border: `1px solid ${t.border}`, background: t.surface, color: t.fg,
                fontWeight: 600, fontSize: 12, cursor: 'pointer', fontFamily: FONT,
              }}>
                {totalCasillas > 0 && casillasMarcadas === totalCasillas ? 'Desmarcar todos' : 'Marcar todos'}
              </button>
            </div>
            <MatrizPrivilegios permisos={permisos} privilegios={privilegios} asignacion={formPerms} dark={dark}
              onToggle={togglePrivilegio} onToggleFila={toggleFila} />
            <div style={{ fontSize: 11, color: t.subtle, marginTop: 8 }}>
              Ver es la base de cada permiso: al marcar Crear, Editar o Eliminar se marca Ver, y al quitar Ver se quita el permiso completo.
            </div>
            {errorPermisosVisible && (
              <div style={{ color: DANGER, fontSize: 11, marginTop: 4, fontWeight: 600 }}>{errorPermisosVisible}</div>
            )}
          </div>
        </Modal>
      )}

      {/* ============ VER DETALLE ============ */}
      {detalle && (
        <Modal title={`Rol ${detalle.id}`} icon={<Eye size={16} color={GOLD} />} onClose={() => setDetalle(null)} dark={dark} maxWidth="760px">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            {([
              ['Rol', detalle.descripcion],
              ['Estado', detalle.estado],
              ['Módulos', String(detalle.permisos.length)],
            ] as [string, string][]).map(([label, valor]) => (
              <div key={label} style={{ background: t.surface, borderRadius: 8, padding: '10px 14px', minWidth: 0 }}>
                <div style={{ fontSize: 10, letterSpacing: '0.05em', color: t.subtle, marginBottom: 4, textTransform: 'uppercase' }}>{label}</div>
                <div style={{ fontSize: 13, fontWeight: 600, overflowWrap: 'anywhere' }}>{valor}</div>
              </div>
            ))}
          </div>
          <MatrizPrivilegios permisos={permisos} privilegios={privilegios} asignacion={asignacionDe(detalle)} dark={dark} soloLectura />
        </Modal>
      )}

      {/* ============ CONFIRMACIONES ============ */}
      {cambioEstado && (
        <ConfirmDialog
          titulo={cambioEstado.nuevo === 'Inactivo'
            ? `¿Inactivar el rol ${cambioEstado.rol.descripcion}?`
            : `¿Activar el rol ${cambioEstado.rol.descripcion}?`}
          mensaje={cambioEstado.nuevo === 'Inactivo'
            ? 'No se podrá asignar a nuevos usuarios mientras esté inactivo. Sus permisos se conservan.'
            : 'Se podrá volver a asignar a los usuarios.'}
          confirmarLabel={cambioEstado.nuevo === 'Inactivo' ? 'Sí, inactivar' : 'Sí, activar'}
          variante={cambioEstado.nuevo === 'Inactivo' ? 'danger' : 'success'}
          icono={<Power size={28} color={cambioEstado.nuevo === 'Inactivo' ? DANGER : SUCCESS} />}
          procesando={procesando}
          onCancel={() => setCambioEstado(null)}
          onConfirm={() => ejecutar(() => rolService.cambiarEstado(cambioEstado.rol.id, cambioEstado.nuevo),
            `Rol ${cambioEstado.nuevo === 'Inactivo' ? 'inactivado' : 'activado'}.`, () => setCambioEstado(null))}
          dark={dark}
        />
      )}
      {confirmEliminar && (
        <ConfirmDialog
          titulo={`¿Eliminar el rol ${confirmEliminar.descripcion}?`}
          mensaje="Se eliminará el rol con sus permisos y privilegios. Esta acción no se puede deshacer. Si tiene empleados asignados no se podrá eliminar: en ese caso inactívalo."
          confirmarLabel="Sí, eliminar"
          variante="danger"
          icono={<Trash2 size={28} color={DANGER} />}
          procesando={procesando}
          onCancel={() => setConfirmEliminar(null)}
          onConfirm={() => ejecutar(() => rolService.eliminar(confirmEliminar.id), 'Rol eliminado.', () => setConfirmEliminar(null))}
          dark={dark}
        />
      )}
    </div>
  );
}
