from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from core.config import settings
from app.application.auth_service import AuthService, ConfigAuth
from app.domain.entities.rol import (PRIVILEGIO_CREAR, PRIVILEGIO_EDITAR, PRIVILEGIO_ELIMINAR,
                                     PRIVILEGIO_VER)
from app.domain.entities.usuario import Usuario
from app.domain.exceptions.errors import ForbiddenError, TokenInvalidoError
from app.infrastructure.database.database import get_db
from app.infrastructure.repositories.auth_repository import AuthRepository
from app.infrastructure.security.hasher import BcryptHasher
from app.infrastructure.security.token_service import JwtTokenService
from app.infrastructure.services.email_service import SmtpEmailService
from app.infrastructure.services.verificador_correo import DnsVerificadorCorreo

# Muestra el botón "Authorize" en Swagger: se pega el access_token del login
_bearer = HTTPBearer(auto_error=False)

_hasher = BcryptHasher()
_tokens = JwtTokenService(settings.JWT_SECRET, settings.JWT_ALGORITMO)
_correo = SmtpEmailService(settings.SMTP_HOST, settings.SMTP_PUERTO, settings.SMTP_USUARIO,
                           settings.SMTP_CONTRASENA, settings.SMTP_REMITENTE)
_verificador = DnsVerificadorCorreo()
_config = ConfigAuth(
    minutos_sesion=settings.JWT_MINUTOS_SESION,
    minutos_restablecer=settings.JWT_MINUTOS_RESTABLECER,
    minutos_codigo=settings.CODIGO_MINUTOS_VIGENCIA,
    segundos_reenvio=settings.CODIGO_SEGUNDOS_REENVIO,
    max_intentos=settings.CODIGO_MAX_INTENTOS,
    frontend_url=settings.FRONTEND_URL,
    horas_invitacion=settings.HORAS_INVITACION_CLIENTE,
)


def get_auth_service(db: Session = Depends(get_db)) -> AuthService:
    return AuthService(AuthRepository(db), _hasher, _tokens, _correo, _verificador, _config)


# Con contraseña temporal solo se puede crear la contraseña propia (o salir)
RUTAS_CON_CONTRASENA_TEMPORAL = {"/api/auth/me", "/api/auth/primer-cambio", "/api/auth/cerrar-sesiones"}

# Sin aceptar los términos vigentes solo se puede aceptarlos (o salir) — CA_02.2.3-02 / CA_02.2.3-04
RUTAS_SIN_TERMINOS = RUTAS_CON_CONTRASENA_TEMPORAL | {"/api/auth/aceptar-terminos"}


def _validar_puede_usar(request: Request, usuario: Usuario) -> None:
    ruta = request.url.path
    if usuario.debe_cambiar_contrasena and ruta not in RUTAS_CON_CONTRASENA_TEMPORAL:
        raise ForbiddenError("Debes crear tu propia contraseña antes de usar el sistema.")
    if usuario.debe_aceptar_terminos and ruta not in RUTAS_SIN_TERMINOS:
        raise ForbiddenError("Debes aceptar los términos y condiciones y la política de datos antes de usar el sistema.")


def get_usuario_actual(request: Request,
                       credenciales: HTTPAuthorizationCredentials | None = Depends(_bearer),
                       service: AuthService = Depends(get_auth_service)) -> Usuario:
    """Usuario con sesión (empleado o cliente), a partir del token JWT."""
    if credenciales is None:
        raise TokenInvalidoError("Debes iniciar sesión.")
    usuario = service.usuario_desde_token(credenciales.credentials)
    _validar_puede_usar(request, usuario)
    return usuario


def get_usuario_opcional(request: Request,
                         credenciales: HTTPAuthorizationCredentials | None = Depends(_bearer),
                         service: AuthService = Depends(get_auth_service)) -> Usuario | None:
    """Igual que get_usuario_actual, pero si no hay token devuelve None.
    Si llega un token inválido o de una sesión cerrada, sí responde 401."""
    if credenciales is None:
        return None
    usuario = service.usuario_desde_token(credenciales.credentials)
    _validar_puede_usar(request, usuario)
    return usuario


def get_id_empleado_actual(usuario: Usuario = Depends(get_usuario_actual)) -> str:
    """Id del empleado con sesión (antes salía del encabezado X-Empleado-Id; ahora del token).
    Lo usan producción, registro diario, remisiones y entregas."""
    if usuario.tipo != "Empleado":
        raise ForbiddenError("Esta acción es solo para empleados del taller.")
    return usuario.id


def get_id_empleado_opcional(usuario: Usuario | None = Depends(get_usuario_opcional)) -> str | None:
    """Id del empleado si quien opera es un empleado; None si es un cliente.
    Ej.: cuando un cliente crea su remisión, la BD lo deja a él como responsable del seguimiento."""
    return usuario.id if usuario and usuario.tipo == "Empleado" else None


def sesion_requerida(usuario: Usuario = Depends(get_usuario_actual)) -> Usuario:
    """Cualquier usuario con sesión (empleado o cliente)."""
    return usuario


