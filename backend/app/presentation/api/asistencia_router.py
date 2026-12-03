from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.application.asistencia_service import AsistenciaService
from app.presentation.dependencies.auth_dependencies import get_id_empleado_actual
from app.presentation.dependencies.produccion_dependencies import get_asistencia_service
from app.presentation.schemas.asistencia_schema import (
    AsistenciaMarcar, AsistenciaRespuesta, EntradaRegistrar, MarcacionAnular, SalidaRegistrar,
)

router = APIRouter(prefix="/api/asistencia", tags=["Producción - Asistencia"])


@router.get("", response_model=list[AsistenciaRespuesta],
            summary="Asistencia de un día (vacío = hoy) con las horas de entrada y salida")
def del_dia(fecha: date | None = None, service: AsistenciaService = Depends(get_asistencia_service)):
    return service.del_dia(fecha)


# OJO: estas rutas van ANTES de /{id_asistencia}
@router.post("/entrada-todos", response_model=list[AsistenciaRespuesta],
             summary="Entrada a la hora actual de todos los que están 'No presente' hoy")
def entrada_todos(id_empleado: str = Depends(get_id_empleado_actual),
                  service: AsistenciaService = Depends(get_asistencia_service)):
    return service.entrada_todos(id_empleado)


@router.post("/marcaciones/{id_marcacion}/anular", response_model=AsistenciaRespuesta,
             summary="Anular un horario mal registrado (no se borra: queda con el motivo)")
def anular_marcacion(id_marcacion: str, datos: MarcacionAnular,
                     id_empleado: str = Depends(get_id_empleado_actual),
                     service: AsistenciaService = Depends(get_asistencia_service)):
    return service.anular_marcacion(id_marcacion, datos.motivo, id_empleado)


@router.post("/{id_asistencia}/entrada", response_model=AsistenciaRespuesta,
             summary="Registrar entrada (llega o vuelve al taller)")
def entrada(id_asistencia: str, datos: EntradaRegistrar,
            id_empleado: str = Depends(get_id_empleado_actual),
            service: AsistenciaService = Depends(get_asistencia_service)):
    return service.entrada(id_asistencia, datos.hora, id_empleado)


@router.post("/{id_asistencia}/salida", response_model=AsistenciaRespuesta,
             summary="Registrar salida (fin de jornada o permiso con motivo)")
def salida(id_asistencia: str, datos: SalidaRegistrar,
           id_empleado: str = Depends(get_id_empleado_actual),
           service: AsistenciaService = Depends(get_asistencia_service)):
    return service.salida(id_asistencia, datos.hora, datos.tipo_salida, datos.motivo, id_empleado)


@router.post("/{id_asistencia}/novedad", response_model=AsistenciaRespuesta,
             summary="Registrar Permiso / Incapacidad / Vacaciones desde ese día hasta una fecha, con soporte opcional")
def registrar_novedad(id_asistencia: str,
                      estado: Literal["Permiso", "Incapacidad", "Vacaciones"] = Form(...),
                      hasta: date = Form(..., description="Último día de la novedad (igual al día = solo ese día)"),
                      observacion: str | None = Form(default=None, max_length=150),
                      archivo: UploadFile | None = File(default=None, description="Foto o PDF de soporte (opcional, máx. 5 MB)"),
                      id_empleado: str = Depends(get_id_empleado_actual),
                      service: AsistenciaService = Depends(get_asistencia_service)):
    contenido = archivo.file.read() if archivo and archivo.filename else None
    return service.registrar_novedad(id_asistencia, estado, hasta, observacion,
                                     archivo.filename if archivo else None, contenido, id_empleado)


@router.patch("/{id_asistencia}", response_model=AsistenciaRespuesta,
              summary="Quitar la novedad (No presente) o cambiar la observación del día")
def marcar(id_asistencia: str, datos: AsistenciaMarcar,
           id_empleado: str = Depends(get_id_empleado_actual),
           service: AsistenciaService = Depends(get_asistencia_service)):
    return service.marcar(id_asistencia, datos.estado, datos.observacion, id_empleado)
