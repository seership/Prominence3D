"""Ray bundles and exact grid traversal. Distances are in solar radii (HCI)."""

from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path

import numpy as np

VIEWS = ("AIA", "EUVI", "EUI")
PAIR = ("AIA", "EUI")


@dataclass(frozen=True)
class Frame:
    name: str
    xy: np.ndarray
    origin: np.ndarray
    direction: np.ndarray
    near: np.ndarray
    far: np.ndarray
    delta: np.ndarray
    target: np.ndarray
    valid: np.ndarray
    impact: np.ndarray

    def __post_init__(self):
        n = len(self.xy)
        if self.name not in VIEWS or self.xy.shape != (n, 2) or self.origin.shape != (3,):
            raise ValueError("invalid camera or detector coordinates")
        if self.direction.shape != (n, 3) or not np.allclose(
                np.linalg.norm(self.direction, axis=1), 1, atol=1e-6):
            raise ValueError("directions must be unit vectors")
        for a in (self.near, self.far, self.delta, self.impact, self.target, self.valid):
            if a.shape != (n,) or not np.isfinite(a).all():
                raise ValueError("missing or misaligned per-ray data")
        if self.target.dtype != bool or self.valid.dtype != bool:
            raise ValueError("target and valid must be Boolean masks")
        if (self.far <= self.near).any() or not np.isfinite(self.origin).all():
            raise ValueError("invalid ray bounds")

    @classmethod
    def read(cls, root: Path, name: str):
        with np.load(root / f"{name}.npz", allow_pickle=False) as arrays:
            return cls(name=name, **dict(arrays))

    def validation(self, pair: bool) -> np.ndarray:
        """Assign entire 4x4 detector blocks to a fold, staggered between cameras."""
        stride, offset = (10, 3) if pair else (5, 2)
        return ((self.xy // 4).sum(axis=1) + offset * VIEWS.index(self.name)) % stride == 0


@dataclass(frozen=True)
class Grid:
    lower: np.ndarray  # lower outside corner, not the first center
    pitch: float
    mask: np.ndarray
    views: tuple[str, ...]

    def __post_init__(self):
        if self.views not in (VIEWS, PAIR) or self.mask.ndim != 3 or self.mask.dtype != bool:
            raise ValueError("invalid support mask or camera provenance")
        if not self.mask.any() or not np.isfinite(self.pitch) or self.pitch <= 0:
            raise ValueError("support must have nonzero volume")
        if self.lower.shape != (3,) or not np.isfinite(self.lower).all():
            raise ValueError("invalid grid origin")

    @classmethod
    def read(cls, root: Path, pair: bool):
        with np.load(root / ("pair.npz" if pair else "triple.npz"), allow_pickle=False) as a:
            volume = cls(a["lower"], float(a["pitch"]), a["mask"], tuple(a["views"].tolist()))
        if volume.views != (PAIR if pair else VIEWS):
            raise ValueError("support provenance does not match fit")
        return volume

    def centers(self):
        return self.lower + (np.argwhere(self.mask) + 0.5) * self.pitch

    def fingerprint(self):
        digest = sha256(np.asarray([*self.lower, self.pitch], dtype="<f8").tobytes())
        digest.update(np.asarray(self.mask.shape, dtype="<i8").tobytes())
        digest.update(self.mask.tobytes())
        return digest.hexdigest()

    def trace(self, frame: Frame, regions: tuple = ()):
        """Clip rays to the grid, sort face crossings and inspect each open interval.

        Return first entry / last exit and any-hit projections for the support
        and each requested subregion. A ray can have gaps inside its span.
        """
        masks = np.stack((self.mask, *regions))
        n = len(frame.xy)
        spans = np.zeros((n, 2))
        hits = np.zeros((len(masks), n), dtype=bool)
        dim = np.asarray(self.mask.shape)
        lo = self.lower - frame.origin
        hi = lo + dim * self.pitch
        d = np.asarray(frame.direction, dtype=np.float64)
        parallel = d == 0
        safe = np.where(parallel, 1.0, d)
        t0, t1 = lo / safe, hi / safe
        enter = np.where(parallel, -np.inf, np.minimum(t0, t1)).max(axis=1)
        leave = np.where(parallel, np.inf, np.maximum(t0, t1)).min(axis=1)
        near, far = np.maximum(enter, frame.near), np.minimum(leave, frame.far)
        outside = (parallel & ((lo > 0) | (hi <= 0))).any(axis=1)
        valid = np.flatnonzero((far > near) & ~outside)
        faces = [lo[k] + np.arange(1, dim[k]) * self.pitch for k in range(3)]
        for start in range(0, len(valid), 512):
            ids = valid[start:start + 512]
            a, b = near[ids, None], far[ids, None]
            cuts = [np.where(parallel[ids, k, None], b, f / safe[ids, k, None])
                    for k, f in enumerate(faces)]
            t = np.sort(np.clip(np.hstack([a, *cuts, b]), a, b), axis=1)
            row, col = np.nonzero(np.diff(t, axis=1) > 1e-10)
            left, right = t[row, col], t[row, col + 1]
            ray = ids[row]
            mid = (left + right) / 2
            cell = np.floor((mid[:, None] * d[ray] - lo) / self.pitch).astype(int)
            ix, iy, iz = cell.clip(0, dim - 1).T
            inside = masks[:, ix, iy, iz]
            for j, ok in enumerate(inside):
                hits[j, ray[ok]] = True
            keep = inside[0]
            r = ray[keep]
            if r.size:
                first = np.flatnonzero(np.r_[True, r[1:] != r[:-1]])
                last = np.r_[first[1:] - 1, r.size - 1]
                spans[r[first], 0] = left[keep][first]
                spans[r[last], 1] = right[keep][last]
        return spans, hits

    def integrate(self, frame: Frame, volume: np.ndarray | None = None) -> np.ndarray:
        """Exact piecewise-constant ray integral through the active support voxels.

        Passing ``volume=None`` integrates unit emission and yields the uniform
        path-length control ``L`` in solar radii.
        """
        if volume is not None and volume.shape != self.mask.shape:
            raise ValueError("volume shape must match grid mask")
        n = len(frame.xy)
        out = np.zeros(n, dtype=np.float64)
        dim = np.asarray(self.mask.shape)
        lo = self.lower - frame.origin
        hi = lo + dim * self.pitch
        d = np.asarray(frame.direction, dtype=np.float64)
        parallel = d == 0
        safe = np.where(parallel, 1.0, d)
        t0, t1 = lo / safe, hi / safe
        enter = np.where(parallel, -np.inf, np.minimum(t0, t1)).max(axis=1)
        leave = np.where(parallel, np.inf, np.maximum(t0, t1)).min(axis=1)
        near, far = np.maximum(enter, frame.near), np.minimum(leave, frame.far)
        outside = (parallel & ((lo > 0) | (hi <= 0))).any(axis=1)
        valid = np.flatnonzero((far > near) & ~outside)
        faces = [lo[k] + np.arange(1, dim[k]) * self.pitch for k in range(3)]
        for start in range(0, len(valid), 512):
            ids = valid[start:start + 512]
            a, b = near[ids, None], far[ids, None]
            cuts = [np.where(parallel[ids, k, None], b, f / safe[ids, k, None])
                    for k, f in enumerate(faces)]
            t = np.sort(np.clip(np.hstack([a, *cuts, b]), a, b), axis=1)
            row, col = np.nonzero(np.diff(t, axis=1) > 1e-10)
            left, right = t[row, col], t[row, col + 1]
            ray = ids[row]
            mid = (left + right) / 2
            cell = np.floor((mid[:, None] * d[ray] - lo) / self.pitch).astype(int)
            ix, iy, iz = cell.clip(0, dim - 1).T
            keep = self.mask[ix, iy, iz]
            if keep.any():
                weights = right[keep] - left[keep]
                if volume is not None:
                    weights = weights * volume[ix[keep], iy[keep], iz[keep]]
                out += np.bincount(ray[keep], weights=weights, minlength=n)
        return out
