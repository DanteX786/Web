from dataclasses import dataclass


@dataclass
class TipoInsumo:
    """Tipo de insumo (tabla tb_tipo_insumos). Solo se lee para el formulario."""
    id: str
    nombre: str
    estado: str = "Activo"  # los inactivos no se ofrecen para insumos nuevos


@dataclass
class Insumo:
    """Insumo del taller (tabla tb_insumos)."""
    id: str
    nombre: str
    descripcion: str | None
    stock: int
    tipo_id: str | None
    tipo_nombre: str | None  # nombre del tipo (viene de un JOIN con tb_tipo_insumos)
    unidad_medida: str = "Unidad"   # Unidad | Metro (en qué se cuenta el stock)
    stock_minimo: int = 0           # por debajo de este valor el insumo queda con stock bajo
    stock_maximo: int = 0
    estado: str = "Activo"          # Activo | Inactivo
