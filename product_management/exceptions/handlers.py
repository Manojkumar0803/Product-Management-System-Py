"""Centralised JSON error handling (the @RestControllerAdvice equivalent)."""
import logging
from datetime import datetime
from http import HTTPStatus

from flask import Flask, jsonify
from werkzeug.exceptions import HTTPException

from .errors import (DatabaseError, DuplicateProductError, InvalidRequestError,
                     ResourceNotFoundError)

log = logging.getLogger(__name__)


def _build(status: int, message: str, field_errors=None):
    body = {
        "timestamp": datetime.now().isoformat(timespec="milliseconds"),
        "status": status,
        "error": HTTPStatus(status).phrase,
        "message": message,
    }
    if field_errors:
        body["fieldErrors"] = field_errors
    return jsonify(body), status


def register_error_handlers(app: Flask) -> None:
    @app.errorhandler(ResourceNotFoundError)
    def not_found(e):
        return _build(404, str(e))

    @app.errorhandler(DuplicateProductError)
    def duplicate(e):
        return _build(409, str(e))

    @app.errorhandler(InvalidRequestError)       # also catches ValidationError
    def invalid(e):
        return _build(400, e.message, e.field_errors)

    @app.errorhandler(DatabaseError)
    def database(e):
        log.error("Database error: %s", e, exc_info=True)
        return _build(500, "A database error occurred. Please try again later.")

    @app.errorhandler(HTTPException)
    def http_error(e):
        messages = {404: "Resource not found", 405: "HTTP method not supported for this endpoint",
                    415: "Content type not supported. Use application/json"}
        return _build(e.code or 500, messages.get(e.code, e.description or "Request failed"))

    @app.errorhandler(Exception)
    def unexpected(e):
        log.error("Unexpected error", exc_info=True)
        return _build(500, "An unexpected error occurred.")
