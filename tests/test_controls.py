"""Checks for the held-out EUVI geometry controls, AUC decomposition and ranks."""

import copy
import json
from pathlib import Path
import unittest

import numpy as np

from heliofield.controls import check, decompose_auc, load_controls
from heliofield.evaluation import average_precision, brightness_rank, ranking
from heliofield.rays import Frame, Grid, PAIR


ROOT = Path(__file__).resolve().parents[1]


class ControlAuditTests(unittest.TestCase):
    def setUp(self):
        self.controls = json.loads((ROOT / "results" / "controls.json").read_text(encoding="utf-8"))
        self.metrics = json.loads((ROOT / "results" / "metrics.json").read_text(encoding="utf-8"))

    def test_published_controls_match_metrics(self):
        _, summary = load_controls(ROOT / "results")
        self.assertAlmostEqual(summary["shared_pair_pct"], 0.932676, places=4)
        self.assertAlmostEqual(summary["fixed_auc_floor"], 0.885469, places=5)
        self.assertGreater(summary["rho_gain_accessible"], 0.37)

    def test_exact_auc_identity_on_synthetic_scores(self):
        rng = np.random.default_rng(7)
        labels = np.zeros(200, dtype=bool)
        labels[:35] = True
        support = np.zeros(200, dtype=bool)
        support[:25] = True
        support[35:60] = True
        scores = np.zeros(200, dtype=float)
        scores[support] = rng.uniform(0.05, 2.0, size=int(support.sum()))
        off = ranking(scores, labels)
        inside = ranking(scores[support], labels[support])
        derived = decompose_auc(off["positive"], off["negative"],
                                inside["positive"], inside["negative"], inside["auc"])
        self.assertAlmostEqual(off["auc"], derived["off_limb_auc"], places=12)
        self.assertAlmostEqual(off["pair_credit"],
                               derived["fixed_pair_credit"] + inside["pair_credit"], places=9)

    def test_tampered_decomposition_is_rejected(self):
        bad = copy.deepcopy(self.controls)
        bad["scores"]["length"]["inside_support"]["pair_credit"] += 1.0
        bad["scores"]["length"]["inside_support"]["auc"] = (
            bad["scores"]["length"]["inside_support"]["pair_credit"] / (617 * 483)
        )
        with self.assertRaises(ValueError):
            check(bad, self.metrics)

    def test_non_monotonic_padding_is_rejected(self):
        bad = copy.deepcopy(self.controls)
        bad["support_masks"]["G1"]["voxels"] = bad["support_masks"]["G0"]["voxels"] - 1
        with self.assertRaises(ValueError):
            check(bad, self.metrics)

    def test_metrics_mismatch_is_rejected(self):
        bad = copy.deepcopy(self.metrics)
        bad["holdout"]["silhouettes"]["90"]["fp"] += 1
        with self.assertRaises(ValueError):
            check(self.controls, bad)

    def test_exact_chord_length_and_voxel_integration(self):
        g = Grid(np.zeros(3), 1.0, np.array([True, False, True])[:, None, None], PAIR)
        f = Frame("AIA", np.zeros((1, 2), int), np.array([-1.0, 0.5, 0.5]),
                  np.array([[1.0, 0.0, 0.0]]), np.zeros(1), np.array([6.0]), np.zeros(1),
                  np.ones(1, bool), np.ones(1, bool), np.ones(1))
        np.testing.assert_allclose(g.integrate(f), [2.0])
        vol = np.array([3.0, 99.0, 5.0])[:, None, None]
        np.testing.assert_allclose(g.integrate(f, vol), [8.0])

    def test_average_precision_and_brightness_rank(self):
        labels = np.array([True, False, True, False])
        scores = np.array([0.9, 0.4, 0.4, 0.1])
        # Distinct thresholds: [0.9 -> P=1,R=0.5], [0.4 -> P=2/3,R=1.0]
        self.assertAlmostEqual(average_precision(scores, labels), 0.5 * 1.0 + 0.5 * (2 / 3))
        corr = brightness_rank(np.array([1.0, 2.0, 3.0, 4.0]), np.array([10.0, 20.0, 30.0, 40.0]))
        self.assertEqual(corr["pixels"], 4)
        self.assertAlmostEqual(corr["rho"], 1.0)
