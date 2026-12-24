"""Engagement models.

What is predicted: how a post performs RELATIVE TO THE CREATOR'S USUAL, as
log(post engagement rate) - log(creator's typical engagement rate). Absolute
engagement is mostly explained by who the creator is (a creator's median of
other posts ranks posts at Spearman ~0.80, while an absolute model scored
~0.57), so the model learns the part that depends on the post itself and the
final prediction is: typical rate x predicted multiplier.

Global model: LightGBM (Huber loss), evaluated with GroupKFold by creator so
no creator appears in both train and validation.
Personal model: a per-creator Ridge correction, used only when it beats the
global model on that creator's own most recent posts.
"""

import os
from datetime import datetime, timezone

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd
import sklearn
from scipy.stats import spearmanr
from sklearn.linear_model import Ridge
from sklearn.model_selection import GroupKFold

from db import fetch_training_data
from features import FeatureExtractor
from registry import ARTIFACTS_DIR, register_model

TARGET = "relative_log_engagement"
MIN_POSTS_PER_CREATOR = 5  # a creator baseline needs a few other posts
MIN_ROWS_FOR_LGBM = 500
MIN_POSTS_FOR_PERSONAL = 30
PERSONAL_HOLDOUT = 0.2
ER_FLOOR = 1e-6
FOLLOWER_TIERS = [(10_000, "under 10K"), (100_000, "10K-100K"), (1_000_000, "100K-1M"), (float("inf"), "over 1M")]

LGBM_PARAMS = dict(
    objective="huber", alpha=1.0, n_estimators=300, learning_rate=0.03, num_leaves=31,
    min_child_samples=40, subsample=0.8, subsample_freq=1, colsample_bytree=0.8,
    reg_lambda=1.0, verbose=-1, random_state=42,
)


def follower_tier(followers) -> str:
    f = followers or 0
    return next(name for limit, name in FOLLOWER_TIERS if f <= limit)


def log_er(values) -> np.ndarray:
    return np.log(np.clip(np.asarray(values, dtype=float), ER_FLOOR, None))


def creator_baseline(log_ers) -> float:
    """A creator's typical engagement: median log engagement rate of their posts."""
    return float(np.median(log_ers))


def _leave_one_out_baselines(df: pd.DataFrame) -> np.ndarray:
    """Each post's baseline from the creator's OTHER posts, so the label never leaks."""
    out = np.empty(len(df))
    for _, idx in df.groupby("account_id").indices.items():
        values = df["log_er"].to_numpy()[idx]
        for j, row in enumerate(idx):
            out[row] = np.median(np.delete(values, j))
    return out


def _within_creator_spearman(y, pred, groups, min_posts=5) -> float:
    scores = []
    for g in np.unique(groups):
        m = groups == g
        if m.sum() >= min_posts and np.std(y[m]) > 0 and np.std(pred[m]) > 0:
            scores.append(spearmanr(y[m], pred[m])[0])
    return float(np.nanmean(scores)) if scores else 0.0


def _make_model(n_rows: int):
    return lgb.LGBMRegressor(**LGBM_PARAMS) if n_rows >= MIN_ROWS_FOR_LGBM else Ridge(alpha=10.0)


def _versions() -> dict:
    return {"sklearn": sklearn.__version__, "lightgbm": lgb.__version__, "numpy": np.__version__}


