"""Render presentation figures from model outputs. No ray arrays are exported."""

from pathlib import Path

import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageFont
from scipy import ndimage

from .evaluation import components, field_volume

INK = "#08131f"
PAPER = "#f1f6f8"
MUTED = "#9bb0c4"
LINE = "#26384a"
CYAN = "#51ded0"
GOLD = "#ffae62"
PINK = "#ea7093"
BLUE = "#809ffa"


def font(size, bold=False):
    names = ("segoeuib.ttf", "DejaVuSans-Bold.ttf") if bold else ("segoeui.ttf", "DejaVuSans.ttf")
    for name in names:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def text(draw, x, y, label, size, color=PAPER, bold=False, align="lm"):
    draw.text((x, y), label, font=font(size, bold), fill=color, anchor=align)


def page(tag, title, width, height):
    canvas = Image.new("RGB", (width, height), INK)
    d = ImageDraw.Draw(canvas)
    d.ellipse((56, 40, 86, 70), outline=GOLD, width=3)
    d.arc((50, 34, 92, 76), 215, 335, fill=GOLD, width=3)
    text(d, 105, 54, "PROMINENCE3D", 24, PAPER, True)
    text(d, width - 56, 54, tag, 22, CYAN, True, "rm")
    text(d, 54, 127, title, 53, PAPER, True)
    return canvas, d


def heatmap(a):
    stops = np.array([[7, 16, 29], [46, 33, 69], [119, 42, 75],
                      [207, 71, 53], [253, 144, 55], [255, 218, 113], [255, 253, 224]])
    # Fixed stretch for both panels, in a common observation scale.
    u = np.arcsinh(np.maximum(a, 0) / 0.05) / np.arcsinh(1.5 / 0.05)
    rgb = [np.interp(u, np.linspace(0, 1, len(stops)), c) for c in stops.T]
    return Image.fromarray(np.stack(rgb, axis=-1).astype(np.uint8))


def confusion(pred, target):
    a = np.full(target.shape + (3,), [13, 28, 44], dtype=np.uint8)
    for mask, color in [(pred & target, CYAN), (pred & ~target, PINK), (~pred & target, BLUE)]:
        a[mask] = ImageColor.getrgb(color)
    return Image.fromarray(a)


