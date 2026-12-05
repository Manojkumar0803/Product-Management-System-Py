"""Application exceptions. Each maps to an HTTP status in handlers.py."""
from typing import Dict, Optional


class ResourceNotFoundError(Exception):
    """Product ID does not exist -> 404."""


class DuplicateProductError(Exception):
    """Same product name already exists in the same category -> 409."""


class InvalidRequestError(Exception):
    """Business/validation failure -> 400."""

    def __init__(self, message: str, field_errors: Optional[Dict[str, str]] = None):
        super().__init__(message)
        self.message = message
        self.field_errors = field_errors or {}


class ValidationError(InvalidRequestError):
    """Per-field validation failure (like Bean Validation) -> 400."""

    def __init__(self, field_errors: Dict[str, str]):
        super().__init__("Validation failed", field_errors)


class DatabaseError(Exception):
    """Any database failure -> 500 with a generic message."""
