-- =====================================================================
-- 24 - Asistencia: novedades por varios días (con soporte) y horarios anulados
--   * tb_asistencia_novedad: Permiso / Incapacidad / Vacaciones de un empleado
--     desde una fecha hasta otra (ej. incapacidad de 3 días), con foto o PDF
--     de soporte opcional. Se registra una sola vez: cada día del rango queda
--     marcado solo, también los días que todavía no se han abierto.
--   * tb_asistencia.id_novedad: a qué novedad pertenece ese día.
--   * Los horarios (entrada -> salida) ya NO se editan ni se borran: se ANULAN
--     con un motivo obligatorio. El tramo anulado se sigue viendo (tachado),
--     pero no cuenta horas ni deja al empleado "en el taller".
-- Se ejecuta UNA vez, completo, en el SQL Editor de Neon (después del 23).
-- =====================================================================
BEGIN;

-- ---------------------------------------------------------------------
-- Novedades por rango de fechas
-- ---------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS seq_asistencia_novedad;

CREATE TABLE IF NOT EXISTS tb_asistencia_novedad (
    id_novedad     VARCHAR(10) PRIMARY KEY DEFAULT fn_generar_id('NOV', 'seq_asistencia_novedad'),
    id_empleado    VARCHAR(10) NOT NULL REFERENCES empleados(id_empleados),
    estado         VARCHAR(20) NOT NULL CHECK (estado IN ('Permiso', 'Incapacidad', 'Vacaciones')),
    fecha_inicio   DATE        NOT NULL,
    fecha_fin      DATE        NOT NULL,
    observacion    VARCHAR(150),
    soporte_url    VARCHAR(255),
    anulada        BOOLEAN     NOT NULL DEFAULT FALSE,
    registrado_por VARCHAR(10) REFERENCES empleados(id_empleados),
    fecha_registro TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_novedad_rango CHECK (fecha_fin >= fecha_inicio AND fecha_fin - fecha_inicio < 180)
);

CREATE INDEX IF NOT EXISTS ix_novedad_empleado ON tb_asistencia_novedad (id_empleado, fecha_inicio, fecha_fin);

ALTER TABLE tb_asistencia
    ADD COLUMN IF NOT EXISTS id_novedad VARCHAR(10) REFERENCES tb_asistencia_novedad(id_novedad);

-- Al abrir un día, quien tenga una novedad vigente ese día queda marcado solo
CREATE OR REPLACE FUNCTION fn_abrir_asistencia(p_fecha date)
 RETURNS void
 LANGUAGE sql
AS $function$
    INSERT INTO tb_asistencia (id_empleado, fecha, estado, observacion, id_novedad, registrado_por)
    SELECT e.id_empleados, p_fecha, COALESCE(n.estado, 'No presente'), n.observacion, n.id_novedad, n.registrado_por
      FROM empleados e
      LEFT JOIN LATERAL (
           SELECT n.id_novedad, n.estado, n.observacion, n.registrado_por
             FROM tb_asistencia_novedad n
            WHERE n.id_empleado = e.id_empleados AND NOT n.anulada
              AND p_fecha BETWEEN n.fecha_inicio AND n.fecha_fin
            ORDER BY n.fecha_registro DESC
            LIMIT 1) n ON TRUE
     WHERE e.estado = 'Activo'
    ON CONFLICT (id_empleado, fecha) DO NOTHING;
$function$;

-- ---------------------------------------------------------------------
-- Horarios anulados (en vez de editarlos o borrarlos)
-- ---------------------------------------------------------------------
ALTER TABLE tb_asistencia_marcacion
    ADD COLUMN IF NOT EXISTS anulada          BOOLEAN     NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS motivo_anulacion VARCHAR(150),
    ADD COLUMN IF NOT EXISTS anulada_por      VARCHAR(10) REFERENCES empleados(id_empleados),
    ADD COLUMN IF NOT EXISTS fecha_anulacion  TIMESTAMPTZ;

ALTER TABLE tb_asistencia_marcacion DROP CONSTRAINT IF EXISTS ck_marcacion_anulada;
ALTER TABLE tb_asistencia_marcacion ADD CONSTRAINT ck_marcacion_anulada
    CHECK (NOT anulada OR (motivo_anulacion IS NOT NULL AND fecha_anulacion IS NOT NULL));

CREATE OR REPLACE FUNCTION fn_marcacion_validar()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_asis    RECORD;
    v_choque  RECORD;
