"""Layer 4 entity: one row of the MySQL table `Products`."""
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Optional


@dataclass
class Product:
    product_name: str
    category: str
    price: Decimal
    quantity: int
    stock_status: str
    description: Optional[str] = None
    product_id: Optional[int] = None          # ProductID, auto-increment
    created_at: Optional[datetime] = None     # CreatedAt, set by the database
