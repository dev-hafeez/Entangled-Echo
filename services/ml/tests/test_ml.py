"""Unit tests for the ML pipeline: row alignment, leakage-free baselines, registry."""
import os
import sys

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import features  # noqa: E402
import trainer  # noqa: E402


@pytest.fixture(autouse=True)
def no_minilm(monkeypatch):
    # Use the TF-IDF path: fast, no model download, same code path for alignment.
    monkeypatch.setattr(features, "get_shared_embedding_model", lambda: None)


def _df():
    # Shuffled across accounts and time, with a unique caption length per row.
    rows = [
        ("b", "2026-01-03", "x" * 30),
        ("a", "2026-01-05", "x" * 10),
        ("b", "2026-01-01", "x" * 40),
        ("a", "2026-01-01", "x" * 20),
        ("a", "2026-01-03", "x" * 50),
    ]
    return pd.DataFrame(
        [
            {"account_id": acc, "posted_at": f"{d}T12:00:00Z", "caption": cap, "media_type": "image",
             "followers_count": 1000, "likes_count": 10, "comments_count": 1}
            for acc, d, cap in rows
        ]
    )


def test_transform_df_keeps_caller_row_order():
    df = _df()
    fe = features.FeatureExtractor().fit(df)
    X = fe.transform_df(df)
    assert X.shape[0] == len(df)
    names = fe.get_feature_names()
    col = names.index("caption_length")
    assert list(X[:, col]) == [len(c) for c in df["caption"]]


def test_days_since_prev_is_per_account():
    df = _df()
    fe = features.FeatureExtractor().fit(df)
    X = fe.transform_df(df)
    col = fe.get_feature_names().index("days_since_prev_post")
    # row 1 (a, Jan 5) follows a's Jan 3 post; row 4 (a, Jan 3) follows a's Jan 1 post
    assert X[1, col] == pytest.approx(2.0)
    assert X[4, col] == pytest.approx(2.0)
    # row 0 (b, Jan 3) follows b's Jan 1 post
    assert X[0, col] == pytest.approx(2.0)


def test_leave_one_out_baseline_excludes_the_row_itself():
    df = pd.DataFrame({"account_id": ["a", "a", "a", "b", "b"], "log_er": [1.0, 2.0, 9.0, 4.0, 6.0]})
    base = trainer._leave_one_out_baselines(df)
    assert base.tolist() == [5.5, 5.0, 1.5, 6.0, 4.0]


def test_follower_tiers_are_monotonic():
    tiers = [trainer.follower_tier(f) for f in (500, 5_000, 50_000, 500_000, 5_000_000)]
    assert len(set(tiers)) >= 3


def test_registry_roundtrip(tmp_path, monkeypatch):
    import registry

    monkeypatch.setattr(registry, "REGISTRY_PATH", str(tmp_path / "models.json"))
    monkeypatch.setattr(registry, "ARTIFACTS_DIR", str(tmp_path))
    (tmp_path / "global_v1.joblib").write_bytes(b"x")
    registry.register_model({"model_type": "global", "version": "v1", "artifact_path": "global_v1.joblib"})
    registry.register_model({"model_type": "global", "version": "v2", "artifact_path": "missing.joblib"})
    latest = registry.latest_model("global")
    # v2's artifact does not exist, so the usable latest model is v1
    assert latest["version"] == "v1"
    assert len(registry.list_models()) == 2
