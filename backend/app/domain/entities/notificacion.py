from dataclasses import dataclass
from datetime import datetime


@dataclass
class Notificacion:
    """Aviso que se muestra en la campanita del encabezado.

    No se guarda en una tabla propia: se arma con lo que ya registra la base de datos
    (historial de estados de remisiones y producciones, stock de insumos).
    """
    id: str                      # único y estable (ej. "SEG00045" o "STOCK-INS00003-4")
    tipo: str                    # remision | entrega | produccion | stock
    titulo: str
    detalle: str
    fecha: datetime | None       # None = alerta vigente sin fecha (ej. stock bajo)
    vista: str                   # vista del aplicativo que se abre al hacer clic
    nivel: str                   # info | success | danger | warning | gold
