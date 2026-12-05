"""Data-transfer objects between the frontend and the backend."""
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from typing import Any, Dict, Optional

from ..exceptions import ValidationError
from ..models import Product

MAX_NAME = 100
MAX_CATEGORY = 100
MAX_DESCRIPTION = 500


@dataclass
class ProductDTO:
    """Incoming product data. `productId`, `stockStatus` and `createdAt` sent by a
    client are never read - the server always generates them."""
    product_name: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    price: Optional[Decimal] = None
    quantity: Optional[int] = None

    # ---------------------------------------------------------------- parsing
    @classmethod
    def from_request(cls, data: Any) -> "ProductDTO":
        """Convert a JSON body into a DTO and validate it (Bean Validation analogue)."""
        if not isinstance(data, dict):
            raise ValidationError({"body": "A JSON object is required"})
        errors: Dict[str, str] = {}

        def text(key: str) -> Optional[str]:
            value = data.get(key)
            if value is None:
                return None
            if not isinstance(value, str):
                errors[key] = f"{key} must be text"
                return None
            return value

        dto = cls(
            product_name=text("productName"),
            category=text("category"),
            description=text("description"),
        )
        dto.price = cls._parse_price(data.get("price"), errors)
        dto.quantity = cls._parse_quantity(data.get("quantity"), errors)
        errors.update({k: v for k, v in dto.field_errors().items() if k not in errors})
        if errors:
            raise ValidationError(errors)
        return dto

    @staticmethod
    def _parse_price(raw: Any, errors: Dict[str, str]) -> Optional[Decimal]:
        if raw is None or (isinstance(raw, str) and not raw.strip()):
            return None                       # reported as "required" by field_errors()
        if isinstance(raw, bool) or not isinstance(raw, (int, float, str, Decimal)):
            errors["price"] = "Price must be a number"
            return None
        try:
            value = Decimal(str(raw).strip())
        except InvalidOperation:
            errors["price"] = "Price must be a number"
            return None
        if not value.is_finite():
            errors["price"] = "Price must be a number"
            return None
        return value

    @staticmethod
    def _parse_quantity(raw: Any, errors: Dict[str, str]) -> Optional[int]:
        if raw is None or (isinstance(raw, str) and not raw.strip()):
            return None
        if isinstance(raw, bool):
            errors["quantity"] = "Quantity must be a whole number"
            return None
        if isinstance(raw, int):
            return raw
        try:
            as_decimal = Decimal(str(raw).strip())
            if as_decimal != as_decimal.to_integral_value():
                raise InvalidOperation
            return int(as_decimal)
        except (InvalidOperation, ValueError):
            errors["quantity"] = "Quantity must be a whole number"
            return None

    # ------------------------------------------------------------- validation
    def field_errors(self) -> Dict[str, str]:
        """All rule violations, keyed by field name (empty dict = valid)."""
        errors: Dict[str, str] = {}
        if self.product_name is None or not self.product_name.strip():
            errors["productName"] = "Product name is required"
        elif len(self.product_name.strip()) > MAX_NAME:
            errors["productName"] = f"Product name must not exceed {MAX_NAME} characters"

        if self.category is None or not self.category.strip():
            errors["category"] = "Category is required"
        elif len(self.category.strip()) > MAX_CATEGORY:
            errors["category"] = f"Category must not exceed {MAX_CATEGORY} characters"

        if self.description is not None and len(self.description) > MAX_DESCRIPTION:
            errors["description"] = f"Description must not exceed {MAX_DESCRIPTION} characters"

        if self.price is None:
            errors["price"] = "Price is required"
        elif self.price <= 0:
            errors["price"] = "Price must be greater than zero"
        elif (self.price.as_tuple().exponent < -2 and self.price != self.price.quantize(Decimal("0.01"))) \
                or self.price >= Decimal("100000000"):
            errors["price"] = "Price must have at most 8 digits and 2 decimal places"

        if self.quantity is None:
            errors["quantity"] = "Quantity is required"
        elif self.quantity < 0:
            errors["quantity"] = "Quantity cannot be negative"
        elif self.quantity > 2147483647:
            errors["quantity"] = "Quantity is too large"
        return errors

    def validate(self) -> None:
        """Raise ValidationError when any rule is broken (also used by the service layer)."""
        errors = self.field_errors()
        if errors:
            raise ValidationError(errors)


def product_to_dict(p: Product) -> Dict[str, Any]:
    """Outgoing JSON shape (camelCase keys expected by the frontend)."""
    return {
        "productId": p.product_id,
        "productName": p.product_name,
        "category": p.category,
        "description": p.description,
        "price": p.price,                       # Decimal -> JSON number (see app.py)
        "quantity": p.quantity,
        "stockStatus": p.stock_status,
        "createdAt": p.created_at.isoformat(timespec="seconds") if p.created_at else None,
    }
