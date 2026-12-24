import math
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd

from db import creator_history
from registry import artifact_file, latest_model, log_prediction
from trainer import TARGET, creator_baseline, follower_tier, log_er

MIN_POSTS_FOR_OWN_BASELINE = 3
_bundle_cache = {}


def _load_artifact(model: dict) -> dict:
    path = artifact_file(model)
    if path not in _bundle_cache:
        _bundle_cache[path] = joblib.load(path)
    return _bundle_cache[path]


def load_global_bundle(train_if_missing: bool = False):
    """Latest global model: (registry row, loaded bundle)."""
    info = latest_model("global")
    if info is None and train_if_missing:
        from trainer import ModelTrainer
        ModelTrainer().train_global_model()
        info = latest_model("global")
    if info is None:
        raise RuntimeError("No global model has been trained yet.")
    return info, _load_artifact(info)


def _personal_bundle(handle: str, global_version: str):
    """A personal model only if it is in the current design, built on the current
    global model, and passed its own holdout check (blend_weight > 0)."""
    info = latest_model("personal", handle)
    if info is None:
        return None, None
    bundle = _load_artifact(info)
    if bundle.get("target") != TARGET or bundle.get("global_version") != global_version:
        return None, None  # stale: trained for an older global model or design
    if not bundle.get("blend_weight"):
        return None, None
    return info, bundle


class Predictor:
    def predict(self, handle: str, caption: str = "", media_type: str = "image", planned_time: str = None) -> dict:
        clean_handle = handle.lower().replace("@", "").strip()
        g_info, g_bundle = load_global_bundle(train_if_missing=True)
        if g_bundle.get("target") != TARGET:
            raise RuntimeError(
                f"Global model {g_info['version']} predates the relative-engagement design. "
                "Retrain it with POST /train/global."
            )

        history = creator_history(clean_handle)
        followers = history["followers"]
        rates = history["engagement_rates"]
        if len(rates) >= MIN_POSTS_FOR_OWN_BASELINE:
            baseline = creator_baseline(log_er(rates))
            baseline_note = f"your typical engagement across {len(rates)} posts"
        else:
            tier = follower_tier(followers)
            baseline = float(g_bundle["tier_baselines"].get(tier, g_bundle["global_baseline"]))
            baseline_note = f"typical engagement for {tier} creators (you have {len(rates)} posts on record)"

        planned_dt = pd.to_datetime(planned_time, errors="coerce", utc=True) if planned_time else None
        if planned_dt is not None and pd.isna(planned_dt):
            planned_dt = None
        last = history["last_posted_at"]
        reference = planned_dt if planned_dt is not None else datetime.now(timezone.utc)
        days_since_prev = 1.0
        if last is not None:
            days_since_prev = float(min(max((reference - last).total_seconds() / 86400.0, 0.0), 365.0))

        post_input = {
            "caption": caption,
            "media_type": media_type,
            "posted_at": planned_dt.isoformat() if planned_dt is not None else None,
            "hashtags": [t.lstrip("#") for t in caption.split() if t.startswith("#")],
            "mentions": [m.lstrip("@") for m in caption.split() if m.startswith("@")],
            "carousel_size": 2 if media_type == "carousel" else 0,
            "days_since_prev": days_since_prev,
        }
        x_post = g_bundle["extractor"].transform_single(post_input, account_followers=followers or 1000)
        relative = float(g_bundle["model"].predict(np.append(x_post, baseline).reshape(1, -1))[0])
        model_id, model_used = g_info["id"], f"global_{g_info['algorithm']}_{g_info['version']}"

        p_info, p_bundle = _personal_bundle(clean_handle, g_info["version"])
        if p_bundle:
            z = np.append(x_post[:16], relative).reshape(1, -1)
            personal = float(p_bundle["personal_model"].predict(z)[0])
            w = float(p_bundle["blend_weight"])
            relative = w * personal + (1 - w) * relative
            model_id, model_used = p_info["id"], f"personal_{p_info['version']}"

        multiplier = math.exp(relative)
        typical = math.exp(baseline)
        predicted = typical * multiplier
        m = g_bundle["metrics"]
        confidence_note = (
            f"Predicted vs {baseline_note}: {'+' if multiplier >= 1 else ''}{(multiplier - 1) * 100:.0f}%. "
            f"The model ranks a creator's posts with Spearman {m['within_creator_spearman']:.2f} on unseen "
            f"creators (0 = no skill), so treat this as a directional estimate."
        )

        result = {
            "predicted_engagement_rate": predicted,
            "typical_engagement_rate": typical,
            "relative_to_typical": multiplier - 1,
            "model_id": model_id,
            "model_used": model_used,
            "confidence_note": confidence_note,
            "top_features": {
                "caption_length": len(caption),
                "media_type": media_type,
                "hashtags": len(post_input["hashtags"]),
                "followers": followers,
                "days_since_prev_post": round(days_since_prev, 1),
            },
        }

        try:
            log_prediction({
                "model_id": model_id,
                "handle": clean_handle,
                "input_features": {"caption": caption, "media_type": media_type,
                                   "planned_time": planned_time, "followers": followers},
                "predicted_engagement_rate": predicted,
                "relative_to_typical": multiplier - 1,
                "model_used": model_used,
            })
        except OSError as e:
            print(f"Warning: failed to log prediction: {e}")

        return result
