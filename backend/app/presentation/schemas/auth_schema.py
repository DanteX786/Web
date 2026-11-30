"""Los campos se reciben como texto y las reglas se validan en AuthService,
para devolver siempre mensajes claros en español."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class LoginEntrada(BaseModel):
    correo: str = Field(max_length=100)
    contrasena: str = Field(max_length=72)


class RegistroClienteEntrada(BaseModel):
    tipo_documento: Literal["NIT", "CC", "CE", "PA", "PPT"]
    numero_documento: str = Field(max_length=20)
    nombre: str = Field(max_length=100, description="Razón social o nombre completo")
    nombre_contacto: str | None = Field(default=None, max_length=100,
                                        description="Persona a contactar (obligatorio si el documento es NIT)")
    correo: str = Field(max_length=100)
    tipo_telefono: Literal["Empresarial", "Personal"]
    telefono: str = Field(max_length=20)
    direccion: str | None = Field(default=None, max_length=150)
    contrasena: str = Field(max_length=72)
    confirmar_contrasena: str = Field(max_length=72)
    # CU_02.2.3: el cliente acepta los términos y la política de datos al registrarse
    acepta_terminos: bool = False
    version_terminos: str | None = Field(default=None, max_length=10)


class CorreoEntrada(BaseModel):
    correo: str = Field(max_length=100)


class VerificarCodigoEntrada(BaseModel):
    correo: str = Field(max_length=100)
    codigo: str = Field(max_length=6)


class RestablecerEntrada(BaseModel):
    token_restablecer: str
    nueva_contrasena: str = Field(max_length=72)
    confirmar_contrasena: str = Field(max_length=72)


class ContrasenaActualEntrada(BaseModel):
    contrasena_actual: str = Field(max_length=72)


class ContrasenaActualRespuesta(BaseModel):
    correcta: bool


class CambiarContrasenaEntrada(BaseModel):
    contrasena_actual: str = Field(max_length=72)
    nueva_contrasena: str = Field(max_length=72)
    confirmar_contrasena: str = Field(max_length=72)


class PerfilEntrada(BaseModel):
    nombre: str = Field(max_length=100)
    correo: str = Field(max_length=100)
    tipo_telefono: Literal["Empresarial", "Personal"]
    telefono: str = Field(max_length=20)
    direccion: str | None = Field(default=None, max_length=150)
    nombre_contacto: str | None = Field(default=None, max_length=100)


class UsuarioRespuesta(BaseModel):
    """Nunca incluye la contraseña."""
    model_config = ConfigDict(from_attributes=True)

    id: str
    tipo: Literal["Empleado", "Cliente"]
    nombre: str
    correo: str
    rol: str | None
    telefono: str | None
    direccion: str | None
    documento: str | None
    tipo_documento: str | None
    nombre_contacto: str | None = None
    tipo_telefono: str | None
    debe_cambiar_contrasena: bool = False
    debe_aceptar_terminos: bool = False          # nunca los aceptó o hay versión nueva
    version_terminos_vigente: str | None = None
    estado_cuenta: str = "Activa"
    permisos: list[str]
    privilegios: dict[str, list[str]] = {}   # {"Gestionar clientes": ["Ver", "Crear"], ...}


class SesionRespuesta(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioRespuesta


class MensajeRespuesta(BaseModel):
    mensaje: str


class CodigoEnviadoRespuesta(MensajeRespuesta):
    segundos_reenvio: int
    minutos_vigencia: int


class TokenRestablecerRespuesta(BaseModel):
    token_restablecer: str
    minutos_vigencia: int


class InvitacionRespuesta(BaseModel):
    """Lo que muestra la pantalla "Activar cuenta" (sin datos sensibles)."""
    tipo: str                      # Empleado | Cliente
    nombre: str
    correo: str
    documento: str | None
    tipo_documento: str | None


class ActivarCuentaEntrada(BaseModel):
    """El cliente invitado crea su contraseña desde el enlace del correo."""
    token: str
    contrasena: str = Field(max_length=72)
    confirmar_contrasena: str = Field(max_length=72)
    acepta_tratamiento_datos: bool = False


class PrimerCambioEntrada(BaseModel):
    """Empleado con contraseña temporal: crea su propia contraseña."""
    contrasena_actual: str = Field(max_length=72, description="La contraseña temporal que llegó al correo")
    nueva_contrasena: str = Field(max_length=72)
    confirmar_contrasena: str = Field(max_length=72)


class AceptarTerminosEntrada(BaseModel):
    """«He leído y acepto los términos y condiciones y la política de tratamiento de datos personales»."""
    acepta: bool = False
    version: str = Field(max_length=10, description="La versión de los documentos que se le mostró")
