import os

import pytest
from pgdevkit.testdb import ensure_testdb


@pytest.fixture(scope="session", autouse=True)
def _testdb_env() -> None:
    env = ensure_testdb()
    for key, value in env.items():
        os.environ[key] = value
