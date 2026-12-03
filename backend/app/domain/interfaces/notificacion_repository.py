from abc import ABC, abstractmethod
from datetime import datetime


class INotificacionRepository(ABC):
    @abstractmethod
    def cambios_remision(self, desde: datetime, nit_cliente: str | None = None,
                         excluir_empleado: str | None = None,
                         excluir_cliente: str | None = None, limite: int = 40) -> list[dict]:
        """Cambios de estado de remisiones desde una fecha.
        nit_cliente: solo las remisiones de ese cliente.
        excluir_*: no trae los cambios que hizo el propio usuario."""

    @abstractmethod
    def cambios_produccion(self, desde: datetime, excluir_empleado: str | None = None,
                           limite: int = 20) -> list[dict]:
        """Producciones nuevas y finalizadas desde una fecha."""

    @abstractmethod
    def insumos_stock_bajo(self, limite: int = 10) -> list[dict]:
        """Insumos activos con stock en el mínimo o por debajo."""
