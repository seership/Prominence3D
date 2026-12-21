"""Export a centered, coarse surface of the two reconstructed emission branches."""

import json
from pathlib import Path

import numpy as np
from scipy import ndimage

from .evaluation import components, field_volume


def mesh(mask, center, spacing):
    """March on a blurred occupancy mask at twice the original pitch."""
    from skimage.measure import marching_cubes

    region = np.argwhere(mask)
    start, end = region.min(0), region.max(0) + 1
    block = mask[tuple(map(slice, start, end))]
    smooth = ndimage.gaussian_filter(np.pad(block, 4).astype(np.float32), sigma=0.9)
    vertices, faces, _, _ = marching_cubes(smooth, level=0.5, step_size=2,
                                          allow_degenerate=False, gradient_direction="ascent")
    points = (vertices + start - 4 - center) * spacing
    # Weld the display mesh after rounding to half-megameter increments.
    xyz, ids = np.unique(np.rint(2 * points).astype(int), axis=0, return_inverse=True)
    triangles = ids.ravel()[faces]
    triangles = triangles[(np.diff(np.sort(triangles, axis=1), axis=1) != 0).all(1)]
    return {"vertices": xyz.flatten().tolist(), "triangles": triangles.flatten().tolist()}


def export(model, grid, destination: Path):
    """Do not serialize the grid origin, per-voxel brightness or network parameters."""
    emission = field_volume(model, grid)
    labels, n = ndimage.label(components(emission, 0.90))
    if n != 2:
        raise ValueError("expected the two branches of the archived reconstruction")
    ids = sorted((1, 2), key=lambda i: -emission[labels == i].sum())
    active = np.argwhere(labels > 0)
    center = (active.min(0) + active.max(0)) / 2
    surfaces = [mesh(labels == i, center, grid.pitch * 695.7) for i in ids]
    value = json.dumps(surfaces, separators=(",", ":"))
    destination.write_text("// Centered surface vertices in units of 0.5 Mm.\n"
                           "const surfaces = " + value + ";\n", encoding="utf-8", newline="\n")
