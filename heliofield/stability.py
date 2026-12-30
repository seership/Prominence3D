"""Run or audit the paired-view sensitivity study, without saving fitted weights."""

import argparse
import csv
import io
import json
import math
import statistics
from pathlib import Path

SEEDS = (7, 42, 137, 304, 1024)
LEVELS = ("support", "85", "90", "95")


def summarize(records):
    """Validate all denominators before comparing fits of one fixed event."""
    if sorted(r["seed"] for r in records) != list(SEEDS):
        raise ValueError("expected one result per preselected seed")
    reference = records[0]
    baseline = reference["silhouettes"]["support"]
    for r in records:
        if r["step"] not in range(400, 1601, 100):
            raise ValueError("invalid selection step")
        if not (math.isfinite(r["selection_loss"]) and r["selection_loss"] >= 0):
            raise ValueError("invalid validation loss")
        rank = r["off_limb"]
        pos, neg = rank["positive"], rank["negative"]
        if (pos, neg) != (779, 41017):
            raise ValueError("inconsistent off-limb population")
        if not (0 <= rank["auc"] <= 1 and
                math.isclose(rank["pair_credit"] / (pos * neg), rank["auc"])):
            raise ValueError("inconsistent AUC")
        if r["silhouettes"]["support"] != baseline:
            raise ValueError("geometry must be fixed across seeds")
        for key in LEVELS:
            row = r["silhouettes"][key]
            tp, fp, fn = (row[k] for k in ("tp", "fp", "fn"))
            if any(type(x) is not int or x < 0 for x in (tp, fp, fn)):
                raise ValueError("invalid confusion counts")
            if tp + fn != pos or tp > baseline["tp"] or fp > baseline["fp"]:
                raise ValueError("unexpected reference or silhouette outside support")
            if not math.isclose(tp / (tp + fp + fn), row["iou"]):
                raise ValueError("inconsistent IoU")

    def stats(values):
        return {"mean": statistics.mean(values), "sd": statistics.stdev(values),
                "min": min(values), "max": max(values)}

    scores = {level: stats([r["silhouettes"][level]["iou"] for r in records])
              for level in LEVELS[1:]}
    return {"baseline": baseline["iou"], "iou": scores,
            "auc": stats([r["off_limb"]["auc"] for r in records]),
            "above_baseline_90": sum(r["silhouettes"]["90"]["iou"] > baseline["iou"]
                                     for r in records)}


def train_runs(folder):
    """Hold the preprocessing, split, evaluation camera and optimizer budget fixed."""
    import torch
    from .evaluation import holdout
    from .field import Field
    from .rays import Frame, Grid, PAIR
    from .train import fit

    torch.set_num_threads(2)
    grid = Grid.read(folder, pair=True)
    training = [Frame.read(folder, v) for v in PAIR]
    for seed in SEEDS:
        best, _ = fit(grid, training, steps=1600, seed=seed)
        model = Field(grid, 1.0)
        model.load_state_dict(best["state"])
        scores, _, _ = holdout(model.eval(), grid, Frame.read(folder, "EUVI"))
        yield {"seed": seed, "step": best["step"], "selection_loss": best["loss"], **scores}


def load_runs(root=Path("results")):
    """Cross-check the original run and the replay at seed 304."""
    data = json.loads((root / "seeds.json").read_text(encoding="utf-8"))
    original = json.loads((root / "retraining.json").read_text(encoding="utf-8"))
    if data["steps"] != 1600 or data["fit_views"] != ["AIA", "EUI"] or data["held_out"] != "EUVI":
        raise ValueError("experiment protocol mismatch")
    runs = data["runs"]
    stats = summarize(runs)
    repeat = next(r for r in runs if r["seed"] == 304)
    if (original["seed"] != 304 or repeat["step"] != original["holdout_step"] or
            any(repeat[key] != original["holdout"][key] for key in ("silhouettes", "off_limb"))):
        raise ValueError("seed 304 does not match the published holdout")
    return runs, stats


def threshold_csv(runs):
    """Return one row per seed and cutoff, with support as the common reference."""
    stream = io.StringIO()
    writer = csv.writer(stream, lineterminator="\n")
    writer.writerow(["seed", "step", "cutoff_percent", "tp", "fp", "fn", "iou",
                     "support_iou", "iou_delta_pp"])
    for run in runs:
        baseline = run["silhouettes"]["support"]["iou"]
        for level in LEVELS[1:]:
            row = run["silhouettes"][level]
            writer.writerow([run["seed"], run["step"], level, row["tp"], row["fp"],
                             row["fn"], f"{row['iou']:.8f}", f"{baseline:.8f}",
                             f"{100 * (row['iou'] - baseline):.6f}"])
    return stream.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--csv", action="store_true", help="print per-run threshold scores")
    mode.add_argument("--train", type=Path, metavar="DIR",
                      help="fit on prepared private observations and print JSON")
    args = parser.parse_args()
    if args.train is not None:
        runs = list(train_runs(args.train))
        summarize(runs)
        print(json.dumps({"fit_views": ["AIA", "EUI"], "held_out": "EUVI", "steps": 1600,
                          "runs": runs}, indent=2, allow_nan=False))
        return
    runs, stats = load_runs()
    if args.csv:
        print(threshold_csv(runs), end="")
        return
    print("Same eruption, five training seeds. Sample SD measures run-to-run spread.")
    print("Seed    Step    IoU@85   IoU@90   IoU@95   ROC AUC")
    for row in runs:
        values = [row["silhouettes"][key]["iou"] for key in LEVELS[1:]]
        scores = "   ".join(f"{x:.4f}" for x in [*values, row["off_limb"]["auc"]])
        print(f"{row['seed']:4}    {row['step']:4}    {scores}")
    iou = stats["iou"]["90"]
    print(f"IoU@90  {iou['mean']:.4f} (SD {iou['sd']:.4f}), geometry {stats['baseline']:.4f}")
    print(f"Better than geometry at 90% in {stats['above_baseline_90']}/{len(runs)} runs.")


if __name__ == "__main__":
    main()
