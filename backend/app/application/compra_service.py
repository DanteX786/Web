from app.domain.entities.compra import Compra
from app.domain.exceptions.errors import ConflictError, NotFoundError
from app.domain.interfaces.compra_repository import ICompraRepository


class CompraService:
    """Gestión de compras de insumos.

    Reglas de negocio:
    - Todos los insumos deben existir.
    - Una compra debe tener al menos un insumo, y cada insumo aparece una sola vez.
    - El proveedor debe estar activo.
    - El valor unitario se registra SIN IVA; cada línea lleva su tarifa (0, 5 o 19 %).
    - Registrar una compra suma al stock (trigger trg_detalle_compra_stock).
    - Una compra registrada NO se elimina ni se le cambian los insumos: se ANULA.
      Anular descuenta del stock lo comprado; si esos insumos ya se usaron y no hay
      stock suficiente, no se permite. La anulación es definitiva.
    - De una compra registrada solo se puede corregir la cabecera (fecha, proveedor,
      descripción). Una compra anulada ya no se puede modificar.
    """

    def __init__(self, repo: ICompraRepository):
        self.repo = repo

    # ---------- validaciones ----------
    def _validar_proveedor(self, datos: dict) -> None:
        id_proveedor = datos.get("id_proveedor")
        if id_proveedor and not self.repo.existe_proveedor(id_proveedor):
            raise NotFoundError(f"El proveedor {id_proveedor} no existe o está inactivo.")

    def _validar_insumos(self, ids: list[str]) -> None:
        faltantes = self.repo.insumos_inexistentes(ids)
        if faltantes:
            raise NotFoundError(f"No existen los insumos: {', '.join(faltantes)}.")

    def _registrada(self, id_compra: str) -> Compra:
        compra = self.obtener(id_compra)
        if compra.anulada:
            raise ConflictError(f"La compra {id_compra} está anulada y ya no se puede modificar.")
        return compra

    # ---------- consultas ----------
    def listar(self, id_proveedor: str | None = None) -> list[Compra]:
        return self.repo.listar(id_proveedor)

    def obtener(self, id_compra: str) -> Compra:
        compra = self.repo.obtener(id_compra)
        if not compra:
            raise NotFoundError(f"No existe la compra {id_compra}.")
        return compra

    def listar_insumos(self) -> list[dict]:
        return self.repo.listar_insumos()

    # ---------- escritura ----------
    def crear(self, datos: dict) -> Compra:
        detalles = datos.pop("detalles")
        ids = [d["id_insumo"] for d in detalles]
        repetidos = sorted({i for i in ids if ids.count(i) > 1})
        if repetidos:
            raise ConflictError(
                f"Cada insumo debe aparecer una sola vez en la compra. Repetidos: {', '.join(repetidos)}."
            )
        self._validar_proveedor(datos)
        self._validar_insumos(ids)
        return self.repo.crear(datos, detalles)

    def actualizar(self, id_compra: str, datos: dict) -> Compra:
        """Solo cambia la cabecera (fecha, proveedor, descripción) de una compra registrada."""
        self._registrada(id_compra)
        self._validar_proveedor(datos)
        return self.repo.actualizar_cabecera(id_compra, datos)

    def anular(self, id_compra: str) -> Compra:
        self._registrada(id_compra)
        sin_stock = self.repo.insumos_sin_stock_para_anular(id_compra)
        if sin_stock:
            raise ConflictError(
                "No se puede anular la compra: estos insumos ya se usaron y no hay stock "
                f"suficiente para descontar: {', '.join(sin_stock)}."
            )
        return self.repo.anular(id_compra)
