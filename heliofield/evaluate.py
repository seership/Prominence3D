"""Evaluate a newly trained checkpoint on local prepared frames."""

import argparse
import json
from pathlib import Path

import torch

from .evaluation import holdout, validation
from .field import Field
from .rays import Frame, Grid


def restore(path, grid):
    checkpoint = torch.load(path, weights_only=True, map_location="cpu")
    if checkpoint["views"] != grid.views or checkpoint["grid"] != grid.fingerprint():
        raise ValueError("checkpoint belongs to a different support or camera set")
    model = Field(grid, 1.0)
    model.load_state_dict(checkpoint["state"])
    return model.eval(), checkpoint["step"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("--pair", action="store_true")
    args = parser.parse_args()
    torch.set_num_threads(2)
    grid = Grid.read(args.data, args.pair)
    model, step = restore(args.checkpoint, grid)
    if args.pair:
        metrics, _, _ = holdout(model, grid, Frame.read(args.data, "EUVI"))
    else:
        frames = {v: Frame.read(args.data, v) for v in grid.views}
        metrics, _ = validation(model, grid, frames)
    print(json.dumps({"step": step, "views": grid.views, "metrics": metrics},
                     indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
