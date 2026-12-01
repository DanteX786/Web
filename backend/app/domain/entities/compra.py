from dataclasses import dataclass, field
from datetime import date, datetime

ESTADO_REGISTRADA = "Registrada"
ESTADO_ANULADA = "Anulada"
TARIFAS_IVA = (0, 5, 19)


def _redondear(valor: float) -> float:
    return round(valor + 0.0, 2)


@dataclass
class DetalleCompra:
    """Una línea de la compra (tabla tb_detalle_compras).

    La llave es (id_compra, id_insumo): un insumo aparece una sola vez por compra.
    El valor unitario se guarda SIN IVA; el IVA se calcula con iva_porcentaje.
    """
    id_insumo: str
    nombre_insumo: str | None   # viene de un JOIN con tb_insumos
    unidad_medida: str | None   # viene de un JOIN con tb_insumos
    cantidad: int
    valor_unitario: float
    iva_porcentaje: float = 0

    @property
    def subtotal(self) -> float:
        """Cantidad × valor unitario, sin IVA."""
        return _redondear(self.cantidad * self.valor_unitario)

    @property
    def valor_iva(self) -> float:
        return _redondear(self.subtotal * self.iva_porcentaje / 100)

    @property
    def total(self) -> float:
        """Subtotal + IVA de la línea."""
        return _redondear(self.subtotal + self.valor_iva)


@dataclass
class Compra:
    """Compra de insumos a un proveedor (tabla tb_compras)."""
    id: str
    fecha: date
    id_proveedor: str | None
    nombre_proveedor: str | None  # viene de un JOIN con la tabla de proveedores
    descripcion: str | None
    subtotal: float               # tb_compras.total_compra (lo calcula el trigger, sin IVA)
    estado: str = ESTADO_REGISTRADA
    fecha_anulacion: datetime | None = None
    detalles: list[DetalleCompra] = field(default_factory=list)

    @property
    def iva(self) -> float:
        return _redondear(sum(d.valor_iva for d in self.detalles))

    @property
    def total(self) -> float:
        """Total a pagar: subtotal + IVA."""
        return _redondear(self.subtotal + self.iva)

    @property
    def anulada(self) -> bool:
        return self.estado == ESTADO_ANULADA
