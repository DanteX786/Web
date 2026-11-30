from abc import ABC, abstractmethod

from app.domain.entities.compra import Compra


class ICompraRepository(ABC):
    """Una compra registrada no se borra ni se le cambian los insumos: solo se anula."""

    # ---------- consultas ----------
    @abstractmethod
    def listar(self, id_proveedor: str | None = None) -> list[Compra]: ...

    @abstractmethod
    def obtener(self, id_compra: str) -> Compra | None: ...

    @abstractmethod
    def existe_proveedor(self, id_proveedor: str) -> bool: ...

    @abstractmethod
    def insumos_inexistentes(self, ids_insumos: list[str]) -> list[str]: ...

    @abstractmethod
    def listar_insumos(self) -> list[dict]:
        """Insumos para el formulario de compra (id, nombre, unidad de medida, stock)."""

    @abstractmethod
    def insumos_sin_stock_para_anular(self, id_compra: str) -> list[str]:
        """Nombres de los insumos cuyo stock actual es menor a lo comprado (ya se usaron)."""

    # ---------- escritura ----------
    @abstractmethod
    def crear(self, cabecera: dict, detalles: list[dict]) -> Compra: ...

    @abstractmethod
    def actualizar_cabecera(self, id_compra: str, datos: dict) -> Compra | None: ...

    @abstractmethod
    def anular(self, id_compra: str) -> Compra:
        """Descuenta del stock lo comprado y marca la compra como Anulada."""
