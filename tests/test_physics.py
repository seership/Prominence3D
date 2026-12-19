"""Analytic limits and invariants. These checks do not require observation files."""

import unittest
from dataclasses import replace
from io import BytesIO

import numpy as np
import torch

from heliofield.evaluation import components, error, holdout, overlap, ranking
from heliofield.evaluate import restore
from heliofield.field import Bundle, Field, discrepancy
from heliofield.rays import Frame, Grid, PAIR, VIEWS
from heliofield.train import fit


def axial_ray():
    return Frame("AIA", np.zeros((1, 2), int), np.array([-1.0, 0.5, 0.5]),
                 np.array([[1.0, 0, 0]]), np.zeros(1), np.array([6.0]), np.zeros(1),
                 np.ones(1, bool), np.ones(1, bool), np.ones(1))


def lattice():
    return Grid(np.zeros(3), 1.0, np.array([True, False, True])[:, None, None], PAIR)


class GeometryTests(unittest.TestCase):
    def test_disconnected_spans(self):
        g = lattice()
        spans, hits = g.trace(axial_ray(), (np.zeros_like(g.mask),))
        np.testing.assert_allclose(spans, [[1.0, 4.0]])
        np.testing.assert_array_equal(hits[:, 0], [True, False])

    def test_photosphere_clips_back_segment(self):
        spans, _ = lattice().trace(replace(axial_ray(), far=np.array([2.5])))
        np.testing.assert_allclose(spans, [[1.0, 2.0]])

    def test_parallel_miss_and_upper_face(self):
        for y in (1.0, 2.0):
            f = replace(axial_ray(), origin=np.array([-1, y, 0.5]))
            self.assertFalse(lattice().trace(f)[1].any())

    def test_reverse_direction(self):
        f = replace(axial_ray(), origin=np.array([5, 0.5, 0.5]),
                    direction=-axial_ray().direction)
        np.testing.assert_allclose(lattice().trace(f)[0], [[2.0, 5.0]])

    def test_oblique_ray(self):
        g = Grid(np.zeros(3), 1.0, np.ones((1, 1, 1), bool), PAIR)
        f = replace(axial_ray(), origin=-np.ones(3), direction=np.ones((1, 3))/np.sqrt(3))
        np.testing.assert_allclose(g.trace(f)[0], [[np.sqrt(3), 2 * np.sqrt(3)]])

    def test_grid_identity(self):
        g = lattice()
        self.assertNotEqual(g.fingerprint(), replace(g, pitch=0.5).fingerprint())

    def test_block_split(self):
        f = axial_ray()
        inside = [replace(f, xy=np.array([[x, y]])).validation(False)[0]
                  for x in range(4) for y in range(4)]
        self.assertTrue(all(inside))
        self.assertFalse(replace(f, name="EUVI").validation(False)[0])


class FieldTests(unittest.TestCase):
    def test_checkpoint_round_trip_and_support_guard(self):
        g = lattice()
        buffer = BytesIO()
        field = Field(g, 0.8)
        torch.save({"state": field.state_dict(), "views": g.views, "step": 7,
                    "grid": g.fingerprint()}, buffer)
        buffer.seek(0)
        loaded, step = restore(buffer, g)
        self.assertEqual(step, 7)
        points = torch.from_numpy(g.centers())
        torch.testing.assert_close(loaded(points), field(points))
        buffer.seek(0)
        with self.assertRaises(ValueError):
            restore(buffer, replace(g, pitch=0.4))

    def test_constant_emission_and_gradient_through_gap(self):
        g = lattice()
        model = Field(g, 1.0, width=8)
        with torch.no_grad():
            for p in model.parameters():
                p.zero_()
        value = Bundle(axial_ray(), g).integrate(model, np.array([0]), 12)
        self.assertAlmostEqual(value.item(), 2 * np.log(2), places=6)
        value.sum().backward()
        self.assertAlmostEqual(model.head.bias.grad.item(), 1.0, places=6)
        self.assertFalse(model.log_gain.requires_grad)

    def test_negative_background_difference_is_retained(self):
        loss = discrepancy(torch.tensor([0.0]), torch.tensor([-1.0]))
        self.assertGreater(float(loss), 1.0)

    def test_pair_rejects_extra_camera(self):
        with self.assertRaises(ValueError):
            fit(lattice(), [replace(axial_ray(), name=v) for v in VIEWS], 1)

    def test_holdout_rejects_three_camera_support(self):
        g = replace(lattice(), views=VIEWS)
        with self.assertRaises(ValueError):
            holdout(Field(g, 1.0), g, replace(axial_ray(), name="EUVI"))

    def test_non_unit_rays_are_invalid(self):
        with self.assertRaises(ValueError):
            replace(axial_ray(), direction=np.ones((1, 3)))


class MetricTests(unittest.TestCase):
    def test_ties_and_rank_direction(self):
        labels = np.array([True, False])
        for scores, expected in [([1, 0], 1), ([1, 1], 0.5), ([0, 1], 0)]:
            self.assertEqual(ranking(np.array(scores), labels)["auc"], expected)

    def test_iou(self):
        a = np.array([True, True, False])
        self.assertAlmostEqual(overlap(a, a[::-1])["iou"], 1 / 3)

    def test_nrmse(self):
        self.assertAlmostEqual(error(np.zeros(2), np.ones(2))["nrmse"], 1.0)

    def test_component_ties_and_small_island(self):
        volume = np.array([10.0, 10.0, 0.0, 0.5])[:, None, None]
        expected = np.array([True, True, False, False])
        for fraction in (0.4, 1.0):
            np.testing.assert_array_equal(components(volume, fraction).flatten(), expected)
