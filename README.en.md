# Prominence3D · Solar prominence reconstruction in PyTorch

[![checks](https://github.com/seership/Prominence3D/actions/workflows/checks.yml/badge.svg)](https://github.com/seership/Prominence3D/actions/workflows/checks.yml)
**[Rotate the 3D model](https://seership.github.io/Prominence3D/?lang=en)** · [Compare observation and prediction](https://seership.github.io/Prominence3D/?lang=en&layout=split#holdout) · [Five runs](https://seership.github.io/Prominence3D/?lang=en#runs) · [Methods](METHODS.md) · [中文](README.md)

Three spacecraft observed the same prominence eruption on 7 March 2023 at 304 Å. How much of the third image can we recover from the other two?

<p align="center">
  <a href="https://seership.github.io/Prominence3D/?lang=en"><img src="results/orbit.gif" width="512" alt="An orbit around two reconstructed branches of solar emission"></a>
</p>

The animation rotates around a **three-camera** reconstruction at one observation time. The gold and cyan components contribute 57.8% and 21.8% of the estimated total emission. Their maximum heights above the photosphere are about 140 and 133 Mm. These are model estimates. A sparse set of projections does not uniquely determine the 3D structure.

[Inspect the cyan branch as a mesh](https://seership.github.io/Prominence3D/?lang=en&mode=mesh&b=2&az=24&el=17) or rotate both surfaces. Drag or use the arrow keys to change the viewing angle. The link button copies the current view, seed, cutoff and comparison settings.

## A blind test on the third camera

A separate model uses SDO/AIA and Solar Orbiter/EUI. It learns a non-negative function of position, then integrates the predicted emission along detector rays. STEREO-A/EUVI contributes no training image, support mask, normalization statistic or checkpoint selection score.

![EUVI reference and prediction with geometry and emission-core errors](results/euvi.png)

The first two panels use the same intensity mapping. Teal marks overlap, pink marks excess area and blue marks missed pixels. The figure shows the original run with seed 304. At the 90% cumulative emission level, false positives fell from 483 to 310 while missed pixels rose from 162 to 197. IoU increased from 0.4889 to 0.5344 for this run. The five-run mean at the same cutoff was 0.4776 ± 0.0385.

## Does the gain repeat?

Five runs share the same eruption, support, split and budget of 1,600 Adam steps. Seeds change initialization, ray sampling and integration jitter. The [interactive comparison](https://seership.github.io/Prominence3D/?lang=en#runs) reports every run at all three thresholds.

| Metric | Five-run mean | Sample SD | Range |
| --- | ---: | ---: | ---: |
| Off-limb ROC AUC | 0.8921 | 0.00009 | 0.8920–0.8922 |
| IoU at 85% | 0.4712 | 0.0391 | 0.4364–0.5318 |
| IoU at 90% | 0.4776 | 0.0385 | 0.4472–0.5344 |
| IoU at 95% | 0.4899 | 0.0258 | 0.4610–0.5178 |

**Two of five** runs exceeded the 0.4889 geometry baseline at 90%. Ranking remained stable while the projected boundary moved. ROC AUC compares 779 target pixels with 41,017 off-limb negatives, many of which lie outside the support. IoU depends on which structures survive the emission cutoff and connected-component filter. The study measures sensitivity to training randomness on one event. It cannot establish transfer to other eruptions.

## Inspect or verify

Download the repository and open [docs/index.html](docs/index.html) locally for a server-free version. These commands run with Python 3.11+ and the standard library.

```bash
python -m heliofield.stability
python -m heliofield.audit
python -m heliofield.audit results/metrics.json
```

The checks recompute ratios from aggregate counts and verify the checkpoint choice against recorded validation losses. To run the full numerical and display tests, install the CPU-compatible package.

```bash
python -m pip install .
python -m unittest discover -s tests -v
```

The [ray traversal](heliofield/rays.py), [neural field](heliofield/field.py), [training loop](heliofield/train.py), [evaluation](heliofield/evaluation.py) and [sensitivity study](heliofield/stability.py) are included. Public results include rendered figures, [aggregate measurements](results/seeds.json) and a [simplified surface](heliofield/surface.py) for each branch. The browser draws 2,818 triangles in total. Heights and emission fractions come from the full reconstruction before simplification. Repeating training requires locally prepared rays and supports as described in the [input contract](METHODS.md). The original FITS files, training samples and weights are excluded.

## Acknowledgements

Observations courtesy of [NASA/SDO and the AIA science team](https://sdo.gsfc.nasa.gov/data/rules.php), [STEREO/SECCHI and NRL](https://stereo-ssc.nascom.nasa.gov/) and [Solar Orbiter/EUI](https://doi.org/10.24414/djgv-ff95). Solar Orbiter is an ESA and NASA mission. See [Rochus et al. (2020)](https://doi.org/10.1051/0004-6361/201936663) for the EUI instrument and [Jarolim et al., SuNeRF](https://arxiv.org/abs/2401.16388) for related work on solar neural fields. Prominence3D models local optically thin excess emission and does not forecast CME trajectories.