def solo_empleados(usuario: Usuario = Depends(get_usuario_actual)) -> Usuario:
    """Solo empleados del taller (incluye al administrador). Los clientes reciben 403."""
    if usuario.tipo != "Empleado":
        raise ForbiddenError("Esta sección es solo para el personal del taller.")
    return usuario


def requiere_permiso(*permisos: str, privilegio: str | None = None):
    """Exige al menos uno de los permisos (tabla permisos / rol_x_permiso) y, si se indica,
    el privilegio dentro de ese permiso (Ver, Crear, Editar, Eliminar).
    El Administrador pasa siempre.
    Uso: Depends(requiere_permiso("Gestionar roles y permisos", privilegio="Editar"))"""
    def _dependencia(usuario: Usuario = Depends(get_usuario_actual)) -> Usuario:
        if usuario.rol == "Administrador":
            return usuario
        if privilegio is None:
            if any(p in usuario.permisos for p in permisos):
                return usuario
        elif any(usuario.puede(p, privilegio) for p in permisos):
            return usuario
        raise ForbiddenError("No tienes permiso para esta sección.")
    return _dependencia


METODOS_LECTURA = {"GET", "HEAD", "OPTIONS"}

# Privilegio que exige cada método HTTP (tabla privilegios)
PRIVILEGIO_POR_METODO = {
    "GET": PRIVILEGIO_VER, "HEAD": PRIVILEGIO_VER, "OPTIONS": PRIVILEGIO_VER,
    "POST": PRIVILEGIO_CREAR,
    "PUT": PRIVILEGIO_EDITAR, "PATCH": PRIVILEGIO_EDITAR,
    "DELETE": PRIVILEGIO_ELIMINAR,
}

# POST que no crean un registro nuevo sino que cambian uno existente: exigen Editar.
# Se reconocen por el último tramo de la ruta (ej. /api/empleados/EMP00001/reenviar-acceso).
POST_QUE_EDITAN = {"reenviar-acceso", "invitacion", "ficha-tecnica", "remision-firmada", "comprobante"}


def privilegio_de(request: Request) -> str:
    """Privilegio que exige la petición según su método (y las excepciones de POST)."""
    metodo = request.method.upper()
    if metodo == "POST" and request.url.path.rstrip("/").rsplit("/", 1)[-1] in POST_QUE_EDITAN:
        return PRIVILEGIO_EDITAR
    return PRIVILEGIO_POR_METODO.get(metodo, PRIVILEGIO_EDITAR)


# Texto del mensaje de error según el privilegio que faltó
_ACCION = {
    PRIVILEGIO_VER: "consultar", PRIVILEGIO_CREAR: "crear",
    PRIVILEGIO_EDITAR: "editar", PRIVILEGIO_ELIMINAR: "eliminar",
}


def permisos_de_ruta(lectura: tuple[str, ...], escritura: tuple[str, ...],
                     por_metodo: dict[str, tuple[str, ...]] | None = None,
                     solo_personal: bool = True):
    """Nivel 3 de seguridad: cada grupo de endpoints exige su permiso (tabla rol_x_permiso)
    y el privilegio que corresponde al método (tabla rol_x_permiso_x_privilegio):
    GET → Ver, POST → Crear, PUT/PATCH → Editar, DELETE → Eliminar
    (los POST de POST_QUE_EDITAN, como subir archivos o reenviar accesos, exigen Editar).

    - lectura:    permisos que dejan CONSULTAR (GET). Basta con tener Ver en uno.
    - escritura:  permisos que dejan CREAR / EDITAR / ELIMINAR (POST, PUT, PATCH, DELETE).
                  Basta con tener el privilegio del método en uno de ellos.
    - por_metodo: excepciones por método, ej. {"PATCH": (...)} para aprobar/rechazar.
    - solo_personal: si es True, un cliente nunca entra aunque por error tenga el permiso.
    El Administrador pasa siempre.
    """
    def _dependencia(request: Request, usuario: Usuario = Depends(get_usuario_actual)) -> Usuario:
        if solo_personal and usuario.tipo != "Empleado":
            raise ForbiddenError("Esta sección es solo para el personal del taller.")
        if usuario.rol == "Administrador":
            return usuario
        metodo = request.method.upper()
        if por_metodo and metodo in por_metodo:
            requeridos = por_metodo[metodo]
        else:
            requeridos = lectura if metodo in METODOS_LECTURA else escritura
        privilegio = privilegio_de(request)
        if any(usuario.puede(p, privilegio) for p in requeridos):
            return usuario
        raise ForbiddenError(f"No tienes permiso para {_ACCION[privilegio]} esta información.")
    return _dependencia


def requiere_rol(*roles: str):
    """Uso en un router: Depends(requiere_rol("Administrador"))"""
    def _dependencia(usuario: Usuario = Depends(get_usuario_actual)) -> Usuario:
        if usuario.rol not in roles:
            raise ForbiddenError("No tienes permiso para esta acción.")
        return usuario
    return _dependencia
