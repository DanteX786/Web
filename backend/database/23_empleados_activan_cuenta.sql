-- =====================================================================
-- 23 - Los empleados ACTIVAN su cuenta (igual que los clientes)
--      (HU_02.2.2 / CU_02.2.2 - Activar cuenta)
--
--   * Ya no hay contraseña temporal: al crear un empleado se le envía al
--     correo un enlace para activar su cuenta, donde crea su contraseña y
--     acepta los términos y la política de datos.
--   * empleados.contrasena pasa a ser opcional: sin contraseña la cuenta
--     queda "Invitado" en tb_usuarios y no puede iniciar sesión.
--   * Los empleados que tenían una contraseña temporal pendiente quedan
--     sin contraseña: el administrador les da «Reenviar acceso» (Empleados
--     o Usuarios) y les llega el enlace.
--
-- Se ejecuta UNA vez, completo, en el SQL Editor de Neon (después del 22).
-- =====================================================================
BEGIN;

-- 1. La contraseña del empleado es opcional (la crea él al activar la cuenta)
ALTER TABLE empleados ALTER COLUMN contrasena DROP NOT NULL;

-- 2. Sincronización con tb_usuarios: sin contraseña = "Invitado"; con contraseña = "Activa"
CREATE OR REPLACE FUNCTION fn_sync_usuario_empleado() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE cuenta VARCHAR(20) := CASE WHEN NEW.contrasena IS NULL OR NEW.debe_cambiar_contrasena
                                   THEN 'Invitado' ELSE 'Activa' END;
BEGIN
    PERFORM set_config('eslabon.sync_usuarios', 'on', true);
    INSERT INTO tb_usuarios (tipo_usuario, id_empleado, tipo_documento, documento, nombre, correo,
                             telefono, direccion, id_rol, estado, estado_cuenta, origen, creado_por,
                             fecha_invitacion, fecha_activacion)
    VALUES ('Empleado', NEW.id_empleados, NULL, NEW.identificacion, NEW.nombre, NEW.correo,
            NEW.telefono, NEW.direccion, NEW.id_rol, NEW.estado, cuenta, 'Creado por el taller',
            fn_empleado_sesion(),
            CASE WHEN cuenta = 'Invitado' THEN now() END,
            CASE WHEN cuenta = 'Activa' THEN now() END)
    ON CONFLICT (id_empleado) DO UPDATE
       SET documento = EXCLUDED.documento, nombre = EXCLUDED.nombre, correo = EXCLUDED.correo,
           telefono = EXCLUDED.telefono, direccion = EXCLUDED.direccion, id_rol = EXCLUDED.id_rol,
           estado = EXCLUDED.estado,
           estado_cuenta = EXCLUDED.estado_cuenta,
           -- Se le quitó la contraseña para reenviarle el enlace / acaba de activar la cuenta
           fecha_invitacion = CASE WHEN EXCLUDED.estado_cuenta = 'Invitado' AND tb_usuarios.estado_cuenta <> 'Invitado'
                                   THEN now() ELSE tb_usuarios.fecha_invitacion END,
           fecha_activacion = CASE WHEN EXCLUDED.estado_cuenta = 'Activa' AND tb_usuarios.estado_cuenta <> 'Activa'
                                   THEN now() ELSE tb_usuarios.fecha_activacion END;
    PERFORM set_config('eslabon.sync_usuarios', 'off', true);
    RETURN NEW;
EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'El correo % ya lo tiene otro usuario (empleado o cliente).', NEW.correo
          USING ERRCODE = 'unique_violation';
END $$;

-- 3. Quien tenía una contraseña temporal pendiente queda sin contraseña
--    (se le reenvía el enlace desde el aplicativo). Se cierran sus sesiones.
UPDATE empleados
   SET contrasena = NULL, debe_cambiar_contrasena = FALSE, version_token = version_token + 1
 WHERE debe_cambiar_contrasena;

COMMIT;

-- ---------------------------------------------------------------------
-- Verificación: empleados pendientes de activar (darles «Reenviar acceso»)
-- ---------------------------------------------------------------------
SELECT e.id_empleados, e.nombre, e.correo, us.estado_cuenta
  FROM empleados e JOIN tb_usuarios us ON us.id_empleado = e.id_empleados
 WHERE e.contrasena IS NULL
 ORDER BY e.id_empleados;
