import { api } from "../../../shared/utils/api";

export type EstadoEmpleado = "Activo" | "Inactivo";

export interface Empleado {
  id: string;
  nombre: string;
  identificacion: string;
  correo: string | null;
  telefono: string | null;
  direccion: string | null;
  id_rol: string | null;
  rol: string | null; // descripción del rol
  estado: EstadoEmpleado;
  /** Todavía no ha activado su cuenta (no ha creado su contraseña con el enlace del correo). */
  debe_cambiar_contrasena?: boolean;
}

/** Datos que se envían al crear o editar (el id lo genera la base de datos).
 *  La contraseña NO se envía: el empleado la crea al activar su cuenta con el enlace del correo. */
export type EmpleadoDatos = Partial<Omit<Empleado, "id" | "rol" | "debe_cambiar_contrasena">>;

export const empleadoService = {
  listar: (estado?: EstadoEmpleado) =>
    api.get<Empleado[]>("/empleados", { params: { estado } }).then((r) => r.data),

  obtener: (id: string) =>
    api.get<Empleado>(`/empleados/${id}`).then((r) => r.data),

  /** Registra al empleado y le envía a su correo el enlace para activar su cuenta. */
  crear: (datos: EmpleadoDatos) =>
    api.post<Empleado>("/empleados", datos).then((r) => r.data),

  actualizar: (id: string, datos: EmpleadoDatos) =>
    api.put<Empleado>(`/empleados/${id}`, datos).then((r) => r.data),

  cambiarEstado: (id: string, estado: EstadoEmpleado) =>
    api.patch<Empleado>(`/empleados/${id}/estado`, { estado }).then((r) => r.data),

  /** Envía otro enlace para activar la cuenta (anula el anterior). */
  reenviarAcceso: (id: string) =>
    api.post<Empleado>(`/empleados/${id}/reenviar-acceso`).then((r) => r.data),
};
