from pathlib import Path
from typing import Any
from urllib.parse import quote
import os

import httpx
from dotenv import load_dotenv

# Single .env at the repo root (absent on Vercel: project variables are used instead).
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

# Backend base URL, without /api (on Vercel, injected by the Services binding).
API_URL = os.environ.get("API_URL", "http://localhost:3000").rstrip("/")
API_TOKEN = os.environ.get("API_TOKEN", "")

http = httpx.Client(
    base_url=f"{API_URL}/api",
    headers={"Authorization": f"Bearer {API_TOKEN}"} if API_TOKEN != "" else None,
    timeout=10.0,
)


def raise_for_api_error(response: httpx.Response) -> None:
    """Raise with the API's own error message (e.g. "404 Not Found: task not found")."""
    if response.is_error:
        try:
            detail = response.json().get("error", response.text)
        except ValueError:
            detail = response.text
        raise ValueError(f"{response.status_code} {response.reason_phrase}: {detail}")


def get_categories() -> list[dict[str, Any]]:
    response = http.get("/categories")
    raise_for_api_error(response)
    return response.json()


def category_id_by_name(name: str) -> str:
    category_id = next((c["id"] for c in get_categories() if c["name"] == name), None)
    if category_id is None:
        raise ValueError(f"Category '{name}' not found.")
    return category_id


def create_category(name: str, order: int | None = None) -> dict[str, Any]:
    body = {"name": name} if order is None else {"name": name, "order": order}
    response = http.post("/categories", json=body)
    raise_for_api_error(response)
    return response.json()


def update_category(
    category_id: str,
    name: str | None = None,
    order: int | None = None
) -> dict[str, Any]:
    fields = {"name": name, "order": order}
    body = {key: value for key, value in fields.items() if value is not None}
    response = http.patch(f"/categories/{quote(category_id, safe='')}", json=body)
    raise_for_api_error(response)
    return response.json()


def get_tasks() -> list[dict[str, Any]]:
    response = http.get("/tasks")
    raise_for_api_error(response)
    return response.json()


def create_task(
    title: str,
    category: str = "Other",
    parent_id: str | None = None,
    due_date: str | None = None,
    flag: str | None = None,
) -> dict[str, Any]:
    due = {"dueDate": due_date} if due_date is not None else {}
    if flag is not None:
        due["flag"] = flag
    if parent_id is not None:
        response = http.post("/tasks", json={"title": title, "parent": parent_id, **due})
        raise_for_api_error(response)
        return response.json()
    response = http.post("/tasks", json={"title": title, "category": category_id_by_name(category), **due})
    raise_for_api_error(response)
    return response.json()


def update_task(
    task_id: str,
    title: str | None = None,
    category: str | None = None,
    done: bool | None = None,
    parent_id: str | None = None,
    position: int | None = None,
    due_date: str | None = None,
    clear_due_date: bool = False,
    flag: str | None = None,
    clear_flag: bool = False,
) -> dict[str, Any]:
    category_id = None
    # Under a parent, the backend ignores the category.
    if category is not None and parent_id is None:
        category_id = category_id_by_name(category)
    fields = {"title": title, "category": category_id, "done": done, "parent": parent_id, "position": position}
    body = {key: value for key, value in fields.items() if value is not None}
    # None means "not sent" here, so removing the due date needs its own flag.
    if clear_due_date:
        body["dueDate"] = None
    elif due_date is not None:
        body["dueDate"] = due_date
    if clear_flag:
        body["flag"] = None
    elif flag is not None:
        body["flag"] = flag
    response = http.patch(f"/tasks/{quote(task_id, safe='')}", json=body)
    raise_for_api_error(response)
    return response.json()


def get_stats(days: int = 30, tz: str = "Europe/Paris") -> dict[str, Any]:
    response = http.get("/stats", params={"days": days, "tz": tz})
    raise_for_api_error(response)
    return response.json()


def delete_task(task_id: str) -> None:
    response = http.delete(f"/tasks/{quote(task_id, safe='')}")
    raise_for_api_error(response)


def delete_category_task(
    category_id: str
) -> dict[str, Any]:
    response = http.delete(f"/categories/{quote(category_id, safe='')}/tasks")
    raise_for_api_error(response)
    return response.json()


def get_category_task(
    category_id: str
) -> dict[str, Any]:
    response = http.get(f"/categories/{quote(category_id, safe='')}/tasks")
    raise_for_api_error(response)
    return response.json()
