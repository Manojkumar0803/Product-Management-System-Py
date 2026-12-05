from dataclasses import dataclass
from decimal import Decimal
from typing import Any, Dict


@dataclass
class DashboardStatsDTO:
    """Dashboard statistics, calculated from the database on every request."""
    total_products: int
    total_categories: int
    low_stock_products: int
    out_of_stock_products: int
    in_stock_products: int
    total_inventory_value: Decimal

    def to_dict(self) -> Dict[str, Any]:
        return {
            "totalProducts": self.total_products,
            "totalCategories": self.total_categories,
            "lowStockProducts": self.low_stock_products,
            "outOfStockProducts": self.out_of_stock_products,
            "inStockProducts": self.in_stock_products,
            "totalInventoryValue": self.total_inventory_value,
        }
