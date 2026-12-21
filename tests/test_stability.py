"""Check the published study and the mapping from scores to public visuals."""

import copy
import json
from pathlib import Path
import unittest

import numpy as np
from PIL import Image

from heliofield.display import project
from heliofield.stability import LEVELS, load_runs, summarize
from tools.build_explorer import javascript


ROOT = Path(__file__).resolve().parents[1]


class StudyTests(unittest.TestCase):
    def setUp(self):
        self.runs, self.stats = load_runs(ROOT / "results")

    def test_identical_protocol(self):
        self.assertEqual(len(self.runs), 5)
        self.assertEqual(self.stats["baseline"], 617 / 1262)
        self.assertGreater(self.stats["iou"]["90"]["sd"], 0)

    def test_cannot_repeat_a_seed(self):
        self.runs[-1] = copy.deepcopy(self.runs[0])
        with self.assertRaises(ValueError):
            summarize(self.runs)

    def test_shifted_geometry_is_rejected(self):
        self.runs[1]["silhouettes"]["support"]["tp"] += 1
        with self.assertRaises(ValueError):
            summarize(self.runs)

    def test_pair_credit_is_checked(self):
        self.runs[1]["off_limb"]["pair_credit"] -= 10
        with self.assertRaises(ValueError):
            summarize(self.runs)

    def test_omitted_miss_is_rejected(self):
        self.runs[2]["silhouettes"]["95"]["fn"] -= 1
        with self.assertRaises(ValueError):
            summarize(self.runs)

    def test_site_data_is_current(self):
        self.assertEqual((ROOT / "docs/metrics.js").read_text(encoding="utf-8"), javascript())


class DisplayTests(unittest.TestCase):
    def test_rotation_conserves_flux(self):
        points = np.array([[-1, 2, 3], [4, 5, 6]], dtype=float)
        for angle in range(0, 360, 5):
            self.assertAlmostEqual(float(project(points, np.array([1.0, 2.0]), angle).sum()),
                                   3.0, places=5)

    def test_clipping_fails_explicitly(self):
        with self.assertRaises(ValueError):
            project(np.array([[0, 1000, 0]]), np.ones(1), 0)

    def test_turntable_dimensions(self):
        with Image.open(ROOT / "docs/orbit.webp") as atlas:
            self.assertEqual(atlas.size, (8 * 512, 9 * 320))
        with Image.open(ROOT / "results/orbit.gif") as preview:
            self.assertEqual(preview.n_frames, 72)

    def test_every_error_map_matches_the_report(self):
        source = json.loads((ROOT / "results/retraining.json").read_text(encoding="utf-8"))
        with Image.open(ROOT / "docs/comparison.webp") as atlas:
            self.assertEqual(atlas.size, (6 * 372, 456))
            rgb = np.asarray(atlas.convert("RGB"))
        for i, key in enumerate(LEVELS, start=2):
            stats = source["holdout"]["silhouettes"][key]
            panel = rgb[:, i*372:(i+1)*372]
            for name, color in (("tp", [81, 222, 208]), ("fp", [234, 112, 147]),
                                ("fn", [128, 159, 250])):
                self.assertEqual(np.all(panel == color, axis=2).sum(), stats[name] * 36)
