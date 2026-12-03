from fastapi import Depends
from sqlalchemy.orm import Session

from app.application.notificacion_service import NotificacionService
from app.infrastructure.database.database import get_db
from app.infrastructure.repositories.notificacion_repository import NotificacionRepository


def get_notificacion_service(db: Session = Depends(get_db)) -> NotificacionService:
    return NotificacionService(NotificacionRepository(db))
