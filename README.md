# Product Management System - Python edition

Python implementation of the same project: **Flask REST API + MySQL (PyMySQL)** with the Bootstrap 5 / vanilla-JS dashboard served by the same server. Same four-layer architecture, same endpoints, same status codes and same frontend as the Java version.

## Requirements
- Python 3.10+ (developed on 3.13)
- MySQL 8 running locally (MySQL Workbench optional)

## Setup and run
```bash
python -m venv .venv
# Windows: .venv\Scripts\activate        macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt

# MySQL credentials (defaults: root / root on localhost:3306)
# Windows:  set DB_PASSWORD=yourpassword        macOS/Linux:  export DB_PASSWORD=yourpassword
python run.py
```
Open <http://localhost:8080>. On start-up the app creates database `product_management_db` and table `Products` if they do not exist (same schema as `database/schema.sql`; `database/sample_data.sql` is optional demo data).

| Environment variable | Default |
|---|---|
| `DB_HOST` / `DB_PORT` | `localhost` / `3306` |
| `DB_NAME` | `product_management_db` |
| `DB_USERNAME` / `DB_PASSWORD` | `root` / `root` |
| `SERVER_PORT` | `8080` |
| `DB_BACKEND` | `mysql` (set `sqlite` for a no-MySQL demo, file `SQLITE_PATH`) |

Run in an IDE: PyCharm / VS Code - open the folder, select the `.venv` interpreter, run `run.py`.

## Layers and packages
```
run.py                                   entry point
product_management/
  __init__.py                            create_app(): wires Database -> Repository -> Service -> Controller
  config.py                              Config (environment variables)
  controllers/product_controller.py      Layer 1  REST controller, /api/v1/products
  services/product_service.py            Layer 2  ProductService (ABC) + ProductServiceImpl, stock-status rule
  repositories/product_repository.py     Layer 3  ProductRepository (all queries)
  repositories/database.py               Layer 4  MySQL (PyMySQL) / SQLite access + schema creation
  models/product.py                      Product entity (Products table row)
  dtos/product_dto.py, stats_dto.py      ProductDTO (validation), DashboardStatsDTO
  exceptions/errors.py, handlers.py      custom errors + central JSON error handling
  static/                                index.html products.html reports.html inventory.html css/ js/
tests/                                   pytest (30 tests)
database/ docs/                          SQL scripts, API.md, Postman collection
```

## API
Identical to the Java version - see `docs/API.md` (sample JSON requests/responses) and import `docs/Product-Management.postman_collection.json` into Postman (`baseUrl` = `http://localhost:8080`).

| Operation | Method | Endpoint | Status |
|---|---|---|---|
| ProductAdd | POST | `/api/v1/products` | 201 |
| ProductDisplay | GET | `/api/v1/products` | 200 |
| ProductGetId | GET | `/api/v1/products/{id}` | 200 |
| ProductUpdate | PUT | `/api/v1/products/{id}` | 200 |
| ProductDelete | DELETE | `/api/v1/products/{id}` | 204 |
| Category / Price / Stock report | GET | `/api/v1/products/reports/category`, `/price`, `/stock` | 200 |
| Search | GET | `/api/v1/products/search?name=` | 200 |
| Extra: stats, categories | GET | `/api/v1/products/stats`, `/categories` | 200 |

Errors (JSON): 400 invalid data / parameters, 404 unknown ID, 409 duplicate name in the same category, 500 generic server/database error.

Stock status is always calculated by the server: quantity > 10 `IN_STOCK`, 1-10 `LOW_STOCK`, 0 `OUT_OF_STOCK`. Prices are handled as `Decimal` and stored as `DECIMAL(10,2)`.

## Tests
```bash
python -m pytest -q
```
The tests use a temporary SQLite database, so MySQL is not needed. They cover every endpoint, validation, duplicates (create and update), the stock-status boundaries, reports, search, error codes, the dashboard value calculation and static-file serving.
To verify with MySQL, use Postman, then run `SELECT * FROM product_management_db.Products;` and `SELECT SUM(Price*Quantity) FROM Products;` in Workbench.

## Troubleshooting
- `Cannot connect to the database` - MySQL is not running, or `DB_USERNAME` / `DB_PASSWORD` is wrong.
- `RuntimeError: 'cryptography' package is required` - run `pip install cryptography` (MySQL 8 default login).
- Page loads unstyled - the browser needs internet access for the Bootstrap / Inter CDN files.
