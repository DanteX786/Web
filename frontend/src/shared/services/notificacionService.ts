import { api } from "../utils/api";

export type NivelNotificacion = "info" | "success" | "danger" | "warning" | "gold";

/** Aviso de la campanita (GET /api/notificaciones). */
export interface Notificacion {
  id: string;
  tipo: "remision" | "entrega" | "produccion" | "stock";
  titulo: string;
  detalle: string;
  fecha: string | null;   // ISO; null = alerta vigente sin fecha (stock bajo)
  vista: string;          // vista que se abre al hacer clic
  nivel: NivelNotificacion;
}

export const notificacionService = {
  listar: () => api.get<Notificacion[]>("/notificaciones").then((r) => r.data),
};

/* ---------- Leídas ----------
 * Se guardan en este navegador, por usuario:
 *  - hasta: todo lo que tenga fecha anterior o igual se toma como leído ("Marcar todas como leídas")
 *  - ids:   avisos leídos uno por uno (clic) y alertas sin fecha
 */
interface Leidas { hasta: string | null; ids: string[] }

const clave = (idUsuario: string) => `eslabon:notificaciones-leidas:${idUsuario}`;

export function obtenerLeidas(idUsuario: string): Leidas {
  try {
    const guardado = JSON.parse(localStorage.getItem(clave(idUsuario)) ?? "null");
    if (guardado && Array.isArray(guardado.ids)) return guardado;
  } catch { /* dato dañado: se empieza de cero */ }
  return { hasta: null, ids: [] };
}

function guardarLeidas(idUsuario: string, leidas: Leidas): Leidas {
  // Solo se guardan los últimos 200 ids para que no crezca sin límite
  const limpio = { hasta: leidas.hasta, ids: leidas.ids.slice(-200) };
  try { localStorage.setItem(clave(idUsuario), JSON.stringify(limpio)); } catch { /* sin espacio: se ignora */ }
  return limpio;
}

export function estaLeida(n: Notificacion, leidas: Leidas): boolean {
  if (leidas.ids.includes(n.id)) return true;
  return !!(n.fecha && leidas.hasta && new Date(n.fecha) <= new Date(leidas.hasta));
}

export function marcarLeida(idUsuario: string, leidas: Leidas, id: string): Leidas {
  if (leidas.ids.includes(id)) return leidas;
  return guardarLeidas(idUsuario, { ...leidas, ids: [...leidas.ids, id] });
}

export function marcarTodasLeidas(idUsuario: string, leidas: Leidas, lista: Notificacion[]): Leidas {
  const masReciente = lista.reduce<string | null>(
    (max, n) => (n.fecha && (!max || new Date(n.fecha) > new Date(max)) ? n.fecha : max), leidas.hasta);
  const sinFecha = lista.filter((n) => !n.fecha).map((n) => n.id);
  return guardarLeidas(idUsuario, { hasta: masReciente, ids: [...new Set([...leidas.ids, ...sinFecha])] });
}

/** "Hace 5 min", "Hace 3 h", "Ayer", "12 nov." */
export function haceCuanto(fecha: string | null): string {
  if (!fecha) return "Ahora";
  const minutos = Math.floor((Date.now() - new Date(fecha).getTime()) / 60000);
  if (minutos < 1) return "Ahora";
  if (minutos < 60) return `Hace ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `Hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  if (dias === 1) return "Ayer";
  if (dias < 7) return `Hace ${dias} días`;
  return new Date(fecha).toLocaleDateString("es-CO", { day: "numeric", month: "short" });
}
