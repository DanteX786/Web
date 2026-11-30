from dataclasses import dataclass, field

# Privilegio que exige cada método HTTP (tabla privilegios, columna descripcion)
PRIVILEGIO_VER = "Ver"
PRIVILEGIO_CREAR = "Crear"
PRIVILEGIO_EDITAR = "Editar"
PRIVILEGIO_ELIMINAR = "Eliminar"


@dataclass
class Privilegio:
    """Acción que se puede hacer dentro de un permiso (tabla privilegios)."""
    id: str
    descripcion: str


@dataclass
class Permiso:
    """Permiso o módulo del sistema (tabla permisos).
    privilegios: ids de los privilegios que el rol tiene en este permiso
    (tabla rol_x_permiso_x_privilegio). Vacío cuando se lista el catálogo de permisos."""
    id: str
    descripcion: str
    privilegios: list[str] = field(default_factory=list)


@dataclass
class Rol:
    """Rol del sistema con sus permisos y privilegios
    (tablas roles, rol_x_permiso y rol_x_permiso_x_privilegio)."""
    id: str
    descripcion: str
    estado: str
    permisos: list[Permiso] = field(default_factory=list)
