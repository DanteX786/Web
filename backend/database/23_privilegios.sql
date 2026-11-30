-- 23: Privilegios por permiso (Ver, Crear, Editar, Eliminar)
-- Ya aplicado en Neon (rama principal) el 2026-11-30. Solo agrega objetos nuevos:
-- no modifica roles, permisos ni rol_x_permiso.

BEGIN;

CREATE SEQUENCE seq_privilegios;

CREATE TABLE privilegios (
  id_privilegio VARCHAR(20) PRIMARY KEY DEFAULT fn_generar_id('PRI', 'seq_privilegios'),
  descripcion   VARCHAR(50) NOT NULL UNIQUE
);

INSERT INTO privilegios (descripcion) VALUES
  ('Ver'), ('Crear'), ('Editar'), ('Eliminar');

-- Qué puede hacer cada rol dentro de cada permiso.
-- Depende de rol_x_permiso: si se le quita un permiso a un rol,
-- sus privilegios en ese permiso se borran solos.
CREATE TABLE rol_x_permiso_x_privilegio (
  id_rol        VARCHAR     NOT NULL,
  id_permiso    VARCHAR     NOT NULL,
  id_privilegio VARCHAR(20) NOT NULL REFERENCES privilegios(id_privilegio) ON DELETE CASCADE,
  PRIMARY KEY (id_rol, id_permiso, id_privilegio),
  FOREIGN KEY (id_rol, id_permiso)
    REFERENCES rol_x_permiso(id_rol, id_permiso) ON DELETE CASCADE
);

-- Las asignaciones que ya existían quedan con todos los privilegios
INSERT INTO rol_x_permiso_x_privilegio (id_rol, id_permiso, id_privilegio)
SELECT rp.id_rol, rp.id_permiso, pr.id_privilegio
FROM rol_x_permiso rp
CROSS JOIN privilegios pr;

COMMIT;