BEGIN
    -- Un horario anulado ya no se cambia (queda como constancia)
    IF TG_OP = 'UPDATE' AND OLD.anulada THEN
        RAISE EXCEPTION 'El horario % ya está anulado: no se puede modificar.', OLD.id_marcacion;
    END IF;
    -- Anular: solo se pide el motivo; no se revisan horas ni cruces
    IF NEW.anulada THEN
        NEW.motivo_anulacion := NULLIF(btrim(NEW.motivo_anulacion), '');
        IF NEW.motivo_anulacion IS NULL THEN
            RAISE EXCEPTION 'Escriba el motivo de la anulación.';
        END IF;
        NEW.fecha_anulacion := COALESCE(NEW.fecha_anulacion, now());
        RETURN NEW;
    END IF;

    SELECT a.fecha, a.estado, e.nombre INTO v_asis
      FROM tb_asistencia a JOIN empleados e ON e.id_empleados = a.id_empleado
     WHERE a.id_asistencia = NEW.id_asistencia;

    IF v_asis.estado IN ('Permiso', 'Incapacidad', 'Vacaciones') THEN
        RAISE EXCEPTION '% tiene el día marcado como %: quite esa novedad antes de registrar horas.',
            v_asis.nombre, v_asis.estado;
    END IF;

    IF (NEW.hora_entrada AT TIME ZONE 'America/Bogota')::date <> v_asis.fecha THEN
        RAISE EXCEPTION 'La hora de entrada debe ser del %.', to_char(v_asis.fecha, 'DD/MM/YYYY');
    END IF;
    IF NEW.hora_salida IS NOT NULL AND (NEW.hora_salida AT TIME ZONE 'America/Bogota')::date <> v_asis.fecha THEN
        RAISE EXCEPTION 'La hora de salida debe ser del mismo día (%).', to_char(v_asis.fecha, 'DD/MM/YYYY');
    END IF;
    IF NEW.hora_entrada > now() + interval '1 minute'
       OR (NEW.hora_salida IS NOT NULL AND NEW.hora_salida > now() + interval '1 minute') THEN
        RAISE EXCEPTION 'No se pueden registrar horas que todavía no han pasado.';
    END IF;
    IF NEW.hora_salida IS NOT NULL AND NEW.hora_salida <= NEW.hora_entrada THEN
        RAISE EXCEPTION 'La hora de salida debe ser después de la hora de entrada.';
    END IF;

    NEW.motivo := NULLIF(btrim(NEW.motivo), '');
    IF NEW.tipo_salida = 'Permiso' AND NEW.motivo IS NULL THEN
        RAISE EXCEPTION 'Escriba el motivo del permiso (ej. cita médica).';
    END IF;

    -- Los tramos vigentes del día no se pueden cruzar (los anulados no cuentan)
    SELECT m.id_marcacion,
           to_char(m.hora_entrada AT TIME ZONE 'America/Bogota', 'HH24:MI') AS entrada,
           COALESCE(to_char(m.hora_salida AT TIME ZONE 'America/Bogota', 'HH24:MI'), 'sin salida') AS salida
      INTO v_choque
      FROM tb_asistencia_marcacion m
     WHERE m.id_asistencia = NEW.id_asistencia
       AND m.id_marcacion <> NEW.id_marcacion
       AND NOT m.anulada
       AND tstzrange(m.hora_entrada, COALESCE(m.hora_salida, 'infinity'::timestamptz))
           && tstzrange(NEW.hora_entrada, COALESCE(NEW.hora_salida, 'infinity'::timestamptz))
     LIMIT 1;
    IF FOUND THEN
        IF v_choque.salida = 'sin salida' THEN
            RAISE EXCEPTION '% todavía está en el taller desde las % (sin salida): registre primero la salida.',
                v_asis.nombre, v_choque.entrada;
        END IF;
        RAISE EXCEPTION 'Ese horario se cruza con otro tramo del mismo día (% a %).', v_choque.entrada, v_choque.salida;
    END IF;

    RETURN NEW;
END $function$;

