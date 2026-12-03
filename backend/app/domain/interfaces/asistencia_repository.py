from abc import ABC, abstractmethod
from datetime import date, time

from app.domain.entities.asistencia import Asistencia, Marcacion


class IAsistenciaRepository(ABC):
    @abstractmethod
    def hoy(self) -> date:
        """Fecha de hoy en Colombia (la calcula la base de datos)."""

    @abstractmethod
    def abrir_dia(self, fecha: date) -> None:
        """Crea la lista del día con los empleados Activos (con su novedad si la tienen)."""

    @abstractmethod
    def listar(self, fecha: date) -> list[Asistencia]:
        """Asistencia del día con los tramos (entradas y salidas) de cada empleado."""

    @abstractmethod
    def obtener(self, id_asistencia: str) -> Asistencia | None: ...

    @abstractmethod
    def marcar(self, id_asistencia: str, estado: str, observacion: str | None, id_responsable: str) -> None:
        """Cambia el estado del día (No presente / Presente) y la observación; quita la novedad del día."""

    # ----- Novedades de varios días -----
    @abstractmethod
    def novedad_que_se_cruza(self, id_empleado: str, desde: date, hasta: date) -> dict | None:
        """Otra novedad vigente del empleado que se cruza con ese rango (o None)."""

    @abstractmethod
    def crear_novedad(self, id_empleado: str, estado: str, desde: date, hasta: date,
                      observacion: str | None, soporte_url: str | None, id_responsable: str) -> str:
        """Guarda la novedad y la aplica a los días ya abiertos del rango. Devuelve su id."""

    @abstractmethod
    def soporte_de_novedad(self, id_novedad: str) -> str | None: ...

    @abstractmethod
    def cortar_novedad(self, id_novedad: str, desde: date) -> None:
        """La novedad deja de aplicar desde esa fecha (los días ya abiertos vuelven a 'No presente')."""

    # ----- Horas (tramos entrada -> salida) -----
    @abstractmethod
    def registrar_entrada(self, id_asistencia: str, hora: time | None, id_responsable: str) -> None:
        """hora None = ahora."""

    @abstractmethod
    def tramo_abierto(self, id_asistencia: str) -> Marcacion | None:
        """Tramo vigente del día que todavía no tiene salida."""

    @abstractmethod
    def registrar_salida(self, id_marcacion: str, hora: time | None, tipo_salida: str,
                         motivo: str | None, id_responsable: str) -> None: ...

    @abstractmethod
    def entrada_todos(self, fecha: date, hora: time | None, id_responsable: str) -> int:
        """Registra la entrada de todos los que están 'No presente' ese día. Devuelve cuántos."""

    @abstractmethod
    def obtener_marcacion(self, id_marcacion: str) -> Marcacion | None: ...

    @abstractmethod
    def anular_marcacion(self, id_marcacion: str, motivo: str, id_responsable: str) -> None:
        """Anula un horario mal registrado (no se borra: queda con el motivo)."""
