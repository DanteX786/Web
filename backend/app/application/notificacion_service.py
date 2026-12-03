from datetime import datetime, timedelta, timezone

from app.domain.entities.notificacion import Notificacion
from app.domain.entities.usuario import Usuario
from app.domain.interfaces.notificacion_repository import INotificacionRepository

P_REMISIONES = "Gestionar remisiones"
P_ENTREGAS = "Gestionar remisiones de entrega"
P_PRODUCCION = "Gestionar producción"
P_INSUMOS = "Gestionar insumos"

DIAS_ATRAS = 30      # solo se muestran avisos del último mes
MAXIMO = 40          # cantidad máxima de avisos con fecha

# Estado nuevo de la remisión → (título para el personal, título para el cliente, nivel)
_TEXTOS_REMISION = {
    "Aprobada": ("Remisión aprobada", "Tu remisión fue aprobada", "info"),
    "Rechazada": ("Remisión rechazada", "Tu remisión fue rechazada", "danger"),
    "En producción": ("Remisión en producción", "Tu remisión está en producción", "info"),
    "Terminada": ("Remisión terminada", "Tu remisión está terminada", "success"),
    "Entregada": ("Remisión entregada", "Tu remisión fue entregada", "gold"),
}


class NotificacionService:
    """Arma los avisos de la campanita según quién inició sesión y sus permisos.

    - Cliente: cambios de estado de SUS remisiones hechos por el taller.
    - Personal con "Gestionar remisiones": remisiones nuevas y todos sus cambios de estado.
    - Personal con "Gestionar remisiones de entrega": remisiones terminadas (listas para
      entregar) y remisiones entregadas.
    - Personal con "Gestionar producción": producciones nuevas y finalizadas.
    - Personal con "Gestionar insumos": insumos con stock bajo.
    - El Administrador recibe todo.
    Nunca se avisa al usuario de lo que él mismo hizo.
    """

    def __init__(self, repo: INotificacionRepository):
        self.repo = repo

    @staticmethod
    def _puede_ver(usuario: Usuario, permiso: str) -> bool:
        return usuario.es_administrador or usuario.puede(permiso, "Ver")

    def listar(self, usuario: Usuario) -> list[Notificacion]:
        desde = datetime.now(timezone.utc) - timedelta(days=DIAS_ATRAS)
        avisos: list[Notificacion] = []

        if usuario.tipo == "Cliente":
            for f in self.repo.cambios_remision(desde, nit_cliente=usuario.id,
                                                excluir_cliente=usuario.id, limite=MAXIMO):
                n = self._aviso_remision(f, para_cliente=True)
                if n:
                    avisos.append(n)
            return avisos

        ve_remisiones = self._puede_ver(usuario, P_REMISIONES)
        ve_entregas = self._puede_ver(usuario, P_ENTREGAS)
        if ve_remisiones or ve_entregas:
            for f in self.repo.cambios_remision(desde, excluir_empleado=usuario.id, limite=MAXIMO):
                if not ve_remisiones and f["estado_nuevo"] not in ("Terminada", "Entregada"):
                    continue
                n = self._aviso_remision(f, para_cliente=False, vista_entregas=not ve_remisiones)
                if n:
                    avisos.append(n)

        if self._puede_ver(usuario, P_PRODUCCION):
            for f in self.repo.cambios_produccion(desde, excluir_empleado=usuario.id):
                avisos.append(self._aviso_produccion(f))

        avisos.sort(key=lambda n: n.fecha or desde, reverse=True)
        avisos = avisos[:MAXIMO]

        # Alertas vigentes (sin fecha): van primero
        if self._puede_ver(usuario, P_INSUMOS):
            stock = [self._aviso_stock(f) for f in self.repo.insumos_stock_bajo()]
            avisos = stock + avisos
        return avisos

    # ---------- Textos ----------
    @staticmethod
    def _aviso_remision(f: dict, para_cliente: bool, vista_entregas: bool = False) -> Notificacion | None:
        rem, cliente, quien = f["id_remision"], f["cliente"] or "un cliente", f["responsable"] or "Alguien"
        nuevo, anterior = f["estado_nuevo"], f["estado_anterior"]

        if anterior is None:  # la remisión se acaba de crear
            if para_cliente:
                titulo, detalle = "Nueva remisión registrada", f"El taller registró la remisión {rem} a tu nombre."
            elif f["tipo_responsable"] == "Cliente":
                titulo, detalle = "Nueva remisión", f"{cliente} envió la remisión {rem}."
            else:
                titulo, detalle = "Nueva remisión", f"{quien} registró la remisión {rem} de {cliente}."
            return Notificacion(f["id_seguimiento"], "remision", titulo, detalle, f["fecha_hora"],
                                "remisiones", "warning")

        if nuevo not in _TEXTOS_REMISION:
            return None
        titulo_personal, titulo_cliente, nivel = _TEXTOS_REMISION[nuevo]
        if para_cliente:
            titulo, detalle = titulo_cliente, f"La remisión {rem} pasó de {anterior} a {nuevo}."
        elif nuevo == "Terminada":
            titulo, detalle = "Remisión lista para entregar", f"La remisión {rem} de {cliente} está terminada."
        elif nuevo == "Entregada":
            titulo, detalle = titulo_personal, f"{quien} creó la remisión de entrega de {rem} ({cliente})."
        elif nuevo == "En producción":
            titulo, detalle = titulo_personal, f"La remisión {rem} de {cliente} pasó a producción."
        else:
            titulo, detalle = titulo_personal, f"{quien} cambió la remisión {rem} de {cliente} a {nuevo}."
        tipo = "entrega" if nuevo == "Entregada" else "remision"
        vista = "remisionEntrega" if (nuevo == "Entregada" or vista_entregas) and not para_cliente else "remisiones"
        return Notificacion(f["id_seguimiento"], tipo, titulo, detalle, f["fecha_hora"], vista, nivel)

    @staticmethod
    def _aviso_produccion(f: dict) -> Notificacion:
        prd, rem, cliente = f["id_produccion"], f["id_remision"], f["cliente"] or "un cliente"
        if f["estado_anterior"] is None:
            titulo, detalle, nivel = "Nueva producción por asignar", f"Se creó la producción {prd} para la remisión {rem} ({cliente}).", "info"
        else:
            titulo, detalle, nivel = "Producción finalizada", f"La producción {prd} de la remisión {rem} ({cliente}) terminó.", "success"
        return Notificacion(f["id_seguimiento_produccion"], "produccion", titulo, detalle,
                            f["fecha_hora"], "produccion", nivel)

    @staticmethod
    def _aviso_stock(f: dict) -> Notificacion:
        detalle = f"{f['nombre']}: stock actual {f['stock']}, mínimo {f['stock_minimo']}."
        # El id lleva el stock: si vuelve a bajar, el aviso aparece otra vez como nuevo
        return Notificacion(f"STOCK-{f['id_insumos']}-{f['stock']}", "stock", "Insumo con stock bajo",
                            detalle, None, "insumos", "danger")
