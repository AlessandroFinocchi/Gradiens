"""Calcoli della pagina del grafo (ADR 0014): i test sono in JavaScript (tests/js/) e girano con `node --test`.
Senza Node nel PATH questo test si salta; nella CI Node c'è sempre."""

import shutil
import subprocess
from pathlib import Path

import pytest

CARTELLA = Path(__file__).parents[1] / "js"


def test_calcoli_del_grafo_con_node():
    node = shutil.which("node")
    if node is None:
        pytest.skip("Node non è installato: i test di tests/js/ non girano")
    file = sorted(str(f) for f in CARTELLA.glob("*.test.cjs"))
    assert file
    esito = subprocess.run([node, "--test", *file], capture_output=True, text=True, encoding="utf-8", timeout=120)
    assert esito.returncode == 0, esito.stdout + esito.stderr
