"""Check the published aggregate metrics with the Python standard library alone."""

import argparse
import json
import math
from pathlib import Path


def check(data):
    def equal(name, reported, derived):
        if not math.isclose(reported, derived, rel_tol=1e-9, abs_tol=1e-12):
            raise ValueError(f"{name} mismatch: {reported} vs {derived}")

    def counts(*items):
        if any(type(x) is not int or x < 0 for x in items):
            raise ValueError("invalid pixel count")

    if data["fit_views"] != ["AIA", "EUI"] or data["held_out"] != "EUVI":
        raise ValueError("unexpected holdout protocol")
    if "selection" in data:
        for mode, key in (("pair", "holdout_step"), ("triple", "triple_step")):
            trace = data["selection"][mode]
            if [v["step"] for v in trace] != list(range(100, data["steps"] + 1, 100)):
                raise ValueError("incomplete validation history")
            if not all(math.isfinite(v["loss"]) and v["loss"] >= 0 for v in trace):
                raise ValueError("invalid validation loss")
            chosen = min((v for v in trace if v["step"] >= 400), key=lambda v: v["loss"])
            if data[key] != chosen["step"]:
                raise ValueError("checkpoint does not minimize eligible validation loss")
    test = data["holdout"]
    rank = test["off_limb"]
    p, q = rank["positive"], rank["negative"]
    counts(p, q)
    if p * q == 0 or not 0 <= rank["pair_credit"] <= p * q:
        raise ValueError("invalid ROC pair counts")
    equal("ROC AUC", rank["auc"], rank["pair_credit"] / (p * q))
    masks = test["silhouettes"]
    for label in ("support", "85", "90", "95"):
        m = masks[label]
        tp, fp, fn = m["tp"], m["fp"], m["fn"]
        counts(tp, fp, fn)
        if tp + fn != p:
            raise ValueError("all reference target pixels must be off limb for this event")
        equal(label, m["iou"], tp / (tp + fp + fn))
    for name in ("AIA", "EUVI", "EUI"):
        v = data["validation"][name]
        counts(v["pixels"])
        if v["pixels"] == 0 or v["energy"] <= 0 or v["sse"] < 0:
            raise ValueError("invalid error statistics")
        equal(name, v["nrmse"], math.sqrt(v["sse"] / v["energy"]))
    return 100 * (masks["90"]["iou"] - masks["support"]["iou"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path, nargs="?", default=Path("results/retraining.json"))
    data = json.loads(parser.parse_args().report.read_text(encoding="utf-8"))
    gain = check(data)
    test = data["holdout"]
    print("Aggregate checks passed (no checkpoint or observation data loaded)")
    print(f"EUVI off-limb ROC AUC  {test['off_limb']['auc']:.4f}")
    for name, m in test["silhouettes"].items():
        print(f"EUVI IoU {name:>8}     {m['iou']:.4f}")
    print(f"IoU change at 90%    {gain:+.2f} percentage points")
    for name, v in data["validation"].items():
        print(f"{name:4} validation NRMSE {v['nrmse']:.4f}  (n={v['pixels']})")


if __name__ == "__main__":
    main()
