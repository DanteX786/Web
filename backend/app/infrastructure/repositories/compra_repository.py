from contextlib import contextmanager

from sqlalchemy import bindparam, text
from sqlalchemy.orm import Session

from app.domain.entities.compra import ESTADO_ANULADA, ESTADO_REGISTRADA, Compra, DetalleCompra
from app.domain.exceptions.errors import ConflictError
from app.domain.interfaces.compra_repository import ICompraRepository

# IMPORTANTE: la base de datos ya hace dos cosas solas con el trigger
# trg_detalle_compra_stock de tb_detalle_compras:
#   1. Suma el stock de tb_insumos al insertar una línea.
#   2. Recalcula tb_compras.total_compra (sin IVA; la columna subtotal se calcula sola).
# Por eso al CREAR este repositorio no toca el stock ni el total.
#
# ANULAR no borra las líneas (la compra queda como registro histórico), así que el trigger
# no se dispara: aquí se descuenta el stock a mano, una sola vez, dentro de la transacción.

SELECT_COMPRAS = """
    SELECT c.id_compras AS id, c.fecha_compra AS fecha, c.id_proveedor,
           p.nombre AS nombre_proveedor, c.descripcion, c.total_compra AS subtotal,
           c.estado, c.fecha_anulacion
      FROM tb_compras c
      LEFT JOIN proveedores p ON p.id_proveedores = c.id_proveedor
"""

SELECT_DETALLES = text("""
    SELECT d.id_compras AS id_compra, d.id_insumos AS id_insumo, i.nombre AS nombre_insumo,
           i.unidad_medida, d.cantidad, d.valor_unitario, d.iva_porcentaje
      FROM tb_detalle_compras d
      LEFT JOIN tb_insumos i ON i.id_insumos = d.id_insumos
     WHERE d.id_compras IN :ids
     ORDER BY d.id_compras, i.nombre
""").bindparams(bindparam("ids", expanding=True))

CAMPOS_CABECERA = {
    "fecha": "fecha_compra",
    "id_proveedor": "id_proveedor",
    "descripcion": "descripcion",
}


