from datetime import datetime

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.domain.entities.usuario import CodigoRecuperacion, NuevoCliente, PerfilCliente, TipoUsuario, Usuario
from app.domain.interfaces.auth_repository import IAuthRepository

# Todos los usuarios salen de la tabla maestra tb_usuarios (script 21). La contraseña
# y el version_token siguen en empleados / tb_clientes, por eso se unen aquí.
_SQL_USUARIOS = """
    SELECT * FROM (
        SELECT COALESCE(us.id_empleado, us.nit_cliente) AS id, us.tipo_usuario AS tipo,
               us.nombre, us.correo,
               COALESCE(e.contrasena, c.contrasena) AS contrasena_hash, us.estado, us.id_rol,
               r.descripcion_rol AS rol, COALESCE(e.version_token, c.version_token) AS version_token,
               us.telefono, us.direccion, us.documento, us.tipo_documento,
               c.nombre_contacto, c.tipo_telefono,
               COALESCE(e.debe_cambiar_contrasena, FALSE) AS debe_cambiar_contrasena,
               us.id_usuario, us.estado_cuenta, us.fecha_invitacion,
               us.version_terminos AS version_terminos_aceptada,
               (SELECT t.version FROM tb_terminos t WHERE t.vigente) AS version_terminos_vigente
          FROM tb_usuarios us
          LEFT JOIN empleados e ON e.id_empleados = us.id_empleado
          LEFT JOIN tb_clientes c ON c.nit = us.nit_cliente
          LEFT JOIN roles r ON r.id_rol = us.id_rol
    ) u
"""

# Tabla y columna de id según el tipo de usuario
_TABLAS = {
    "Empleado": ("empleados", "id_empleados"),
    "Cliente": ("tb_clientes", "nit"),
}


