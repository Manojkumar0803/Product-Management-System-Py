
"""Application configuration (environment variables with sensible defaults)."""

import os
from dataclasses import dataclass, field


def _env(name: str, default: str) -> str:
    return os.environ.get(name, default)


@dataclass
class Config:

    # Database backend: mysql or sqlite
    DB_BACKEND: str = field(
        default_factory=lambda: _env("DB_BACKEND", "mysql")
    )

    # TiDB Cloud / MySQL connection settings
    DB_HOST: str = field(
        default_factory=lambda: _env("DB_HOST", "localhost")
    )

    DB_PORT: int = field(
        default_factory=lambda: int(_env("DB_PORT", "4000"))
    )

    DB_NAME: str = field(
        default_factory=lambda: _env("DB_NAME", "product_management_db")
    )

    DB_USERNAME: str = field(
        default_factory=lambda: _env("DB_USERNAME", "root")
    )

    DB_PASSWORD: str = field(
        default_factory=lambda: _env("DB_PASSWORD", "root")
    )

    # TiDB Cloud CA certificate path
    DB_CA: str = field(
        default_factory=lambda: _env("DB_CA", "certs/ca.pem")
    )

    # SQLite settings
    SQLITE_PATH: str = field(
        default_factory=lambda: _env(
            "SQLITE_PATH", "product_management.sqlite3"
        )
    )

    # Flask server settings
    SERVER_PORT: int = field(
        default_factory=lambda: int(_env("SERVER_PORT", "8080"))
    )

    # Automatically initialize database schema
    INIT_SCHEMA: bool = True
