"""Fit an emission field to prepared observations. No file writes unless run as a CLI."""

import argparse
from pathlib import Path

import numpy as np
import torch

from .field import Bundle, Field, discrepancy
from .rays import PAIR, Frame, Grid


def pools(bundle, pair):
    f = bundle.frame
    val = f.validation(pair)
    good = f.valid & bundle.hits[0]
    groups = tuple(np.flatnonzero(good & fold & region)
                   for fold in (~val, val) for region in (f.target, ~f.target))
    if any(len(g) == 0 for g in groups):
        raise ValueError(f"{f.name} needs on- and off-target rays in both folds")
    return groups


def regularizer(model, centers):
    ids = torch.randint(len(centers), (512,))
    x = centers[ids] + (torch.rand(512, 3) - 0.5) * model.pitch
    relative = model(x.requires_grad_()) / model.unit
    slope, = torch.autograd.grad(relative.log1p().sum(), x, create_graph=True)
    tv = (1 + slope.square().sum(1)).sqrt().mean() - 1
    return 3e-4 * tv + 8e-4 * relative.mean() + 0.01 * model.log_gain.square().sum()


@torch.no_grad()
def score(model, bundles, groups):
    """Use only the training cameras for checkpoint selection."""
    total = 0.0
    for b, (_, _, pos, neg) in zip(bundles, groups, strict=True):
        for ids, weight in ((pos, 0.65), (neg, 0.35)):
            pred = torch.cat([b.integrate(model, ids[i:i+192], 128)
                              for i in range(0, len(ids), 192)])
            total += weight * float(discrepancy(pred, b.y[ids]).mean())
    return total / len(bundles)


def fit(grid, frames, steps=1600, seed=304):
    """Fit on CPU and return the best validation checkpoint and selection history."""
    if steps < 1 or tuple(f.name for f in frames) != grid.views:
        raise ValueError("positive step count and matching training cameras required")
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    bundles = [Bundle(f, grid) for f in frames]
    groups = [pools(b, grid.views == PAIR) for b in bundles]
    y = np.concatenate([b.frame.delta[g[0]] for b, g in zip(bundles, groups, strict=True)])
    length = np.concatenate([b.length[g[0]].numpy()
                             for b, g in zip(bundles, groups, strict=True)])
    unit = np.median(y) / np.median(length)
    if not np.isfinite(unit) or unit <= 0:
        raise ValueError("expected positive median signal on target training rays")
    model = Field(grid, unit)
    centers = torch.from_numpy(grid.centers()).float()
    opt = torch.optim.Adam(model.parameters(), lr=3e-4)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt, steps, eta_min=3e-5)
    best, history = None, []
    per_view = 192 // len(bundles)
    positives = round(0.65 * per_view)
    for step in range(1, steps + 1):
        opt.zero_grad(set_to_none=True)
        for b, (target, other, _, _) in zip(bundles, groups, strict=True):
            ids = np.r_[rng.choice(target, positives), rng.choice(other, per_view - positives)]
            pred = b.integrate(model, ids, 96, jitter=True)
            loss = discrepancy(pred, b.y[ids])
            mix = 0.65 * loss[:positives].mean() + 0.35 * loss[positives:].mean()
            (mix / len(bundles)).backward()
        regularizer(model, centers).backward()
        opt.step()
        schedule.step()
        if step % 100 == 0 or step == steps:
            value = score(model, bundles, groups)
            if not np.isfinite(value):
                raise FloatingPointError("non-finite validation loss")
            history.append({"step": step, "loss": value})
            if step >= min(steps, 400) and (best is None or value < best["loss"]):
                best = {"step": step, "loss": value, "views": grid.views,
                        "state": {k: v.detach().clone() for k, v in model.state_dict().items()}}
    best["grid"] = grid.fingerprint()
    return best, history


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path, help="directory of prepared camera and grid files")
    parser.add_argument("--pair", action="store_true", help="exclude EUVI entirely")
    parser.add_argument("--steps", type=int, default=1600)
    parser.add_argument("--seed", type=int, default=304)
    parser.add_argument("--out", type=Path, default=Path("runs"))
    args = parser.parse_args()
    torch.set_num_threads(2)
    grid = Grid.read(args.data, args.pair)
    cameras = [Frame.read(args.data, name) for name in grid.views]
    checkpoint, history = fit(grid, cameras, args.steps, args.seed)
    args.out.mkdir(parents=True, exist_ok=True)
    path = args.out / ("pair.pt" if args.pair else "triple.pt")
    torch.save({**checkpoint, "history": history}, path)
    print(f"Selected step {checkpoint['step']} with loss {checkpoint['loss']:.6f} -> {path}")


if __name__ == "__main__":
    main()
