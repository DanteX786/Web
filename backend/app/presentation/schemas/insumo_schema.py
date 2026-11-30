from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _limpiar(valor):
    """Quita espacios sobrantes y convierte los textos vacíos en None."""
    if valor is None:
        return None
    texto = str(valor).strip()
    return texto or None


TEXTOS = ("nombre", "descripcion", "tipo_id", "unidad_medida")

EstadoInsumo = Literal["Activo", "Inactivo"]


class InsumoCrear(BaseModel):
    nombre: str = Field(max_length=100)
    descripcion: str | None = Field(default=None, max_length=255)
    tipo_id: str = Field(max_length=10)
    unidad_medida: str = Field(default="Unidad", max_length=20,
                               description="En qué se cuenta el stock: Unidad o Metro")
    stock: int = Field(default=0, ge=0, description="Stock inicial")
    stock_minimo: int = Field(default=0, ge=0, description="Por debajo de este valor queda con stock bajo")
    stock_maximo: int | None = Field(default=None, ge=0,
                                     description="Si no se envía, se toma el mayor entre el stock inicial y el mínimo")

    _limpiar_textos = field_validator(*TEXTOS, mode="before")(lambda cls, v: _limpiar(v))


class InsumoActualizar(BaseModel):
    """Todos los campos son opcionales: solo se cambian los que se envían.
    El stock no se edita aquí: lo mueven las compras y la producción."""
    nombre: str | None = Field(default=None, max_length=100)
    descripcion: str | None = Field(default=None, max_length=255)
    tipo_id: str | None = Field(default=None, max_length=10)
    unidad_medida: str | None = Field(default=None, max_length=20)
    stock_minimo: int | None = Field(default=None, ge=0)
    stock_maximo: int | None = Field(default=None, ge=0)
    estado: EstadoInsumo | None = None

    _limpiar_textos = field_validator(*TEXTOS, mode="before")(lambda cls, v: _limpiar(v))

    @field_validator("nombre", "tipo_id", "unidad_medida", "stock_minimo", "stock_maximo", "estado")
    @classmethod
    def no_vacio(cls, valor):
        if valor is None:
            raise ValueError("no puede quedar vacío")
        return valor


class InsumoEstado(BaseModel):
    estado: EstadoInsumo


class TipoInsumoRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    nombre: str
    estado: str = "Activo"


class InsumoRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    nombre: str
    descripcion: str | None
    stock: int
    tipo_id: str | None
    tipo_nombre: str | None
    unidad_medida: str
    stock_minimo: int
    stock_maximo: int
    estado: str
