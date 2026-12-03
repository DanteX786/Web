from datetime import datetime

from pydantic import BaseModel, ConfigDict


class NotificacionRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    tipo: str
    titulo: str
    detalle: str
    fecha: datetime | None
    vista: str
    nivel: str
