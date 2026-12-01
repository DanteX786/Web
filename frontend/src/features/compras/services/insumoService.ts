import { api } from "../../../shared/utils/api";

export interface TipoInsumo {
  id: string;
  nombre: string;
  estado?: "Activo" | "Inactivo"; // los inactivos no se ofrecen para insumos nuevos
}

export type EstadoInsumo = "Activo" | "Inactivo";

/** En qué se cuenta el stock del insumo. */
export const UNIDADES_MEDIDA = ["Unidad", "Metro"] as const;

export interface Insumo {
  id: string;
  nombre: string;
  descripcion: string | null;
  stock: number;
  tipo_id: string | null;
  tipo_nombre: string | null;
  unidad_medida: string;   // Unidad | Metro
  stock_minimo: number;    // por debajo de este valor queda con stock bajo
  stock_maximo: number;
  estado: EstadoInsumo;
}

/** Datos para crear (el id lo genera la base de datos; stock es el stock inicial). */
export interface InsumoCrearDatos {
  nombre: string;
  descripcion?: string | null;
  stock: number;
  tipo_id: string;
  unidad_medida: string;
  stock_minimo: number;
  stock_maximo: number;
}

/** Datos para editar (el stock no se edita: lo mueven las compras y la producción). */
export type InsumoActualizarDatos = Partial<Omit<InsumoCrearDatos, "stock">>;

export const insumoService = {
  listar: (tipoId?: string) =>
    api.get<Insumo[]>("/insumos", { params: { tipo_id: tipoId } }).then((r) => r.data),

  listarTipos: () =>
    api.get<TipoInsumo[]>("/insumos/tipos").then((r) => r.data),

  obtener: (id: string) =>
    api.get<Insumo>(`/insumos/${id}`).then((r) => r.data),

  crear: (datos: InsumoCrearDatos) =>
    api.post<Insumo>("/insumos", datos).then((r) => r.data),

  actualizar: (id: string, datos: InsumoActualizarDatos) =>
    api.put<Insumo>(`/insumos/${id}`, datos).then((r) => r.data),

  cambiarEstado: (id: string, estado: EstadoInsumo) =>
    api.patch<Insumo>(`/insumos/${id}/estado`, { estado }).then((r) => r.data),

  eliminar: (id: string) =>
    api.delete(`/insumos/${id}`).then(() => undefined),
};
