"""Check the published study and the mapping from scores to public visuals."""

import copy
import csv
import json
from pathlib import Path
import re
import unittest

import numpy as np
from PIL import Image

from heliofield.display import project
from heliofield.stability import LEVELS, load_runs, summarize, threshold_csv
from tools.build_explorer import javascript


ROOT = Path(__file__).resolve().parents[1]


class StudyTests(unittest.TestCase):
    def setUp(self):
        self.runs, self.stats = load_runs(ROOT / "results")

    def test_published_thresholds(self):
        table = threshold_csv(self.runs)
        self.assertEqual((ROOT / "results/thresholds.csv").read_text(encoding="utf-8"), table)
        rows = list(csv.DictReader(table.splitlines()))
        self.assertEqual(len(rows), 15)
        for level, wins, fp, fn in [("85", 1, 1150, 1513), ("90", 2, 1284, 1418),
                                    ("95", 2, 1458, 1270)]:
            group = [r for r in rows if r["cutoff_percent"] == level]
            self.assertEqual(len(group), 5)
            self.assertEqual(sum(float(r["iou_delta_pp"]) > 0 for r in group), wins)
            self.assertEqual(sum(int(r["fp"]) for r in group), fp)
            self.assertEqual(sum(int(r["fn"]) for r in group), fn)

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
            for i in range(preview.n_frames):
                preview.seek(i)
                self.assertGreater(preview.info.get("duration", 0), 0, f"frame {i}")

    def test_readme_hero(self):
        with Image.open(ROOT / "results/branches.png") as hero:
            self.assertEqual(hero.format, "PNG")
            self.assertEqual(hero.size, (2000, 960))
            self.assertEqual(getattr(hero, "n_frames", 1), 1)
        for name in ("README.md", "README.en.md"):
            text = (ROOT / name).read_text(encoding="utf-8")
            self.assertEqual(len(re.findall(r"!\[[^\]]*\]\(results/branches\.png\)", text)), 1, name)
            self.assertEqual(len(re.findall(r"(?<!!)\[[^\]]*\]\(results/orbit\.gif\)", text)), 1, name)
            self.assertEqual(len(re.findall(r"!\[[^\]]*\]\(results/orbit\.gif\)", text)), 0, name)
            self.assertIsNone(re.search(r"<img\b[^>]*results/orbit\.gif", text), name)

    def test_every_error_map_matches_the_report(self):
        runs, _ = load_runs(ROOT / "results")
        predictions = set()
        target = None
        for run in runs:
            seed = run["seed"]
            shared = seed == 304
            path = "comparison.webp" if shared else f"seed-{seed}.webp"
            with Image.open(ROOT / "docs" / path) as atlas:
                self.assertEqual(atlas.size, (372 * (6 if shared else 4), 456))
                panels = np.split(np.asarray(atlas.convert("RGB")), atlas.width // 372, axis=1)
            predictions.add(panels[1 if shared else 0].tobytes())
            keys = LEVELS if shared else LEVELS[1:]
            for key, panel in zip(keys, panels[-len(keys):], strict=True):
                with self.subTest(seed=seed, level=key):
                    stats = run["silhouettes"][key]
                    # One detector pixel is a 6 x 6 square in the rendered crop.
                    rgb = panel[::6, ::6]
                    np.testing.assert_array_equal(panel, rgb.repeat(6, 0).repeat(6, 1))
                    masks = {}
                    for name, color in (("tp", [81, 222, 208]), ("fp", [234, 112, 147]),
                                        ("fn", [128, 159, 250])):
                        masks[name] = np.all(rgb == color, axis=2)
                        self.assertEqual(masks[name].sum(), stats[name])
                    reference = masks["tp"] | masks["fn"]
                    if target is None:
                        target = reference
                    np.testing.assert_array_equal(target, reference)
        self.assertEqual(len(predictions), len(runs))

    def test_public_surfaces_are_closed_and_oriented(self):
        script = (ROOT / "docs/surfaces.js").read_text(encoding="utf-8")
        meshes = json.loads(script.split("const surfaces = ", 1)[1].strip().removesuffix(";"))
        self.assertEqual(len(meshes), 2)
        for mesh in meshes:
            self.assertEqual(set(mesh), {"vertices", "triangles"})
            points = np.array(mesh["vertices"]).reshape(-1, 3)
            faces = np.array(mesh["triangles"]).reshape(-1, 3)
            for array in (points, faces):
                self.assertTrue(np.issubdtype(array.dtype, np.integer))
            self.assertEqual(len(np.unique(points, axis=0)), len(points))
            np.testing.assert_array_equal(np.unique(faces), np.arange(len(points)))
            a, b, c = points[faces].transpose(1, 0, 2)
            normals = np.cross(b - a, c - a)
            self.assertTrue(normals.any(axis=1).all())
            self.assertGreater((a * normals).sum(), 0)
            # Each oriented edge must occur exactly once in both directions.
            edges = [(int(i), int(j)) for face in faces
                     for i, j in zip(face, np.roll(face, -1))]
            self.assertEqual(len(set(edges)), len(edges))
            self.assertEqual(set(edges), {(j, i) for i, j in edges})
