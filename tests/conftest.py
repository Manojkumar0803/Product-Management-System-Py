import pytest

from product_management import create_app
from product_management.config import Config


@pytest.fixture()
def client(tmp_path):
    """Fresh app + empty SQLite database per test (no MySQL server needed)."""
    cfg = Config(DB_BACKEND="sqlite", SQLITE_PATH=str(tmp_path / "test.sqlite3"))
    app = create_app(cfg)
    app.testing = True
    return app.test_client()
