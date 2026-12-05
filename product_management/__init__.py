"""Product Management System - Flask application factory."""
import logging
from datetime import date, datetime
from decimal import Decimal

from flask import Flask, send_from_directory
from flask.json.provider import DefaultJSONProvider

from .config import Config
from .controllers import ProductController
from .exceptions import register_error_handlers
from .repositories import Database, ProductRepository
from .services import ProductServiceImpl

__all__ = ["create_app"]


def _json_default(o):
    if isinstance(o, Decimal):
        return float(o)                    # 2-decimal values round-trip exactly as JSON numbers
    if isinstance(o, (datetime, date)):
        return o.isoformat()
    raise TypeError(f"Object of type {type(o).__name__} is not JSON serializable")


class AppJSONProvider(DefaultJSONProvider):
    default = staticmethod(_json_default)
    sort_keys = False                      # keep productId, productName ... order


def create_app(config: Config = None) -> Flask:
    config = config or Config()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

    # Frontend is served from the same server -> relative API paths work.
    app = Flask(__name__, static_folder="static", static_url_path="")
    app.json = AppJSONProvider(app)
    app.url_map.strict_slashes = False
    app.config["SERVER_PORT"] = config.SERVER_PORT

    # Wire the four layers: Database -> Repository -> Service -> Controller
    db = Database(config)
    if config.INIT_SCHEMA:
        db.init_schema()
    repository = ProductRepository(db)
    service = ProductServiceImpl(repository)
    app.register_blueprint(ProductController(service).blueprint)
    app.extensions["pms_db"] = db

    register_error_handlers(app)

    @app.get("/")
    def index():
        return send_from_directory(app.static_folder, "index.html")

    return app
