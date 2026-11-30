from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

EstadoRol = Literal["Activo", "Inactivo"]


def _limpiar(valor):
    """Quita espacios sobrantes y convierte los textos vacíos en None."""
    if valor is None:
        return None
    texto = str(valor).strip()
    return texto or None


class PermisoAsignado(BaseModel):
    """Un permiso del rol con los privilegios que tiene en él."""
    id: str = Field(description="ID del permiso (tabla permisos)")
    privilegios: list[str] | None = Field(
        default=None,
        description="IDs de los privilegios (tabla privilegios). Si no se envía, se asignan todos.",
    )


def _normalizar_permisos(valor):
    """Acepta el formato nuevo [{id, privilegios}] y también el anterior ["PER00001", ...]
    (en ese caso el permiso queda con todos los privilegios)."""
    if valor is None:
        return None
    return [{"id": p} if isinstance(p, str) else p for p in valor]


class RolCrear(BaseModel):
    descripcion: str = Field(max_length=100)
    estado: EstadoRol = "Activo"
    permisos: list[PermisoAsignado] = Field(min_length=1, description="Permisos con sus privilegios")

    _limpiar_textos = field_validator("descripcion", mode="before")(lambda cls, v: _limpiar(v))
    _normalizar = field_validator("permisos", mode="before")(lambda cls, v: _normalizar_permisos(v))


class RolActualizar(BaseModel):
    """Todos los campos son opcionales: solo se cambian los que se envían."""
    descripcion: str | None = Field(default=None, max_length=100)
    estado: EstadoRol | None = None
    permisos: list[PermisoAsignado] | None = None  # si se envía, el servicio valida que no venga vacía

    _limpiar_textos = field_validator("descripcion", mode="before")(lambda cls, v: _limpiar(v))
    _normalizar = field_validator("permisos", mode="before")(lambda cls, v: _normalizar_permisos(v))

    @field_validator("descripcion", "estado", "permisos")
    @classmethod
    def no_vacio(cls, valor):
        if valor is None:
            raise ValueError("no puede quedar vacío")
        return valor


class RolEstado(BaseModel):
    estado: EstadoRol


class PrivilegioRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    descripcion: str


class PermisoRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    descripcion: str
    privilegios: list[str] = []  # IDs de los privilegios que tiene el rol en este permiso


class RolRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    descripcion: str
    estado: str
    permisos: list[PermisoRespuesta]
