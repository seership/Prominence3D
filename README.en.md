<h1 align="center"><img src="docs/mark.svg" width="38" alt=""> Prominence3D</h1>

<p align="center">3D reconstruction of solar prominences from multi-view extreme-ultraviolet observations</p>

<p align="center">
  <a href="https://seership.github.io/Prominence3D/?lang=en&amp;az=335&amp;el=17#field">Interactive 3D viewer</a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=en#evolution">70-minute time series</a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=en#north-arc">North arc</a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=en#validation">Validation</a> ·
  <a href="https://github.com/seership/Prominence3D/archive/refs/heads/main.zip">Download public ZIP</a> ·
  <a href="README.md">中文</a>
</p>

Prominence3D fits a 3D neural emission field in PyTorch to multi-view spacecraft observations and integrates along each camera's lines of sight to predict the observed brightening.

[![SDO/AIA 304 Å observation at 20:25 UTC on 7 March 2023 alongside two views of the archived three-view reconstruction. The orange and blue branches overlap at 285° azimuth and separate at 335°.](results/branches.png)](https://seership.github.io/Prominence3D/?lang=en&az=335&el=17#field)

Left: SDO/AIA 304 Å reference exposure. Center and right: two views of the reconstructed surface at +17° elevation; rotating from 285° to 335° azimuth separates the two branches that overlap at 285°. Both model views differ from the AIA viewing direction.

[Rotate the model](https://seership.github.io/Prominence3D/?lang=en&az=335&el=17#field) · [Inspect blue branch mesh](https://seership.github.io/Prominence3D/?lang=en&mode=mesh&b=2&az=24&el=17#field) · [View projected emission](https://seership.github.io/Prominence3D/?lang=en&mode=flux&az=335#field) · [360° surface and emission animation (5°/frame)](results/orbit.gif)

## Three-view reconstruction (7 March 2023)

SDO/AIA, STEREO-A/EUVI and Solar Orbiter/EUI observed the eruption from three directions at 304 Å. The reconstruction fits the brightening across near-simultaneous exposures around 20:25 UTC.

The orange branch reaches 139.95 Mm (about 140,000 km) above the photosphere and the blue branch reaches 132.97 Mm (about 133,000 km). They account for 57.8% and 21.8% of the modeled emission, respectively (79.6% combined). Heights and emission fractions are computed from the voxel field before mesh simplification.

Three viewing directions do not uniquely determine the 3D emission distribution; different spatial structures can produce similar projected images.

### SDO/AIA time series

[![SDO/AIA 304 Å observations at 19:45, 20:15, 20:25, 20:35 and 20:55 UTC on 7 March 2023. The center image is the reference exposure for the 3D reconstruction.](results/evolution.png)](https://seership.github.io/Prominence3D/?lang=en#evolution)

Bright strands appear above the upper-right limb at 20:15 UTC, and both branches are visible by 20:25. By 20:35 the upper prominence spreads outward while a thin arc on the right remains connected to the disk. The [70-minute time series](https://seership.github.io/Prominence3D/?lang=en#evolution) includes all 118 frames for continuous playback or frame-by-frame inspection. The 3D fit uses only the near-simultaneous exposures around 20:25.

## North arc (23 September 2022)

SDO and Solar Orbiter observed this eruption from directions 165.8° apart. In the left view, the orange region obscures most of the blue region; rotating the model by 90° shows the gap between them.

[![Two views of the reconstructed north arc separated by 90°, alongside observed and reprojected brightening for SDO/AIA and Solar Orbiter/EUI.](results/north-arc.png)](https://seership.github.io/Prominence3D/?lang=en#north-arc)

The two regions account for 90.0% of the modeled emission. Both cameras contributed to the fit, with held-out target-pixel NRMSE of 0.275 for AIA and 0.290 for EUI. [Rotate the north arc and enlarge the observation comparisons](https://seership.github.io/Prominence3D/?lang=en#north-arc).

## Held-out EUVI validation

In a separate two-view experiment on the 7 March 2023 eruption, we trained on AIA and EUI alone. STEREO-A/EUVI was excluded from support construction, intensity calibration, training and checkpoint selection, and used only to evaluate the final projection.

[![EUVI observation, two-view prediction, geometric baseline and 90% emission core for seed 304. Green marks overlap, red marks false positives and blue marks misses.](results/euvi.png)](https://seership.github.io/Prominence3D/?lang=en&seed=304&level=90&compare=error&layout=split#holdout)

At the 90% cumulative emission cutoff, seed 304 achieved the highest intersection over union (IoU) among the five runs. Relative to the geometric baseline, false positives shrink on the right while misses grow at the bottom: 173 fewer false positives and 35 more misses, raising IoU from 0.4889 to 0.5344 (+4.55 percentage points).

Across all five runs, mean off-limb ROC AUC was 0.8921 (range 0.8920–0.8922). Because all runs share the same geometric support, full-crop off-limb AUC varies little, whereas the predicted boundary is more sensitive to initialization: mean IoU at 90% was 0.4776 ± 0.0385, with two of five runs exceeding the geometric baseline.

[Slide between observation and prediction](https://seership.github.io/Prominence3D/?lang=en&seed=304&layout=split#holdout) · [Inspect all five runs](https://seership.github.io/Prominence3D/?lang=en#validation)

### Emission thresholds and silhouette errors

The EUVI frame contains 779 target pixels. Raising the cumulative emission cutoff from 85% to 95% reduced the mean number of misses by 48.6 pixels per run and added 61.6 false positives.

| Emission cutoff | Mean false positives | Mean misses | Mean IoU ± sample SD | Runs above geometric IoU |
| ---: | ---: | ---: | ---: | ---: |
| 85% | 230.0 | 302.6 | 0.4712 ± 0.0391 | 1/5 |
| 90% | 256.8 | 283.6 | 0.4776 ± 0.0385 | 2/5 |
| 95% | 291.6 | 254.0 | 0.4899 ± 0.0258 | 2/5 |

At 95%, mean IoU exceeded the geometric baseline (0.4889) by about 0.1 percentage points, and only two of five runs beat that baseline. All five runs used the same eruption, so these results do not establish a preferred cutoff for other events.

[Download per-run counts and scores (CSV)](https://raw.githubusercontent.com/seership/Prominence3D/main/results/thresholds.csv) · [Calculation](heliofield/stability.py)

### Geometric controls and internal brightness ranking

The comparisons below evaluate the archived two-view fit (seed 304, step 800); the retrained model shown above uses the same seed selected at step 900.

The AIA and EUI target masks define the geometric support. Padding the training masks by 0 to 3 pixels yields projected masks G0–G3; N85, N90 and N95 are the model's emission cores at the three cumulative cutoffs.

[![Left: EUVI silhouette IoU for G0–G3 and N85–N95. Center and right: predicted vs observed EUVI brightness ranks on the 617 accessible target pixels for uniform path length and the neural field.](results/controls.png)](https://seership.github.io/Prominence3D/?lang=en#controls)

#### Support padding and silhouette IoU

N90 reaches an IoU of 0.5226, 3.37 percentage points above the 3-pixel padded training support G3 (0.4889) and slightly below the unpadded geometric intersection G0 (0.5249). At comparable projected areas, G1 (863 px) and N90 (870 px) score 0.5176 and 0.5226.

The maximum separation between the three exposures after light-travel correction is 22.16 s, corresponding to roughly 6.3 Mm of motion. Translating the EUVI target polygon over all 25 integer offsets in $[-2, 2]^2$ pixels, N90 exceeds G3 in 19/25 placements and G0 in 6/25.

#### Off-limb ROC AUC decomposition

Among 41,796 off-limb pixels (779 target, 41,017 background), the projected two-view support $U = G_3$ covers 617 target pixels and 483 background pixels.

Only 0.93% of all positive–negative pairs ($298{,}011 / 31{,}952{,}243$) have both pixels inside $U$. Every scoring method assigns zero outside $U$, so the shared geometric support fixes the remaining 99.07% of pairs. Writing $A_U$ for the AUC inside $U$ and $A_{\mathrm{all}}$ for the full off-limb AUC, to six decimal places

$$
A_{\mathrm{all}} \approx 0.885469 + 0.009327\,A_U.
$$

Even inverting the internal ranking completely changes off-limb ROC AUC by less than 0.01.

#### Internal brightness ranking

The uniform-emission control $L$ assumes constant emissivity throughout the support and predicts brightness directly from the path length through $S_3$, without training.

For binary target classification inside $U$ (1,100 pixels), $L$ achieves an AUC of 0.785 and average precision (AP) of 0.843, above the neural field $B$ at 0.725 and 0.713. Restricting evaluation to the 617 accessible target pixels ($H = U \cap T$, fixing both geometric reach and target membership), Spearman's $\rho$ with observed EUVI brightening rises from 0.283 for $L$ to 0.659 for $B$. Replacing 128-sample ray marching with exact piecewise-constant voxel integration $B^{\mathrm{grid}}$ gives $\rho = 0.658$ ($|\Delta\rho| < 0.001$).

In this held-out EUVI test, intensity fitting mainly improves brightness ranking within the accessible part of the prominence, whereas the ~0.89 off-limb ROC AUC is largely determined by the geometric support.

<details>
<summary>Padding widths (G0–G3), uniform path-length control and brightness ranks</summary>

| Mask | Voxels | Area | Hits | Precision | Recall | IoU |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| G0 (0 px padding) | 23,175 | 752 | 527 | 0.701 | 0.677 | **0.5249** |
| G1 (1 px padding) | 30,347 | 863 | 560 | 0.649 | 0.719 | 0.5176 |
| G2 (2 px padding) | 38,415 | 970 | 589 | 0.607 | 0.756 | 0.5078 |
| G3 (3 px padding, training support) | 49,331 | 1,100 | 617 | 0.561 | 0.792 | 0.4889 |
| N85 (85% emission core) | 14,287 | 796 | 532 | 0.668 | 0.683 | 0.5101 |
| N90 (90% emission core) | 17,279 | 870 | 566 | 0.651 | 0.727 | 0.5226 |
| N95 (95% emission core) | 23,204 | 971 | 595 | 0.613 | 0.764 | 0.5152 |

| Score | Off-limb AUC | Off-limb AP | Inside-$U$ AUC | Inside-$U$ AP | Spearman $\rho$ ($U$, 1,100) | Spearman $\rho$ ($T$, 779) | Spearman $\rho$ ($H=U\cap T$, 617) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Uniform path length $L$ (untrained) | 0.89279 | **0.672** | **0.785** | **0.843** | 0.545 | 0.266 | 0.283 |
| Neural field $B$ (128 samples) | 0.89223 | 0.569 | 0.725 | 0.713 | **0.705** | **0.488** | **0.659** |
| Exact voxel integral $B^{\text{grid}}$ | 0.89222 | 0.569 | 0.724 | 0.713 | 0.705 | 0.488 | 0.658 |

Full counts and shift perturbation bounds are recorded in [results/controls.json](results/controls.json) and verified with the standard library alone via `python -m heliofield.controls`.

</details>

<details>
<summary>Five runs, three thresholds and pixel counts</summary>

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

The five fits share the same observations, geometric support, split and budget of 1,600 optimization steps. Percentages refer to cumulative emission before component filtering. IoU uses the full valid detector area; ROC AUC compares 779 target pixels with 41,017 other off-limb pixels. The sample standard deviation measures training variability on one eruption, and transfer to other eruptions remains untested.

</details>

<details>
<summary>Retraining and independent evaluation of the archived model</summary>

| Metric | Retrained (seed 304) | Archived |
| --- | ---: | ---: |
| Two views → EUVI, off-limb ROC AUC | 0.8922 | 0.8922 |
| Two views → EUVI, IoU at 90% | 0.5344 | 0.5226 |
| Three views, AIA validation NRMSE (157 pixels) | 0.4567 | 0.3886 |
| Three views, EUVI validation NRMSE (150 pixels) | 0.3751 | 0.3821 |
| Three views, EUI validation NRMSE (167 pixels) | 0.3616 | 0.3499 |

Three-view validation uses staggered 4 × 4 detector blocks. The two branches in the top figure come from the archived three-view model. Independent evaluation recomputes each projection ray by ray from the archived model; retraining starts from random weights.

</details>

## Local viewing and verification

Download the repository and open [docs/index.html](docs/index.html) to use the viewer offline. Python 3.11+ and the standard library are sufficient to verify the [training record](results/retraining.json), [archived metrics](results/metrics.json), [geometric controls and AUC decomposition](results/controls.json) and [five-run study](results/seeds.json).

```bash
python -m heliofield.audit
python -m heliofield.audit results/metrics.json
python -m heliofield.controls
python -m heliofield.stability
python -m heliofield.stability --csv
```

<details>
<summary>Install dependencies, run tests and explore the code</summary>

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
