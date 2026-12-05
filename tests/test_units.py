"""Unit tests for pure logic: stock status rule and DTO validation."""
from decimal import Decimal

import pytest

from product_management.dtos import ProductDTO
from product_management.exceptions import ValidationError
from product_management.services import calculate_stock_status


@pytest.mark.parametrize("qty,expected", [(0, "OUT_OF_STOCK"), (1, "LOW_STOCK"), (10, "LOW_STOCK"),
                                          (11, "IN_STOCK"), (500, "IN_STOCK")])
def test_stock_status_rule(qty, expected):
    assert calculate_stock_status(qty) == expected


def test_dto_accepts_valid_data_and_string_numbers():
    dto = ProductDTO.from_request({"productName": " Pen ", "category": "Stationery",
                                   "price": "2.50", "quantity": "7"})
    assert dto.price == Decimal("2.50") and dto.quantity == 7


@pytest.mark.parametrize("price", [0, -1, "0.001", 123456789, True, "NaN", "Infinity"])
def test_dto_rejects_bad_prices(price):
    with pytest.raises(ValidationError) as e:
        ProductDTO.from_request({"productName": "A", "category": "B", "price": price, "quantity": 1})
    assert "price" in e.value.field_errors


def test_dto_rejects_non_object():
    with pytest.raises(ValidationError):
        ProductDTO.from_request("hello")
