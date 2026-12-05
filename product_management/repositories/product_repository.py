"""Layer 3: persistence. One method per query, mirroring the Spring Data repository."""
from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional

from ..models import Product
from .database import Database

COLUMNS = "ProductID, ProductName, Category, Description, Price, Quantity, StockStatus, CreatedAt"
CENT = Decimal("0.01")


def _money(value: Any) -> Decimal:
    return Decimal(str(value)).quantize(CENT)


def _like_escape(term: str) -> str:
    return term.replace("!", "!!").replace("%", "!%").replace("_", "!_")


class ProductRepository:
    def __init__(self, db: Database):
        self.db = db

    # ---------------------------------------------------------------- mapping
    @staticmethod
    def _to_product(row: Dict[str, Any]) -> Product:
        created = row["CreatedAt"]
        if isinstance(created, str):                       # SQLite returns text
            created = datetime.fromisoformat(created.replace(" ", "T"))
        return Product(
            product_id=row["ProductID"], product_name=row["ProductName"], category=row["Category"],
            description=row["Description"], price=_money(row["Price"]), quantity=int(row["Quantity"]),
            stock_status=row["StockStatus"], created_at=created)

    def _select(self, where: str = "", params=(), order: str = "ProductID DESC") -> List[Product]:
        sql = f"SELECT {COLUMNS} FROM Products {where} ORDER BY {order}"
        return [self._to_product(r) for r in self.db.query(sql, params)]

    # -------------------------------------------------------------------- CRUD
    def save(self, product: Product) -> Product:
        """INSERT when product_id is None, otherwise UPDATE. Returns the stored row."""
        if product.product_id is None:
            res = self.db.execute(
                "INSERT INTO Products (ProductName, Category, Description, Price, Quantity, StockStatus) "
                "VALUES (%s, %s, %s, %s, %s, %s)",
                (product.product_name, product.category, product.description, product.price,
                 product.quantity, product.stock_status))
            product_id = res.lastrowid
        else:
            self.db.execute(
                "UPDATE Products SET ProductName=%s, Category=%s, Description=%s, Price=%s, "
                "Quantity=%s, StockStatus=%s WHERE ProductID=%s",
                (product.product_name, product.category, product.description, product.price,
                 product.quantity, product.stock_status, product.product_id))
            product_id = product.product_id
        return self.find_by_id(product_id)

    def find_all(self) -> List[Product]:
        return self._select()

    def find_by_id(self, product_id: int) -> Optional[Product]:
        rows = self._select("WHERE ProductID = %s", (product_id,))
        return rows[0] if rows else None

    def delete(self, product_id: int) -> bool:
        return self.db.execute("DELETE FROM Products WHERE ProductID = %s", (product_id,)).rowcount > 0

    def count(self) -> int:
        return int(self.db.query("SELECT COUNT(*) AS c FROM Products")[0]["c"])

    # --------------------------------------------------------- required queries
    def find_by_category_ignore_case(self, category: str) -> List[Product]:
        return self._select("WHERE LOWER(Category) = LOWER(%s)", (category,))

    def find_by_price_between(self, min_price: Decimal, max_price: Decimal) -> List[Product]:
        return self._select("WHERE Price BETWEEN %s AND %s", (min_price, max_price))

    def find_by_quantity_less_than_equal(self, quantity: int) -> List[Product]:
        return self._select("WHERE Quantity <= %s", (quantity,))

    def find_by_product_name_containing_ignore_case(self, name: str) -> List[Product]:
        return self._select("WHERE LOWER(ProductName) LIKE LOWER(%s) ESCAPE '!'",
                            (f"%{_like_escape(name)}%",))

    # ------------------------------------------------------------ extra queries
    def find_by_stock_status_ignore_case(self, status: str) -> List[Product]:
        return self._select("WHERE LOWER(StockStatus) = LOWER(%s)", (status,))

    def count_by_stock_status(self, status: str) -> int:
        return int(self.db.query("SELECT COUNT(*) AS c FROM Products WHERE StockStatus = %s", (status,))[0]["c"])

    def exists_by_name_and_category(self, name: str, category: str,
                                    exclude_id: Optional[int] = None) -> bool:
        sql = "SELECT COUNT(*) AS c FROM Products WHERE LOWER(ProductName)=LOWER(%s) AND LOWER(Category)=LOWER(%s)"
        params: list = [name, category]
        if exclude_id is not None:
            sql += " AND ProductID <> %s"
            params.append(exclude_id)
        return int(self.db.query(sql, params)[0]["c"]) > 0

    def count_distinct_categories(self) -> int:
        return int(self.db.query("SELECT COUNT(DISTINCT LOWER(Category)) AS c FROM Products")[0]["c"])

    def find_distinct_categories(self) -> List[str]:
        return [r["Category"] for r in self.db.query(
            "SELECT DISTINCT Category FROM Products ORDER BY Category")]

    def sum_inventory_value(self) -> Decimal:
        """SUM(Price x Quantity) calculated by the database."""
        value = self.db.query("SELECT SUM(Price * Quantity) AS v FROM Products")[0]["v"]
        return _money(value) if value is not None else Decimal("0.00")
