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


if __name__ == "__main__":
    unittest.main()
