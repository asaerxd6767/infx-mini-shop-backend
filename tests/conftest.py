import uuid

import pytest
from fastapi.testclient import TestClient

from main import app


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def auth(client):
    """Register a fresh user and return (headers, email)."""
    email = f"{uuid.uuid4().hex[:10]}@test.dev"
    pw = "password123"
    assert client.post("/auth/register", json={"name": "T", "email": email, "password": pw}).status_code == 201
    token = client.post("/auth/login", json={"email": email, "password": pw}).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}, email
