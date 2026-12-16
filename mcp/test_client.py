"""Run with: uv run python -m unittest"""
import json
import unittest

import httpx

import client


class PathEscapingTest(unittest.TestCase):
    def test_id_stays_one_path_segment(self) -> None:
        paths: list[str] = []

        def handler(request: httpx.Request) -> httpx.Response:
            paths.append(request.url.raw_path.decode())
            return httpx.Response(204)

        client.http = httpx.Client(base_url="http://api/api", transport=httpx.MockTransport(handler))
        client.delete_task("?done=true")
        client.delete_task("../categories/64b000000000000000000001")
        self.assertEqual(paths, [
            "/api/tasks/%3Fdone%3Dtrue",
            "/api/tasks/..%2Fcategories%2F64b000000000000000000001",
        ])


class CategoryNameTest(unittest.TestCase):
    def test_category_name_is_sent_as_its_id(self) -> None:
        bodies: list[dict[str, str]] = []

        def handler(request: httpx.Request) -> httpx.Response:
            if request.method == "GET":
                return httpx.Response(200, json=[{"id": "c1", "name": "Other"}, {"id": "c2", "name": "Dev"}])
            bodies.append(json.loads(request.content))
            return httpx.Response(200, json={})

        client.http = httpx.Client(base_url="http://api/api", transport=httpx.MockTransport(handler))
        client.create_task("Buy milk", category="Dev")
        client.update_task("t1", category="Dev")
        self.assertEqual(bodies, [{"title": "Buy milk", "category": "c2"}, {"category": "c2"}])
        with self.assertRaisesRegex(ValueError, "Category 'Nope' not found."):
            client.create_task("Buy milk", category="Nope")


class FlagTest(unittest.TestCase):
    def test_flag_is_sent_and_cleared(self) -> None:
        bodies: list[dict[str, object]] = []

        def handler(request: httpx.Request) -> httpx.Response:
            bodies.append(json.loads(request.content))
            return httpx.Response(200, json={})

        client.http = httpx.Client(base_url="http://api/api", transport=httpx.MockTransport(handler))
        client.create_task("Ship", parent_id="p1", flag="green")
        client.update_task("t1", flag="red")
        client.update_task("t1", clear_flag=True)
        client.update_task("t1", title="Renamed")
        self.assertEqual(bodies, [
            {"title": "Ship", "parent": "p1", "flag": "green"},
            {"flag": "red"},
            {"flag": None},
            {"title": "Renamed"},
        ])


class CreateCategoryTest(unittest.TestCase):
    def test_body_and_conflict(self) -> None:
        bodies: list[dict[str, object]] = []

        def handler(request: httpx.Request) -> httpx.Response:
            body = json.loads(request.content)
            bodies.append(body)
            if body["name"] == "Taken":
                return httpx.Response(409, json={"error": "category already exists"})
            return httpx.Response(200, json={"id": "c1", **body})

        client.http = httpx.Client(base_url="http://api/api", transport=httpx.MockTransport(handler))
        self.assertEqual(client.create_category("Dev"), {"id": "c1", "name": "Dev"})
        client.create_category("Dev", order=0)
        with self.assertRaisesRegex(ValueError, "409 Conflict: category already exists"):
            client.create_category("Taken")
        self.assertEqual(bodies, [{"name": "Dev"}, {"name": "Dev", "order": 0}, {"name": "Taken"}])


if __name__ == "__main__":
    unittest.main()
