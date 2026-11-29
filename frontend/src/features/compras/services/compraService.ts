import { api } from "../../../shared/utils/api";

export type EstadoCompra = "Registrada" | "Anulada";

/** Tarifas de IVA permitidas en Colombia para la compra de insumos. */
export const TARIFAS_IVA = [0, 5, 19] as const;
export type TarifaIva = (typeof TARIFAS_IVA)[number];

export interface DetalleCompra {
  id_insumo: string;
  nombre_insumo: string | null;
  unidad_medida: string | null;
  cantidad: number;
  valor_unitario: number; // sin IVA
  iva_porcentaje: number;
  subtotal: number;       // cantidad × valor unitario (sin IVA)
  valor_iva: number;
  total: number;          // subtotal + IVA
}

export interface Compra {
  id: string;
  fecha: string; // formato YYYY-MM-DD
  id_proveedor: string | null;
  nombre_proveedor: string | null;
  descripcion: string | null;
  estado: EstadoCompra;
  fecha_anulacion: string | null;
  subtotal: number; // sin IVA
  iva: number;
  total: number;    // con IVA
  detalles: DetalleCompra[];
}

/** Insumo como lo necesita el formulario de compra. */
export interface InsumoCompra {
  id: string;
  nombre: string;
  unidad_medida: string | null;
  stock: number;
}

export interface DetalleCompraDatos {
  id_insumo: string;
  cantidad: number;
  valor_unitario: number; // sin IVA
  iva_porcentaje: TarifaIva;
}

/** Datos para crear (el id y los totales los genera el backend). */
export interface CompraCrearDatos {
  fecha?: string;
  id_proveedor: string;
  descripcion?: string | null;
  detalles: DetalleCompraDatos[];
}

/** Solo la cabecera: los insumos de una compra registrada no se cambian. */
export type CompraActualizarDatos = Partial<Omit<CompraCrearDatos, "detalles">>;

export const compraService = {
  listar: (idProveedor?: string) =>
    api.get<Compra[]>("/compras", { params: { id_proveedor: idProveedor } }).then((r) => r.data),

  obtener: (id: string) =>
    api.get<Compra>(`/compras/${id}`).then((r) => r.data),

  listarInsumos: () =>
    api.get<InsumoCompra[]>("/compras/insumos").then((r) => r.data),

  crear: (datos: CompraCrearDatos) =>
    api.post<Compra>("/compras", datos).then((r) => r.data),

  actualizar: (id: string, datos: CompraActualizarDatos) =>
    api.put<Compra>(`/compras/${id}`, datos).then((r) => r.data),

  /** Descuenta del stock lo comprado y deja la compra como Anulada (definitivo). */
  anular: (id: string) =>
    api.patch<Compra>(`/compras/${id}/anular`).then((r) => r.data),
};