class CompraRepository(ICompraRepository):
    """Las operaciones que tocan la compra y su detalle se hacen en una sola
    transacción: o se guarda todo o no se guarda nada."""

    def __init__(self, db: Session):
        self.db = db

    # ---------- utilidades internas ----------
    @contextmanager
    def _transaccion(self):
        try:
            yield
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise

    def _con_detalles(self, filas) -> list[Compra]:
        compras = [
            Compra(**{**f, "subtotal": float(f["subtotal"] or 0)}, detalles=[]) for f in filas
        ]
        if not compras:
            return []
        por_id = {c.id: c for c in compras}
        for d in self.db.execute(SELECT_DETALLES, {"ids": list(por_id)}).mappings():
            por_id[d["id_compra"]].detalles.append(DetalleCompra(
                id_insumo=d["id_insumo"],
                nombre_insumo=d["nombre_insumo"],
                unidad_medida=d["unidad_medida"],
                cantidad=d["cantidad"],
                valor_unitario=float(d["valor_unitario"]),
                iva_porcentaje=float(d["iva_porcentaje"] or 0),
            ))
        return compras

    def _insertar_detalle(self, id_compra: str, d: dict) -> None:
        self.db.execute(
            text("""
                INSERT INTO tb_detalle_compras (id_compras, id_insumos, cantidad, valor_unitario, iva_porcentaje)
                VALUES (:compra, :insumo, :cantidad, :valor, :iva)
            """),
            {"compra": id_compra, "insumo": d["id_insumo"], "cantidad": d["cantidad"],
             "valor": d["valor_unitario"], "iva": d["iva_porcentaje"]},
        )

    # ---------- consultas ----------
    def listar(self, id_proveedor: str | None = None) -> list[Compra]:
        sql = SELECT_COMPRAS
        params = {}
        if id_proveedor:
            sql += " WHERE c.id_proveedor = :proveedor"
            params["proveedor"] = id_proveedor
        sql += " ORDER BY c.fecha_compra DESC, c.id_compras DESC"
        return self._con_detalles(self.db.execute(text(sql), params).mappings().all())

    def obtener(self, id_compra: str) -> Compra | None:
        filas = self.db.execute(
            text(SELECT_COMPRAS + " WHERE c.id_compras = :id"), {"id": id_compra}
        ).mappings().all()
        compras = self._con_detalles(filas)
        return compras[0] if compras else None

    def existe_proveedor(self, id_proveedor: str) -> bool:
        """Solo cuenta proveedores activos (igual que el trigger trg_compra_proveedor_activo)."""
        return bool(self.db.execute(
            text("""SELECT EXISTS (SELECT 1 FROM proveedores
                                    WHERE id_proveedores = :id AND estado = 'Activo')"""),
            {"id": id_proveedor},
        ).scalar())

    def insumos_inexistentes(self, ids_insumos: list[str]) -> list[str]:
        if not ids_insumos:
            return []
        existentes = set(self.db.execute(
            text("SELECT id_insumos FROM tb_insumos WHERE id_insumos IN :ids")
            .bindparams(bindparam("ids", expanding=True)),
            {"ids": ids_insumos},
        ).scalars())
        return [i for i in ids_insumos if i not in existentes]

    def listar_insumos(self) -> list[dict]:
        filas = self.db.execute(text("""
            SELECT id_insumos AS id, nombre, unidad_medida, stock
              FROM tb_insumos
             ORDER BY nombre
        """)).mappings()
        return [dict(f) for f in filas]

    def insumos_sin_stock_para_anular(self, id_compra: str) -> list[str]:
        return list(self.db.execute(
            text("""
                SELECT COALESCE(i.nombre, d.id_insumos)
                  FROM tb_detalle_compras d
                  JOIN tb_insumos i ON i.id_insumos = d.id_insumos
                 WHERE d.id_compras = :id AND i.stock < d.cantidad
                 ORDER BY i.nombre
            """),
            {"id": id_compra},
        ).scalars())

    # ---------- escritura ----------
    def crear(self, cabecera: dict, detalles: list[dict]) -> Compra:
        with self._transaccion():
            campos = [c for c in CAMPOS_CABECERA if c in cabecera]
            id_compra = self.db.execute(
                text(f"""
                    INSERT INTO tb_compras ({", ".join(CAMPOS_CABECERA[c] for c in campos)}, estado)
                    VALUES ({", ".join(f":{c}" for c in campos)}, :estado)
                    RETURNING id_compras
                """),
                {**{c: cabecera[c] for c in campos}, "estado": ESTADO_REGISTRADA},
            ).scalar_one()
            for d in detalles:
                self._insertar_detalle(id_compra, d)
        return self.obtener(id_compra)

    def actualizar_cabecera(self, id_compra: str, datos: dict) -> Compra | None:
        campos = [c for c in CAMPOS_CABECERA if c in datos]
        if campos:
            with self._transaccion():
                params = {c: datos[c] for c in campos}
                params["id"] = id_compra
                self.db.execute(
                    text(f"""
                        UPDATE tb_compras
                           SET {", ".join(f"{CAMPOS_CABECERA[c]} = :{c}" for c in campos)}
                         WHERE id_compras = :id
                    """),
                    params,
                )
        return self.obtener(id_compra)

    def anular(self, id_compra: str) -> Compra:
        with self._transaccion():
            # Bloquea la compra para que dos personas no la anulen al mismo tiempo
            estado = self.db.execute(
                text("SELECT estado FROM tb_compras WHERE id_compras = :id FOR UPDATE"),
                {"id": id_compra},
            ).scalar()
            if estado == ESTADO_ANULADA:
                raise ConflictError(f"La compra {id_compra} ya está anulada.")

            lineas = self.db.execute(
                text("SELECT COUNT(*) FROM tb_detalle_compras WHERE id_compras = :id"),
                {"id": id_compra},
            ).scalar_one()
            # Solo descuenta si TODOS los insumos tienen stock suficiente
            descontadas = self.db.execute(
                text("""
                    UPDATE tb_insumos i
                       SET stock = i.stock - d.cantidad
                      FROM tb_detalle_compras d
                     WHERE d.id_compras = :id
                       AND d.id_insumos = i.id_insumos
                       AND i.stock >= d.cantidad
                """),
                {"id": id_compra},
            ).rowcount
            if descontadas != lineas:
                raise ConflictError(
                    "No se puede anular: algunos insumos de esta compra ya se usaron y no hay stock para descontar."
                )

            self.db.execute(
                text("""
                    UPDATE tb_compras
                       SET estado = :anulada, fecha_anulacion = NOW()
                     WHERE id_compras = :id
                """),
                {"id": id_compra, "anulada": ESTADO_ANULADA},
            )
        return self.obtener(id_compra)
