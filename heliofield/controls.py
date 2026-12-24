"""Audit the held-out EUVI geometry controls, AUC decomposition and brightness ranks."""

import argparse
import json
import math
from pathlib import Path

SUPPORT_MASKS = ("G0", "G1", "G2", "G3")
EMISSION_MASKS = ("N85", "N90", "N95")
SCORE_METHODS = ("length", "network", "voxel")


def decompose_auc(off_pos, off_neg, in_pos, in_neg, inside_auc):
    """Exact off-limb ROC AUC for scores strictly positive inside U and zero outside.

    With a = in_pos / off_pos and b = in_neg / off_neg:
        A_all = a * (1 - b) + 0.5 * (1 - a) * (1 - b) + a * b * A_U.
    """
    if any(type(x) is not int or x < 0 for x in (off_pos, off_neg, in_pos, in_neg)):
        raise ValueError("counts must be non-negative integers")
    if off_pos == 0 or off_neg == 0 or in_pos > off_pos or in_neg > off_neg:
        raise ValueError("invalid support/off-limb population counts")
    if not (math.isfinite(inside_auc) and 0.0 <= inside_auc <= 1.0):
        raise ValueError("inside_auc must lie in [0, 1]")
    a = in_pos / off_pos
    b = in_neg / off_neg
    out_pos = off_pos - in_pos
    out_neg = off_neg - in_neg
    fixed_credit = in_pos * out_neg + 0.5 * out_pos * out_neg
    floor = a * (1.0 - b) + 0.5 * (1.0 - a) * (1.0 - b)
    return {
        "a": a,
        "b": b,
        "shared_pair_fraction": a * b,
        "fixed_pair_credit": fixed_credit,
        "fixed_auc_floor": floor,
        "off_limb_auc": floor + a * b * inside_auc,
    }


def check(data, metrics=None):
    """Verify every arithmetic, geometric and algebraic identity in controls.json."""
    def equal(name, reported, derived):
        if not math.isclose(reported, derived, rel_tol=1e-9, abs_tol=1e-12):
            raise ValueError(f"{name} mismatch: {reported} vs {derived}")

    def counts(*items):
        if any(type(x) is not int or x < 0 for x in items):
            raise ValueError("invalid integer count")

    if data["fit_views"] != ["AIA", "EUI"] or data["held_out"] != "EUVI":
        raise ValueError("unexpected holdout protocol")

    decomp = data["auc_decomposition"]
    p = decomp["off_limb_positive"]
    q = decomp["off_limb_negative"]
    p_u = decomp["support_positive"]
    q_u = decomp["support_negative"]
    counts(p, q, p_u, q_u)

    ref = decompose_auc(p, q, p_u, q_u, 0.0)
    equal("target_in_support_fraction", decomp["target_in_support_fraction"], ref["a"])
    equal("background_in_support_fraction", decomp["background_in_support_fraction"], ref["b"])
    equal("shared_pair_fraction", decomp["shared_pair_fraction"], ref["shared_pair_fraction"])
    equal("fixed_pair_credit", decomp["fixed_pair_credit"], ref["fixed_pair_credit"])
    equal("fixed_auc_floor", decomp["fixed_auc_floor"], ref["fixed_auc_floor"])

    def verify_masks(group, keys, monotonic=True):
        prev = None
        for key in keys:
            m = group[key]
            voxels, tp, fp, fn = m["voxels"], m["tp"], m["fp"], m["fn"]
            counts(voxels, tp, fp, fn)
            if voxels == 0 or tp + fp == 0 or tp + fn != p:
                raise ValueError(f"invalid mask counts for {key}")
            equal(f"{key} precision", m["precision"], tp / (tp + fp))
            equal(f"{key} recall", m["recall"], tp / (tp + fn))
            equal(f"{key} iou", m["iou"], tp / (tp + fp + fn))
            if monotonic and prev is not None:
                if voxels < prev["voxels"] or tp < prev["tp"] or fp < prev["fp"]:
                    raise ValueError(f"non-nested mask progression at {key}")
            prev = m

    support_masks = data["support_masks"]
    emission_masks = data["emission_masks"]
    verify_masks(support_masks, SUPPORT_MASKS, monotonic=True)
    verify_masks(emission_masks, EMISSION_MASKS, monotonic=True)

    g3 = support_masks["G3"]
    if (g3["tp"], g3["fp"]) != (p_u, q_u):
        raise ValueError("G3 counts must match auc_decomposition support counts")

    for name in SCORE_METHODS:
        row = data["scores"][name]
        off = row["off_limb"]
        ins = row["inside_support"]
        if (off["positive"], off["negative"]) != (p, q):
            raise ValueError(f"{name} off-limb population mismatch")
        if (ins["positive"], ins["negative"]) != (p_u, q_u):
            raise ValueError(f"{name} inside-support population mismatch")
        if not (0.0 <= off["pair_credit"] <= p * q and 0.0 <= ins["pair_credit"] <= p_u * q_u):
            raise ValueError(f"{name} pair credit out of bounds")
        equal(f"{name} off_limb auc", off["auc"], off["pair_credit"] / (p * q))
        equal(f"{name} inside_support auc", ins["auc"], ins["pair_credit"] / (p_u * q_u))
        for split_name, block in (("off_limb", off), ("inside_support", ins)):
            if not (math.isfinite(block["ap"]) and 0.0 <= block["ap"] <= 1.0):
                raise ValueError(f"{name} {split_name} AP out of range")
        # Exact ROC-AUC decomposition: off-limb credit = fixed geometric credit + inside credit.
        equal(f"{name} decomposed pair_credit", off["pair_credit"],
              ref["fixed_pair_credit"] + ins["pair_credit"])
        equal(f"{name} decomposed auc", off["auc"],
              decompose_auc(p, q, p_u, q_u, ins["auc"])["off_limb_auc"])
        expected_pixels = {"support": p_u + q_u, "target": p, "accessible_target": p_u}
        for subset, count in expected_pixels.items():
            sp = row["spearman"][subset]
            if sp["pixels"] != count or not (math.isfinite(sp["rho"]) and -1.0 <= sp["rho"] <= 1.0):
                raise ValueError(f"{name} invalid Spearman entry for {subset}")

    shifts = data["registration_shifts"]
    for key in SUPPORT_MASKS:
        for radius in (1, 2, 3):
            entry = shifts[key][str(radius)]
            n_places = (2 * radius + 1) ** 2
            counts(entry["placements"], entry["n90_better"])
            if entry["placements"] != n_places or entry["n90_better"] > n_places:
                raise ValueError(f"invalid shift count for {key} radius {radius}")
            if not (math.isfinite(entry["min_delta_iou"]) and math.isfinite(entry["max_delta_iou"])
                    and entry["min_delta_iou"] <= entry["max_delta_iou"]):
                raise ValueError(f"invalid shift delta bounds for {key} radius {radius}")

    if metrics is not None:
        h = metrics["holdout"]
        if data["holdout_step"] != metrics["holdout_step"]:
            raise ValueError("holdout step disagrees with metrics.json")
        if data["scores"]["network"]["off_limb"]["pair_credit"] != h["off_limb"]["pair_credit"]:
            raise ValueError("network off-limb pair credit disagrees with metrics.json")
        equal("metrics off_limb auc", data["scores"]["network"]["off_limb"]["auc"], h["off_limb"]["auc"])
        for m_key, c_row in (("support", g3), ("85", emission_masks["N85"]),
                             ("90", emission_masks["N90"]), ("95", emission_masks["N95"])):
            ref_m = h["silhouettes"][m_key]
            if any(c_row[k] != ref_m[k] for k in ("tp", "fp", "fn")):
                raise ValueError(f"mask {m_key} counts disagree with metrics.json")
            equal(f"metrics {m_key} iou", c_row["iou"], ref_m["iou"])

    return {
        "shared_pair_pct": 100.0 * ref["shared_pair_fraction"],
        "fixed_auc_floor": ref["fixed_auc_floor"],
        "rho_gain_accessible": (data["scores"]["network"]["spearman"]["accessible_target"]["rho"]
                                - data["scores"]["length"]["spearman"]["accessible_target"]["rho"]),
    }


