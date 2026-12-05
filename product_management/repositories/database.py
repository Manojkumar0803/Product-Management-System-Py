
"""Database access layer: PyMySQL with TLS and SQLite support."""

import os
import ssl
import sqlite3

from contextlib import contextmanager
from dataclasses import dataclass
from decimal import Decimal
from typing import Any, Dict, Iterator, List, Sequence

from ..exceptions import DatabaseError

sqlite3.register_adapter(Decimal, str)


class DuplicateKeyError(Exception):
    """Unique-constraint violation raised by the database."""


@dataclass
class ExecResult:
    rowcount: int
    lastrowid: int


MYSQL_DDL = """
CREATE TABLE IF NOT EXISTS Products (
  ProductID    INT            NOT NULL AUTO_INCREMENT,
  ProductName  VARCHAR(100)   NOT NULL,
  Category     VARCHAR(100)   NOT NULL,
  Description  VARCHAR(500)   NULL,
  Price        DECIMAL(10,2)  NOT NULL,
  Quantity     INT            NOT NULL,
  StockStatus  VARCHAR(20)    NOT NULL,
  CreatedAt    TIMESTAMP      NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (ProductID),
  CONSTRAINT uq_product_name_category UNIQUE (ProductName, Category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
"""

SQLITE_DDL = """
CREATE TABLE IF NOT EXISTS Products (
  ProductID    INTEGER PRIMARY KEY AUTOINCREMENT,
  ProductName  VARCHAR(100)  NOT NULL COLLATE NOCASE,
  Category     VARCHAR(100)  NOT NULL COLLATE NOCASE,
  Description  VARCHAR(500) NULL,
  Price        DECIMAL(10,2) NOT NULL,
  Quantity     INTEGER       NOT NULL,
  StockStatus  VARCHAR(20)   NOT NULL,
  CreatedAt    TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (ProductName, Category)
)
"""


class Database:
    def __init__(self, config):
        self.backend = config.DB_BACKEND.lower()
        self.config = config

        if self.backend == "mysql":
            import pymysql
            self._pymysql = pymysql
            self._integrity = pymysql.err.IntegrityError
            self._driver_error = pymysql.MySQLError

        elif self.backend == "sqlite":
            self._integrity = sqlite3.IntegrityError
            self._driver_error = sqlite3.Error

        else:
            raise ValueError("DB_BACKEND must be 'mysql' or 'sqlite'")

    def _connect(self, with_database=True):
        c = self.config

        if self.backend == "sqlite":
            conn = sqlite3.connect(c.SQLITE_PATH)
            conn.row_factory = sqlite3.Row
            return conn

        kwargs = {
            "host": c.DB_HOST,
            "port": c.DB_PORT,
            "user": c.DB_USERNAME,
            "password": c.DB_PASSWORD,
            "charset": "utf8mb4",
            "cursorclass": self._pymysql.cursors.DictCursor,
            "autocommit": False,
            "connect_timeout": 15,
        }

        # Enable verified TLS for TiDB Cloud.
        ca_path = getattr(c, "DB_CA", None)

        if not ca_path:
            raise DatabaseError("DB_CA certificate path is not configured.")

        if not os.path.isabs(ca_path):
            ca_path = os.path.join(os.getcwd(), ca_path)

        if not os.path.isfile(ca_path):
            raise DatabaseError(f"CA certificate not found: {ca_path}")

        ssl_context = ssl.create_default_context(cafile=ca_path)
        ssl_context.verify_mode = ssl.CERT_REQUIRED
        ssl_context.check_hostname = True

        kwargs["ssl"] = ssl_context

        if with_database:
            kwargs["database"] = c.DB_NAME

        return self._pymysql.connect(**kwargs)

    @contextmanager
    def _cursor(self) -> Iterator[Any]:
        try:
            conn = self._connect()
        except self._driver_error as e:
            raise DatabaseError(
                f"Cannot connect to the database: {e}"
            ) from e

        try:
            cur = conn.cursor()
            yield cur
            conn.commit()

        except self._integrity as e:
            conn.rollback()
            raise DuplicateKeyError(str(e)) from e

        except self._driver_error as e:
            conn.rollback()
            raise DatabaseError(str(e)) from e

        finally:
            conn.close()

    def _sql(self, sql: str) -> str:
        return sql.replace("%s", "?") if self.backend == "sqlite" else sql

    def query(
        self,
        sql: str,
        params: Sequence[Any] = ()
    ) -> List[Dict[str, Any]]:
        with self._cursor() as cur:
            cur.execute(self._sql(sql), tuple(params))
            return [dict(row) for row in cur.fetchall()]

    def execute(
        self,
        sql: str,
        params: Sequence[Any] = ()
    ) -> ExecResult:
        with self._cursor() as cur:
            cur.execute(self._sql(sql), tuple(params))
            return ExecResult(cur.rowcount, cur.lastrowid)

    def init_schema(self) -> None:
        """Create the application database and Products table."""

        if self.backend == "mysql":
            try:
                conn = self._connect(with_database=False)

            except self._driver_error as e:
                raise DatabaseError(
                    f"Cannot connect to TiDB/MySQL: {e}"
                ) from e

            try:
                with conn.cursor() as cur:
                    cur.execute(
                        f"CREATE DATABASE IF NOT EXISTS `{self.config.DB_NAME}` "
                        "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
                    )
                conn.commit()

            finally:
                conn.close()

        self.execute(
            MYSQL_DDL if self.backend == "mysql" else SQLITE_DDL
        )
