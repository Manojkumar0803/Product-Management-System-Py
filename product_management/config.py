"""Application configuration (environment variables with sensible defaults)."""
import os
from dataclasses import dataclass, field


def _env(name: str, default: str) -> str:
    return os.environ.get(name, default)


@dataclass
class Config:
    # "mysql" (default, as required by the project) or "sqlite" (tests / quick demo)
    DB_BACKEND: str = field(default_factory=lambda: _env("DB_BACKEND", "mysql"))
    DB_HOST: str = field(default_factory=lambda: _env("DB_HOST", "localhost"))
    DB_PORT: int = field(default_factory=lambda: int(_env("DB_PORT", "3306")))
    DB_NAME: str = field(default_factory=lambda: _env("DB_NAME", "product_management_db"))
    DB_USERNAME: str = field(default_factory=lambda: _env("DB_USERNAME", "root"))
    DB_PASSWORD: str = field(default_factory=lambda: _env("DB_PASSWORD", "root"))
    SQLITE_PATH: str = field(default_factory=lambda: _env("SQLITE_PATH", "product_management.sqlite3"))
    SERVER_PORT: int = field(default_factory=lambda: int(_env("SERVER_PORT", "8080")))
    INIT_SCHEMA: bool = True   # create database/table if missing (like ddl-auto=update)
