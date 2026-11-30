from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _limpiar(valor):
    if valor is None:
        return None
    texto = str(valor).strip()
    return texto or None


class DetalleCompraCrear(BaseModel):
    id_insumo: str = Field(max_length=10)
    cantidad: int = Field(gt=0)
    valor_unitario: Decimal = Field(gt=0, max_digits=10, decimal_places=2,
                                    description="Precio por unidad SIN IVA")
    iva_porcentaje: Literal[0, 5, 19] = Field(default=19, description="Tarifa de IVA: 0, 5 o 19 %")

    _limpiar_id = field_validator("id_insumo", mode="before")(lambda cls, v: _limpiar(v))


class CompraCrear(BaseModel):
    fecha: date = Field(default_factory=date.today)
    id_proveedor: str = Field(max_length=10)
    descripcion: str | None = Field(default=None, max_length=255)
    detalles: list[DetalleCompraCrear] = Field(min_length=1)

    _limpiar_textos = field_validator("id_proveedor", "descripcion", mode="before")(
        lambda cls, v: _limpiar(v)
    )

    @field_validator("fecha")
    @classmethod
    def no_futura(cls, valor: date):
        if valor > date.today():
            raise ValueError("la fecha de la compra no puede ser futura")
        return valor


class CompraActualizar(BaseModel):
    """Solo la cabecera. Los insumos de una compra registrada no se cambian."""
    fecha: date | None = None
    id_proveedor: str | None = Field(default=None, max_length=10)
    descripcion: str | None = Field(default=None, max_length=255)

    _limpiar_textos = field_validator("id_proveedor", "descripcion", mode="before")(
        lambda cls, v: _limpiar(v)
    )

    @field_validator("fecha")
    @classmethod
    def no_futura(cls, valor: date | None):
        if valor is None:
            raise ValueError("no puede quedar vacía")
        if valor > date.today():
            raise ValueError("la fecha de la compra no puede ser futura")
        return valor

    @field_validator("id_proveedor")
    @classmethod
    def no_vacio(cls, valor):
        if valor is None:
            raise ValueError("no puede quedar vacío")
        return valor


class InsumoCompraRespuesta(BaseModel):
    """Insumo como lo necesita el formulario de compra."""
    id: str
    nombre: str
    unidad_medida: str | None
    stock: int


class DetalleCompraRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_insumo: str
    nombre_insumo: str | None
    unidad_medida: str | None
    cantidad: int
    valor_unitario: float   # sin IVA
    iva_porcentaje: float
    subtotal: float         # cantidad × valor unitario (sin IVA)
    valor_iva: float
    total: float            # subtotal + IVA


class CompraRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    fecha: date
    id_proveedor: str | None
    nombre_proveedor: str | None
    descripcion: str | None
    estado: str
    fecha_anulacion: datetime | None
    subtotal: float         # sin IVA
    iva: float
    total: float            # con IVA
    detalles: list[DetalleCompraRespuesta]
