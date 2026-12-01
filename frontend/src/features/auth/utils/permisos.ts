import type { Usuario } from "../services/authService";

/**
 * Qué permiso (tabla `permisos`, columna `descripcion`) abre cada vista del menú.
 * Los permisos de cada rol se asignan en "Roles y Permisos" (tabla rol_x_permiso)
 * y llegan con el usuario al iniciar sesión.
 * Si una vista tiene varios permisos, basta con tener uno.
 */
export const PERMISOS_POR_VISTA: Record<string, string[]> = {
  dashboard: ["Ver dashboard"],
  roles: ["Gestionar roles y permisos"],
  tiposMaquinaria: ["Gestionar parámetros de producción"],
  catalogoPiezas: ["Gestionar parámetros de producción"],
  procesos: ["Gestionar parámetros de producción"],
  empleados: ["Gestionar usuarios"],
  usuarios: ["Gestionar usuarios"],
  clientes: ["Gestionar clientes"],
  remisiones: ["Gestionar remisiones", "Crear remisión (cliente)"],
  remisionEntrega: ["Gestionar remisiones de entrega"],
  ordenPedido: ["Gestionar remisiones"],
  compras: ["Gestionar compras"],
  proveedores: ["Gestionar proveedores"],
  insumos: ["Gestionar insumos"],
  tipoInsumos: ["Gestionar insumos"],
  insumosEnviados: ["Gestionar insumos", "Gestionar remisiones"],
  produccion: ["Gestionar producción"],
  registroDiario: ["Gestionar producción"],
  registroDiarioEmpleado: ["Registrar avance diario"],
  asistencia: [],   // solo el Administrador
};


/** Orden en que se busca la vista inicial después de iniciar sesión. */
const ORDEN_INICIO = [
  "dashboard", "registroDiarioEmpleado", "remisiones", "produccion", "remisionEntrega",
  "compras", "insumos", "clientes", "empleados", "roles",
];

export const esAdministrador = (u: Usuario | null) => u?.rol === "Administrador";

export type NombrePrivilegio = "Ver" | "Crear" | "Editar" | "Eliminar";

/**
 * ¿El usuario tiene este privilegio en este permiso? (tabla rol_x_permiso_x_privilegio)
 * El Administrador puede todo. Sirve para mostrar u ocultar botones, por ejemplo:
 *   {puede(usuario, "Gestionar clientes", "Eliminar") && <BotonEliminar />}
 */
export function puede(usuario: Usuario | null, permiso: string, privilegio: NombrePrivilegio): boolean {
  if (!usuario) return false;
  if (esAdministrador(usuario)) return true;
  if (!usuario.permisos.includes(permiso)) return false;
  // Si el backend todavía no envía privilegios, el permiso se toma completo (como antes)
  if (!usuario.privilegios) return true;
  return (usuario.privilegios[permiso] ?? []).includes(privilegio);
}

/** Vistas que son solo del operario: el Administrador no las ve (tiene su propia vista). */
const SOLO_OPERARIO = ["registroDiarioEmpleado"];

/** ¿El usuario puede abrir esta vista? El Administrador puede abrir todas (menos Mi perfil y las del operario). */
export function puedeVer(usuario: Usuario | null, vista: string): boolean {
  if (!usuario) return false;
  // Mi perfil: el cliente lo edita y el empleado solo lo consulta. El administrador no lo necesita.
  if (vista === "miPerfil") return !esAdministrador(usuario);
  // Registro diario: el administrador usa "Registro Diario" (historial); "Mis tareas" es del operario
  if (esAdministrador(usuario)) return !SOLO_OPERARIO.includes(vista);
  const requeridos = PERMISOS_POR_VISTA[vista];
  if (!requeridos) return false; // vista desconocida: cerrada por seguridad
  // La vista aparece en el menú si tiene el privilegio Ver en alguno de sus permisos
  return requeridos.some((p) => puede(usuario, p, "Ver"));
}

/** Primera vista que el usuario puede abrir (si no tiene ninguna, Mi perfil). */
export function primeraVistaPermitida(usuario: Usuario): string {
  return ORDEN_INICIO.find((v) => puedeVer(usuario, v)) ?? "miPerfil";
}