class ModelTrainer:
    def train_global_model(self) -> dict:
        df = fetch_training_data()
        if df.empty:
            raise ValueError("No training data found in local storage (storage/posts, storage/profiles).")
        df = df[df.groupby("account_id")["account_id"].transform("size") >= MIN_POSTS_PER_CREATOR]
        df = df.reset_index(drop=True)
        if len(df) < 50 or df["account_id"].nunique() < 5:
            raise ValueError(
                f"Insufficient training data: {len(df)} posts from {df['account_id'].nunique()} creators "
                f"with at least {MIN_POSTS_PER_CREATOR} posts each (need 50 posts from 5+ creators)."
            )

        df["log_er"] = log_er(df["target_engagement_rate"])
        df["baseline"] = _leave_one_out_baselines(df)
        y = (df["log_er"] - df["baseline"]).to_numpy()
        groups = df["account_id"].to_numpy()

        extractor = FeatureExtractor(n_pca_components=8)
        extractor.fit(df)  # unsupervised (caption PCA); no label information
        X = np.hstack([extractor.transform_df(df), df[["baseline"]].to_numpy()])
        feature_names = extractor.get_feature_names() + ["creator_baseline"]

        n_splits = min(5, len(np.unique(groups)))
        oof = np.zeros(len(y))
        for train_idx, val_idx in GroupKFold(n_splits=n_splits).split(X, y, groups):
            fold = _make_model(len(train_idx))
            fold.fit(X[train_idx], y[train_idx])
            oof[val_idx] = fold.predict(X[val_idx])

        absolute = df["baseline"].to_numpy() + oof
        metrics = {
            # Relative target: error vs the naive "every post is typical" prediction.
            "mae": float(np.mean(np.abs(y - oof))),
            "baseline_mae": float(np.mean(np.abs(y))),
            "within_creator_spearman": _within_creator_spearman(y, oof, groups),
            # Absolute engagement ranking across all posts.
            "spearman": float(spearmanr(df["log_er"], absolute)[0]),
            "baseline_spearman": float(spearmanr(df["log_er"], df["baseline"])[0]),
            "r2": float(1 - np.sum((y - oof) ** 2) / np.sum((y - y.mean()) ** 2)),
            "creators": int(len(np.unique(groups))),
            "cv": f"GroupKFold({n_splits}) by creator",
        }

        final_model = _make_model(len(df))
        final_model.fit(X, y)
        algorithm = "lightgbm_huber" if isinstance(final_model, lgb.LGBMRegressor) else "ridge"
        raw_importance = (
            final_model.feature_importances_ if algorithm != "ridge" else np.abs(final_model.coef_)
        )
        importances = dict(zip(feature_names, [float(v) for v in raw_importance]))

        # Cold-start baselines for creators with no history, by follower tier.
        df["tier"] = df["followers_count"].map(follower_tier)
        per_creator = df.groupby("account_id").agg(tier=("tier", "first"), base=("log_er", "median"))
        tier_baselines = per_creator.groupby("tier")["base"].median().to_dict()
        global_baseline = float(per_creator["base"].median())

        version = f"v_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}"
        bundle = {
            "target": TARGET,
            "model": final_model,
            "extractor": extractor,
            "feature_names": feature_names,
            "algorithm": algorithm,
            "version": version,
            "metrics": metrics,
            "tier_baselines": tier_baselines,
            "global_baseline": global_baseline,
            "training_rows_count": int(len(df)),
            "library_versions": _versions(),
        }
        artifact = f"global_{version}.joblib"
        joblib.dump(bundle, os.path.join(ARTIFACTS_DIR, artifact))
        row = register_model({
            "model_type": "global",
            "account_handle": None,
            "version": version,
            "algorithm": algorithm,
            "metrics": metrics,
            "feature_importances": importances,
            "artifact_path": artifact,
            "training_rows_count": int(len(df)),
        })

        return {
            "success": True,
            "model": row,
            "version": version,
            "algorithm": algorithm,
            "rows_used": int(len(df)),
            "metrics": metrics,
            "top_features": sorted(importances.items(), key=lambda x: x[1], reverse=True)[:5],
        }

    def train_personal_model(self, handle: str) -> dict:
        from predictor import load_global_bundle  # local import: predictor imports trainer lazily

        clean_handle = handle.lower().replace("@", "").strip()
        df = fetch_training_data(clean_handle)
        if len(df) < MIN_POSTS_FOR_PERSONAL:
            raise ValueError(
                f"@{clean_handle} has {len(df)} usable posts; a personal model needs at least "
                f"{MIN_POSTS_FOR_PERSONAL}. Predictions use the global model until then."
            )
        g_info, g_bundle = load_global_bundle(train_if_missing=True)
        if g_bundle.get("target") != TARGET:
            raise RuntimeError("The latest global model predates the relative-engagement design; retrain it first.")
        extractor, global_model = g_bundle["extractor"], g_bundle["model"]

        df["dt"] = pd.to_datetime(df["posted_at"], errors="coerce", utc=True)
        df = df.sort_values("dt").reset_index(drop=True)
        log_ers = log_er(df["target_engagement_rate"])
        n = len(df)
        cut = int(n * (1 - PERSONAL_HOLDOUT))

        # Holdout check on the newest posts, with a baseline from older posts only.
        base_train = creator_baseline(log_ers[:cut])
        X_post = extractor.transform_df(df)
        g_pred = global_model.predict(np.hstack([X_post, np.full((n, 1), base_train)]))
        Z = np.hstack([X_post[:, :16], g_pred.reshape(-1, 1)])
        y_rel = log_ers - base_train
        holdout_model = Ridge(alpha=10.0).fit(Z[:cut], y_rel[:cut])
        p_val, g_val, y_val = holdout_model.predict(Z[cut:]), g_pred[cut:], y_rel[cut:]
        personal_mae = float(np.mean(np.abs(y_val - p_val)))
        global_mae = float(np.mean(np.abs(y_val - g_val)))
        # Use the personal model only if it clearly beats the global model on this creator.
        blend_weight = 1.0 if personal_mae < 0.98 * global_mae else 0.0

        # Final personal model on all posts, relative to the full-history baseline.
        base_all = creator_baseline(log_ers)
        g_all = global_model.predict(np.hstack([X_post, np.full((n, 1), base_all)]))
        Z_all = np.hstack([X_post[:, :16], g_all.reshape(-1, 1)])
        personal_reg = Ridge(alpha=10.0).fit(Z_all, log_ers - base_all)

        metrics = {
            "mae": personal_mae,
            "global_mae_same_holdout": global_mae,
            "naive_mae_same_holdout": float(np.mean(np.abs(y_val))),
            "spearman": float(spearmanr(y_val, p_val)[0]) if len(y_val) > 2 else 0.0,
            "holdout_posts": int(n - cut),
            "blend_weight": blend_weight,
            "used": bool(blend_weight > 0),
        }

        version = f"v_personal_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}"
        bundle = {
            "target": TARGET,
            "personal_model": personal_reg,
            "global_version": g_info["version"],
            "blend_weight": blend_weight,
            "version": version,
            "sample_count": n,
            "algorithm": "ridge_residual",
            "metrics": metrics,
            "library_versions": _versions(),
        }
        artifact = f"personal_{clean_handle}_{version}.joblib"
        joblib.dump(bundle, os.path.join(ARTIFACTS_DIR, artifact))
        row = register_model({
            "model_type": "personal",
            "account_handle": clean_handle,
            "version": version,
            "algorithm": "ridge_residual",
            "metrics": metrics,
            "feature_importances": {"global_prediction_weight": blend_weight},
            "artifact_path": artifact,
            "training_rows_count": n,
        })

        return {
            "success": True,
            "model": row,
            "version": version,
            "handle": clean_handle,
            "rows_used": n,
            "blend_weight": blend_weight,
            "metrics": metrics,
        }
