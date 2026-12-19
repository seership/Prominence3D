import json
import unittest
from pathlib import Path

from heliofield.audit import check


class AuditTests(unittest.TestCase):
    def setUp(self):
        source = Path(__file__).resolve().parents[1] / "results" / "metrics.json"
        self.report = json.loads(source.read_text(encoding="utf-8"))

    def test_published_change(self):
        self.assertAlmostEqual(check(self.report), 3.37158, places=4)

    def test_retraining_and_checkpoint_selection(self):
        source = Path(__file__).resolve().parents[1] / "results" / "retraining.json"
        report = json.loads(source.read_text(encoding="utf-8"))
        self.assertAlmostEqual(check(report), 4.55288, places=4)
        report["holdout_step"] = 100
        with self.assertRaises(ValueError):
            check(report)

    def test_tampered_overlap(self):
        self.report["holdout"]["silhouettes"]["90"]["fp"] += 1
        with self.assertRaises(ValueError):
            check(self.report)

    def test_tampered_ranking(self):
        self.report["holdout"]["off_limb"]["pair_credit"] = 0
        with self.assertRaises(ValueError):
            check(self.report)

    def test_wrong_protocol(self):
        self.report["fit_views"].append("EUVI")
        with self.assertRaises(ValueError):
            check(self.report)

    def test_tampered_energy(self):
        self.report["validation"]["AIA"]["energy"] *= 2
        with self.assertRaises(ValueError):
            check(self.report)