class AuthRepository(IAuthRepository):
    def __init__(self, db: Session):
        self.db = db

    # ------------------------------------------------------------------ Usuarios
    def _con_permisos(self, fila) -> Usuario:
        """Carga los permisos del rol y sus privilegios. Un permiso sin filas en
        rol_x_permiso_x_privilegio (asignado antes de que existieran los privilegios)
        queda con todos, para que funcione igual que antes."""
        privilegios: dict[str, list[str]] = {}
        if fila["id_rol"]:
            filas = self.db.execute(
                text("""SELECT p.descripcion AS permiso, pr.descripcion AS privilegio
                          FROM rol_x_permiso rp
                          JOIN permisos p ON p.id_permiso = rp.id_permiso
                          LEFT JOIN rol_x_permiso_x_privilegio x
                                 ON x.id_rol = rp.id_rol AND x.id_permiso = rp.id_permiso
                          LEFT JOIN privilegios pr ON pr.id_privilegio = x.id_privilegio
                         WHERE rp.id_rol = :rol
                         ORDER BY p.descripcion, pr.id_privilegio"""),
                {"rol": fila["id_rol"]},
            ).mappings().all()
            todos = None
            for f in filas:
                lista = privilegios.setdefault(f["permiso"], [])
                if f["privilegio"]:
                    lista.append(f["privilegio"])
            for permiso, lista in privilegios.items():
                if not lista:
                    if todos is None:
                        todos = list(self.db.execute(
                            text("SELECT descripcion FROM privilegios ORDER BY id_privilegio")
                        ).scalars())
                    privilegios[permiso] = list(todos)
        return Usuario(**fila, permisos=list(privilegios), privilegios=privilegios)

    def buscar_por_correo(self, correo: str) -> Usuario | None:
        fila = self.db.execute(
            text(_SQL_USUARIOS + " WHERE lower(u.correo) = lower(:correo) LIMIT 1"),
            {"correo": correo.strip()},
        ).mappings().first()
        return self._con_permisos(fila) if fila else None

    def buscar_por_id(self, tipo: TipoUsuario, id_usuario: str) -> Usuario | None:
        fila = self.db.execute(
            text(_SQL_USUARIOS + " WHERE u.tipo = :tipo AND u.id = :id"),
            {"tipo": tipo, "id": id_usuario},
        ).mappings().first()
        return self._con_permisos(fila) if fila else None

    def existe_correo(self, correo: str, excluir_id: str | None = None) -> bool:
        sql = f"SELECT EXISTS ({_SQL_USUARIOS} WHERE lower(u.correo) = lower(:correo)"
        params = {"correo": correo.strip()}
        if excluir_id:
            sql += " AND u.id <> :excluir"
            params["excluir"] = excluir_id
        return bool(self.db.execute(text(sql + ")"), params).scalar())

    def actualizar_perfil_cliente(self, nit: str, perfil: PerfilCliente) -> Usuario:
        self.db.execute(
            text("""UPDATE tb_clientes
                       SET nombre = :nombre, correo = :correo, tipo_telefono = :tipo_tel,
                           telefono = :telefono, direccion = :direccion, nombre_contacto = :contacto
                     WHERE nit = :nit"""),
            {"nombre": perfil.nombre, "correo": perfil.correo.strip().lower(), "tipo_tel": perfil.tipo_telefono,
             "telefono": perfil.telefono, "direccion": perfil.direccion, "contacto": perfil.nombre_contacto,
             "nit": nit},
        )
        self.db.commit()
        return self.buscar_por_id("Cliente", nit)

    def existe_documento(self, numero_documento: str) -> bool:
        return bool(self.db.execute(
            text("SELECT EXISTS (SELECT 1 FROM tb_clientes WHERE nit = :doc)"),
            {"doc": numero_documento},
        ).scalar())

    def crear_cliente(self, cliente: NuevoCliente) -> Usuario:
        id_rol = self.db.execute(
            text("SELECT id_rol FROM roles WHERE descripcion_rol = 'Cliente' AND estado = 'Activo'")
        ).scalar()
        if not id_rol:
            raise RuntimeError("Falta el rol 'Cliente' (activo) en la tabla roles.")
        self.db.execute(
            text("""INSERT INTO tb_clientes
                        (nit, tipo_documento, nombre, nombre_contacto, correo, tipo_telefono, telefono,
                         direccion, contrasena, id_rol)
                    VALUES (:nit, :tipo_doc, :nombre, :contacto, :correo, :tipo_tel, :telefono,
                            :direccion, :hash, :rol)"""),
            {
                "nit": cliente.numero_documento, "tipo_doc": cliente.tipo_documento,
                "nombre": cliente.nombre, "contacto": cliente.nombre_contacto,
                "correo": cliente.correo.strip().lower(),
                "tipo_tel": cliente.tipo_telefono, "telefono": cliente.telefono,
                "direccion": cliente.direccion, "hash": cliente.contrasena_hash, "rol": id_rol,
            },
        )
        self.db.commit()
        return self.buscar_por_id("Cliente", cliente.numero_documento)

    def cambiar_contrasena(self, tipo: TipoUsuario, id_usuario: str, contrasena_hash: str) -> int:
        tabla, columna = _TABLAS[tipo]
        # Al cambiarla, el empleado deja de tener una contraseña temporal
        extra = ", debe_cambiar_contrasena = FALSE" if tipo == "Empleado" else ""
        version = self.db.execute(
            text(f"""UPDATE {tabla}
                        SET contrasena = :hash, version_token = version_token + 1{extra}
                      WHERE {columna} = :id
                  RETURNING version_token"""),
            {"hash": contrasena_hash, "id": id_usuario},
        ).scalar()
        self.db.commit()
        return version

    def incrementar_version_token(self, tipo: TipoUsuario, id_usuario: str) -> int:
        tabla, columna = _TABLAS[tipo]
        version = self.db.execute(
            text(f"UPDATE {tabla} SET version_token = version_token + 1 "
                 f"WHERE {columna} = :id RETURNING version_token"),
            {"id": id_usuario},
        ).scalar()
        self.db.commit()
        return version

    # ------------------------------------------------------------------ Invitación (empleados y clientes)
    def marcar_invitado(self, id_usuario: str) -> datetime:
        """Cuenta "Invitado" con la fecha de la invitación (una invitación nueva anula la anterior)."""
        fecha = self.db.execute(
            text("""UPDATE tb_usuarios
                        SET estado_cuenta = 'Invitado', fecha_invitacion = clock_timestamp()
                      WHERE id_usuario = :id AND estado_cuenta <> 'Activa'
                  RETURNING fecha_invitacion"""),
            {"id": id_usuario},
        ).scalar()
        self.db.commit()
        return fecha

    def activar_cuenta(self, tipo: TipoUsuario, id_usuario: str, contrasena_hash: str) -> None:
        """Guarda la contraseña que el usuario creó desde el enlace (la cuenta pasa sola a "Activa"
        por el trigger de tb_usuarios) y la aceptación del tratamiento de datos."""
        tabla, columna = _TABLAS[tipo]
        extra = ", debe_cambiar_contrasena = FALSE" if tipo == "Empleado" else ""
        self.db.execute(
            text(f"""UPDATE {tabla}
                        SET contrasena = :hash, version_token = version_token + 1{extra}
                      WHERE {columna} = :id AND contrasena IS NULL"""),
            {"hash": contrasena_hash, "id": id_usuario},
        )
        columna_usuarios = "id_empleado" if tipo == "Empleado" else "nit_cliente"
        self.db.execute(
            text(f"""UPDATE tb_usuarios
                        SET acepto_tratamiento_datos = TRUE, fecha_aceptacion_datos = now()
                      WHERE {columna_usuarios} = :id"""),
            {"id": id_usuario},
        )
        self.db.commit()

    def activar_cliente(self, nit: str, contrasena_hash: str) -> None:
        self.activar_cuenta("Cliente", nit, contrasena_hash)

    def quitar_contrasena(self, tipo: TipoUsuario, id_usuario: str) -> None:
        """Deja la cuenta sin contraseña (pendiente de activar) y cierra sus sesiones abiertas.
        Se usa cuando el administrador le reenvía el acceso a un empleado."""
        tabla, columna = _TABLAS[tipo]
        self.db.execute(
            text(f"""UPDATE {tabla}
                        SET contrasena = NULL, version_token = version_token + 1
                      WHERE {columna} = :id"""),
            {"id": id_usuario},
        )
        self.db.commit()

    # ------------------------------------------------------------------ Términos y condiciones (CU_02.2.3)
    def version_terminos_vigente(self) -> str | None:
        return self.db.execute(text("SELECT version FROM tb_terminos WHERE vigente")).scalar()

    def aceptar_terminos(self, id_usuario: str, version: str) -> None:
        """Guarda la prueba de la aceptación (usuario, fecha y hora, versión) y la deja como la vigente del usuario."""
        self.db.execute(
            text("""INSERT INTO tb_aceptaciones_terminos (id_usuario, version)
                    VALUES (:u, :v)
                    ON CONFLICT (id_usuario, version) DO NOTHING"""),
            {"u": id_usuario, "v": version},
        )
        self.db.execute(
            text("""UPDATE tb_usuarios
                        SET version_terminos = :v,
                            acepto_tratamiento_datos = TRUE,
                            fecha_aceptacion_datos = now()
                      WHERE id_usuario = :u"""),
            {"u": id_usuario, "v": version},
        )
        self.db.commit()

    # ------------------------------------------------------------------ Códigos
    def guardar_codigo(self, correo: str, tipo: TipoUsuario, codigo_hash: str, expira: datetime) -> None:
        # Al reenviar, los códigos anteriores quedan inválidos (usado = TRUE)
        self.db.execute(
            text("UPDATE tb_codigos_recuperacion SET usado = TRUE WHERE lower(correo) = lower(:c) AND NOT usado"),
            {"c": correo},
        )
        self.db.execute(
            text("""INSERT INTO tb_codigos_recuperacion (correo, tipo_usuario, codigo_hash, fecha_expiracion)
                    VALUES (lower(:c), :tipo, :hash, :expira)"""),
            {"c": correo, "tipo": tipo, "hash": codigo_hash, "expira": expira},
        )
        self.db.commit()

    def ultimo_codigo(self, correo: str) -> CodigoRecuperacion | None:
        fila = self.db.execute(
            text("""SELECT id_codigo, correo, tipo_usuario, codigo_hash, intentos, usado,
                           fecha_creacion, fecha_expiracion
                      FROM tb_codigos_recuperacion
                     WHERE lower(correo) = lower(:c)
                     ORDER BY fecha_creacion DESC, id_codigo DESC LIMIT 1"""),
            {"c": correo},
        ).mappings().first()
        return CodigoRecuperacion(**fila) if fila else None

    def sumar_intento(self, id_codigo: str) -> None:
        self.db.execute(
            text("UPDATE tb_codigos_recuperacion SET intentos = intentos + 1 WHERE id_codigo = :id"),
            {"id": id_codigo},
        )
        self.db.commit()

    def marcar_codigos_usados(self, correo: str) -> None:
        self.db.execute(
            text("UPDATE tb_codigos_recuperacion SET usado = TRUE WHERE lower(correo) = lower(:c) AND NOT usado"),
            {"c": correo},
        )
        self.db.commit()
