"""Training data from local scraped storage (storage/profiles, storage/posts)."""

import json
import os
from pathlib import Path
from config import LOCAL_STORAGE_DIR
import pandas as pd

def _clean_handle(handle: str) -> str:
    h = (handle or "").lower().replace("@", "").strip()
    return h if h and Path(h).name == h and "\\" not in h else ""


def _int_or_none(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def load_local_rows(handles: list = None) -> list:
    """Posts from local scraped storage (storage/posts + storage/profiles)."""
    posts_dir = Path(LOCAL_STORAGE_DIR) / "posts"
    profiles_dir = Path(LOCAL_STORAGE_DIR) / "profiles"
    names = [_clean_handle(h) for h in handles] if handles else [p.stem for p in posts_dir.glob("*.json")]
    rows = []
    for handle in filter(None, names):
        try:
            profile = json.loads((profiles_dir / f"{handle}.json").read_text(encoding="utf-8"))
            posts = json.loads((posts_dir / f"{handle}.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if not isinstance(profile, dict) or not isinstance(posts, list):
            continue
        followers = _int_or_none(profile.get("followers_count") or profile.get("followersCount"))
        if not followers or followers <= 0:
            continue
        for post in posts:
            if not isinstance(post, dict) or not post.get("shortcode"):
                continue
            likes = _int_or_none(post.get("likesCount", post.get("likes_count")))
            comments = _int_or_none(post.get("commentsCount", post.get("comments_count")))
            if likes is None or comments is None:
                continue
            rows.append({
                "post_id": post.get("id") or f"local-{handle}-{post['shortcode']}",
                "account_id": handle,
                "handle": handle,
                "shortcode": post["shortcode"],
                "media_type": post.get("mediaType") or post.get("media_type") or "image",
                "caption": post.get("caption") or "",
                "hashtags": post.get("hashtags") or [],
                "mentions": post.get("mentions") or [],
                "posted_at": post.get("postedAt") or post.get("posted_at"),
                "carousel_size": post.get("carouselSize") or post.get("carousel_size") or 0,
                "likes_count": likes,
                "comments_count": comments,
                "followers_count": followers,
                "target_engagement_rate": float(likes + comments) / float(followers),
            })
    return rows


def fetch_training_data(handle: str = None) -> pd.DataFrame:
    """Training rows from local scraped storage, deduplicated by shortcode.

    `account_id` is the handle, so cross-validation groups each creator together.
    """
    clean = _clean_handle(handle) if handle else None
    if handle and not clean:
        return pd.DataFrame()
    rows = load_local_rows([clean] if clean else None)
    if not rows:
        return pd.DataFrame()
    df = pd.DataFrame(rows).drop_duplicates(subset=["shortcode"], keep="last")
    return df.reset_index(drop=True)


def creator_history(handle: str) -> dict:
    """What prediction needs about a creator: followers, past engagement, last post time."""
    df = fetch_training_data(handle)
    profile_followers = None
    try:
        profile = json.loads((Path(LOCAL_STORAGE_DIR) / "profiles" / f"{_clean_handle(handle)}.json").read_text(encoding="utf-8"))
        profile_followers = _int_or_none(profile.get("followers_count") or profile.get("followersCount"))
    except (OSError, ValueError):
        pass
    if df.empty:
        return {"followers": profile_followers, "engagement_rates": [], "last_posted_at": None}
    dates = pd.to_datetime(df["posted_at"], errors="coerce", utc=True).dropna()
    return {
        "followers": int(df["followers_count"].iloc[-1]) or profile_followers,
        "engagement_rates": df["target_engagement_rate"].astype(float).tolist(),
        "last_posted_at": dates.max() if len(dates) else None,
    }
