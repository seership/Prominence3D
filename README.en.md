<h1 align="center"><img src="docs/mark.svg" width="38" alt=""> Prominence3D</h1>

<p align="center"><strong>Reconstructing solar prominences in 3D from spacecraft observations in extreme ultraviolet</strong></p>
<p align="center">
  <a href="https://seership.github.io/Prominence3D/?lang=en&amp;az=335&amp;el=8#field"><strong>Rotate the model</strong></a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=en#evolution">Watch the eruption</a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=en#north-arc">North arc</a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=en#validation">Validation</a> ·
  <a href="README.md">中文</a>
</p>

[![A rotating 3D surface and its projected emission at matching angles. The two branches overlap and separate as the viewpoint changes.](results/orbit.gif)](https://seership.github.io/Prominence3D/?lang=en&az=335&el=8#field)

**Two branches can look like one from a different angle.** The left panel shows the reconstructed surface. The right panel integrates emission along the same lines of sight. Both panels show a single instant on 7 March 2023, with the camera advancing 5° per frame.

## Three spacecraft resolve two branches

SDO, STEREO-A and Solar Orbiter captured the eruption from three directions at 304 Å. Prominence3D fits a neural field in PyTorch that assigns an emission strength to each point in space. Integrating through the field gives a prediction of the brightening seen by each camera.

[![SDO/AIA observation beside the three-view reconstruction. The two branches reach 139.95 and 132.97 Mm above the photosphere.](results/branches.png)](https://seership.github.io/Prominence3D/?lang=en&az=335&el=17#field)

The orange branch reaches about **140,000 km** above the photosphere and the blue branch reaches **133,000 km**. Together they account for **79.6% of the modeled emission**. These estimates come from the voxel field before mesh simplification. Several spatial distributions can produce similar images from just three viewpoints.

[Isolate the blue mesh](https://seership.github.io/Prominence3D/?lang=en&mode=mesh&b=2&az=24&el=17#field) · [Explore projected emission](https://seership.github.io/Prominence3D/?lang=en&mode=flux&az=335#field)

### 70 minutes above the solar limb

[![Five SDO/AIA observations from 19:45 to 20:55 UTC. The center image is the reference exposure for the reconstruction.](results/evolution.png)](https://seership.github.io/Prominence3D/?lang=en#evolution)

Follow the upper-right edge of the Sun. Bright strands appear at 20:15 UTC. At 20:25 the two branches become visible. Ten minutes later the top spreads out, with a slender arc still connecting it to the disk. [Step through all 118 observations](https://seership.github.io/Prominence3D/?lang=en#evolution). The 3D fit uses only the near-simultaneous views around 20:25.

## One north arc, two emitting regions

On 23 September 2022, SDO and Solar Orbiter viewed another eruption from directions **165.8° apart**. In the left panel, the orange region hides most of the blue one. A 90° turn reveals a gap between them.

[![Two views of the north arc alongside observed and reprojected brightening for AIA and EUI.](results/north-arc.png)](https://seership.github.io/Prominence3D/?lang=en#north-arc)

These two regions account for **90.0%** of the modeled emission. Both cameras contributed to the fit. Normalized root mean square error (NRMSE) on held-out target pixels was **0.275 for AIA** and **0.290 for EUI**. [Rotate the arc and enlarge the comparisons](https://seership.github.io/Prominence3D/?lang=en#north-arc).

## A prediction for a withheld spacecraft

For a separate test of the March 2023 eruption, we trained on AIA and EUI alone. We kept STEREO-A/EUVI out of the support, intensity calibration, training and checkpoint selection, then projected the field into the EUVI camera.

[![EUVI observation and prediction for seed 304, followed by geometry and 90% emission masks. Green marks overlap, red marks extra pixels and blue marks misses.](results/euvi.png)](https://seership.github.io/Prominence3D/?lang=en&seed=304&level=90&compare=error&layout=split#holdout)

**The red area shrinks on the right, while the blue gap grows at the bottom.** At the 90% emission cutoff, the best of five runs (seed 304) produced **173 fewer false positives** and **35 more misses** than the geometric baseline. Intersection over union (IoU) rose from 0.4889 to **0.5344**, a gain of **4.55 percentage points**.

Across all five runs, the mean off-limb **ROC AUC was 0.8921**, with a range of 0.8920–0.8922. Brightness ranking remained stable while the predicted boundary varied with the seed. Mean IoU at 90% was **0.4776 ± 0.0385**. Two runs exceeded the geometric baseline.

[Slide between observation and prediction](https://seership.github.io/Prominence3D/?lang=en&seed=304&layout=split#holdout) · [Inspect all five seeds](https://seership.github.io/Prominence3D/?lang=en#validation)

<details>
<summary><strong>Five runs, three thresholds and pixel counts</strong></summary>

| Seed | Selected step | IoU · 85% | IoU · 90% | IoU · 95% | ROC AUC |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 7 | 800 | 0.4646 | 0.4588 | 0.4844 | 0.8921 |
| 42 | 1,100 | 0.4364 | 0.4473 | 0.4709 | 0.8921 |
| 137 | 800 | 0.4390 | 0.4472 | 0.4610 | 0.8920 |
| **304** | **900** | **0.5318** | **0.5344** | **0.5178** | 0.8922 |
| 1024 | 900 | 0.4841 | 0.5000 | 0.5154 | 0.8922 |
| Mean | — | 0.4712 | 0.4776 | 0.4899 | 0.8921 |

| Seed 304 | Overlap | Extra | Missed | IoU |
| --- | ---: | ---: | ---: | ---: |
| Geometry | 617 | 483 | 162 | 0.4889 |
| 85% | 569 | 291 | 210 | 0.5318 |
| 90% | 582 | 310 | 197 | 0.5344 |
| 95% | 597 | 374 | 182 | 0.5178 |

The five fits share the same observations, geometric support, split and budget of 1,600 optimization steps. Percentages refer to cumulative emission before component filtering. IoU uses the full valid detector area. ROC AUC compares 779 target pixels with 41,017 off-limb negatives. The sample standard deviation measures training variability on one eruption. Transfer to other eruptions remains untested.

</details>

<details>
<summary><strong>Retraining and independent evaluation of the archived model</strong></summary>

| Metric | Retrained (seed 304) | Archived |
| --- | ---: | ---: |
| Two views → EUVI, off-limb ROC AUC | 0.8922 | 0.8922 |
| Two views → EUVI, IoU at 90% | 0.5344 | 0.5226 |
| Three views, AIA validation NRMSE (157 pixels) | 0.4567 | 0.3886 |
| Three views, EUVI validation NRMSE (150 pixels) | 0.3751 | 0.3821 |
| Three views, EUI validation NRMSE (167 pixels) | 0.3616 | 0.3499 |

Three-view validation uses staggered 4 × 4 detector blocks. The two branches shown above come from the archived three-view model. Independent evaluation recomputes the projections ray by ray. Retraining starts from random weights.

</details>

## Inspect and verify locally

Download the repository and open [docs/index.html](docs/index.html) offline. Python 3.11+ and the standard library are enough to check the [training record](results/retraining.json), [archived metrics](results/metrics.json) and [five-run study](results/seeds.json).

```bash
python -m heliofield.audit
python -m heliofield.audit results/metrics.json
python -m heliofield.stability
```

<details>
<summary><strong>Install dependencies, run tests and explore the code</strong></summary>

```bash
python -m pip install .
python -m unittest discover -s tests -v
```

[Ray traversal](heliofield/rays.py) → [Neural field](heliofield/field.py) → [Training](heliofield/train.py) → [Evaluation](heliofield/evaluation.py) → [Mesh extraction](heliofield/surface.py) → [Browser renderer](docs/renderer.js)

The repository includes algorithms, observation sequences, simplified meshes, rendered projections and summary metrics. The original FITS files, prepared training inputs and weights are private. Full retraining requires locally prepared rays and support masks following the [input contract](METHODS.md). [Rebuilding the README figures](METHODS.md#readme-figures) requires only the public assets.

</details>

## Observations and related work

Observations courtesy of [NASA/SDO and the AIA science team](https://sdo.gsfc.nasa.gov/data/rules.php), [Helioviewer](https://helioviewer.org/), [STEREO/SECCHI and NRL](https://stereo-ssc.nascom.nasa.gov/) and [Solar Orbiter/EUI](https://doi.org/10.24414/djgv-ff95). Solar Orbiter is an ESA and NASA mission. See [Rochus et al. (2020)](https://doi.org/10.1051/0004-6361/201936663) for the EUI instrument and [Jarolim et al., SuNeRF](https://arxiv.org/abs/2401.16388) for related work on solar neural fields.

<a href="https://github.com/seership/Prominence3D/actions/workflows/checks.yml"><img src="https://github.com/seership/Prominence3D/actions/workflows/checks.yml/badge.svg" alt="CI"></a> · [Methods](METHODS.md) · [中文](README.md)
