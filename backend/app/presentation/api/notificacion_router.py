from fastapi import APIRouter, Depends

from app.application.notificacion_service import NotificacionService
from app.domain.entities.usuario import Usuario
from app.presentation.dependencies.auth_dependencies import sesion_requerida
from app.presentation.dependencies.notificacion_dependencies import get_notificacion_service
from app.presentation.schemas.notificacion_schema import NotificacionRespuesta

router = APIRouter(prefix="/api/notificaciones", tags=["Notificaciones"])


@router.get("", response_model=list[NotificacionRespuesta],
            summary="Avisos de la campanita del usuario con sesión (según sus permisos)")
def listar(usuario: Usuario = Depends(sesion_requerida),
           service: NotificacionService = Depends(get_notificacion_service)):
    return service.listar(usuario)
