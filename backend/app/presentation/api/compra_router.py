from fastapi import APIRouter, Depends, status

from app.application.compra_service import CompraService
from app.presentation.dependencies.compras_dependencies import get_compra_service
from app.presentation.schemas.compra_schema import (
    CompraActualizar,
    CompraCrear,
    CompraRespuesta,
    InsumoCompraRespuesta,
)

router = APIRouter(prefix="/api/compras", tags=["Compras"])

# Una compra registrada no se elimina ni se le cambian los insumos: se anula.


@router.get("", response_model=list[CompraRespuesta],
            summary="Listar compras con sus insumos (filtro opcional por proveedor)")
def listar(id_proveedor: str | None = None, service: CompraService = Depends(get_compra_service)):
    return service.listar(id_proveedor)


# Va ANTES de /{id_compra} para que "insumos" no se tome como un id de compra
@router.get("/insumos", response_model=list[InsumoCompraRespuesta],
            summary="Insumos para el formulario de compra (con su unidad de medida)")
def listar_insumos(service: CompraService = Depends(get_compra_service)):
    return service.listar_insumos()


@router.get("/{id_compra}", response_model=CompraRespuesta, summary="Detalle de una compra")
def obtener(id_compra: str, service: CompraService = Depends(get_compra_service)):
    return service.obtener(id_compra)


@router.post("", response_model=CompraRespuesta, status_code=status.HTTP_201_CREATED,
             summary="Registrar compra con sus insumos (suma al stock; precios sin IVA + tarifa por línea)")
def crear(datos: CompraCrear, service: CompraService = Depends(get_compra_service)):
    return service.crear(datos.model_dump())


@router.put("/{id_compra}", response_model=CompraRespuesta,
            summary="Editar cabecera de una compra registrada (fecha, proveedor, descripción)")
def actualizar(id_compra: str, datos: CompraActualizar,
               service: CompraService = Depends(get_compra_service)):
    return service.actualizar(id_compra, datos.model_dump(exclude_unset=True))


@router.patch("/{id_compra}/anular", response_model=CompraRespuesta,
              summary="Anular compra (descuenta del stock lo comprado; es definitivo)")
def anular(id_compra: str, service: CompraService = Depends(get_compra_service)):
    return service.anular(id_compra)
