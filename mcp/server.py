import hmac
import os
from typing import Any, Literal

from mcp.server.fastmcp import FastMCP
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

import client

# Task flag colors (backend FLAGS); a Literal so the tool schema lists them.
Flag = Literal["yellow", "blue", "red", "green", "purple"]

ON_VERCEL = bool(os.environ.get("VERCEL"))
MCP_TOKEN = os.environ.get("MCP_TOKEN", "")
if ON_VERCEL and MCP_TOKEN == "":
    raise RuntimeError("MCP_TOKEN is not set (Vercel project variable)")

mcp = FastMCP(
    "tasks_tools",
    host="0.0.0.0" if ON_VERCEL else os.environ.get("MCP_HOST", "127.0.0.1"),
    port=int(os.environ.get("MCP_PORT", 8000)) if os.environ.get("MCP_PORT") else 8000,
    stateless_http=ON_VERCEL,
    json_response=ON_VERCEL,
)


class RequireToken:
    """ASGI middleware: every HTTP request must carry "Authorization: Bearer <MCP_TOKEN>"."""

    def __init__(self, app: ASGIApp, token: str) -> None:
        self.app = app
        self.expected = f"Bearer {token}".encode()

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            header = dict(scope["headers"]).get(b"authorization", b"")
            if not hmac.compare_digest(header, self.expected):
                await JSONResponse({"error": "unauthorized"}, status_code=401)(scope, receive, send)
                return
        await self.app(scope, receive, send)


@mcp.tool()
def update_task(
    task_id: str,
    title: str | None = None,
    category: str | None = None,
    done: bool | None = None,
    parent_id: str | None = None,
    position: int | None = None,
    due_date: str | None = None,
    clear_due_date: bool = False,
    flag: Flag | None = None,
    clear_flag: bool = False,
) -> dict[str, Any]:
    """
    Update a task in the database. Only the provided fields are modified.
    A subtask follows its parent's category: changing it is refused.
    Setting done=True also checks all the task's subtasks; done=False only unchecks the task itself.
    With parent_id (the id of an existing task), moves the task and its subtasks under that task:
    they take the parent's category (`category` is ignored) and are checked if the parent is done.
    A task cannot be moved under itself or one of its own subtasks.
    position reorders the task: its 0-based index among its siblings (same parent, and same category
    for a root task, done ones included), the others shift. A task moved to another parent or category
    without position goes last.
    due_date sets the due date: ISO 8601 date and time with a timezone, e.g. 2026-11-21T09:00:00+01:00
    (Europe/Paris in winter). clear_due_date=True removes it.
    flag colors the task's background: yellow, blue, red, green or purple. clear_flag=True removes it.
    """
    return client.update_task(
        task_id, title, category, done, parent_id, position, due_date, clear_due_date, flag, clear_flag
    )


@mcp.tool()
def delete_task(task_id: str) -> str:
    """
    Delete a task in the database, with all its subtasks.
    """
    client.delete_task(task_id)
    return f"Task {task_id} deleted"


@mcp.tool()
def create_task(
    title: str,
    category: str = "Other",
    parent_id: str | None = None,
    due_date: str | None = None,
    flag: Flag | None = None,
) -> dict[str, Any]:
    """
    Create a task in the database, first among its siblings (top of its list).
    With parent_id (the id of an existing task), creates a subtask of that task
    instead; it takes the parent's category and `category` is ignored.
    Subtasks can be nested at any depth.
    due_date (optional) is an ISO 8601 date and time with a timezone, e.g. 2026-11-21T09:00:00+01:00
    ("remind me to X tomorrow at 9").
    flag (optional) colors the task's background: yellow, blue, red, green or purple ("flag it in green").
    """
    return client.create_task(title, category, parent_id, due_date, flag)


@mcp.tool()
def get_tasks() -> list[dict[str, Any]]:
    """
    Get all tasks in the database, as a flat list.
    Each task has a `parent` field: the id of its parent task for a subtask
    (any depth), or null for a root task. A done subtask stays under its parent.
    Sorted by `position`, the task's 0-based index among its siblings (same parent,
    and same category for a root task).
    """
    return client.get_tasks()


@mcp.tool()
def get_stats(days: int = 30, tz: str = "Europe/Paris") -> dict[str, Any]:
    """
    Get task statistics: donePerDay ([{date: YYYY-MM-DD in tz, count}]) and doneByCategory
    ([{category, count}]) for the tasks checked in the last `days` days (1 to 366), plus overdue
    (not-done tasks past their due date) and dueSoon (not-done tasks due within 24 hours).
    tz is an IANA timezone.
    """
    return client.get_stats(days, tz)


@mcp.tool()
def get_categories() -> list[dict[str, Any]]:
    """
    Get all categories in the database.
    """
    return client.get_categories()


@mcp.tool()
def create_category(name: str, order: int | None = None) -> dict[str, Any]:
    """
    Create a category in the database. name (2 to 20 characters) is trimmed and must not be taken.
    order (optional) is its 0-based place among the categories; by default it goes last.
    """
    return client.create_category(name, order)


@mcp.tool()
def update_category(
    category_id: str,
    name: str | None = None,
    order: int | None = None
) -> dict[str, Any]:
    """
    Update a category in the database.
    """
    return client.update_category(category_id, name, order)


@mcp.tool()
def delete_category_task(
    category_id: str
) -> dict[str, Any]:
    """
    Delete the not-done root tasks of one category (with their subtasks); done tasks are kept.
    Returns {"deletedCount": n}.
    """
    return client.delete_category_task(category_id)


@mcp.tool()
def get_category_task(
    category_id: str
) -> dict[str, Any]:
    """
    Get the not-done tasks of one category in the database, sorted by `position`, as {"tasks": [...]}.
    """
    return client.get_category_task(category_id)


# Entry point for Vercel (server:app). Without MCP_TOKEN (local, docker) the endpoint stays open.
app = RequireToken(mcp.streamable_http_app(), MCP_TOKEN) if MCP_TOKEN else mcp.streamable_http_app()


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=mcp.settings.host, port=mcp.settings.port)
