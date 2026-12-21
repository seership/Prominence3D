"""Create display-only assets for the March 7 results explorer."""

from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from .evaluation import components, field_volume
from .figures import confusion, heatmap


def comparison(frame, prediction, masks, destination: Path, *, shared=True):
    """Render aligned panels, omitting the shared EUVI and baseline in extra runs."""
    if frame.name != "EUVI":
        raise ValueError("this figure expects the evaluation camera")
    roi = frame.xy[frame.target | masks["support"]]
    center = (roi.min(0) + roi.max(0)) // 2
    if (np.ptp(roi, axis=0) >= [62, 76]).any():
        raise ValueError("target or projection exceeds the display crop")
    u, v = (frame.xy - center).T
    x, y = u + 31, 37 - v
    valid = (x >= 0) & (x < 62) & (y >= 0) & (y < 76)

    def patch(values):
        a = np.zeros((76, 62), dtype=values.dtype)
        a[y[valid], x[valid]] = values[valid]
        return a

    panels = [heatmap(patch(frame.delta)), heatmap(patch(prediction))]
    for name in ("support", "85", "90", "95"):
        panels.append(confusion(patch(masks[name]), patch(frame.target)))
    # The first atlas supplies the observation and geometry for every run.
    if not shared:
        panels = [panels[1], *panels[3:]]
    w, h = 372, 456
    output = Image.new("RGB", (w * len(panels), h))
    for i, panel in enumerate(panels):
        resample = Image.Resampling.BILINEAR if i < (2 if shared else 1) else Image.Resampling.NEAREST
        output.paste(panel.resize((w, h), resample), (w * i, 0))
    output.save(destination, lossless=True, method=5)


def project(points, power, angle, size=(512, 320)):
    """Parallel projection around HCI Z at fixed elevation, with 1.4 pixels/Mm."""
    w, h = size
    az, el = np.deg2rad([angle, 8.0])
    x, y, z = points.T
    u = y * np.cos(az) + x * np.sin(az)
    depth = x * np.cos(az) - y * np.sin(az)
    v = z * np.cos(el) - depth * np.sin(el)
    col = u * 1.4 + (w - 1) / 2
    row = -v * 1.4 + (h - 1) / 2
    ix, iy = np.floor(col).astype(int), np.floor(row).astype(int)
    if (ix < 0).any() or (ix >= w - 1).any() or (iy < 0).any() or (iy >= h - 1).any():
        raise ValueError("projection spills outside the viewport")
    pixels = np.zeros((h, w), dtype=np.float32)
    du, dv = col - ix, row - iy
    for cx, wx in ((ix, 1-du), (ix+1, du)):
        for cy, wy in ((iy, 1-dv), (iy+1, dv)):
            np.add.at(pixels, (cy, cx), power * wx * wy)
    return pixels


def turntable(model, grid, destination: Path, preview: Path):
    """Render a full orbit from 3D emissivity. No model or voxel data is serialized."""
    volume = field_volume(model, grid)
    labels, count = ndimage.label(components(volume, 0.9))
    if count != 2:
        raise ValueError("expected two main branches")
    order = sorted((1, 2), key=lambda i: -volume[labels == i].sum())
    active = labels > 0
    points = (grid.lower + (np.argwhere(active) + 0.5) * grid.pitch) * 695.7
    points -= (points.min(0) + points.max(0)) * 0.5
    colors = np.array([[1.0, 0.46, 0.10], [0.10, 0.76, 0.91]])
    atlas = Image.new("RGB", (512 * 8, 320 * 9))
    frames = []
    for i in range(72):
        rgb = np.zeros((320, 512, 3))
        for label, color in zip(order, colors, strict=True):
            selected = labels[active] == label
            flux = project(points[selected], volume[labels == label], i * 5)
            # Use identical smoothing and tone mapping at every angle.
            core = ndimage.gaussian_filter(flux, 2.55)
            glow = ndimage.gaussian_filter(flux, 8.0)
            rgb += (core * 1.05 + glow * 0.24)[..., None] * color
        rgb = (1 - np.exp(-rgb)) * [249, 244, 237] + [6, 11, 18]
        frame = Image.fromarray(rgb.astype(np.uint8))
        atlas.paste(frame, (i % 8 * 512, i // 8 * 320))
        frames.append(frame)
    atlas.save(destination, quality=92, method=5)
    frames[0].save(preview, save_all=True, append_images=frames[1:], duration=90,
                   loop=0, optimize=True, disposal=1)
