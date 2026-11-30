import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Plus, Trash2, Pencil, X, Search, AlertTriangle, Mail, RefreshCw
} from 'lucide-react';
import { toast } from 'sonner';
import { BotonExcel } from '../../../shared/components/BotonExcel';
import { exportarExcel, subtituloExportacion } from '../../../shared/utils/excel';
import {
  clienteService,
  type Cliente,
  type EstadoCliente,
} from '../services/clienteService';
import { TIPOS_DOCUMENTO, type TipoDocumento } from '../../auth/services/authService';
import { limpiarDocumento, validarContacto, validarDocumento } from '../../auth/utils/validaciones';

// ==========================================
// PALETA DE COLORES - SISTEMA DE DISEÑO BASE
// ==========================================
const GOLD         = "#C9A227";
const GOLD_LIGHT   = "#E6B84A";
const DANGER       = "#DC3545";
const DANGER_BG    = "#FDECEA";
const DANGER_TXT   = "#721c24";
const SUCCESS_BG   = "#DCF7E6";
const SUCCESS_TXT  = "#155724";

export type { Cliente };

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

/** Quita tildes y pasa a minúsculas para comparar sin importar cómo se escriba. */
const normalizar = (v: unknown) =>
  String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** True si el texto buscado aparece en CUALQUIERA de los valores (igual que en remisiones/producción). */
const coincide = (busqueda: string, valores: unknown[]) => {
  const q = normalizar(busqueda).trim();
  if (!q) return true;
  return valores.some(v => normalizar(v).includes(q));
};

const PATRON_CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

type CampoCliente = 'nit' | 'nombre' | 'contacto' | 'direccion' | 'correo' | 'telefono';

// ==========================================
// COMPONENTES DE DISEÑO BASE COMPARTIDOS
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
  variant?: 'gold' | 'danger';
  onClick: () => void;
  children: React.ReactNode;
  title?: string;
}> = ({ variant = 'gold', onClick, children, title }) => {
  const borderColor = variant === 'danger' ? DANGER : GOLD;
  const iconColor = variant === 'danger' ? DANGER : GOLD;
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        width: 32, height: 32, borderRadius: '50%',
        backgroundColor: 'transparent', border: `1.5px solid ${borderColor}`,
        color: iconColor, cursor: 'pointer', display: 'inline-flex',
        alignItems: 'center', justifyContent: 'center',
        transition: 'transform 0.15s, background-color 0.15s'
      }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = `${borderColor}15`; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent'; }}
    >
      {children}
    </button>
  );
};

