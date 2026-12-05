"""Integration tests for every endpoint and business rule (mirrors the Java MockMvc tests)."""
API = "/api/v1/products"


def body(name="Laptop", category="Electronics", price=999.99, qty=25, **extra):
    d = {"productName": name, "category": category, "description": "test", "price": price, "quantity": qty}
    d.update(extra)
    return d


def create(client, *args, **kw):
    r = client.post(API, json=body(*args, **kw))
    assert r.status_code == 201, r.get_json()
    return r.get_json()["productId"]


def test_add_product_returns_201_and_calculates_status(client):
    r = client.post(API, json=body())
    assert r.status_code == 201
    j = r.get_json()
    assert isinstance(j["productId"], int)
    assert j["stockStatus"] == "IN_STOCK"
    assert j["price"] == 999.99
    assert j["createdAt"]


def test_stock_status_boundaries(client):
    for n, q in [("A", 0), ("B", 1), ("C", 10), ("D", 11)]:
        create(client, n, "Cat", 1.00, q)
    count = lambda s: len(client.get(f"{API}/reports/stock", query_string={"status": s}).get_json())
    assert count("out_of_stock") == 1
    assert count("Low_Stock") == 2
    assert count("IN_STOCK") == 1


def test_client_cannot_set_status_or_id(client):
    r = client.post(API, json=body("X", "C", 5, 0, stockStatus="IN_STOCK", productId=999))
    assert r.status_code == 201
    j = r.get_json()
    assert j["stockStatus"] == "OUT_OF_STOCK" and j["productId"] != 999


def test_get_all_get_by_id_update_delete(client):
    pid = create(client, "Mouse", "Accessories", 20.00, 5)
    assert len(client.get(API).get_json()) == 1
    g = client.get(f"{API}/{pid}")
    assert g.status_code == 200 and g.get_json()["stockStatus"] == "LOW_STOCK"
    u = client.put(f"{API}/{pid}", json=body("Mouse", "Accessories", 22.50, 50))
    assert u.status_code == 200
    assert u.get_json()["stockStatus"] == "IN_STOCK" and u.get_json()["price"] == 22.5
    d = client.delete(f"{API}/{pid}")
    assert d.status_code == 204 and d.data == b""
    assert client.get(f"{API}/{pid}").status_code == 404
    assert client.get(API).get_json() == []


def test_unknown_id_returns_404(client):
    assert client.get(f"{API}/9999").status_code == 404
    assert client.put(f"{API}/9999", json=body()).status_code == 404
    assert client.delete(f"{API}/9999").status_code == 404


def test_invalid_data_returns_400(client):
    post = lambda **kw: client.post(API, json=body(**kw))
    r = post(name="")
    assert r.status_code == 400 and "productName" in r.get_json()["fieldErrors"]
    assert post(category=" ").status_code == 400
    r = post(price=0)
    assert r.status_code == 400 and "price" in r.get_json()["fieldErrors"]
    assert post(price=-3).status_code == 400
    assert post(price="abc").status_code == 400
    assert post(price=1.999).status_code == 400
    r = post(qty=-1)
    assert r.status_code == 400 and "quantity" in r.get_json()["fieldErrors"]
    assert post(qty=1.5).status_code == 400
    assert post(qty=None).status_code == 400
    assert client.post(API, data="{bad json", content_type="application/json").status_code == 400
    assert client.post(API, json=[1, 2]).status_code == 400
    assert client.post(API, json={**body(), "description": "x" * 501}).status_code == 400


def test_empty_body_lists_all_missing_fields(client):
    r = client.post(API, json={})
    assert r.status_code == 400
    assert set(r.get_json()["fieldErrors"]) == {"productName", "category", "price", "quantity"}


def test_duplicate_same_category_rejected_other_category_allowed(client):
    create(client, "Desk Lamp", "Home", 30, 5)
    assert client.post(API, json=body("desk lamp", "HOME", 35, 3)).status_code == 409
    create(client, "Desk Lamp", "Office", 30, 5)


def test_update_checks_duplicate_conflicts(client):
    create(client, "Pen", "Stationery", 2, 100)
    pid = create(client, "Pencil", "Stationery", 1, 100)
    assert client.put(f"{API}/{pid}", json=body("Pen", "Stationery", 1, 100)).status_code == 409
    assert client.put(f"{API}/{pid}", json=body("Pencil", "Stationery", 1.5, 100)).status_code == 200


def test_category_spelling_is_reused(client):
    create(client, "Laptop", "Electronics", 10, 20)
    pid = create(client, "Phone", "electronics", 10, 20)
    assert client.get(f"{API}/{pid}").get_json()["category"] == "Electronics"
    assert client.get(f"{API}/categories").get_json() == ["Electronics"]


def test_reports_and_search(client):
    create(client, "Laptop", "Electronics", 1000, 20)
    create(client, "Phone", "Electronics", 500, 4)
    create(client, "Chair", "Furniture", 75, 0)
    get = lambda path, **q: client.get(f"{API}{path}", query_string=q)
    assert len(get("/reports/category", category="electronics").get_json()) == 2
    assert len(get("/reports/price", minPrice="50", maxPrice="600").get_json()) == 2
    assert len(get("/reports/price", minPrice="75", maxPrice="75").get_json()) == 1   # inclusive
    r = get("/search", name="LAP").get_json()
    assert len(r) == 1 and r[0]["productName"] == "Laptop"
    assert get("/search", name="%").get_json() == []                                  # wildcard is escaped


def test_invalid_report_parameters_return_400(client):
    get = lambda path, **q: client.get(f"{API}{path}", query_string=q).status_code
    assert get("/reports/stock", status="BROKEN") == 400
    assert get("/reports/price", minPrice="100", maxPrice="10") == 400
    assert get("/reports/price", minPrice="abc", maxPrice="10") == 400
    assert get("/reports/price", minPrice="-1", maxPrice="10") == 400
    assert get("/reports/price", minPrice="1") == 400
    assert get("/reports/category", category=" ") == 400
    assert get("/reports/category") == 400
    assert get("/search") == 400


def test_dashboard_stats_calculated_from_database(client):
    create(client, "Laptop", "Electronics", 1000.00, 20)   # 20000.00 IN_STOCK
    create(client, "Phone", "Electronics", 500.50, 4)      # 2002.00  LOW_STOCK
    create(client, "Chair", "Furniture", 75.00, 0)         # 0        OUT_OF_STOCK
    s = client.get(f"{API}/stats").get_json()
    assert s == {"totalProducts": 3, "totalCategories": 2, "lowStockProducts": 1,
                 "outOfStockProducts": 1, "inStockProducts": 1, "totalInventoryValue": 22002.0}


def test_stats_on_empty_database(client):
    s = client.get(f"{API}/stats").get_json()
    assert s["totalProducts"] == 0 and s["totalInventoryValue"] == 0


def test_unknown_route_and_method_return_json_errors(client):
    r = client.get("/api/v1/nothing")
    assert r.status_code == 404 and r.get_json()["status"] == 404
    assert client.patch(f"{API}/1").status_code == 405


def test_frontend_is_served(client):
    r = client.get("/")
    assert r.status_code == 200 and b"Product Management System" in r.data
    assert client.get("/js/app.js").status_code == 200
    assert client.get("/css/style.css").status_code == 200
