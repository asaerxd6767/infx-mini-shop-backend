from decimal import Decimal


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_products_seeded_by_migration(client):
    data = client.get("/products").json()
    names = [p["name"] for p in data]
    assert names[:5] == ["Espresso", "Latte", "Cappuccino", "Croissant", "Blueberry Muffin"]
    assert data[4]["is_available"] is False


def test_register_duplicate_email_is_409_case_insensitive(client, auth):
    _, email = auth
    r = client.post("/auth/register", json={"name": "X", "email": email.upper(), "password": "password123"})
    assert r.status_code == 409


def test_login_wrong_password_401(client, auth):
    _, email = auth
    assert client.post("/auth/login", json={"email": email, "password": "nope-nope"}).status_code == 401


def test_protected_routes_need_token(client):
    for method, path in [("get", "/cart"), ("get", "/orders"), ("post", "/orders"), ("get", "/users")]:
        assert getattr(client, method)(path).status_code in (401, 403)
    assert client.get("/cart", headers={"Authorization": "Bearer junk"}).status_code == 401


def test_users_list_never_leaks_password_hash(client, auth):
    headers, _ = auth
    users = client.get("/users", headers=headers).json()
    assert users and all("password_hash" not in u for u in users)


def test_cart_flow_and_totals(client, auth):
    headers, _ = auth
    client.post("/cart/items", json={"product_id": 1, "quantity": 2}, headers=headers)
    r = client.post("/cart/items", json={"product_id": 1, "quantity": 1}, headers=headers)
    cart = r.json()
    assert cart["items"][0]["quantity"] == 3
    assert Decimal(cart["total_price"]) == Decimal("7.50")
    r = client.delete("/cart/items/1", headers=headers)
    assert r.json()["items"] == []


def test_cart_rejects_unavailable_unknown_and_bad_quantity(client, auth):
    headers, _ = auth
    assert client.post("/cart/items", json={"product_id": 5}, headers=headers).status_code == 400
    assert client.post("/cart/items", json={"product_id": 9999}, headers=headers).status_code == 404
    assert client.post("/cart/items", json={"product_id": 1, "quantity": 0}, headers=headers).status_code == 422


def test_checkout_creates_order_and_clears_cart(client, auth):
    headers, _ = auth
    assert client.post("/orders", headers=headers).status_code == 400  # empty cart
    client.post("/cart/items", json={"product_id": 2, "quantity": 2}, headers=headers)
    client.post("/cart/items", json={"product_id": 4}, headers=headers)
    r = client.post("/orders", headers=headers)
    assert r.status_code == 201
    order = r.json()
    assert Decimal(order["total_price"]) == Decimal("9.00")
    assert len(order["items"]) == 2
    assert client.get("/cart", headers=headers).json()["items"] == []
    assert [o["id"] for o in client.get("/orders", headers=headers).json()] == [order["id"]]


def test_users_cannot_see_each_others_orders(client, auth):
    headers, _ = auth
    client.post("/cart/items", json={"product_id": 1}, headers=headers)
    client.post("/orders", headers=headers)
    import uuid
    email = f"{uuid.uuid4().hex[:10]}@test.dev"
    client.post("/auth/register", json={"name": "O", "email": email, "password": "password123"})
    tok = client.post("/auth/login", json={"email": email, "password": "password123"}).json()["access_token"]
    assert client.get("/orders", headers={"Authorization": f"Bearer {tok}"}).json() == []
