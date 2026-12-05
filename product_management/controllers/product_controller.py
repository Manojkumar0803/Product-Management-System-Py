"""Layer 1: presentation. REST controller under /api/v1/products."""
from decimal import Decimal, InvalidOperation

from flask import Blueprint, Response, jsonify, request

from ..dtos import ProductDTO
from ..exceptions import InvalidRequestError, ValidationError
from ..services import ProductService


class ProductController:
    def __init__(self, service: ProductService):
        self.service = service
        self.blueprint = Blueprint("products", __name__, url_prefix="/api/v1/products")
        self._register_routes()

    # ----------------------------------------------------------------- helpers
    @staticmethod
    def _body() -> ProductDTO:
        data = request.get_json(silent=True)
        if data is None:
            raise InvalidRequestError("Malformed or invalid JSON request body")
        return ProductDTO.from_request(data)

    @staticmethod
    def _param(name: str) -> str:
        value = request.args.get(name)
        if value is None:
            raise InvalidRequestError(f"Required query parameter '{name}' is missing")
        return value

    @classmethod
    def _decimal_param(cls, name: str) -> Decimal:
        raw = cls._param(name).strip()
        try:
            value = Decimal(raw)
            if not value.is_finite():
                raise InvalidOperation
            return value
        except InvalidOperation:
            raise InvalidRequestError(f"Invalid value for parameter '{name}'")

    # ------------------------------------------------------------------ routes
    def _register_routes(self) -> None:
        bp, svc = self.blueprint, self.service

        @bp.post("")
        def add_product():                                   # ProductAdd - 201
            return jsonify(svc.add_product(self._body())), 201

        @bp.get("")
        def get_all():                                       # ProductDisplay - 200
            return jsonify(svc.get_all_products())

        @bp.get("/<int:product_id>")
        def get_by_id(product_id: int):                      # ProductGetId - 200
            return jsonify(svc.get_product_by_id(product_id))

        @bp.put("/<int:product_id>")
        def update(product_id: int):                         # ProductUpdate - 200
            return jsonify(svc.update_product(product_id, self._body()))

        @bp.delete("/<int:product_id>")
        def delete(product_id: int):                         # ProductDelete - 204
            svc.delete_product(product_id)
            return Response(status=204)

        @bp.get("/reports/category")
        def report_category():
            return jsonify(svc.get_report_by_category(self._param("category")))

        @bp.get("/reports/price")
        def report_price():
            return jsonify(svc.get_report_by_price_range(
                self._decimal_param("minPrice"), self._decimal_param("maxPrice")))

        @bp.get("/reports/stock")
        def report_stock():
            return jsonify(svc.get_report_by_stock_status(self._param("status")))

        @bp.get("/search")
        def search():
            return jsonify(svc.search_by_name(self._param("name")))

        @bp.get("/categories")
        def categories():
            return jsonify(svc.get_categories())

        @bp.get("/stats")
        def stats():
            return jsonify(svc.get_dashboard_stats().to_dict())
