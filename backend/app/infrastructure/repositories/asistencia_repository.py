from datetime import date, time

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.domain.entities.asistencia import Asistencia, Marcacion
from app.domain.interfaces.asistencia_repository import IAsistenciaRepository

# Fecha del día + hora escrita (hora de Colombia) -> timestamp; sin hora = ahora
_HORA = ("CASE WHEN CAST(:{h} AS time) IS NULL THEN now() "
         "ELSE (a.fecha + CAST(:{h} AS time)) AT TIME ZONE 'America/Bogota' END")


class AsistenciaRepository(IAsistenciaRepository):
    """Asistencia diaria. Las reglas (no cruzar horarios, no horas futuras, estado del día
    según las horas, novedades sin horas, horarios anulados) las valida la base de datos
    con triggers (scripts 15 y 24)."""

    def __init__(self, db: Session):
        self.db = db

    def hoy(self) -> date:
        return self.db.execute(text("SELECT fn_hoy()")).scalar()

    def abrir_dia(self, fecha: date) -> None:
        self.db.execute(text("SELECT fn_abrir_asistencia(:fecha)"), {"fecha": fecha})
        self.db.commit()

    def _marcaciones(self, condicion: str, params: dict) -> list[Marcacion]:
        sql = f"SELECT * FROM vw_asistencia_marcacion WHERE {condicion} ORDER BY hora_entrada"
        return [Marcacion(**f) for f in self.db.execute(text(sql), params).mappings()]

    def listar(self, fecha: date) -> list[Asistencia]:
        sql = "SELECT * FROM vw_asistencia WHERE fecha = :fecha ORDER BY empleado"
        lista = [Asistencia(**f) for f in self.db.execute(text(sql), {"fecha": fecha}).mappings()]
        por_dia: dict[str, list[Marcacion]] = {}
        for m in self._marcaciones("fecha = :fecha", {"fecha": fecha}):
            por_dia.setdefault(m.id_asistencia, []).append(m)
        for a in lista:
            a.marcaciones = por_dia.get(a.id_asistencia, [])
        return lista

    def obtener(self, id_asistencia: str) -> Asistencia | None:
        fila = self.db.execute(
            text("SELECT * FROM vw_asistencia WHERE id_asistencia = :id"), {"id": id_asistencia}
        ).mappings().first()
        if not fila:
            return None
        asistencia = Asistencia(**fila)
        asistencia.marcaciones = self._marcaciones("id_asistencia = :id", {"id": id_asistencia})
        return asistencia

    def marcar(self, id_asistencia: str, estado: str, observacion: str | None, id_responsable: str) -> None:
        self.db.execute(
            text("""UPDATE tb_asistencia
                       SET estado = :estado, observacion = :obs, registrado_por = :resp, id_novedad = NULL
                     WHERE id_asistencia = :id"""),
            {"estado": estado, "obs": observacion, "resp": id_responsable, "id": id_asistencia},
        )
        self.db.commit()

    # ------------------------------------------------------------------ Novedades
    def novedad_que_se_cruza(self, id_empleado: str, desde: date, hasta: date) -> dict | None:
        fila = self.db.execute(
            text("""SELECT id_novedad, estado, fecha_inicio, fecha_fin
                      FROM tb_asistencia_novedad
                     WHERE id_empleado = :emp AND NOT anulada
                       AND fecha_inicio <= :hasta AND fecha_fin >= :desde
                     ORDER BY fecha_inicio LIMIT 1"""),
            {"emp": id_empleado, "desde": desde, "hasta": hasta},
        ).mappings().first()
        return dict(fila) if fila else None

    def crear_novedad(self, id_empleado: str, estado: str, desde: date, hasta: date,
                      observacion: str | None, soporte_url: str | None, id_responsable: str) -> str:
        id_novedad = self.db.execute(
            text("""INSERT INTO tb_asistencia_novedad
                        (id_empleado, estado, fecha_inicio, fecha_fin, observacion, soporte_url, registrado_por)
                    VALUES (:emp, :estado, :desde, :hasta, :obs, :soporte, :resp)
                    RETURNING id_novedad"""),
            {"emp": id_empleado, "estado": estado, "desde": desde, "hasta": hasta,
             "obs": observacion, "soporte": soporte_url, "resp": id_responsable},
        ).scalar()
        # Los días del rango que ya existen (hoy o antes) quedan marcados de una vez,
        # salvo los que ya tienen horas vigentes. Los días que faltan se marcan al abrirse.
        self.db.execute(
            text("""UPDATE tb_asistencia a
                       SET estado = :estado, observacion = :obs, id_novedad = :id, registrado_por = :resp
                     WHERE a.id_empleado = :emp AND a.fecha BETWEEN :desde AND :hasta
                       AND NOT EXISTS (SELECT 1 FROM tb_asistencia_marcacion m
                                        WHERE m.id_asistencia = a.id_asistencia AND NOT m.anulada)"""),
            {"estado": estado, "obs": observacion, "id": id_novedad, "resp": id_responsable,
             "emp": id_empleado, "desde": desde, "hasta": hasta},
        )
        self.db.commit()
        return id_novedad

    def soporte_de_novedad(self, id_novedad: str) -> str | None:
        return self.db.execute(
            text("SELECT soporte_url FROM tb_asistencia_novedad WHERE id_novedad = :id"), {"id": id_novedad}
        ).scalar()

    def cortar_novedad(self, id_novedad: str, desde: date) -> None:
        self.db.execute(
            text("""UPDATE tb_asistencia SET estado = 'No presente', id_novedad = NULL
                     WHERE id_novedad = :id AND fecha >= :desde"""),
            {"id": id_novedad, "desde": desde},
        )
        # Si se corta desde el primer día, la novedad completa queda anulada
        self.db.execute(
            text("""UPDATE tb_asistencia_novedad
                       SET anulada = (:desde <= fecha_inicio),
                           fecha_fin = CASE WHEN :desde > fecha_inicio THEN CAST(:desde AS date) - 1 ELSE fecha_fin END
                     WHERE id_novedad = :id"""),
            {"id": id_novedad, "desde": desde},
        )
        self.db.commit()

    # ------------------------------------------------------------------ Horas
    def registrar_entrada(self, id_asistencia: str, hora: time | None, id_responsable: str) -> None:
        self.db.execute(
            text(f"""INSERT INTO tb_asistencia_marcacion (id_asistencia, hora_entrada, registrado_por)
                     SELECT a.id_asistencia, {_HORA.format(h='hora')}, :resp
                       FROM tb_asistencia a WHERE a.id_asistencia = :id"""),
            {"id": id_asistencia, "hora": hora, "resp": id_responsable},
        )
        self.db.commit()

    def tramo_abierto(self, id_asistencia: str) -> Marcacion | None:
        abiertos = self._marcaciones("id_asistencia = :id AND hora_salida IS NULL AND NOT anulada",
                                     {"id": id_asistencia})
        return abiertos[-1] if abiertos else None

    def registrar_salida(self, id_marcacion: str, hora: time | None, tipo_salida: str,
                         motivo: str | None, id_responsable: str) -> None:
        self.db.execute(
            text(f"""UPDATE tb_asistencia_marcacion m
                        SET hora_salida = {_HORA.format(h='hora')}, tipo_salida = :tipo, motivo = :motivo,
                            registrado_por = :resp, fecha_registro = now()
                       FROM tb_asistencia a
                      WHERE a.id_asistencia = m.id_asistencia AND m.id_marcacion = :id"""),
            {"id": id_marcacion, "hora": hora, "tipo": tipo_salida, "motivo": motivo, "resp": id_responsable},
        )
        self.db.commit()

    def entrada_todos(self, fecha: date, hora: time | None, id_responsable: str) -> int:
        resultado = self.db.execute(
            text(f"""INSERT INTO tb_asistencia_marcacion (id_asistencia, hora_entrada, registrado_por)
                     SELECT a.id_asistencia, {_HORA.format(h='hora')}, :resp
                       FROM tb_asistencia a
                      WHERE a.fecha = :fecha AND a.estado = 'No presente'"""),
            {"fecha": fecha, "hora": hora, "resp": id_responsable},
        )
        self.db.commit()
        return resultado.rowcount or 0

    def obtener_marcacion(self, id_marcacion: str) -> Marcacion | None:
        lista = self._marcaciones("id_marcacion = :id", {"id": id_marcacion})
        return lista[0] if lista else None

    def anular_marcacion(self, id_marcacion: str, motivo: str, id_responsable: str) -> None:
        self.db.execute(
            text("""UPDATE tb_asistencia_marcacion
                       SET anulada = TRUE, motivo_anulacion = :motivo, anulada_por = :resp, fecha_anulacion = now()
                     WHERE id_marcacion = :id"""),
            {"id": id_marcacion, "motivo": motivo, "resp": id_responsable},
        )
        self.db.commit()
