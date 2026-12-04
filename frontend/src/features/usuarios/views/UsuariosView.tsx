import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Mail, Pencil, UsersRound, UserCog, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { mensajeError } from '../../../shared/utils/api';
import { exportarExcel, subtituloExportacion } from '../../../shared/utils/excel';
import { nombreTipoDocumento, type EstadoCuenta, type TipoUsuario } from '../../auth/services/authService';
import { usuarioService, type UsuarioMaestro } from '../services/usuarioService';
import { clienteService, type Cliente } from '../services/clienteService';
import { empleadoService } from '../services/empleadoService';
import { rolService, type Rol } from '../../configuracion/services/rolService';
import { soloDigitos, validarContacto, validarCorreo, validarDireccion, validarTelefono } from '../../auth/utils/validaciones';
import {
  GOLD, INFO, SUCCESS, WARNING, DANGER, FONT, tema, estiloInput, fechaHora, coincide,
  IdBadge, Pill, ActionCircleBtn, TableShell, FilaMensaje, Modal, Field, ModuleHeader, Paginacion, Kpi, ConfirmDialog,
} from '../../produccion/components/ui';

interface Props {
  dark?: boolean;
  /** Ya no se usa: los datos se editan aquí mismo en una ventana. Se deja para no romper App. */
  onNavegar?: (vista: string) => void;
}

const POR_PAGINA = 8;

const COLOR_CUENTA: Record<EstadoCuenta, string> = {
  'Activa': SUCCESS,
  'Invitado': WARNING,
  'Sin acceso': '#8A8A8A',
};

// ==========================================
// EDITAR DESDE LA TABLA MAESTRA (mismas reglas que Empleados y Clientes)
// ==========================================
type CampoEdicion = 'nombre' | 'identificacion' | 'contacto' | 'correo' | 'telefono' | 'direccion' | 'id_rol';

interface FormEdicion {
  nombre: string;
  identificacion: string;   // cédula (solo empleados)
  contacto: string;         // persona a contactar (solo clientes con NIT)
  correo: string;
  telefono: string;
  direccion: string;
  id_rol: string;           // solo empleados
}