def load_controls(root=Path("results")):
    data = json.loads((root / "controls.json").read_text(encoding="utf-8"))
    metrics_path = root / "metrics.json"
    metrics = json.loads(metrics_path.read_text(encoding="utf-8")) if metrics_path.exists() else None
    summary = check(data, metrics)
    return data, summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path, nargs="?", default=Path("results/controls.json"))
    parser.add_argument("--metrics", type=Path, default=Path("results/metrics.json"))
    args = parser.parse_args()
    data = json.loads(args.report.read_text(encoding="utf-8"))
    metrics = json.loads(args.metrics.read_text(encoding="utf-8")) if args.metrics.exists() else None
    summary = check(data, metrics)
    print("Geometry-control and AUC-decomposition checks passed (no checkpoint or data loaded)")
    print(f"Shared inside-support pair share: {summary['shared_pair_pct']:.2f}%  "
          f"(A_all = {summary['fixed_auc_floor']:.6f} + {summary['shared_pair_pct'] / 100:.6f} * A_U)")
    print("\nMask   Voxels    Area   Hits   Prec    Rec      IoU")
    for group, keys in ((data["support_masks"], SUPPORT_MASKS),
                        (data["emission_masks"], EMISSION_MASKS)):
        for k in keys:
            m = group[k]
            print(f"{k:4}   {m['voxels']:6d}   {m['tp'] + m['fp']:5d}  {m['tp']:5d}  "
                  f"{m['precision']:.3f}  {m['recall']:.3f}   {m['iou']:.4f}")
    print("\nScore     Off-AUC  Off-AP   U-AUC   U-AP   rho(U)  rho(T)  rho(U&T)")
    for k in SCORE_METHODS:
        s = data["scores"][k]
        print(f"{k:8}  {s['off_limb']['auc']:.5f}   {s['off_limb']['ap']:.3f}   "
              f"{s['inside_support']['auc']:.3f}  {s['inside_support']['ap']:.3f}    "
              f"{s['spearman']['support']['rho']:.3f}   {s['spearman']['target']['rho']:.3f}     "
              f"{s['spearman']['accessible_target']['rho']:.3f}")


if __name__ == "__main__":
    main()