def localization(frame, pred, masks, scores, path: Path):
    """A display crop around the target and baseline. All metrics use the full masks."""
    canvas, d = page("07 MAR 2023    /    304 Å    /    STEREO-A", "Predicting the unseen EUVI view", 1680, 896)
    roi = frame.xy[frame.target | masks["support"]]
    cx, cy = ((roi.min(0) + roi.max(0)) // 2).astype(int)
    width, height = 62, 76
    if np.any(np.ptp(roi, axis=0) >= [width, height]):
        raise ValueError("increase display crop for this event")
    x, y = frame.xy.T

    def crop(values):
        a = np.zeros((height, width), dtype=values.dtype)
        i, j = x - cx + width // 2, height // 2 - 1 - (y - cy)
        ok = (i >= 0) & (i < width) & (j >= 0) & (j < height)
        a[j[ok], i[ok]] = values[ok]
        return a

    target = crop(frame.target)
    patches = [heatmap(crop(frame.delta)), heatmap(crop(pred)),
               confusion(crop(masks["support"]), target), confusion(crop(masks["90"]), target)]
    labels = ["EUVI observation", "Two-view prediction", "Geometry only", "Emission core"]
    stats = scores["silhouettes"]
    notes = ["Background subtracted", f"ROC AUC   {scores['off_limb']['auc']:.4f}",
             f"IoU   {stats['support']['iou']:.4f}", f"IoU   {stats['90']['iou']:.4f}"]
    for i, patch in enumerate(patches):
        left = 54 + 400 * i
        text(d, left, 212, labels[i], 29, PAPER, True)
        interp = Image.Resampling.BILINEAR if i < 2 else Image.Resampling.NEAREST
        canvas.paste(patch.resize((372, 456), interp), (left, 247))
        d.rectangle((left, 247, left + 371, 702), outline=LINE)
        text(d, left, 744, notes[i], 26, CYAN if i in (1, 3) else MUTED, True)
    d.line((54, 789, 1626, 789), fill=LINE, width=2)
    bar = heatmap(np.linspace(0, 1.5, 154)[None, :]).resize((154, 15))
    canvas.paste(bar, (55, 833))
    text(d, 225, 839, "0 – 1.5    /    asinh intensity", 22, MUTED)
    for x0, color, label in [(854, CYAN, "Overlap"), (1070, PINK, "Extra"), (1257, BLUE, "Missed")]:
        d.rounded_rectangle((x0, 829, x0 + 21, 850), 4, fill=color)
        text(d, x0 + 34, 839, label, 23)
    canvas.save(path)


def branches(model, grid, path: Path):
    """Two orthogonal projections of the same components, with an equal physical scale."""
    volume = field_volume(model, grid)
    labels, count = ndimage.label(components(volume, 0.90))
    if count != 2:
        raise ValueError("this two-branch figure is specific to the March 7 reconstruction")
    order = sorted(range(1, count + 1), key=lambda k: -volume[labels == k].sum())
    canvas, d = page("07 MAR 2023    /    AIA + EUVI + EUI", "Two branches in the reconstructed field", 1680, 860)
    records, clouds = [], []
    for k in order:
        xyz = (grid.lower + (np.argwhere(labels == k) + 0.5) * grid.pitch) * 695.7
        power = volume[labels == k]
        records.append({"voxels": len(xyz), "share": float(power.sum() / volume.sum()),
                        "height_Mm": float(np.linalg.norm(xyz, axis=1).max() - 695.7)})
        clouds.append((xyz, power))
    all_xyz = np.concatenate([p for p, _ in clouds])
    center = (all_xyz.min(0) + all_xyz.max(0)) / 2
    for i, (a, b, title) in enumerate([(1, 2, "HCI   /   Y–Z"), (1, 0, "HCI   /   Y–X")]):
        left, top = 54 + 800 * i, 204
        panel = np.zeros((428, 772, 3))
        for (xyz, power), color in zip(clouds, [[255, 159, 70], [58, 211, 234]], strict=True):
            uv = (xyz - center)[:, [a, b]] * 2.1
            bins, _, _ = np.histogram2d(-uv[:, 1], uv[:, 0], bins=(428, 772),
                                         range=[[-214, 214], [-386, 386]], weights=power)
            smooth = ndimage.gaussian_filter(bins, 3.9)
            panel += np.arcsinh(smooth[..., None] * 8) * np.array(color) / 2.5
        rgb = np.clip(panel + [10, 23, 37], 0, 255).astype(np.uint8)
        canvas.paste(Image.fromarray(rgb), (left, top))
        d.rectangle((left, top, left + 771, top + 427), outline=LINE)
        text(d, left + 22, top + 32, title, 21, MUTED, True)
        d.line((left + 634, top + 398, left + 739, top + 398), fill=PAPER, width=3)
        text(d, left + 686, top + 373, "50 Mm", 20, PAPER, False, "mm")
    for i, (record, color) in enumerate(zip(records, (GOLD, CYAN), strict=True)):
        x0 = 54 + 800 * i
        text(d, x0, 693, f"BRANCH   {i + 1:02d}", 23, color, True)
        text(d, x0, 765, f"{record['height_Mm']:.2f} Mm", 46, PAPER, True)
        text(d, x0, 815, "Maximum height", 21, MUTED)
        text(d, x0 + 365, 765, f"{record['share']:.1%}", 46, PAPER, True)
        text(d, x0 + 365, 815, "Share of total emission", 21, MUTED)
    canvas.save(path)
    return records
