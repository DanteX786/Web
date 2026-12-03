from datetime import date, time

from app.application.archivos import validar_archivo
from app.domain.entities.asistencia import Asistencia
from app.domain.exceptions.errors import ConflictError, NotFoundError, ValidacionError
from app.domain.interfaces.archivo_storage import IArchivoStorage
from app.domain.interfaces.asistencia_repository import IAsistenciaRepository

# Novedades: el empleado no viene (o no viene completo) uno o varios días seguidos
NOVEDADES = ("Permiso", "Incapacidad", "Vacaciones")
TIPOS_SALIDA = ("Fin de jornada", "Permiso")
MAX_DIAS_NOVEDAD = 180


class AsistenciaService:
    """Asistencia diaria de los empleados con hora de entrada y salida (solo el administrador).

    Reglas de negocio:
    - Un registro por empleado por día; al abrir un día todos quedan en "No presente",
      salvo quien tenga una novedad vigente ese día (Permiso / Incapacidad / Vacaciones).
    - Cada día puede tener varios tramos entrada -> salida. Ej: entra 6:00, sale a las 7:00
      con permiso (cita médica), vuelve a las 9:00 y sale a las 14:30.
    - Una salida es "Fin de jornada" o "Permiso" (el permiso lleva motivo).
    - Los horarios NO se editan ni se borran: un horario mal registrado se ANULA con motivo
      y queda como constancia (así nadie cambia horas a escondidas).
    - Una novedad se registra una sola vez para varios días (ej. incapacidad de 3 días),
      con soporte opcional (foto o PDF).
    - Solo recibe tareas quien está en el taller ahora; solo reporta avance quien vino hoy.
    """

    def __init__(self, repo: IAsistenciaRepository, storage: IArchivoStorage):
        self.repo = repo
        self.storage = storage

    def _fecha(self, fecha: date | None) -> date:
        hoy = self.repo.hoy()
        fecha = fecha or hoy
        if fecha > hoy:
            raise ValidacionError("No se puede registrar asistencia de un día futuro.")
        return fecha

    def _asistencia(self, id_asistencia: str) -> Asistencia:
        asistencia = self.repo.obtener(id_asistencia)
        if not asistencia:
            raise NotFoundError(f"No existe el registro de asistencia {id_asistencia}.")
        return asistencia

    def _hora_requerida(self, asistencia: Asistencia, hora: time | None) -> None:
        """En días anteriores hay que escribir la hora (sin hora = ahora, solo sirve para hoy)."""
        if hora is None and asistencia.fecha != self.repo.hoy():
            raise ValidacionError("Para un día anterior escriba la hora.")

    @staticmethod
    def _limpiar(texto: str | None) -> str | None:
        return " ".join((texto or "").split()) or None

    @staticmethod
    def _tiene_horas(asistencia: Asistencia) -> bool:
        return any(not m.anulada for m in asistencia.marcaciones)

    # ------------------------------------------------------------------ Día
    def del_dia(self, fecha: date | None = None) -> list[Asistencia]:
        fecha = self._fecha(fecha)
        self.repo.abrir_dia(fecha)
        return self.repo.listar(fecha)

    def marcar(self, id_asistencia: str, estado: str, observacion: str | None, id_responsable: str) -> Asistencia:
        """Quitar la novedad (volver a 'No presente') o cambiar solo la observación."""
        asistencia = self._asistencia(id_asistencia)
        if estado in NOVEDADES:
            raise ValidacionError("Para registrar Permiso, Incapacidad o Vacaciones use 'Registrar novedad'.")
        if estado == "Presente" and asistencia.estado != "Presente":
            raise ValidacionError("Para marcar Presente registre la hora de entrada.")
        if estado not in ("No presente", "Presente"):
            raise ValidacionError("Estado no válido.")
        if estado != asistencia.estado and self._tiene_horas(asistencia):
            raise ConflictError(
                f"{asistencia.empleado} ya tiene horas registradas ese día: anúlelas antes de marcarlo como {estado}.")
        if asistencia.id_novedad:
            # La novedad termina antes: desde este día ya no aplica
            self.repo.cortar_novedad(asistencia.id_novedad, asistencia.fecha)
        self.repo.marcar(id_asistencia, estado, self._limpiar(observacion), id_responsable)
        return self._asistencia(id_asistencia)

    def registrar_novedad(self, id_asistencia: str, estado: str, hasta: date, observacion: str | None,
                          nombre_archivo: str | None, contenido: bytes | None, id_responsable: str) -> Asistencia:
        asistencia = self._asistencia(id_asistencia)
        desde = asistencia.fecha
        if estado not in NOVEDADES:
            raise ValidacionError("La novedad debe ser Permiso, Incapacidad o Vacaciones.")
        if hasta < desde:
            raise ValidacionError("La fecha final no puede ser antes del día de inicio.")
        if (hasta - desde).days + 1 > MAX_DIAS_NOVEDAD:
            raise ValidacionError(f"Una novedad puede durar máximo {MAX_DIAS_NOVEDAD} días.")
        if self._tiene_horas(asistencia):
            raise ConflictError(
                f"{asistencia.empleado} ya tiene horas registradas ese día: anúlelas antes de registrar {estado}.")

        soporte_anterior = None
        if asistencia.id_novedad:
            # Se reemplaza la novedad desde este día (ej. se amplía o cambia la incapacidad)
            soporte_anterior = self.repo.soporte_de_novedad(asistencia.id_novedad)
            self.repo.cortar_novedad(asistencia.id_novedad, desde)
        otra = self.repo.novedad_que_se_cruza(asistencia.id_empleado, desde, hasta)
        if otra:
            raise ConflictError(
                f"{asistencia.empleado} ya tiene {otra['estado']} del {otra['fecha_inicio']:%d/%m/%Y} "
                f"al {otra['fecha_fin']:%d/%m/%Y}: ese rango se cruza.")

        soporte = soporte_anterior
        nuevo_archivo = None
        if contenido:
            extension = validar_archivo(nombre_archivo, contenido)
            nuevo_archivo = self.storage.guardar(contenido, extension, "asistencia", id_asistencia)
            soporte = nuevo_archivo
        try:
            self.repo.crear_novedad(asistencia.id_empleado, estado, desde, hasta,
                                    self._limpiar(observacion), soporte, id_responsable)
        except Exception:
            self.storage.eliminar(nuevo_archivo)   # no deja archivos sueltos si falla
            raise
        return self._asistencia(id_asistencia)

    # ------------------------------------------------------------------ Horas
    def entrada(self, id_asistencia: str, hora: time | None, id_responsable: str) -> Asistencia:
        asistencia = self._asistencia(id_asistencia)
        self._hora_requerida(asistencia, hora)
        if asistencia.estado in NOVEDADES:
            raise ConflictError(
                f"{asistencia.empleado} tiene el día marcado como {asistencia.estado}: quite esa novedad primero.")
        if self.repo.tramo_abierto(id_asistencia):
            raise ConflictError(f"{asistencia.empleado} ya está en el taller (entrada sin salida): registre primero la salida.")
        self.repo.registrar_entrada(id_asistencia, hora, id_responsable)
        return self._asistencia(id_asistencia)

    def salida(self, id_asistencia: str, hora: time | None, tipo_salida: str, motivo: str | None,
               id_responsable: str) -> Asistencia:
        asistencia = self._asistencia(id_asistencia)
        self._hora_requerida(asistencia, hora)
        if tipo_salida not in TIPOS_SALIDA:
            raise ValidacionError("El tipo de salida debe ser Fin de jornada o Permiso.")
        motivo = self._limpiar(motivo)
        if tipo_salida == "Permiso" and not motivo:
            raise ValidacionError("Escriba el motivo del permiso (ej. cita médica).")
        abierto = self.repo.tramo_abierto(id_asistencia)
        if not abierto:
            raise ConflictError(f"{asistencia.empleado} no tiene una entrada abierta: registre primero la entrada.")
        self.repo.registrar_salida(abierto.id_marcacion, hora, tipo_salida, motivo, id_responsable)
        return self._asistencia(id_asistencia)

    def entrada_todos(self, id_responsable: str) -> list[Asistencia]:
        """Entrada a la hora actual para todos los que están 'No presente' hoy."""
        fecha = self.repo.hoy()
        self.repo.abrir_dia(fecha)
        if self.repo.entrada_todos(fecha, None, id_responsable) == 0:
            raise ConflictError("No hay empleados en 'No presente' para registrarles la entrada.")
        return self.repo.listar(fecha)

    def anular_marcacion(self, id_marcacion: str, motivo: str | None, id_responsable: str) -> Asistencia:
        marcacion = self.repo.obtener_marcacion(id_marcacion)
        if not marcacion:
            raise NotFoundError(f"No existe el horario {id_marcacion}.")
        if marcacion.anulada:
            raise ConflictError(f"El horario {id_marcacion} ya está anulado.")
        motivo = self._limpiar(motivo)
        if not motivo or len(motivo) < 5:
            raise ValidacionError("Escriba el motivo de la anulación (mínimo 5 caracteres).")
        self.repo.anular_marcacion(id_marcacion, motivo, id_responsable)
        return self._asistencia(marcacion.id_asistencia)
