"""Local model registry and prediction log.

- storage/models.json       list of model rows, newest first (the API reads it too)
- storage/predictions.jsonl one JSON object per prediction
- services/ml/artifacts/    model bundles; a row's artifact_path is a file name here
"""

import fcntl
import json
import os
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone

from config import LOCAL_STORAGE_DIR

ARTIFACTS_DIR = os.path.join(os.path.dirname(__file__), "artifacts")
REGISTRY_PATH = os.path.join(LOCAL_STORAGE_DIR, "models.json")
PREDICTIONS_PATH = os.path.join(LOCAL_STORAGE_DIR, "predictions.jsonl")
os.makedirs(ARTIFACTS_DIR, exist_ok=True)


@contextmanager
def _locked(path: str):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(f"{path}.lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(lock, fcntl.LOCK_UN)


def _read() -> list:
    try:
        with open(REGISTRY_PATH, encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, list) else []
    except (OSError, ValueError):
        return []


def _write(rows: list) -> None:
    tmp = f"{REGISTRY_PATH}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(rows, f, indent=2, default=str)
    os.replace(tmp, REGISTRY_PATH)


def list_models() -> list:
    return sorted(_read(), key=lambda m: str(m.get("trained_at") or ""), reverse=True)


def latest_model(model_type: str, handle: str = None):
    for m in list_models():
        if m.get("model_type") != model_type:
            continue
        if handle is not None and (m.get("account_handle") or "").lower() != handle.lower():
            continue
        if os.path.exists(artifact_file(m)):
            return m
    return None


def artifact_file(model: dict) -> str:
    return os.path.join(ARTIFACTS_DIR, os.path.basename(model.get("artifact_path") or ""))


def register_model(row: dict) -> dict:
    row = {
        "id": str(uuid.uuid4()),
        "trained_at": datetime.now(timezone.utc).isoformat(),
        **row,
    }
    handle = row.get("account_handle")
    row["accounts"] = {"handle": handle} if handle else None  # shape the admin UI expects
    with _locked(REGISTRY_PATH):
        rows = [m for m in _read() if m.get("id") != row["id"]]
        rows.insert(0, row)
        _write(rows)
    return row


def log_prediction(entry: dict) -> None:
    entry = {"id": str(uuid.uuid4()), "created_at": datetime.now(timezone.utc).isoformat(), **entry}
    with _locked(PREDICTIONS_PATH):
        with open(PREDICTIONS_PATH, "a", encoding="utf-8") as f:
            f.write(json.dumps(entry, default=str) + "\n")
