from fastapi import Depends
from sqlalchemy.orm import Session

from app.application.cliente_service import ClienteService
from app.application.empleado_service import EmpleadoService
from app.application.rol_service import RolService
from app.application.usuario_service import UsuarioService
from app.infrastructure.database.database import get_db
from app.infrastructure.repositories.cliente_repository import ClienteRepository
from app.infrastructure.repositories.empleado_repository import EmpleadoRepository
from app.infrastructure.repositories.rol_repository import RolRepository
from app.infrastructure.repositories.usuario_repository import UsuarioRepository
from app.presentation.dependencies.auth_dependencies import _correo, _verificador, get_auth_service


def get_rol_service(db: Session = Depends(get_db)) -> RolService:
    return RolService(RolRepository(db))


def get_empleado_service(db: Session = Depends(get_db)) -> EmpleadoService:
    # El enlace para activar la cuenta lo envía AuthService (el mismo flujo del cliente)
    return EmpleadoService(EmpleadoRepository(db), _correo, _verificador, get_auth_service(db).invitar_empleado)


def get_cliente_service(db: Session = Depends(get_db)) -> ClienteService:
    return ClienteService(ClienteRepository(db))


def get_usuario_service(db: Session = Depends(get_db)) -> UsuarioService:
    return UsuarioService(UsuarioRepository(db))
