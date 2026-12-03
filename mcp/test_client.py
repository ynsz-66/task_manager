"""Run with: uv run python -m unittest"""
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


if __name__ == "__main__":
    unittest.main()