export const TableShell: React.FC<{
  headers: string[];
  children: React.ReactNode;
  dark?: boolean;
}> = ({ headers, children, dark }) => (
  <div style={{
    borderRadius: 12, overflowX: 'auto',
    border: `1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'}`,
    background: dark ? '#1E1E1E' : '#FFFFFF'
  }}>
    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontFamily: 'Montserrat, sans-serif' }}>
      <thead>
        <tr style={{ background: dark ? '#252525' : '#FAFAFA', borderBottom: `2px solid ${GOLD}` }}>
          {headers.map((h, i) => (
            <th key={i} style={{
              textTransform: 'uppercase', fontSize: 10, fontWeight: 700,
              color: GOLD, letterSpacing: '0.05em', padding: '12px 14px'
            }}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);

export const Field: React.FC<{
  label: string; dark?: boolean; children: React.ReactNode;
  required?: boolean; error?: string | null;
}> = ({ label, dark, children, required, error }) => (
  <div style={{ width: '100%' }}>
    <label style={{
      fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em',
      color: dark ? '#9A9A9A' : '#6B6B6B', display: 'block', marginBottom: 6
    }}>
      {label}{required && <span style={{ color: DANGER, marginLeft: 3 }}>*</span>}
    </label>
    {children}
    {error && (
      <div style={{ color: DANGER, fontSize: 11, fontWeight: 600, marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
        <AlertTriangle size={11} /> {error}
      </div>
    )}
  </div>
);

/** Ventana de confirmación dorada para cambios (mismo estilo que la de eliminar). */
export const ConfirmCambio: React.FC<{
  titulo: string;
  children: React.ReactNode;
  textoConfirmar: string;
  onCancel: () => void;
  onConfirm: () => void;
  cargando?: boolean;
  dark?: boolean;
}> = ({ titulo, children, textoConfirmar, onCancel, onConfirm, cargando, dark }) => {
  const cardBg = dark ? '#1E1E1E' : '#FFFFFF';
  const fg = dark ? '#F8F9FA' : '#121212';
  return (
    <div style={{
      position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: 16
    }}>
      <div style={{
        width: '100%', maxWidth: 420, borderRadius: 16, backgroundColor: cardBg,
        boxShadow: '0 20px 60px rgba(0,0,0,0.3)', overflow: 'hidden', textAlign: 'center', paddingBottom: 24
      }}>
        <div style={{ height: 4, background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})` }} />
        <div style={{ padding: '24px 24px 0' }}>
          <div style={{
            width: 64, height: 64, borderRadius: '50%', background: `${GOLD}1F`,
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px'
          }}>
            <RefreshCw size={26} color={GOLD} />
          </div>
          <h3 style={{ fontSize: 18, fontWeight: 800, color: fg, margin: '0 0 12px', fontFamily: 'Montserrat, sans-serif' }}>
            {titulo}
          </h3>
          <div style={{
            background: `${GOLD}12`, border: `1px solid ${GOLD}4D`,
            borderRadius: 10, padding: '10px 14px', fontSize: 12,
            color: fg, fontWeight: 600, marginBottom: 20, textAlign: 'left'
          }}>
            {children}
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <button
              onClick={onCancel}
              disabled={cargando}
              style={{
                flex: 1, padding: '10px', borderRadius: 8, border: '1px solid rgba(0,0,0,0.1)',
                background: dark ? '#2A2A2A' : '#EAEAEA', color: fg, fontWeight: 600, fontSize: 13, cursor: 'pointer'
              }}
            >
              Cancelar
            </button>
            <button
              onClick={onConfirm}
              disabled={cargando}
              style={{
                flex: 1, padding: '10px', borderRadius: 8, border: 'none',
                background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`, color: '#121212',
                fontWeight: 700, fontSize: 13, cursor: cargando ? 'wait' : 'pointer', opacity: cargando ? 0.7 : 1
              }}
            >
              {cargando ? 'Guardando...' : textoConfirmar}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ConfirmDelete: React.FC<{
  onCancel: () => void;
  onConfirm: () => void;
  message: string;
  dark?: boolean;
}> = ({ onCancel, onConfirm, message, dark }) => {
  const cardBg = dark ? '#1E1E1E' : '#FFFFFF';
  const fg = dark ? '#F8F9FA' : '#121212';
  return (
    <div style={{
      position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: 16
    }}>
      <div style={{
        width: '100%', maxWidth: 400, borderRadius: 16, backgroundColor: cardBg,
        boxShadow: '0 20px 60px rgba(0,0,0,0.3)', overflow: 'hidden', textAlign: 'center', paddingBottom: 24
      }}>
        <div style={{ height: 4, background: `linear-gradient(135deg, ${DANGER}, #f56565)` }} />
        <div style={{ padding: '24px 24px 0' }}>
          <div style={{
            width: 64, height: 64, borderRadius: '50%', background: DANGER_BG,
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px'
          }}>
            <AlertTriangle size={28} color={DANGER} />
          </div>
          <h3 style={{ fontSize: 18, fontWeight: 800, color: fg, margin: '0 0 12px', fontFamily: 'Montserrat, sans-serif' }}>
            ¿Eliminar cliente?
          </h3>
          <div style={{
            background: DANGER_BG, border: `1px solid ${DANGER}4D`,
            borderRadius: 10, padding: '10px 14px', fontSize: 12,
            color: DANGER_TXT, fontWeight: 600, marginBottom: 20
          }}>
            {message}
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <button
              onClick={onCancel}
              style={{
                flex: 1, padding: '10px', borderRadius: 8, border: '1px solid rgba(0,0,0,0.1)',
                background: dark ? '#2A2A2A' : '#EAEAEA', color: fg, fontWeight: 600, fontSize: 13, cursor: 'pointer'
              }}
            >
              Cancelar
            </button>
            <button
              onClick={onConfirm}
              style={{
                flex: 1, padding: '10px', borderRadius: 8, border: 'none',
                background: DANGER, color: '#FFFFFF', fontWeight: 700, fontSize: 13, cursor: 'pointer'
              }}
            >
              Sí, eliminar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// COMPONENTE PRINCIPAL: CLIENTES VIEW
// ==========================================
interface ClientesViewProps {
  dark?: boolean;
}

export const ClientesView: React.FC<ClientesViewProps> = ({ dark = false }) => {
  const [busqueda, setBusqueda] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  // Cargar clientes desde la API al abrir la pantalla
  useEffect(() => {
    const cargar = async () => {
      try {
        setClientes(await clienteService.listar());
      } catch (error) {
        toast.error(mensajeError(error, 'No se pudieron cargar los clientes. ¿Está encendido el backend?'));
      } finally {
        setCargando(false);
      }
    };
    cargar();
  }, []);

  const [modalForm, setModalForm] = useState(false);
  const [clienteEditar, setClienteEditar] = useState<Cliente | null>(null);
  const [modalDelete, setModalDelete] = useState<Cliente | null>(null);

  // Estados del formulario
  const [formNombre, setFormNombre] = useState('');
  const [formNit, setFormNit] = useState('');
  const [formTipoDoc, setFormTipoDoc] = useState<TipoDocumento>('NIT');
  const [formContacto, setFormContacto] = useState('');
  const [formDireccion, setFormDireccion] = useState('');
  const [formCorreo, setFormCorreo] = useState('');
  const [formTelefono, setFormTelefono] = useState('');
  const [formEstado, setFormEstado] = useState<EstadoCliente>('Activo');
  // El taller NUNCA le pone contraseña al cliente: se registra sin cuenta y él mismo la crea
  // con el enlace que le llega por correo (al crearle su primera remisión o con el botón de invitar).
  const [tocados, setTocados] = useState<Partial<Record<CampoCliente, boolean>>>({});
  const tocar = (campo: CampoCliente) => setTocados(t => (t[campo] ? t : { ...t, [campo]: true }));
  // Confirmaciones antes de cambiar algo
  const [confirmarEdicion, setConfirmarEdicion] = useState(false);
  const [cambioEstado, setCambioEstado] = useState<{ cliente: Cliente; nuevo: EstadoCliente } | null>(null);
  const [cambiandoEstado, setCambiandoEstado] = useState(false);
  const [paraInvitar, setParaInvitar] = useState<Cliente | null>(null);
  const [invitando, setInvitando] = useState(false);

  // Cerrar el desplegable si se hace clic fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const abrirFormulario = (cli?: Cliente) => {
    if (cli) {
      setClienteEditar(cli);
      setFormNombre(cli.nombre);
      setFormNit(cli.nit);
      setFormTipoDoc(cli.tipo_documento ?? 'NIT');
      setFormContacto(cli.nombre_contacto ?? '');
      setFormDireccion(cli.direccion ?? '');
      setFormCorreo(cli.correo);
      setFormTelefono(cli.telefono ?? '');
      setFormEstado(cli.estado);
    } else {
      setClienteEditar(null);
      setFormNombre('');
      setFormNit('');
      setFormTipoDoc('NIT');
      setFormContacto('');
      setFormDireccion('');
      setFormCorreo('');
      setFormTelefono('');
      setFormEstado('Activo');
    }
    setTocados({});
    setConfirmarEdicion(false);
    setModalForm(true);
  };

  const confirmarInvitacion = async () => {
    if (!paraInvitar) return;
    setInvitando(true);
    try {
      const actualizado = await clienteService.invitar(paraInvitar.nit);
      setClientes(clientes.map(c => c.nit === actualizado.nit ? actualizado : c));
      toast.success(`Le enviamos a ${actualizado.correo} el enlace para activar su cuenta.`);
      setParaInvitar(null);
    } catch (error) {
      toast.error(mensajeError(error, 'No se pudo enviar la invitación.'));
    } finally {
      setInvitando(false);
    }
  };

  const bg = dark ? "#121212" : "#F8F9FA";
  const fg = dark ? "#F8F9FA" : "#121212";
  const subtle = dark ? "#9A9A9A" : "#6B6B6B";
  const cardBg = dark ? "#1E1E1E" : "#FFFFFF";
  const inputBg = dark ? "#2A2A2A" : "#F3F3F5";
  const borderNormal = dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";

  // Errores de cada campo, calculados en vivo mientras se escribe
  const errores: Record<CampoCliente, string | null> = {
    nit: clienteEditar ? null
      : !formNit.trim() ? 'El número de documento es obligatorio.'
      : validarDocumento(formTipoDoc, formNit),
    nombre: !formNombre.trim()
      ? (formTipoDoc === 'NIT' ? 'La razón social es obligatoria.' : 'El nombre es obligatorio.')
      : formNombre.trim().length < 2 ? 'Debe tener al menos 2 letras.' : null,
    contacto: formTipoDoc === 'NIT' ? validarContacto(formTipoDoc, formContacto) : null,
    direccion: !formDireccion.trim() ? 'La dirección es obligatoria.'
      : formDireccion.trim().length < 5 ? 'Escriba la dirección completa (mínimo 5 caracteres).' : null,
    correo: !formCorreo.trim() ? 'El correo es obligatorio.'
      : !PATRON_CORREO.test(formCorreo.trim()) ? 'Escriba un correo válido, por ejemplo nombre@gmail.com.' : null,
    telefono: !formTelefono.trim() ? 'El teléfono es obligatorio.'
      : formTelefono.length < 7 ? 'Debe tener al menos 7 dígitos.'
      : formTelefono.length > 20 ? 'Máximo 20 dígitos.' : null,
  };
  const hayErrores = Object.values(errores).some(Boolean);
  /** El error se muestra apenas el usuario toca el campo (escribe o sale de él). */
  const errorVisible = (campo: CampoCliente) => (tocados[campo] ? errores[campo] : null);
  const borde = (campo: CampoCliente) => errorVisible(campo) ? `1.5px solid ${DANGER}` : `1px solid ${borderNormal}`;

  const datosFormulario = () => ({
    nombre: formNombre.trim(),
    ...(formTipoDoc === 'NIT' ? { nombre_contacto: formContacto.trim() } : {}),
    direccion: formDireccion.trim(),
    correo: formCorreo.trim(),
    telefono: formTelefono.trim(),
    estado: formEstado,
  });

  /** Lista de lo que cambió al editar, para mostrarlo en la confirmación. */
  const cambiosEdicion = (): { campo: string; antes: string; despues: string }[] => {
    if (!clienteEditar) return [];
    const lista: { campo: string; antes: string; despues: string }[] = [];
    const comparar = (campo: string, antes: string | null | undefined, despues: string) => {
      if ((antes ?? '').trim() !== despues.trim()) lista.push({ campo, antes: antes || '—', despues: despues || '—' });
    };
    comparar(formTipoDoc === 'NIT' ? 'Razón social' : 'Nombre', clienteEditar.nombre, formNombre);
    if (formTipoDoc === 'NIT') comparar('Persona de contacto', clienteEditar.nombre_contacto, formContacto);
    comparar('Dirección', clienteEditar.direccion, formDireccion);
    comparar('Correo', clienteEditar.correo, formCorreo);
    comparar('Teléfono', clienteEditar.telefono, formTelefono);
    comparar('Estado', clienteEditar.estado, formEstado);
    return lista;
  };

  /** Botón Guardar: valida y, si es una edición, pide confirmación antes de guardar. */
  const handleGuardarCliente = async () => {
    if (hayErrores) {
      setTocados({ nit: true, nombre: true, contacto: true, direccion: true, correo: true, telefono: true });
      toast.error('Revise los campos marcados en rojo.');
      return;
    }
    if (clienteEditar) {
      if (cambiosEdicion().length === 0) {
        toast.info('No hay cambios para guardar.');
        return;
      }
      setConfirmarEdicion(true);
      return;
    }

    setGuardando(true);
    try {
      const nuevo = await clienteService.crear({
        ...datosFormulario(), tipo_documento: formTipoDoc, nit: limpiarDocumento(formTipoDoc, formNit),
      });
      setClientes([...clientes, nuevo].sort((a, b) => a.nombre.localeCompare(b.nombre)));
      toast.success('Cliente registrado. Al crearle su primera remisión le llegará un correo para crear su contraseña.');
      setModalForm(false);
    } catch (error) {
      toast.error(mensajeError(error, 'No se pudo guardar el cliente.'));
    } finally {
      setGuardando(false);
    }
  };

  /** Se ejecuta al confirmar la ventana "¿Guardar cambios?". */
  const guardarEdicion = async () => {
    if (!clienteEditar) return;
    setGuardando(true);
    try {
      const actualizado = await clienteService.actualizar(clienteEditar.nit, datosFormulario());
      setClientes(clientes.map(c => c.nit === actualizado.nit ? actualizado : c));
      toast.success('Cliente actualizado exitosamente');
      setConfirmarEdicion(false);
      setModalForm(false);
    } catch (error) {
      toast.error(mensajeError(error, 'No se pudo guardar el cliente.'));
      setConfirmarEdicion(false);
    } finally {
      setGuardando(false);
    }
  };

  /** Se ejecuta al confirmar el cambio de estado desde la tabla. */
  const confirmarCambioEstado = async () => {
    if (!cambioEstado) return;
    setCambiandoEstado(true);
    try {
      const actualizado = await clienteService.cambiarEstado(cambioEstado.cliente.nit, cambioEstado.nuevo);
      setClientes(clientes.map(c => c.nit === actualizado.nit ? actualizado : c));
      toast.success(`Estado actualizado a ${cambioEstado.nuevo}`);
    } catch (error) {
      toast.error(mensajeError(error, 'No se pudo cambiar el estado.'));
    } finally {
      setCambiandoEstado(false);
      setCambioEstado(null);
    }
  };

  const handleEliminar = async () => {
    if (!modalDelete) return;
    try {
      await clienteService.eliminar(modalDelete.nit);
      setClientes(clientes.filter(c => c.nit !== modalDelete.nit));
      toast.success('Cliente eliminado correctamente');
    } catch (error) {
      toast.error(mensajeError(error, 'No se pudo eliminar el cliente.'));
    } finally {
      setModalDelete(null);
    }
  };

  // Filtrado optimizado para la tabla y las sugerencias desplegables
  // Busca el texto en TODAS las columnas del cliente (ej: "re" encuentra "Andrés", "Cra 45", "correo@...")
  const clientesFiltrados = useMemo(() => clientes.filter(c => coincide(busqueda, [
    c.nit, c.tipo_documento, TIPOS_DOCUMENTO.find(t => t.valor === c.tipo_documento)?.etiqueta,
    c.nombre, c.nombre_contacto, c.direccion, c.correo, c.telefono,
    c.estado, c.estado_cuenta, c.origen,
  ])), [clientes, busqueda]);

  // Lógica para seccionar los datos por página
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentClientes = clientesFiltrados.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(clientesFiltrados.length / itemsPerPage);
  // Al buscar se vuelve a la página 1 (si no, la tabla podía quedar vacía en una página alta)
  useEffect(() => { setCurrentPage(1); }, [busqueda]);

  /** Exporta los clientes de la tabla (con la búsqueda aplicada, todas las páginas). */
  const descargarExcel = () => exportarExcel({
    archivo: 'clientes', hoja: 'Clientes', titulo: 'Clientes del taller',
    subtitulo: subtituloExportacion(busqueda, clientesFiltrados.length),
    filas: clientesFiltrados,
    columnas: [
      { titulo: 'Tipo de documento', valor: c => c.tipo_documento },
      { titulo: 'NIT / Documento', valor: c => c.nit },
      { titulo: 'Nombre', valor: c => c.nombre },
      { titulo: 'Persona de contacto', valor: c => c.nombre_contacto },
      { titulo: 'Correo', valor: c => c.correo },
      { titulo: 'Teléfono', valor: c => c.telefono },
      { titulo: 'Dirección', valor: c => c.direccion, ancho: 36 },
      { titulo: 'Estado', valor: c => c.estado },
      { titulo: 'Cuenta', valor: c => c.estado_cuenta },
      { titulo: 'Origen', valor: c => c.origen },
    ],
  });

  return (
    <div style={{ backgroundColor: bg, color: fg, minHeight: '100vh', padding: 24, fontFamily: 'Montserrat, sans-serif' }}>
      
      {/* HEADER CON BUSCADOR DESPLEGABLE */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 24, fontWeight: 800, margin: '0 0 4px', color: fg, fontFamily: 'Montserrat, sans-serif' }}>Clientes</h2>
          <p style={{ fontSize: 13, color: subtle, margin: 0, fontFamily: 'Montserrat, sans-serif' }}>Registro de clientes del taller</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          
          {/* CONTENEDOR BUSCADOR CON SUGERENCIAS FLOTANTES */}
          <div ref={searchRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Search size={14} color={subtle} style={{ position: 'absolute', left: 12, zIndex: 2 }} />
            <input
              type="text"
              placeholder="Buscar..."
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                setShowDropdown(true);
              }}
              onFocus={() => setShowDropdown(true)}
              style={{
                padding: '8px 12px 8px 36px', borderRadius: 8,
                border: `1px solid ${dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)'}`,
                background: cardBg, color: fg, fontSize: 13, outline: 'none',
                fontFamily: 'Montserrat, sans-serif', width: 220
              }}
            />

            {/* MENÚ DESPLEGABLE HACIA ABAJO CON OPCIONES */}
            {showDropdown && clientesFiltrados.length > 0 && (
              <div style={{
                position: 'absolute', top: 'calc(100% + 6px)', left: 0, right: 0,
                background: cardBg, border: `1px solid ${GOLD}40`, borderRadius: 10,
                boxShadow: '0 10px 25px rgba(0,0,0,0.2)', zIndex: 100, maxHeight: 200, overflowY: 'auto'
              }}>
                {clientesFiltrados.map((c) => (
                  <div
                    key={c.nit}
                    onClick={() => {
                      setBusqueda(c.nit);
                      setShowDropdown(false);
                    }}
                    style={{
                      padding: '10px 12px', fontSize: 12, cursor: 'pointer',
                      borderBottom: `1px solid ${borderNormal}`, display: 'flex',
                      alignItems: 'center', justifyContent: 'between', gap: 8,
                      transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.background = `${GOLD}15`; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.background = 'transparent'; }}
                  >
                    <span style={{ background: GOLD + "1F", color: GOLD, fontFamily: "monospace", fontWeight: 700, padding: "2px 6px", borderRadius: 4 }}>
                      {c.nit}
                    </span>
                    <span style={{ fontWeight: 600, color: fg, flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {c.nombre}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <BotonExcel onClick={descargarExcel} cantidad={clientesFiltrados.length} dark={dark} />

          <button
            onClick={() => abrirFormulario()}
            style={{
              background: `linear-gradient(135deg, #C9A227, ${GOLD}, ${GOLD_LIGHT})`,
              color: '#121212', fontWeight: 700, fontSize: 14, borderRadius: 10,
              padding: '8px 16px', border: 'none', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'Montserrat, sans-serif'
            }}
          >
            <Plus size={16} /> Nuevo cliente
          </button>
        </div>
      </div>

      <TableShell headers={['DOCUMENTO', 'NOMBRE', 'DIRECCIÓN', 'CORREO', 'TELÉFONO', 'ESTADO', 'CUENTA', 'ACCIONES']} dark={dark}>
        {cargando ? (
          <tr>
            <td colSpan={9} style={{ textAlign: 'center', padding: 32, color: subtle, fontSize: 13 }}>
              Cargando clientes...
            </td>
          </tr>
        ) : clientesFiltrados.length === 0 ? (
          <tr>
            <td colSpan={9} style={{ textAlign: 'center', padding: 32, color: subtle, fontSize: 13 }}>
              No se encontraron registros de clientes.
            </td>
          </tr>
        ) : (
          currentClientes.map((cli) => {
            const isActive = cli.estado === 'Activo';
            return (
              <tr key={cli.nit} style={{ borderBottom: `1px solid ${borderNormal}` }}>
                <td style={{ padding: '12px 14px' }}>
                  <IdBadge id={cli.nit} />
                  <div style={{ fontSize: 10, color: subtle, marginTop: 3, fontWeight: 600 }}>
                    {TIPOS_DOCUMENTO.find(t => t.valor === cli.tipo_documento)?.corta ?? cli.tipo_documento}
                  </div>
                </td>
                <td style={{ padding: '12px 14px', fontWeight: 700, color: fg, fontSize: 13 }}>
                  {cli.nombre}
                  {cli.tipo_documento === 'NIT' && cli.nombre_contacto && (
                    <div style={{ fontSize: 11, color: subtle, fontWeight: 500, marginTop: 2 }}>Contacto: {cli.nombre_contacto}</div>
                  )}
                </td>
                <td style={{ padding: '12px 14px', fontSize: 12, color: subtle }}>
                  {cli.direccion ?? '—'}
                </td>
                <td style={{ padding: '12px 14px', fontSize: 12 }}>
                  <a href={`mailto:${cli.correo}`} style={{ color: '#4A90E2', textDecoration: 'none' }}>
                    {cli.correo}
                  </a>
                </td>
                <td style={{ padding: '12px 14px', fontSize: 12, fontFamily: 'monospace', color: subtle }}>
                  {cli.telefono ?? '—'}
                </td>
                <td style={{ padding: '12px 14px' }}>
                  <select
                    value={cli.estado}
                    onChange={(e) => setCambioEstado({ cliente: cli, nuevo: e.target.value as EstadoCliente })}
                    style={{
                      backgroundColor: isActive ? SUCCESS_BG : DANGER_BG,
                      color: isActive ? SUCCESS_TXT : DANGER_TXT,
                      border: 'none', borderRadius: 999, padding: '4px 12px',
                      fontSize: 11, fontWeight: 700, cursor: 'pointer', outline: 'none',
                      fontFamily: 'Montserrat, sans-serif'
                    }}
                  >
                    <option value="Activo">ACTIVO</option>
                    <option value="Inactivo">INACTIVO</option>
                  </select>
                </td>
                <td style={{ padding: '12px 14px' }}>
                  <span title={cli.estado_cuenta === 'Activa' ? 'Puede entrar al aplicativo'
                      : cli.estado_cuenta === 'Invitado' ? 'Se le envió el enlace y aún no activa su cuenta'
                      : 'Lo registró el taller; todavía no tiene cuenta'}
                    style={{
                      fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 999, whiteSpace: 'nowrap',
                      background: cli.estado_cuenta === 'Activa' ? SUCCESS_BG : cli.estado_cuenta === 'Invitado' ? '#FFF3E0' : '#EEEEEE',
                      color: cli.estado_cuenta === 'Activa' ? SUCCESS_TXT : cli.estado_cuenta === 'Invitado' ? '#E8590C' : '#6B6B6B',
                    }}>
                    {cli.estado_cuenta ?? 'Activa'}
                  </span>
                </td>
                <td style={{ padding: '12px 14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {cli.estado_cuenta && cli.estado_cuenta !== 'Activa' && isActive && (
                      <ActionCircleBtn variant="gold" onClick={() => setParaInvitar(cli)}
                        title={cli.estado_cuenta === 'Invitado' ? 'Reenviar invitación' : 'Enviar invitación para activar su cuenta'}>
                        <Mail size={14} />
                      </ActionCircleBtn>
                    )}
                    <ActionCircleBtn variant="gold" onClick={() => abrirFormulario(cli)} title="Editar Cliente">
                      <Pencil size={14} />
                    </ActionCircleBtn>
                    <ActionCircleBtn variant="danger" onClick={() => setModalDelete(cli)} title="Eliminar Cliente">
                      <Trash2 size={14} />
                    </ActionCircleBtn>
                  </div>
                </td>
              </tr>
            );
          })
        )}
      </TableShell>

      {/* CONTROLES DE PAGINACIÓN */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, padding: '0 8px' }}>
        <span style={{ fontSize: 13, color: subtle, fontFamily: 'Montserrat, sans-serif' }}>
          Mostrando de {clientesFiltrados.length === 0 ? 0 : indexOfFirstItem + 1} a {Math.min(indexOfLastItem, clientesFiltrados.length)} de {clientesFiltrados.length} clientes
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
      

      {/* MODAL NUEVO / EDITAR CLIENTE */}
      {modalForm && (
        <div style={{
          position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 24
        }}>
          <div style={{
            width: '100%', maxWidth: 600, borderRadius: 16, backgroundColor: cardBg,
            border: `1px solid ${GOLD}40`, boxShadow: '0 25px 50px rgba(0,0,0,0.25)',
            display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative'
          }}>
            <div style={{ height: 3, background: `linear-gradient(to right, ${GOLD}, ${GOLD_LIGHT}, transparent)` }} />
            
            <div style={{ padding: '16px 24px', borderBottom: `1px solid ${GOLD}25`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: fg, fontFamily: 'Montserrat, sans-serif' }}>
                {clienteEditar ? 'Editar Cliente' : 'Nuevo Cliente'}
              </h3>
              <button onClick={() => setModalForm(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: subtle }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16, maxHeight: '80vh', overflowY: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Field label={clienteEditar ? 'Tipo de documento (no editable)' : 'Tipo de documento'} dark={dark} required={!clienteEditar}>
                  <select
                    disabled={!!clienteEditar}
                    value={formTipoDoc}
                    onChange={(e) => { setFormTipoDoc(e.target.value as TipoDocumento); setFormNit(''); }}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, fontSize: 13, backgroundColor: inputBg, color: clienteEditar ? subtle : fg, border: `1px solid ${borderNormal}`, outline: 'none', boxSizing: 'border-box' }}
                  >
                    {TIPOS_DOCUMENTO.map(t => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}
                  </select>
                </Field>
                <Field label={clienteEditar ? 'Número de documento (no editable)' : 'Número de documento'} dark={dark} required={!clienteEditar} error={errorVisible('nit')}>
                  <input
                    type="text"
                    disabled={!!clienteEditar}
                    placeholder={{ NIT: '900123456-1', CC: '10458231', CE: '1234567', PA: 'AB123456', PPT: '1234567' }[formTipoDoc]}
                    value={formNit}
                    onChange={(e) => { setFormNit(limpiarDocumento(formTipoDoc, e.target.value)); tocar('nit'); }}
                    onBlur={() => tocar('nit')}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, fontSize: 13, backgroundColor: inputBg, color: clienteEditar ? subtle : fg, border: borde('nit'), outline: 'none', boxSizing: 'border-box' }}
                  />
                </Field>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: formTipoDoc === 'NIT' ? '1fr 1fr' : '1fr', gap: 16 }}>
                <Field label={formTipoDoc === 'NIT' ? 'Razón social' : 'Nombre (Solo Letras)'} dark={dark} required error={errorVisible('nombre')}>
                  <input
                    type="text"
                    placeholder="Nombre del cliente"
                    value={formNombre}
                    onChange={(e) => {
                      const valorLimpio = e.target.value.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ\s]/g, '');
                      setFormNombre(valorLimpio);
                      tocar('nombre');
                    }}
                    onBlur={() => tocar('nombre')}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, fontSize: 13, backgroundColor: inputBg, color: fg, border: borde('nombre'), outline: 'none', boxSizing: 'border-box' }}
                  />
                </Field>
                {formTipoDoc === 'NIT' && (
                  <Field label="Nombre de la persona a contactar" dark={dark} required error={errorVisible('contacto')}>
                    <input
                      type="text"
                      maxLength={100}
                      placeholder="Ej: María Gómez"
                      value={formContacto}
                      onChange={(e) => { setFormContacto(e.target.value.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s.'-]/g, '')); tocar('contacto'); }}
                      onBlur={() => tocar('contacto')}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: 8, fontSize: 13, backgroundColor: inputBg, color: fg, border: borde('contacto'), outline: 'none', boxSizing: 'border-box' }}
                    />
                  </Field>
                )}
              </div>

              <Field label="Dirección" dark={dark} required error={errorVisible('direccion')}>
                <input
                  type="text"
                  placeholder="Ej: Cra 45 #20-432"
                  value={formDireccion}
                  onChange={(e) => { setFormDireccion(e.target.value); tocar('direccion'); }}
                  onBlur={() => tocar('direccion')}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 8, fontSize: 13, backgroundColor: inputBg, color: fg, border: borde('direccion'), outline: 'none', boxSizing: 'border-box' }}
                />
              </Field>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Field label="Correo" dark={dark} required error={errorVisible('correo')}>
                  <input
                    type="email"
                    placeholder="correo@gmail.com"
                    value={formCorreo}
                    onChange={(e) => { setFormCorreo(e.target.value); tocar('correo'); }}
                    onBlur={() => tocar('correo')}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, fontSize: 13, backgroundColor: inputBg, color: fg, border: borde('correo'), outline: 'none', boxSizing: 'border-box' }}
                  />
                </Field>
                <Field label="Teléfono (Solo Números)" dark={dark} required error={errorVisible('telefono')}>
                  <input
                    type="text"
                    placeholder="3000000000"
                    value={formTelefono}
                    onChange={(e) => {
                      const valorLimpio = e.target.value.replace(/\D/g, '');
                      setFormTelefono(valorLimpio);
                      tocar('telefono');
                    }}
                    onBlur={() => tocar('telefono')}
                    maxLength={20}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, fontSize: 13, backgroundColor: inputBg, color: fg, border: borde('telefono'), outline: 'none', boxSizing: 'border-box' }}
                  />
                </Field>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <div style={{ fontSize: 12, color: subtle, background: `${GOLD}12`, border: `1px solid ${GOLD}40`, borderRadius: 8, padding: '10px 12px', alignSelf: 'end' }}>
                  {clienteEditar
                    ? 'La contraseña la administra el propio cliente desde su cuenta.'
                    : 'El cliente crea su propia contraseña con el enlace que le llega al correo.'}
                </div>
                <Field label="Estado" dark={dark} required>
                  <select
                    value={formEstado}
                    onChange={(e) => setFormEstado(e.target.value as EstadoCliente)}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, fontSize: 13, backgroundColor: inputBg, color: fg, border: `1px solid ${borderNormal}`, outline: 'none', boxSizing: 'border-box' }}
                  >
                    <option value="Activo">Activo</option>
                    <option value="Inactivo">Inactivo</option>
                  </select>
                </Field>
              </div>
            </div>

            <div style={{ padding: '16px 24px', borderTop: `1px solid ${GOLD}25`, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12, backgroundColor: dark ? '#252525' : '#FAFAFA' }}>
              <span style={{ marginRight: 'auto', fontSize: 11, color: subtle }}>
                <span style={{ color: DANGER }}>*</span> Campos obligatorios
              </span>
              <button
                onClick={() => setModalForm(false)}
                style={{
                  padding: '8px 18px', borderRadius: 8, border: '1px solid rgba(0,0,0,0.1)',
                  background: dark ? '#2A2A2A' : '#EAEAEA', color: fg, fontWeight: 600, fontSize: 13, cursor: 'pointer'
                }}
              >
                Cancelar
              </button>
              <button
                onClick={handleGuardarCliente}
                disabled={guardando}
                style={{
                  padding: '8px 20px', borderRadius: 8, border: 'none',
                  background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`,
                  color: '#121212', fontWeight: 700, fontSize: 13,
                  cursor: guardando ? 'wait' : 'pointer', opacity: guardando ? 0.7 : 1
                }}
              >
                {guardando ? 'Guardando...' : clienteEditar ? 'Guardar cambios' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL INVITAR */}
      {paraInvitar && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: 16 }}>
          <div style={{ width: '100%', maxWidth: 440, borderRadius: 16, backgroundColor: cardBg, padding: 28, textAlign: 'center', fontFamily: 'Montserrat, sans-serif' }}>
            <div style={{ width: 60, height: 60, borderRadius: '50%', background: `${GOLD}1F`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px' }}>
              <Mail size={26} color={GOLD} />
            </div>
            <h3 style={{ fontSize: 18, fontWeight: 800, color: fg, margin: '0 0 10px' }}>
              ¿{paraInvitar.estado_cuenta === 'Invitado' ? 'Reenviar' : 'Enviar'} invitación a {paraInvitar.nombre}?
            </h3>
            <p style={{ fontSize: 13, color: subtle, margin: '0 0 20px' }}>
              Le llegará a <b style={{ color: fg }}>{paraInvitar.correo}</b> un enlace para crear su contraseña (vence en 72 horas).
              Si ya tenía uno, el anterior deja de servir.
            </p>
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => setParaInvitar(null)} disabled={invitando} style={{ flex: 1, padding: 11, borderRadius: 10, border: 'none', background: inputBg, color: fg, fontWeight: 700, cursor: 'pointer', fontFamily: 'Montserrat, sans-serif' }}>
                Cancelar
              </button>
              <button onClick={confirmarInvitacion} disabled={invitando} style={{ flex: 1, padding: 11, borderRadius: 10, border: 'none', background: `linear-gradient(135deg, ${GOLD}, ${GOLD_LIGHT})`, color: '#121212', fontWeight: 700, cursor: invitando ? 'wait' : 'pointer', opacity: invitando ? 0.7 : 1, fontFamily: 'Montserrat, sans-serif' }}>
                {invitando ? 'Enviando...' : 'Sí, enviar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmarEdicion && clienteEditar && (
        <ConfirmCambio
          titulo="¿Guardar los cambios?"
          textoConfirmar="Sí, guardar"
          dark={dark}
          cargando={guardando}
          onCancel={() => setConfirmarEdicion(false)}
          onConfirm={guardarEdicion}
        >
          <div style={{ marginBottom: 8 }}>Se modificarán estos datos de <b>{clienteEditar.nombre}</b>:</div>
          {cambiosEdicion().map(c => (
            <div key={c.campo} style={{ fontSize: 12, padding: '4px 0', borderTop: `1px dashed ${GOLD}40` }}>
              <b>{c.campo}:</b>{' '}
              <span style={{ textDecoration: 'line-through', opacity: 0.6 }}>{c.antes}</span>{' → '}
              <span style={{ color: GOLD }}>{c.despues}</span>
            </div>
          ))}
        </ConfirmCambio>
      )}

      {cambioEstado && (
        <ConfirmCambio
          titulo="¿Cambiar el estado?"
          textoConfirmar="Sí, cambiar"
          dark={dark}
          cargando={cambiandoEstado}
          onCancel={() => setCambioEstado(null)}
          onConfirm={confirmarCambioEstado}
        >
          El cliente <b>{cambioEstado.cliente.nombre}</b> pasará de{' '}
          <b>{cambioEstado.cliente.estado.toUpperCase()}</b> a <b style={{ color: GOLD }}>{cambioEstado.nuevo.toUpperCase()}</b>.
        </ConfirmCambio>
      )}

      {modalDelete && (
        <ConfirmDelete
          message={`Esta acción eliminará a ${modalDelete.nombre} de forma permanente. Si ya tiene remisiones, no se podrá eliminar: en ese caso cámbiele el estado a Inactivo.`}
          dark={dark}
          onCancel={() => setModalDelete(null)}
          onConfirm={handleEliminar}
        />
      )}
    </div>
  );
};