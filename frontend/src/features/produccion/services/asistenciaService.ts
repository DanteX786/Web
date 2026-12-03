import { api } from "../../../shared/utils/api";

/**
 * Estado del día. "Presente" lo pone el sistema solo cuando se registra una entrada.
 * Permiso / Incapacidad / Vacaciones son novedades del día completo (sin horas).
 */
export type EstadoAsistencia = "No presente" | "Presente" | "Permiso" | "Incapacidad" | "Vacaciones";
/** Novedades que se registran desde un día hasta otro (ej. incapacidad de 3 días). */
export const NOVEDADES: EstadoAsistencia[] = ["Permiso", "Incapacidad", "Vacaciones"];
export const MAX_DIAS_NOVEDAD = 180;

export type TipoSalida = "Fin de jornada" | "Permiso";

/** Un tramo del día: entrada -> salida. */
export interface Marcacion {
  id_marcacion: string;
  id_asistencia: string;
  id_empleado: string;
  empleado: string;
  fecha: string;                 // "YYYY-MM-DD"
  hora_entrada: string;          // ISO
  hora_salida: string | null;    // null = sigue en el taller (o se olvidó la salida)
  tipo_salida: TipoSalida | null;
  motivo: string | null;
  minutos: number;
  sin_salida: boolean;           // día anterior sin salida
  registrado_por: string | null;
  registrado_por_nombre: string | null;
  /** Un horario no se edita ni se borra: se anula con motivo y queda como constancia. */
  anulada: boolean;
  motivo_anulacion: string | null;
  anulada_por_nombre: string | null;
  fecha_anulacion: string | null;
}

export interface Asistencia {
  id_asistencia: string;
  fecha: string;                 // "YYYY-MM-DD"
  id_empleado: string;
  empleado: string;
  identificacion: string;
  rol: string | null;
  estado: EstadoAsistencia;
  observacion: string | null;
  fecha_registro: string;        // ISO
  registrado_por: string | null;
  registrado_por_nombre: string | null;
  en_taller: boolean;            // tiene una entrada vigente de hoy sin salida
  minutos_trabajados: number;
  /** Novedad de varios días a la que pertenece este día. */
  id_novedad: string | null;
  novedad_desde: string | null;  // "YYYY-MM-DD"
  novedad_hasta: string | null;
  soporte_url: string | null;    // foto o PDF de soporte (incapacidad, etc.)
  marcaciones: Marcacion[];
}

/** Solo el administrador. Al pedir un día, el backend crea la lista con todos en "No presente". */
export const asistenciaService = {
  delDia: (fecha?: string) =>
    api.get<Asistencia[]>("/asistencia", { params: { fecha: fecha || undefined } }).then((r) => r.data),

  /** Quitar la novedad (No presente) o cambiar solo la observación del día. */
  marcar: (id: string, estado: EstadoAsistencia, observacion?: string | null) =>
    api.patch<Asistencia>(`/asistencia/${id}`, { estado, observacion: observacion ?? null }).then((r) => r.data),

  /** Permiso / Incapacidad / Vacaciones desde ese día hasta "hasta", con soporte opcional. */
  registrarNovedad: (id: string, datos: { estado: EstadoAsistencia; hasta: string; observacion?: string | null; archivo?: File | null }) => {
    const form = new FormData();
    form.append("estado", datos.estado);
    form.append("hasta", datos.hasta);
    if (datos.observacion) form.append("observacion", datos.observacion);
    if (datos.archivo) form.append("archivo", datos.archivo);
    return api.post<Asistencia>(`/asistencia/${id}/novedad`, form).then((r) => r.data);
  },

  /** hora "HH:MM" (vacío = ahora, solo hoy). */
  entrada: (id: string, hora?: string | null) =>
    api.post<Asistencia>(`/asistencia/${id}/entrada`, { hora: hora || null }).then((r) => r.data),

  salida: (id: string, datos: { hora?: string | null; tipo_salida: TipoSalida; motivo?: string | null }) =>
    api.post<Asistencia>(`/asistencia/${id}/salida`, { ...datos, hora: datos.hora || null }).then((r) => r.data),

  /** Entrada a la hora actual de todos los que están "No presente" hoy. */
  entradaTodos: () =>
    api.post<Asistencia[]>("/asistencia/entrada-todos").then((r) => r.data),

  /** Anula un horario mal registrado (no se borra: queda con el motivo). */
  anularMarcacion: (id: string, motivo: string) =>
    api.post<Asistencia>(`/asistencia/marcaciones/${id}/anular`, { motivo }).then((r) => r.data),
};