-- Estado del día: con horas vigentes = Presente; sin horas vigentes = No presente
CREATE OR REPLACE FUNCTION fn_marcacion_sincronizar()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_id VARCHAR := COALESCE(NEW.id_asistencia, OLD.id_asistencia);
BEGIN
    IF EXISTS (SELECT 1 FROM tb_asistencia_marcacion WHERE id_asistencia = v_id AND NOT anulada) THEN
        UPDATE tb_asistencia SET estado = 'Presente'
         WHERE id_asistencia = v_id AND estado <> 'Presente';
    ELSE
        UPDATE tb_asistencia SET estado = 'No presente'
         WHERE id_asistencia = v_id AND estado = 'Presente';
    END IF;
    RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION fn_asistencia_validar()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF NEW.fecha > fn_hoy() THEN
        RAISE EXCEPTION 'No se puede registrar asistencia de un día futuro.';
    END IF;
    NEW.observacion := NULLIF(btrim(NEW.observacion), '');
    IF TG_OP = 'UPDATE' THEN
        NEW.fecha_registro := now();
        IF NEW.estado IS DISTINCT FROM OLD.estado THEN
            IF NEW.estado = 'Presente' AND NOT EXISTS (
                SELECT 1 FROM tb_asistencia_marcacion WHERE id_asistencia = NEW.id_asistencia AND NOT anulada) THEN
                RAISE EXCEPTION 'Para marcar Presente registre la hora de entrada.';
            END IF;
            IF NEW.estado <> 'Presente' AND EXISTS (
                SELECT 1 FROM tb_asistencia_marcacion WHERE id_asistencia = NEW.id_asistencia AND NOT anulada) THEN
                RAISE EXCEPTION 'Ese día ya tiene horas registradas: anúlelas antes de marcarlo como %.', NEW.estado;
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END $function$;

-- ---------------------------------------------------------------------
-- Vistas (mismas columnas de antes + las nuevas al final)
-- ---------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_asistencia_marcacion AS
SELECT m.id_marcacion,
       m.id_asistencia,
       a.id_empleado,
       e.nombre AS empleado,
       a.fecha,
       m.hora_entrada,
       m.hora_salida,
       m.tipo_salida,
       m.motivo,
       CASE
           WHEN m.anulada THEN 0
           WHEN m.hora_salida IS NOT NULL THEN floor(extract(epoch FROM m.hora_salida - m.hora_entrada) / 60)
           WHEN a.fecha = fn_hoy() THEN floor(extract(epoch FROM now() - m.hora_entrada) / 60)
           ELSE 0
       END::int AS minutos,
       (NOT m.anulada AND m.hora_salida IS NULL AND a.fecha < fn_hoy()) AS sin_salida,
       m.registrado_por,
       rp.nombre AS registrado_por_nombre,
       m.fecha_registro,
       m.anulada,
       m.motivo_anulacion,
       m.anulada_por,
       ap.nombre AS anulada_por_nombre,
       m.fecha_anulacion
  FROM tb_asistencia_marcacion m
  JOIN tb_asistencia a ON a.id_asistencia = m.id_asistencia
  JOIN empleados e ON e.id_empleados = a.id_empleado
  LEFT JOIN empleados rp ON rp.id_empleados = m.registrado_por
  LEFT JOIN empleados ap ON ap.id_empleados = m.anulada_por;

CREATE OR REPLACE VIEW vw_asistencia AS
SELECT a.id_asistencia,
       a.fecha,
       a.id_empleado,
       e.nombre AS empleado,
       e.identificacion,
       r.descripcion_rol AS rol,
       a.estado,
       a.observacion,
       a.fecha_registro,
       a.registrado_por,
       rp.nombre AS registrado_por_nombre,
       EXISTS (SELECT 1 FROM tb_asistencia_marcacion m
                WHERE m.id_asistencia = a.id_asistencia AND m.hora_salida IS NULL
                  AND NOT m.anulada AND a.fecha = fn_hoy()) AS en_taller,
       COALESCE((SELECT sum(v.minutos) FROM vw_asistencia_marcacion v
                  WHERE v.id_asistencia = a.id_asistencia), 0)::int AS minutos_trabajados,
       a.id_novedad,
       n.fecha_inicio AS novedad_desde,
       n.fecha_fin AS novedad_hasta,
       n.soporte_url
  FROM tb_asistencia a
  JOIN empleados e ON e.id_empleados = a.id_empleado
  LEFT JOIN roles r ON r.id_rol = e.id_rol
  LEFT JOIN empleados rp ON rp.id_empleados = a.registrado_por
  LEFT JOIN tb_asistencia_novedad n ON n.id_novedad = a.id_novedad;

COMMIT;

-- Verificación
SELECT empleado, estado, en_taller, minutos_trabajados, id_novedad FROM vw_asistencia WHERE fecha = fn_hoy() ORDER BY empleado;
