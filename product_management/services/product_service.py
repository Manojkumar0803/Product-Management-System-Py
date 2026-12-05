"""Layer 2: business logic (interface + implementation)."""
from abc import ABC, abstractmethod
from decimal import ROUND_HALF_UP, Decimal
from typing import List

from ..dtos import DashboardStatsDTO, ProductDTO, product_to_dict
from ..exceptions import (DuplicateProductError, InvalidRequestError,
                          ResourceNotFoundError)
from ..models import Product
from ..repositories import DuplicateKeyError, ProductRepository

IN_STOCK = "IN_STOCK"
LOW_STOCK = "LOW_STOCK"
OUT_OF_STOCK = "OUT_OF_STOCK"
VALID_STATUSES = {IN_STOCK, LOW_STOCK, OUT_OF_STOCK}


class ProductService(ABC):
    @abstractmethod
    def add_product(self, dto: ProductDTO) -> dict: ...
    @abstractmethod
    def get_all_products(self) -> List[dict]: ...
    @abstractmethod
    def get_product_by_id(self, product_id: int) -> dict: ...
    @abstractmethod
    def update_product(self, product_id: int, dto: ProductDTO) -> dict: ...
    @abstractmethod
    def delete_product(self, product_id: int) -> None: ...
    @abstractmethod
    def get_report_by_category(self, category: str) -> List[dict]: ...
    @abstractmethod
    def get_report_by_price_range(self, min_price: Decimal, max_price: Decimal) -> List[dict]: ...
    @abstractmethod
    def get_report_by_stock_status(self, status: str) -> List[dict]: ...
    @abstractmethod
    def search_by_name(self, name: str) -> List[dict]: ...
    @abstractmethod
    def get_categories(self) -> List[str]: ...
    @abstractmethod
    def get_dashboard_stats(self) -> DashboardStatsDTO: ...


def calculate_stock_status(quantity: int) -> str:
    """> 10 IN_STOCK, 1-10 LOW_STOCK, 0 OUT_OF_STOCK. Never taken from the client."""
    if quantity <= 0:
        return OUT_OF_STOCK
    if quantity <= 10:
        return LOW_STOCK
    return IN_STOCK


class ProductServiceImpl(ProductService):
    def __init__(self, repository: ProductRepository):
        self.repository = repository

    # ------------------------------------------------------------------- CRUD
    def add_product(self, dto: ProductDTO) -> dict:
        dto.validate()                                  # rules enforced again in the service layer
        name = dto.product_name.strip()
        category = self._canonical_category(dto.category.strip())
        if self.repository.exists_by_name_and_category(name, category):
            raise self._duplicate(name, category)
        product = self._apply(Product(None, None, None, None, None), dto, name, category)
        return product_to_dict(self._save(product, name, category))

    def get_all_products(self) -> List[dict]:
        return [product_to_dict(p) for p in self.repository.find_all()]

    def get_product_by_id(self, product_id: int) -> dict:
        return product_to_dict(self._find_or_raise(product_id))

    def update_product(self, product_id: int, dto: ProductDTO) -> dict:
        product = self._find_or_raise(product_id)
        dto.validate()
        name = dto.product_name.strip()
        category = self._canonical_category(dto.category.strip())
        if self.repository.exists_by_name_and_category(name, category, exclude_id=product_id):
            raise self._duplicate(name, category)
        self._apply(product, dto, name, category)
        return product_to_dict(self._save(product, name, category))

    def delete_product(self, product_id: int) -> None:
        self._find_or_raise(product_id)
        self.repository.delete(product_id)

    # ---------------------------------------------------------------- reports
    def get_report_by_category(self, category: str) -> List[dict]:
        if category is None or not category.strip():
            raise InvalidRequestError("Category must not be empty")
        return self._dicts(self.repository.find_by_category_ignore_case(category.strip()))

    def get_report_by_price_range(self, min_price: Decimal, max_price: Decimal) -> List[dict]:
        if min_price is None or max_price is None:
            raise InvalidRequestError("Both minPrice and maxPrice are required")
        if min_price < 0 or max_price < 0:
            raise InvalidRequestError("Price values cannot be negative")
        if min_price > max_price:
            raise InvalidRequestError("Invalid price range: minPrice cannot be greater than maxPrice")
        return self._dicts(self.repository.find_by_price_between(min_price, max_price))

    def get_report_by_stock_status(self, status: str) -> List[dict]:
        if status is None or not status.strip():
            raise InvalidRequestError("Stock status must not be empty")
        normalised = status.strip().upper()
        if normalised not in VALID_STATUSES:
            raise InvalidRequestError(
                f"Invalid stock status '{status}'. Supported values: IN_STOCK, LOW_STOCK, OUT_OF_STOCK")
        return self._dicts(self.repository.find_by_stock_status_ignore_case(normalised))

    def search_by_name(self, name: str) -> List[dict]:
        if name is None or not name.strip():
            raise InvalidRequestError("Search name must not be empty")
        return self._dicts(self.repository.find_by_product_name_containing_ignore_case(name.strip()))

    # ---------------------------------------------------------- dashboard etc.
    def get_categories(self) -> List[str]:
        return self.repository.find_distinct_categories()

    def get_dashboard_stats(self) -> DashboardStatsDTO:
        r = self.repository
        return DashboardStatsDTO(
            total_products=r.count(),
            total_categories=r.count_distinct_categories(),
            low_stock_products=r.count_by_stock_status(LOW_STOCK),
            out_of_stock_products=r.count_by_stock_status(OUT_OF_STOCK),
            in_stock_products=r.count_by_stock_status(IN_STOCK),
            total_inventory_value=r.sum_inventory_value())

    # ---------------------------------------------------------------- helpers
    def _find_or_raise(self, product_id: int) -> Product:
        product = self.repository.find_by_id(product_id)
        if product is None:
            raise ResourceNotFoundError(f"Product not found with id {product_id}")
        return product

    def _canonical_category(self, category: str) -> str:
        """Re-use the stored spelling of a category if it already exists (case-insensitive)."""
        for existing in self.repository.find_distinct_categories():
            if existing.lower() == category.lower():
                return existing
        return category

    @staticmethod
    def _apply(product: Product, dto: ProductDTO, name: str, category: str) -> Product:
        product.product_name = name
        product.category = category
        description = dto.description.strip() if dto.description else None
        product.description = description or None
        product.price = dto.price.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        product.quantity = dto.quantity
        product.stock_status = calculate_stock_status(dto.quantity)
        return product

    def _save(self, product: Product, name: str, category: str) -> Product:
        try:
            return self.repository.save(product)
        except DuplicateKeyError:                       # race condition backed by the unique key
            raise self._duplicate(name, category)

    @staticmethod
    def _duplicate(name: str, category: str) -> DuplicateProductError:
        return DuplicateProductError(f"Product '{name}' already exists in category '{category}'")

    @staticmethod
    def _dicts(products: List[Product]) -> List[dict]:
        return [product_to_dict(p) for p in products]
