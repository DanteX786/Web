-- =====================================================================
-- 22 - Términos y condiciones + política de tratamiento de datos
--      (HU_02.2.3 / CU_02.2.3 - Ley 1581 de 2012 y Decreto 1377 de 2013)
--
--   * tb_terminos: las versiones publicadas de los documentos. Solo una
--     puede estar vigente a la vez.
--   * tb_usuarios.version_terminos: la última versión que aceptó el usuario.
--     Si es distinta de la vigente (o nunca aceptó), el sistema le pide
--     aceptarlos al iniciar sesión antes de dejarlo entrar.
--   * tb_aceptaciones_terminos: la prueba de cada aceptación
--     (usuario, fecha y hora, versión). No se edita: solo se agrega.
--
-- Se ejecuta UNA vez, completo, en el SQL Editor de Neon (después del 21).
--
-- Para publicar una versión NUEVA de los documentos (cambia el texto en
-- frontend/src/features/auth/utils/documentosLegales.ts y su versión), luego:
--     UPDATE tb_terminos SET vigente = FALSE WHERE vigente;
--     INSERT INTO tb_terminos (version, descripcion, vigente)
--     VALUES ('1.1', 'Qué cambió', TRUE);
-- En el siguiente inicio de sesión se le vuelve a pedir a todos.
-- =====================================================================
BEGIN;

-- 1. Versiones publicadas
CREATE TABLE IF NOT EXISTS tb_terminos (
    version           VARCHAR(10)  PRIMARY KEY,
    descripcion       VARCHAR(200) NOT NULL,
    fecha_publicacion TIMESTAMPTZ  NOT NULL DEFAULT now(),
    vigente           BOOLEAN      NOT NULL DEFAULT FALSE
);

-- Solo una versión vigente
CREATE UNIQUE INDEX IF NOT EXISTS ux_terminos_vigente ON tb_terminos (vigente) WHERE vigente;

INSERT INTO tb_terminos (version, descripcion, vigente)
VALUES ('1.0', 'Términos y condiciones de uso y política de tratamiento de datos personales', TRUE)
ON CONFLICT (version) DO NOTHING;

-- 2. Versión que aceptó cada usuario (NULL = todavía no los acepta)
ALTER TABLE tb_usuarios
    ADD COLUMN IF NOT EXISTS version_terminos VARCHAR(10) REFERENCES tb_terminos(version);

-- 3. Prueba de cada aceptación
CREATE TABLE IF NOT EXISTS tb_aceptaciones_terminos (
    id_aceptacion    BIGSERIAL    PRIMARY KEY,
    id_usuario       VARCHAR(10)  NOT NULL REFERENCES tb_usuarios(id_usuario) ON DELETE CASCADE,
    version          VARCHAR(10)  NOT NULL REFERENCES tb_terminos(version),
    fecha_aceptacion TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT ux_aceptacion_usuario_version UNIQUE (id_usuario, version)
);

CREATE INDEX IF NOT EXISTS ix_aceptaciones_usuario ON tb_aceptaciones_terminos (id_usuario);

-- La prueba no se modifica
CREATE OR REPLACE FUNCTION fn_aceptaciones_no_editar() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'La prueba de aceptación de los términos no se puede modificar.';
END $$;

DROP TRIGGER IF EXISTS trg_aceptaciones_no_editar ON tb_aceptaciones_terminos;
CREATE TRIGGER trg_aceptaciones_no_editar
BEFORE UPDATE ON tb_aceptaciones_terminos
FOR EACH ROW EXECUTE FUNCTION fn_aceptaciones_no_editar();

COMMIT;

-- ---------------------------------------------------------------------
-- Verificación
-- ---------------------------------------------------------------------
SELECT version, descripcion, vigente, fecha_publicacion FROM tb_terminos;

SELECT tipo_usuario,
       count(*) FILTER (WHERE version_terminos IS NULL)     AS sin_aceptar,
       count(*) FILTER (WHERE version_terminos IS NOT NULL) AS aceptados
  FROM tb_usuarios
 GROUP BY tipo_usuario;
