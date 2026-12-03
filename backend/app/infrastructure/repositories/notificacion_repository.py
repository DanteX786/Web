from datetime import datetime

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.domain.interfaces.notificacion_repository import INotificacionRepository


class NotificacionRepository(INotificacionRepository):
    """Solo lectura: las notificaciones salen de tablas que ya existen."""

    def __init__(self, db: Session):
        self.db = db

    def cambios_remision(self, desde: datetime, nit_cliente: str | None = None,
                         excluir_empleado: str | None = None,
                         excluir_cliente: str | None = None, limite: int = 40) -> list[dict]:
        condiciones = ["s.fecha_hora >= :desde"]
        params: dict = {"desde": desde, "limite": limite}
        if nit_cliente:
            condiciones.append("r.nit_cliente = :nit")
            params["nit"] = nit_cliente
        if excluir_empleado:
            condiciones.append("s.responsable_empleado IS DISTINCT FROM :emp")
            params["emp"] = excluir_empleado
        if excluir_cliente:
            condiciones.append("s.responsable_cliente IS DISTINCT FROM :cli")
            params["cli"] = excluir_cliente
        sql = f"""
            SELECT s.id_seguimiento, s.id_remision, s.estado_anterior, s.estado_nuevo, s.fecha_hora,
                   COALESCE(e.nombre, cr.nombre) AS responsable,
                   CASE WHEN s.responsable_empleado IS NOT NULL THEN 'Empleado' ELSE 'Cliente' END AS tipo_responsable,
                   c.nombre AS cliente
              FROM tb_seguimiento_remision s
              JOIN tb_remision r ON r.id_remision = s.id_remision
              LEFT JOIN tb_clientes c ON c.nit = r.nit_cliente
              LEFT JOIN empleados e ON e.id_empleados = s.responsable_empleado
              LEFT JOIN tb_clientes cr ON cr.nit = s.responsable_cliente
             WHERE {' AND '.join(condiciones)}
             ORDER BY s.fecha_hora DESC, s.id_seguimiento DESC
             LIMIT :limite
        """
        return [dict(f) for f in self.db.execute(text(sql), params).mappings()]

    def cambios_produccion(self, desde: datetime, excluir_empleado: str | None = None,
                           limite: int = 20) -> list[dict]:
        condiciones = ["s.fecha_hora >= :desde",
                       "(s.estado_anterior IS NULL OR s.estado_nuevo = 'Finalizada')"]
        params: dict = {"desde": desde, "limite": limite}
        if excluir_empleado:
            condiciones.append("s.responsable_empleado IS DISTINCT FROM :emp")
            params["emp"] = excluir_empleado
        sql = f"""
            SELECT s.id_seguimiento_produccion, s.id_produccion, p.id_remision,
                   s.estado_anterior, s.estado_nuevo, s.fecha_hora, c.nombre AS cliente
              FROM tb_seguimiento_produccion s
              JOIN tb_produccion p ON p.id_produccion = s.id_produccion
              JOIN tb_remision r ON r.id_remision = p.id_remision
              LEFT JOIN tb_clientes c ON c.nit = r.nit_cliente
             WHERE {' AND '.join(condiciones)}
             ORDER BY s.fecha_hora DESC, s.id_seguimiento_produccion DESC
             LIMIT :limite
        """
        return [dict(f) for f in self.db.execute(text(sql), params).mappings()]

    def insumos_stock_bajo(self, limite: int = 10) -> list[dict]:
        sql = """
            SELECT id_insumos, nombre, stock, stock_minimo, unidad_medida
              FROM tb_insumos
             WHERE estado = 'Activo' AND stock <= stock_minimo
             ORDER BY (stock - stock_minimo), nombre
             LIMIT :limite
        """
        return [dict(f) for f in self.db.execute(text(sql), {"limite": limite}).mappings()]