const validarNombrePersona = (v: string): string | null => {
  const valor = v.trim().replace(/\s+/g, ' ');
  if (!valor) return 'Escribe el nombre completo.';
  if (valor.length > 100) return 'Máximo 100 caracteres.';
  if (!/^[A-Za-zÁÉÍÓÚáéíóúÑñÜü .'-]+$/.test(valor)) return 'Solo letras y espacios.';
  if (valor.split(' ').filter((p) => p.length >= 2).length < 2) return 'Escribe nombre y apellido.';
  return null;
};

/** Errores en vivo del formulario según sea empleado o cliente. */
const erroresEdicion = (f: FormEdicion, tipo: TipoUsuario, cliente: Cliente | null): Record<CampoEdicion, string | null> => {
  if (tipo === 'Empleado') {
    return {
      nombre: validarNombrePersona(f.nombre),
      identificacion: !f.identificacion ? 'Escribe la cédula.'
        : /^\d{6,10}$/.test(f.identificacion) ? null : 'La cédula tiene entre 6 y 10 dígitos, sin puntos.',
      contacto: null,
      correo: validarCorreo(f.correo),
      telefono: validarTelefono('Personal', f.telefono),
      direccion: validarDireccion(f.direccion),
      id_rol: f.id_rol ? null : 'Elige el rol.',
    };
  }
  const esNit = (cliente?.tipo_documento ?? 'NIT') === 'NIT';
  return {
    nombre: !f.nombre.trim() ? (esNit ? 'La razón social es obligatoria.' : 'El nombre es obligatorio.')
      : f.nombre.trim().length < 2 ? 'Debe tener al menos 2 letras.' : null,
    identificacion: null,
    contacto: esNit ? validarContacto('NIT', f.contacto) : null,
    correo: validarCorreo(f.correo),
    telefono: !f.telefono ? 'El teléfono es obligatorio.'
      : f.telefono.length < 7 ? 'Debe tener al menos 7 dígitos.' : f.telefono.length > 20 ? 'Máximo 20 dígitos.' : null,
    direccion: !f.direccion.trim() ? 'La dirección es obligatoria.'
      : f.direccion.trim().length < 5 ? 'Escribe la dirección completa (mínimo 5 caracteres).' : null,
    id_rol: null,
  };
};

const TEXTO_CUENTA: Record<EstadoCuenta, string> = {
  'Activa': 'Puede entrar al aplicativo.',
  'Invitado': 'Se le envió el acceso y aún no lo usa.',
  'Sin acceso': 'Lo registró el taller; todavía no tiene cuenta.',
};

/**
 * Módulo Usuarios: tabla maestra con TODOS los empleados y clientes.
 * Es de consulta: los datos se editan en Empleados o en Clientes y la base de datos
 * los copia solos aquí. Desde aquí se puede (re)enviar el acceso a quien no ha entrado.
 */
export default function UsuariosView({ dark = false }: Props) {
  const t = tema(dark);
  const [usuarios, setUsuarios] = useState<UsuarioMaestro[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState<'' | TipoUsuario>('');
  const [filtroCuenta, setFiltroCuenta] = useState<'' | EstadoCuenta>('');
  const [pagina, setPagina] = useState(1);
  const [detalle, setDetalle] = useState<UsuarioMaestro | null>(null);
  const [paraInvitar, setParaInvitar] = useState<UsuarioMaestro | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Editar en una ventana, sin salir de Usuarios
  const [editando, setEditando] = useState<UsuarioMaestro | null>(null);
  const [clienteEdit, setClienteEdit] = useState<Cliente | null>(null);
  const [roles, setRoles] = useState<Rol[]>([]);
  const [form, setForm] = useState<FormEdicion | null>(null);
  const [original, setOriginal] = useState<FormEdicion | null>(null);
  const [tocados, setTocados] = useState<Partial<Record<CampoEdicion, boolean>>>({});
  const [cargandoEdicion, setCargandoEdicion] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const cargar = async () => {
    try {
      setUsuarios(await usuarioService.listar());
    } catch (e) {
      toast.error(`No se pudieron cargar los usuarios: ${mensajeError(e)}`);
    } finally {
      setCargando(false);
    }
  };
  useEffect(() => { cargar(); }, []);

  const filtrados = useMemo(() => usuarios
    .filter((u) => !filtroTipo || u.tipo_usuario === filtroTipo)
    .filter((u) => !filtroCuenta || u.estado_cuenta === filtroCuenta)
    .filter((u) => coincide(busqueda, [
      u.id_usuario, u.id_origen, u.tipo_usuario, u.documento, nombreTipoDocumento(u.tipo_documento), u.nombre,
      u.correo, u.telefono, u.rol, u.estado, u.estado_cuenta, u.origen, u.creado_por_nombre,
    ])), [usuarios, busqueda, filtroTipo, filtroCuenta]);

  useEffect(() => { setPagina(1); }, [busqueda, filtroTipo, filtroCuenta]);
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const visibles = filtrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  const cuenta = (e: EstadoCuenta) => usuarios.filter((u) => u.estado_cuenta === e).length;

  /** Empleado o cliente: enlace para activar la cuenta (anula el anterior). */
  const puedeInvitar = (u: UsuarioMaestro) => u.estado === 'Activo' && u.estado_cuenta !== 'Activa';

  const confirmarInvitacion = async () => {
    if (!paraInvitar) return;
    setEnviando(true);
    try {
      if (paraInvitar.tipo_usuario === 'Cliente') {
        await clienteService.invitar(paraInvitar.id_origen);
        toast.success(`Le enviamos a ${paraInvitar.correo} el enlace para activar su cuenta.`);
      } else {
        await empleadoService.reenviarAcceso(paraInvitar.id_origen);
        toast.success(`Le enviamos a ${paraInvitar.correo} el enlace para activar su cuenta.`);
      }
      setParaInvitar(null);
      await cargar();
    } catch (e) {
      toast.error(mensajeError(e));
    } finally {
      setEnviando(false);
    }
  };

  // ---------- Editar ----------
  const abrirEditar = async (u: UsuarioMaestro) => {
    setEditando(u); setForm(null); setOriginal(null); setTocados({}); setClienteEdit(null);
    setCargandoEdicion(true);
    try {
      let datos: FormEdicion;
      if (u.tipo_usuario === 'Empleado') {
        const [emp, listaRoles] = await Promise.all([
          empleadoService.obtener(u.id_origen),
          roles.length ? Promise.resolve(roles) : rolService.listar(),
        ]);
        setRoles(listaRoles);
        datos = { nombre: emp.nombre, identificacion: emp.identificacion, contacto: '', correo: emp.correo ?? '',
          telefono: emp.telefono ?? '', direccion: emp.direccion ?? '', id_rol: emp.id_rol ?? '' };
      } else {
        const cli = await clienteService.obtener(u.id_origen);
        setClienteEdit(cli);
        datos = { nombre: cli.nombre, identificacion: '', contacto: cli.nombre_contacto ?? '', correo: cli.correo,
          telefono: cli.telefono ?? '', direccion: cli.direccion ?? '', id_rol: '' };
      }
      setForm(datos); setOriginal(datos);
    } catch (e) {
      toast.error(`No se pudieron cargar los datos: ${mensajeError(e)}`);
      setEditando(null);
    } finally {
      setCargandoEdicion(false);
    }
  };
  const cerrarEditar = () => { setEditando(null); setForm(null); setOriginal(null); setClienteEdit(null); };

  const errores = useMemo(
    () => (form && editando ? erroresEdicion(form, editando.tipo_usuario, clienteEdit) : null),
    [form, editando, clienteEdit]);
  const errorVisible = (c: CampoEdicion) => (tocados[c] && errores ? errores[c] : null);
  const cambiar = (c: CampoEdicion, valor: string) => {
    setForm((f) => (f ? { ...f, [c]: valor } : f));
    setTocados((x) => ({ ...x, [c]: true }));   // se valida mientras escribe
  };
  const bordeCampo = (c: CampoEdicion) => ({ border: `1px solid ${errorVisible(c) ? DANGER : t.border}` });

  const rolesEmpleado = roles.filter((r) => r.estado === 'Activo' && r.descripcion !== 'Cliente');

  const guardarEdicion = async () => {
    if (!editando || !form || !original || !errores) return;
    const campos = Object.keys(errores) as CampoEdicion[];
    setTocados(Object.fromEntries(campos.map((c) => [c, true])));
    const primero = campos.find((c) => errores[c]);
    if (primero) { toast.error(errores[primero] ?? 'Revisa los campos marcados en rojo.'); return; }
    if (JSON.stringify(form) === JSON.stringify(original)) { toast.info('No hay cambios para guardar.'); return; }
    setGuardando(true);
    try {
      if (editando.tipo_usuario === 'Empleado') {
        await empleadoService.actualizar(editando.id_origen, {
          nombre: form.nombre.trim().replace(/\s+/g, ' '),
          identificacion: form.identificacion,
          correo: form.correo.trim().toLowerCase(),
          telefono: form.telefono,
          direccion: form.direccion.trim() || null,
          id_rol: form.id_rol,
        });
      } else {
        const esNit = (clienteEdit?.tipo_documento ?? 'NIT') === 'NIT';
        await clienteService.actualizar(editando.id_origen, {
          nombre: form.nombre.trim(),
          ...(esNit ? { nombre_contacto: form.contacto.trim() } : {}),
          direccion: form.direccion.trim(),
          correo: form.correo.trim().toLowerCase(),
          telefono: form.telefono,
        });
      }
      toast.success(`Datos de ${form.nombre.trim()} actualizados.`);
      cerrarEditar();
      await cargar();
    } catch (e) {
      toast.error(mensajeError(e), { duration: 8000 });
    } finally {
      setGuardando(false);
    }
  };

  const descargarExcel = () => exportarExcel({
    archivo: 'usuarios', hoja: 'Usuarios', titulo: 'Usuarios (empleados y clientes)',
    subtitulo: subtituloExportacion(busqueda, filtrados.length)
      + (filtroTipo ? ` · Tipo: ${filtroTipo}` : '') + (filtroCuenta ? ` · Cuenta: ${filtroCuenta}` : ''),
    filas: filtrados,
    columnas: [
      { titulo: 'ID usuario', valor: (u) => u.id_usuario },
      { titulo: 'Tipo', valor: (u) => u.tipo_usuario },
      { titulo: 'Tipo de documento', valor: (u) => (u.tipo_documento ? nombreTipoDocumento(u.tipo_documento) : 'Identificación') },
      { titulo: 'Documento', valor: (u) => u.documento },
      { titulo: 'Nombre', valor: (u) => u.nombre },
      { titulo: 'Correo', valor: (u) => u.correo },
      { titulo: 'Teléfono', valor: (u) => u.telefono },
      { titulo: 'Rol', valor: (u) => u.rol },
      { titulo: 'Estado', valor: (u) => u.estado },
      { titulo: 'Cuenta', valor: (u) => u.estado_cuenta },
      { titulo: 'Origen', valor: (u) => u.origen },
      { titulo: 'Creado por', valor: (u) => u.creado_por_nombre },
      { titulo: 'Fecha de creación', valor: (u) => u.fecha_creacion?.slice(0, 10), tipo: 'fecha' },
      { titulo: 'Fecha de activación', valor: (u) => u.fecha_activacion?.slice(0, 10), tipo: 'fecha' },
    ],
  });

  const celda: React.CSSProperties = { padding: '12px 14px', fontSize: 12 };
  const fila = (etiqueta: string, valor: React.ReactNode) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: `1px solid ${t.border}`, fontSize: 13 }}>
      <span style={{ color: t.subtle }}>{etiqueta}</span>
      <span style={{ color: t.fg, fontWeight: 600, textAlign: 'right' }}>{valor ?? '—'}</span>
    </div>
  );

  return (
    <div style={{ backgroundColor: t.bg, color: t.fg, minHeight: '100vh', padding: 24, fontFamily: FONT }}>
      <ModuleHeader
        title="Usuarios"
        subtitle="Todos los empleados y clientes en un solo lugar, con su rol y el estado de su cuenta."
        search={busqueda}
        onSearch={setBusqueda}
        excel={{ onClick: descargarExcel, cantidad: filtrados.length }}
        dark={dark}
        extra={
          <>
            <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value as '' | TipoUsuario)}
              style={estiloInput(dark, { width: 150, padding: '8px 10px' })}>
              <option value="">Todos los tipos</option>
              <option value="Empleado">Empleados</option>
              <option value="Cliente">Clientes</option>
            </select>
            <select value={filtroCuenta} onChange={(e) => setFiltroCuenta(e.target.value as '' | EstadoCuenta)}
              style={estiloInput(dark, { width: 170, padding: '8px 10px' })}>
              <option value="">Todas las cuentas</option>
              <option value="Activa">Activa</option>
              <option value="Invitado">Invitado</option>
              <option value="Sin acceso">Sin acceso</option>
            </select>
          </>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 20 }}>
        <Kpi label="Usuarios" valor={usuarios.length} color={GOLD} dark={dark}
          nota={`${usuarios.filter((u) => u.tipo_usuario === 'Empleado').length} empleados · ${usuarios.filter((u) => u.tipo_usuario === 'Cliente').length} clientes`} />
        <Kpi label="Cuenta activa" valor={cuenta('Activa')} color={SUCCESS} dark={dark} />
        <Kpi label="Invitados" valor={cuenta('Invitado')} color={WARNING} dark={dark} nota="Aún no entran" />
        <Kpi label="Sin acceso" valor={cuenta('Sin acceso')} color="#8A8A8A" dark={dark} nota="Clientes sin cuenta" />
      </div>

      <TableShell headers={['Usuario', 'Tipo', 'Documento', 'Nombre', 'Correo', 'Rol', 'Estado', 'Cuenta', 'Acciones']} dark={dark}>
        {cargando || visibles.length === 0 ? (
          <FilaMensaje colSpan={9} dark={dark} cargando={cargando}
            texto={usuarios.length === 0 ? 'Todavía no hay usuarios.' : 'No hay usuarios con ese filtro.'} />
        ) : visibles.map((u) => (
          <tr key={u.id_usuario} style={{ borderBottom: `1px solid ${t.border}` }}>
            <td style={celda}><IdBadge id={u.id_usuario} /></td>
            <td style={celda}>
              <Pill texto={u.tipo_usuario} color={u.tipo_usuario === 'Empleado' ? INFO : GOLD}
                bg={u.tipo_usuario === 'Empleado' ? `${INFO}1A` : `${GOLD}1F`} />
            </td>
            <td style={{ ...celda, fontFamily: 'monospace' }}>
              {u.documento}
              <div style={{ fontSize: 10, color: t.subtle, fontFamily: FONT }}>{u.tipo_documento ?? 'Identificación'}</div>
            </td>
            <td style={{ ...celda, fontWeight: 700, color: t.fg, fontSize: 13 }}>{u.nombre}</td>
            <td style={{ ...celda, color: INFO }}>{u.correo}</td>
            <td style={{ ...celda, color: t.subtle }}>{u.rol}</td>
            <td style={celda}>
              <Pill texto={u.estado} color={u.estado === 'Activo' ? SUCCESS : DANGER}
                bg={u.estado === 'Activo' ? `${SUCCESS}1A` : `${DANGER}1A`} />
            </td>
            <td style={celda} title={TEXTO_CUENTA[u.estado_cuenta]}>
              <Pill texto={u.estado_cuenta} color={COLOR_CUENTA[u.estado_cuenta]} bg={`${COLOR_CUENTA[u.estado_cuenta]}1F`} />
            </td>
            <td style={celda}>
              <div style={{ display: 'flex', gap: 8 }}>
                <ActionCircleBtn variant="blue" onClick={() => setDetalle(u)} title="Ver detalle"><Eye size={14} /></ActionCircleBtn>
                <ActionCircleBtn variant="success" onClick={() => setParaInvitar(u)} disabled={!puedeInvitar(u)}
                  title={!puedeInvitar(u)
                    ? (u.estado_cuenta === 'Activa' ? 'Ya tiene su cuenta activa' : 'El usuario está inactivo')
                    : u.tipo_usuario === 'Cliente'
                      ? (u.estado_cuenta === 'Invitado' ? 'Reenviar invitación' : 'Enviar invitación para activar la cuenta')
                      : 'Reenviar enlace para activar la cuenta'}>
                  <Mail size={14} />
                </ActionCircleBtn>
                <ActionCircleBtn variant="gold" onClick={() => abrirEditar(u)} title="Editar sus datos">
                  <Pencil size={14} />
                </ActionCircleBtn>
              </div>
            </td>
          </tr>
        ))}
      </TableShell>

      <Paginacion pagina={pagina} total={totalPaginas} registros={filtrados.length} porPagina={POR_PAGINA} onCambiar={setPagina} dark={dark} />

      {detalle && (
        <Modal title={`Usuario ${detalle.id_usuario}`} icon={<UsersRound size={16} color={GOLD} />} onClose={() => setDetalle(null)} dark={dark} maxWidth="520px">
          {fila('Tipo', detalle.tipo_usuario)}
          {fila(detalle.tipo_usuario === 'Cliente' ? 'NIT / documento' : 'ID de empleado', detalle.id_origen)}
          {fila(detalle.tipo_documento ? nombreTipoDocumento(detalle.tipo_documento) : 'Identificación', detalle.documento)}
          {fila('Nombre', detalle.nombre)}
          {fila('Correo', detalle.correo)}
          {fila('Teléfono', detalle.telefono)}
          {fila('Dirección', detalle.direccion)}
          {fila('Rol', detalle.rol)}
          {fila('Estado', detalle.estado)}
          {fila('Cuenta', <Pill texto={detalle.estado_cuenta} color={COLOR_CUENTA[detalle.estado_cuenta]} bg={`${COLOR_CUENTA[detalle.estado_cuenta]}1F`} />)}
          {fila('Origen', detalle.origen)}
          {fila('Creado por', detalle.creado_por_nombre)}
          {fila('Fecha de creación', fechaHora(detalle.fecha_creacion))}
          {fila('Última invitación', detalle.fecha_invitacion ? fechaHora(detalle.fecha_invitacion) : null)}
          {fila('Activó su cuenta', detalle.fecha_activacion ? fechaHora(detalle.fecha_activacion) : null)}
          {detalle.tipo_usuario === 'Cliente' && fila('Aceptó tratamiento de datos',
            detalle.acepto_tratamiento_datos && detalle.fecha_aceptacion_datos ? `Sí, ${fechaHora(detalle.fecha_aceptacion_datos)}` : 'No')}
          <p style={{ fontSize: 11, color: t.subtle, margin: '14px 0 0' }}>
            Para cambiar sus datos usa el botón de editar (lápiz) de la tabla.
          </p>
        </Modal>
      )}

      {/* ============ EDITAR (empleado o cliente) ============ */}
      {editando && (
        <Modal
          title={`Editar ${editando.tipo_usuario === 'Cliente' ? 'cliente' : 'empleado'} ${editando.id_origen}`}
          icon={<UserCog size={16} color={GOLD} />}
          onClose={cerrarEditar}
          onSave={form ? guardarEdicion : undefined}
          saveLabel="Guardar cambios"
          saving={guardando}
          dark={dark}
          maxWidth="640px"
        >
          {cargandoEdicion || !form ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 30, color: t.subtle, fontSize: 13 }}>
              <style>{'@keyframes spin { to { transform: rotate(360deg); } }'}</style>
              <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> Cargando datos...
            </div>
          ) : editando.tipo_usuario === 'Empleado' ? (
            <>
              <div style={{ fontSize: 12, color: t.subtle }}>Los campos con <b style={{ color: DANGER }}>*</b> son obligatorios.</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div style={{ gridColumn: 'span 2' }}>
                  <Field label="Nombre completo *" dark={dark} error={errorVisible('nombre')}>
                    <input value={form.nombre} maxLength={100} autoFocus onChange={(e) => cambiar('nombre', e.target.value)}
                      style={estiloInput(dark, bordeCampo('nombre'))} />
                  </Field>
                </div>
                <Field label="Cédula *" dark={dark} error={errorVisible('identificacion')}>
                  <input value={form.identificacion} maxLength={10} inputMode="numeric"
                    onChange={(e) => cambiar('identificacion', soloDigitos(e.target.value).slice(0, 10))}
                    style={estiloInput(dark, bordeCampo('identificacion'))} />
                </Field>
                <Field label="Teléfono celular *" dark={dark} error={errorVisible('telefono')}>
                  <input value={form.telefono} maxLength={10} inputMode="numeric"
                    onChange={(e) => cambiar('telefono', soloDigitos(e.target.value).slice(0, 10))}
                    style={estiloInput(dark, bordeCampo('telefono'))} />
                </Field>
                <div style={{ gridColumn: 'span 2' }}>
                  <Field label="Correo electrónico *" dark={dark} error={errorVisible('correo')}>
                    <input type="email" value={form.correo} maxLength={100} onChange={(e) => cambiar('correo', e.target.value)}
                      style={estiloInput(dark, bordeCampo('correo'))} />
                  </Field>
                </div>
                <div style={{ gridColumn: 'span 2' }}>
                  <Field label="Dirección (opcional)" dark={dark} error={errorVisible('direccion')}>
                    <input value={form.direccion} maxLength={150} onChange={(e) => cambiar('direccion', e.target.value)}
                      style={estiloInput(dark, bordeCampo('direccion'))} />
                  </Field>
                </div>
                <Field label="Rol *" dark={dark} error={errorVisible('id_rol')}>
                  <select value={form.id_rol} onChange={(e) => cambiar('id_rol', e.target.value)} style={estiloInput(dark, bordeCampo('id_rol'))}>
                    <option value="">Seleccionar...</option>
                    {rolesEmpleado.map((r) => <option key={r.id} value={r.id}>{r.descripcion}</option>)}
                  </select>
                </Field>
              </div>
              <div style={{ display: 'flex', gap: 10, background: `${INFO}12`, border: `1px solid ${INFO}40`, borderRadius: 10, padding: '12px 14px', fontSize: 12, lineHeight: 1.6, color: t.fg }}>
                <Mail size={18} color={INFO} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>La contraseña no se edita aquí. Si la olvidó o le cambiaste el correo, usa <b>Reenviar acceso</b> (sobre) en la tabla.</span>
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 12, color: t.subtle }}>Los campos con <b style={{ color: DANGER }}>*</b> son obligatorios.</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <Field label="Tipo de documento (no editable)" dark={dark}>
                  <input value={nombreTipoDocumento(clienteEdit?.tipo_documento ?? 'NIT')} disabled
                    style={estiloInput(dark, { color: t.subtle, cursor: 'not-allowed' })} />
                </Field>
                <Field label="Número de documento (no editable)" dark={dark}>
                  <input value={editando.id_origen} disabled style={estiloInput(dark, { color: t.subtle, cursor: 'not-allowed', fontFamily: 'monospace' })} />
                </Field>
                <div style={{ gridColumn: (clienteEdit?.tipo_documento ?? 'NIT') === 'NIT' ? 'auto' : 'span 2' }}>
                  <Field label={(clienteEdit?.tipo_documento ?? 'NIT') === 'NIT' ? 'Razón social *' : 'Nombre *'} dark={dark} error={errorVisible('nombre')}>
                    <input value={form.nombre} maxLength={100} autoFocus
                      onChange={(e) => cambiar('nombre', (clienteEdit?.tipo_documento ?? 'NIT') === 'NIT' ? e.target.value : e.target.value.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]/g, ''))}
                      style={estiloInput(dark, bordeCampo('nombre'))} />
                  </Field>
                </div>
                {(clienteEdit?.tipo_documento ?? 'NIT') === 'NIT' && (
                  <Field label="Persona de contacto *" dark={dark} error={errorVisible('contacto')}>
                    <input value={form.contacto} maxLength={100}
                      onChange={(e) => cambiar('contacto', e.target.value.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s.'-]/g, ''))}
                      style={estiloInput(dark, bordeCampo('contacto'))} />
                  </Field>
                )}
                <div style={{ gridColumn: 'span 2' }}>
                  <Field label="Dirección *" dark={dark} error={errorVisible('direccion')}>
                    <input value={form.direccion} maxLength={150} onChange={(e) => cambiar('direccion', e.target.value)}
                      style={estiloInput(dark, bordeCampo('direccion'))} />
                  </Field>
                </div>
                <Field label="Correo *" dark={dark} error={errorVisible('correo')}>
                  <input type="email" value={form.correo} maxLength={100} onChange={(e) => cambiar('correo', e.target.value)}
                    style={estiloInput(dark, bordeCampo('correo'))} />
                </Field>
                <Field label="Teléfono *" dark={dark} error={errorVisible('telefono')}>
                  <input value={form.telefono} maxLength={20} inputMode="numeric"
                    onChange={(e) => cambiar('telefono', soloDigitos(e.target.value).slice(0, 20))}
                    style={estiloInput(dark, bordeCampo('telefono'))} />
                </Field>
              </div>
              <div style={{ fontSize: 12, color: t.subtle, background: `${GOLD}12`, border: `1px solid ${GOLD}40`, borderRadius: 8, padding: '10px 12px' }}>
                La contraseña la administra el propio cliente desde su cuenta.
              </div>
            </>
          )}
        </Modal>
      )}

      {paraInvitar && (
        <ConfirmDialog
          titulo={paraInvitar.tipo_usuario === 'Cliente'
            ? `¿${paraInvitar.estado_cuenta === 'Invitado' ? 'Reenviar' : 'Enviar'} invitación a ${paraInvitar.nombre}?`
            : `¿Reenviar el acceso a ${paraInvitar.nombre}?`}
          mensaje={paraInvitar.tipo_usuario === 'Cliente'
            ? `Le llegará a ${paraInvitar.correo} un enlace para crear su contraseña (vence en 72 horas). Si ya tenía uno, el anterior deja de servir.`
            : `Le llegará a ${paraInvitar.correo} un enlace para activar su cuenta y crear su contraseña (vence en 72 horas). Si ya tenía uno, el anterior deja de servir.`}
          confirmarLabel="Sí, enviar"
          variante="success"
          icono={<Mail size={28} color={SUCCESS} />}
          procesando={enviando}
          onCancel={() => setParaInvitar(null)}
          onConfirm={confirmarInvitacion}
          dark={dark}
        />
      )}
    </div>
  );
}
