"""Non-negative neural emissivity and differentiable, optically thin integration."""

import math

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from .rays import Frame, Grid, PAIR, VIEWS


class Field(nn.Module):
    def __init__(self, grid: Grid, unit: float, width: int = 128, bands: int = 6):
        super().__init__()
        xyz = grid.centers()
        self.register_buffer("center", torch.tensor((xyz.min(0) + xyz.max(0)) / 2).float())
        self.register_buffer("radius", torch.tensor(max(np.ptp(xyz, axis=0).max() * 0.55,
                                                        grid.pitch)).float())
        self.register_buffer("unit", torch.tensor(float(unit)))
        self.register_buffer("omega", torch.pi * 2.0 ** torch.arange(bands))
        self.register_buffer("lower", torch.as_tensor(grid.lower, dtype=torch.float64),
                             persistent=False)
        self.register_buffer("mask", torch.from_numpy(grid.mask), persistent=False)
        self.pitch = grid.pitch
        self.views = grid.views
        features = 3 * (1 + 2 * bands)
        self.encoder = self.block(features, width)
        self.decoder = self.block(features + width, width)
        self.head = nn.Linear(width, 1)
        nn.init.normal_(self.head.weight, std=0.002)
        nn.init.constant_(self.head.bias, -0.5)
        self.log_gain = nn.Parameter(torch.zeros(2), requires_grad=grid.views != PAIR)

    @staticmethod
    def block(inputs, width):
        layers = []
        for d in (inputs, width, width):
            linear = nn.Linear(d, width)
            nn.init.kaiming_normal_(linear.weight, nonlinearity="relu")
            nn.init.zeros_(linear.bias)
            layers.extend((linear, nn.ReLU()))
        return nn.Sequential(*layers)

    def forward(self, xyz):
        x = (xyz.float() - self.center) / self.radius
        phase = x[..., None] * self.omega
        wave = torch.stack([phase.sin(), phase.cos()], dim=-1).flatten(-2)
        code = torch.cat([x[..., None], wave], dim=-1).flatten(-2)
        h = self.decoder(torch.cat([self.encoder(code), code], dim=-1))
        return self.unit * F.softplus(self.head(h).squeeze(-1))

    def inside(self, xyz):
        cell = ((xyz - self.lower) / self.pitch).floor().long()
        size = cell.new_tensor(self.mask.shape)
        ok = ((cell >= 0) & (cell < size)).all(dim=-1)
        index = torch.minimum(cell.clamp_min(0), size - 1)
        return ok & self.mask[tuple(index.unbind(-1))]

    def gains(self):
        return torch.cat((self.log_gain.new_ones(1), self.log_gain.exp()))


class Bundle:
    """Only rays intersecting the support need network evaluations."""

    def __init__(self, frame: Frame, grid: Grid, regions=()):
        self.frame = frame
        spans, self.hits = grid.trace(frame, regions)
        self.length = torch.from_numpy(spans[:, 1] - spans[:, 0])
        self.start = torch.from_numpy(frame.origin + frame.direction * spans[:, :1]).double()
        self.direction = torch.from_numpy(frame.direction).double()
        self.y = torch.as_tensor(frame.delta, dtype=torch.float32)

    def integrate(self, model: Field, ids, samples: int, jitter=False):
        if samples < 1:
            raise ValueError("at least one quadrature point is required")
        width = self.length[ids, None] / samples
        shift = torch.rand(len(ids), samples, dtype=torch.float64) if jitter else 0.5
        distance = (torch.arange(samples, dtype=torch.float64) + shift) * width
        xyz = self.start[ids, None] + distance[..., None] * self.direction[ids, None]
        # Empty spans between disjoint components must contribute exactly zero.
        active = model.inside(xyz)
        eps = torch.zeros_like(distance, dtype=torch.float32)
        eps[active] = model(xyz[active])
        gain = model.gains()[VIEWS.index(self.frame.name)]
        return (eps * width.float()).sum(dim=1) * gain

    @torch.no_grad()
    def render(self, model, samples=128):
        result = np.zeros(len(self.frame.xy), dtype=np.float32)
        rays = np.flatnonzero(self.hits[0])
        for start in range(0, len(rays), 192):
            ids = rays[start:start + 192]
            result[ids] = self.integrate(model, ids, samples).numpy()
        return result


def discrepancy(predicted, measured):
    """Retain signed background differences, even though emission is positive."""
    diff = torch.asinh(predicted / 0.05) - torch.asinh(measured / 0.05)
    return (predicted - measured).square() + 0.1 * (diff / math.asinh(20)).square()
