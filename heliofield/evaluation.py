"""Report separate within-camera validation and unseen-camera localization metrics."""

import numpy as np
import torch
from scipy import ndimage
from scipy.stats import rankdata, spearmanr

from .field import Bundle
from .rays import PAIR, VIEWS


def overlap(predicted, target):
    tp = int((predicted & target).sum())
    fp = int((predicted & ~target).sum())
    fn = int((~predicted & target).sum())
    if tp + fp + fn == 0:
        raise ValueError("undefined IoU for two empty masks")
    return {"tp": tp, "fp": fp, "fn": fn, "iou": tp / (tp + fp + fn)}


def ranking(scores, labels):
    """Mann–Whitney form of ROC AUC, giving ties half credit."""
    p, q = int(labels.sum()), int((~labels).sum())
    if not p or not q or not np.isfinite(scores).all():
        raise ValueError("AUC requires finite scores and two classes")
    rank_sum = float(rankdata(scores, method="average")[labels].sum())
    wins = rank_sum - p * (p + 1) / 2
    return {"positive": p, "negative": q, "pair_credit": wins, "auc": wins / (p * q)}


def average_precision(scores, labels):
    """Stepwise average precision, grouping tied scores at each threshold."""
    labels = np.asarray(labels, dtype=bool)
    scores = np.asarray(scores, dtype=np.float64)
    p = int(labels.sum())
    if p == 0 or not np.isfinite(scores).all():
        raise ValueError("average precision requires finite scores and positives")
    order = np.argsort(-scores, kind="mergesort")
    sorted_scores = scores[order]
    sorted_labels = labels[order]
    distinct = np.r_[np.flatnonzero(np.diff(sorted_scores)), len(sorted_scores) - 1]
    tps = np.cumsum(sorted_labels)[distinct]
    prec = tps / (distinct + 1)
    rec = tps / p
    d_rec = np.diff(np.r_[0.0, rec])
    return float(np.sum(d_rec * prec))


def brightness_rank(scores, observed):
    """Spearman rank correlation between predicted scores and signed differences."""
    scores = np.asarray(scores, dtype=np.float64)
    observed = np.asarray(observed, dtype=np.float64)
    if len(scores) < 2 or not (np.isfinite(scores).all() and np.isfinite(observed).all()):
        raise ValueError("Spearman rank requires at least two finite observations")
    return {"pixels": len(scores), "rho": float(spearmanr(scores, observed).statistic)}


def error(pred, truth):
    truth = truth.astype(np.float64)
    sse = float(np.sum((pred - truth) ** 2))
    energy = float(np.sum(truth ** 2))
    if energy == 0:
        raise ValueError("zero reference energy")
    return {"pixels": len(truth), "sse": sse, "energy": energy,
            "nrmse": (sse / energy) ** 0.5}


def components(volume, fraction):
    """Smallest high-emission set reaching fraction, then a 6-connected filter."""
    values = np.sort(volume[volume > 0].astype(np.float64))[::-1]
    if not values.size or not 0 < fraction <= 1:
        raise ValueError("empty emission or invalid cumulative fraction")
    cumulative = values.cumsum()
    threshold = values[np.searchsorted(cumulative, fraction * cumulative[-1])]
    labels, _ = ndimage.label(volume >= threshold)
    mass = np.bincount(labels.ravel(), weights=volume.ravel())
    mass[0] = 0
    keep = np.flatnonzero(mass >= 0.05 * cumulative[-1])
    return np.isin(labels, keep if len(keep) else [mass.argmax()])


@torch.no_grad()
def field_volume(model, grid):
    xyz = torch.from_numpy(grid.centers())
    volume = np.zeros_like(grid.mask, dtype=np.float32)
    volume[grid.mask] = torch.cat([model(chunk) for chunk in xyz.split(8192)]).numpy()
    return volume


def validation(model, grid, frames):
    if grid.views != VIEWS or model.views != VIEWS:
        raise ValueError("three-camera reconstruction required")
    predictions, scores = {}, {}
    for name in VIEWS:
        f = frames[name]
        pred = Bundle(f, grid).render(model)
        selected = f.target & f.valid & f.validation(pair=False)
        scores[name] = error(pred[selected], f.delta[selected])
        predictions[name] = pred
    return scores, predictions


def holdout(model, grid, euvi):
    if model.views != PAIR or grid.views != PAIR or euvi.name != "EUVI":
        raise ValueError("EUVI must be absent from the field and the support")
    volume = field_volume(model, grid)
    levels = (85, 90, 95)
    regions = tuple(components(volume, level / 100) for level in levels)
    bundle = Bundle(euvi, grid, regions)
    pred = bundle.render(model)
    off = euvi.impact > 1.0
    masks = dict(zip(("support", "85", "90", "95"), bundle.hits, strict=True))
    scores = {"off_limb": ranking(pred[off], euvi.target[off]),
              "silhouettes": {k: overlap(m, euvi.target) for k, m in masks.items()}}
    return scores, pred, masks
