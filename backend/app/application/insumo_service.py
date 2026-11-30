from app.domain.entities.insumo import Insumo, TipoInsumo
from app.domain.exceptions.errors import ConflictError, NotFoundError, ValidacionError
from app.domain.interfaces.insumo_repository import IInsumoRepository


class InsumoService:
    """Gestión de insumos.

    Reglas de negocio:
    - El nombre del insumo no se puede repetir.
    - El tipo de insumo debe existir, y a un insumo solo se le puede poner un tipo activo.
    - El stock se cuenta en una unidad de medida (Unidad o Metro).
    - El stock máximo no puede ser menor que el mínimo (lo exige la base de datos).
    - El stock solo se fija al crear; después lo modifican las compras y la producción.
    - Los insumos se pueden inactivar; no se elimina un insumo que ya aparece en compras o en producción.
    """

    def __init__(self, repo: IInsumoRepository):
        self.repo = repo

    def _validar(self, datos: dict, actual: Insumo | None = None) -> None:
        excluir_id = actual.id if actual else None
        if "nombre" in datos and self.repo.existe_nombre(datos["nombre"], excluir_id):
            raise ConflictError(f"Ya existe un insumo llamado {datos['nombre']}.")
        if "tipo_id" in datos and (actual is None or datos["tipo_id"] != actual.tipo_id):
            if not self.repo.existe_tipo(datos["tipo_id"]):
                raise NotFoundError(f"No existe el tipo de insumo {datos['tipo_id']}.")
            if not self.repo.tipo_activo(datos["tipo_id"]):
                raise ConflictError("El tipo de insumo está inactivo: elige uno activo.")
        minimo = datos.get("stock_minimo", actual.stock_minimo if actual else 0)
        maximo = datos.get("stock_maximo", actual.stock_maximo if actual else minimo)
        if maximo < minimo:
            raise ValidacionError("El stock máximo no puede ser menor que el stock mínimo.")

    def listar(self, id_tipo: str | None = None) -> list[Insumo]:
        return self.repo.listar(id_tipo)

    def listar_tipos(self) -> list[TipoInsumo]:
        return self.repo.listar_tipos()

    def obtener(self, id_insumo: str) -> Insumo:
        insumo = self.repo.obtener(id_insumo)
        if not insumo:
            raise NotFoundError(f"No existe el insumo {id_insumo}.")
        return insumo

    def crear(self, datos: dict) -> Insumo:
        # La base de datos exige stock_minimo y stock_maximo: si no llega el máximo se calcula
        if datos.get("stock_maximo") is None:
            datos["stock_maximo"] = max(datos.get("stock", 0), datos.get("stock_minimo", 0))
        self._validar(datos)
        return self.repo.crear(datos)

    def actualizar(self, id_insumo: str, datos: dict) -> Insumo:
        actual = self.obtener(id_insumo)  # lanza 404 si no existe
        datos = {k: v for k, v in datos.items() if k != "stock"}  # el stock no se edita a mano
        self._validar(datos, actual)
        return self.repo.actualizar(id_insumo, datos)

    def cambiar_estado(self, id_insumo: str, estado: str) -> Insumo:
        self.obtener(id_insumo)  # lanza 404 si no existe
        return self.repo.actualizar(id_insumo, {"estado": estado})

    def eliminar(self, id_insumo: str) -> None:
        self.obtener(id_insumo)  # lanza 404 si no existe
        if self.repo.esta_en_uso(id_insumo):
            raise ConflictError(
                "No se puede eliminar el insumo porque ya aparece en compras o en producción. "
                "Puede marcarlo como Inactivo."
            )
        self.repo.eliminar(id_insumo)
