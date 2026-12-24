# Engagement Model: Design and Honest Evaluation

This document describes the post-engagement model in `services/ml` as it is implemented and evaluated, including its limits.

## What it predicts

The model predicts how a post will perform **relative to the creator's typical post**, not an absolute engagement rate.

- **Engagement rate (ER):** (likes + comments) / followers.
- **Target:** `relative_log_engagement` = log(ER) − creator baseline.
- **Creator baseline:** the median log(ER) of the creator's *other* posts. This is a leave-one-out median, so the label never leaks into the feature.
- **Shown to the user:** a predicted ER = typical ER × exp(predicted relative). Next to it is "relative to typical", for example "−10% vs your usual post".

### Why relative and not absolute

An absolute-ER model mostly learns "big accounts get low ER, small accounts get high ER". Follower count alone explains that.

- The earlier absolute model had a global Spearman of 0.57.
- Simply predicting each creator's own median scored 0.80.

Modelling the difference from the creator's own baseline forces the model to learn something about the post itself.

## Data and training

| | |
| --- | --- |
| Rows | 14,841 posts with known followers (de-duplicated by shortcode) |
| Creators | 1,167, each with at least 5 posts |
| Algorithm | LightGBM, Huber loss (robust to viral outliers) |
| Validation | `GroupKFold(5)` **by creator**: every test fold contains only creators the model never saw |
| Features | 16 post/creator features + 8 PCA components of MiniLM caption embeddings (24 total) |
| Personal models | Ridge residual correction per creator (30+ posts), used only if its holdout MAE beats the global model's by 2% or more |
| Cold start | Follower-tier median ER when a creator has no history |

## Results (global model `v_20261224_184130`)

| Metric | Model | Baseline (creator median) |
| --- | --- | --- |
| MAE, log units | **1.009** | 1.048 |
| Spearman across all posts | **0.815** | 0.796 |
| Spearman *within* a creator | **0.281** | 0 (constant per creator) |
| R² on the relative target | 0.074 | 0 |

### How to read this

- **Ranking creators (0.815) is mostly the baseline's doing.** The creator median alone reaches 0.796, and the model adds only a little.
- **Ranking one creator's own posts (0.281) is the model's real contribution.**
  - The baseline cannot rank a creator's posts at all, since it predicts the same value for every post.
  - The model ranks them with a modest but clearly positive correlation.
  - For a creator, that means "this caption/format/time is somewhat more likely to beat your usual post". It is not a precise forecast.
- **The low R² is expected.** Post-level engagement is dominated by things the model cannot see: the image or video itself, trends on the day, algorithmic distribution. The UI therefore shows predictions as relative to the creator's typical post, with a confidence note, and never as a guarantee.

### Most influential features (LightGBM split counts)

| Rank | Feature | Splits |
| --- | --- | --- |
| 1 | `creator_baseline` | 1697 |
| 2 | `days_since_prev_post` | 917 |
| 3 | `log_followers` | 661 |

The 8 caption-embedding components follow, each with 380–550 splits. `is_reel` has zero splits because reels are already captured by `is_video`.

## Decisions and their reasons

- **Reel views are not a feature.** Views are an *outcome*: they don't exist before a post is published, so they can't be used to predict it. They are also only available for reels, so using them to compare formats would be biased.
- **Personal models are optional.** Cristiano's personal model, for example, did not beat the global model on holdout (MAE 0.5257 vs 0.5281 is within the 2% gate), so the system falls back to the global model. This is reported as `model_used`.
- **Rows stay aligned.** `FeatureExtractor.transform_df` returns rows in the caller's order. An earlier version returned them sorted, which silently misaligned features and labels. `services/ml/tests/test_ml.py` guards against this.
- **Models retrain automatically.** The API retrains the global model weekly when newer post data exists (`apps/api/src/services/maintenance.ts`).

## What would improve it

1. More posts per creator: the within-creator signal grows with history.
2. Image or video content features, for example the local vision model's description of the media. Captions are only a proxy for content.
3. Audience-timezone features once reliable location data is available.
