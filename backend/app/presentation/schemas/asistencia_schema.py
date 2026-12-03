from datetime import date, datetime, time
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

EstadoAsistencia = Literal["No presente", "Presente", "Permiso", "Incapacidad", "Vacaciones"]
TipoSalida = Literal["Fin de jornada", "Permiso"]


class AsistenciaMarcar(BaseModel):
    """Quitar la novedad (No presente) o cambiar la observación del día."""
    estado: EstadoAsistencia
    observacion: str | None = Field(default=None, max_length=150)


class EntradaRegistrar(BaseModel):
    hora: time | None = Field(default=None, description="HH:MM (hora de Colombia). Vacío = ahora (solo hoy)")


class SalidaRegistrar(BaseModel):
    hora: time | None = Field(default=None, description="HH:MM (hora de Colombia). Vacío = ahora (solo hoy)")
    tipo_salida: TipoSalida = "Fin de jornada"
    motivo: str | None = Field(default=None, max_length=150, description="Obligatorio si es Permiso")


class MarcacionAnular(BaseModel):
    motivo: str = Field(min_length=5, max_length=150, description="Por qué se anula (ej. se registró por error)")


class MarcacionRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_marcacion: str
    id_asistencia: str
    id_empleado: str
    empleado: str
    fecha: date
    hora_entrada: datetime
    hora_salida: datetime | None
    tipo_salida: TipoSalida | None
    motivo: str | None
    minutos: int
    sin_salida: bool
    registrado_por: str | None
    registrado_por_nombre: str | None
    anulada: bool
    motivo_anulacion: str | None
    anulada_por_nombre: str | None
    fecha_anulacion: datetime | None


class AsistenciaRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_asistencia: str
    fecha: date
    id_empleado: str
    empleado: str
    identificacion: str
    rol: str | None
    estado: EstadoAsistencia
    observacion: str | None
    fecha_registro: datetime
    registrado_por: str | None
    registrado_por_nombre: str | None
    en_taller: bool
    minutos_trabajados: int
    id_novedad: str | None
    novedad_desde: date | None
    novedad_hasta: date | None
    soporte_url: str | None
    marcaciones: list[MarcacionRespuesta]
