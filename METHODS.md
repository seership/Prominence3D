# Prominence3D methods and input contract

## Observation and split

The three-view reconstruction and the withheld-camera test use the eruption on 7 March 2023. The [north arc](#the-interactive-figures) is a separate two-view reconstruction from 23 September 2022. Each March camera contributes one event frame and a pre-event reference at 304 Å. Times below are UTC exposure midpoints at each spacecraft. The maximum separation after light-travel correction to 1 AU is 22.163 s for the three event frames. A static reconstruction ignores motion during this interval.

| Instrument | Background | Event | Valid detector rays |
| --- | --- | --- | ---: |
| SDO / AIA | 19:45:18.580 | 20:25:42.597 | 35,239 |
| STEREO-A / SECCHI EUVI | 19:45:47.007 | 20:25:47.008 | 52,520 |
| Solar Orbiter / EUI FSI | 19:45:25.236 | 20:22:55.240 | 60,221 |

The pipeline starts **after** pointing correction, exposure calibration, spatial resolution matching, background preparation and instrument-specific pixel-to-ray conversion. Use the [SDO archive](https://sdo.gsfc.nasa.gov/data/), [STEREO Science Center](https://stereo-ssc.nascom.nasa.gov/) and [EUI release 7.0](https://www.sidc.be/EUI/data/latest_release_notes.html) for mission products. The prepared masks and calibration products for this experiment are private. Downloading the original images alone will not reconstruct the exact inputs.

- **Pair** uses AIA and EUI. Construct its support and intensity scale from those two cameras. Exclude EUVI from the split, sampler, gain estimation and checkpoint choice. Its pose is needed only to evaluate the final projection. The model has 92,801 trainable parameters.
- **Triple** uses all three cameras. AIA has unit gain. Two learnable log gains account for relative brightness, bringing the trainable count to 92,803. This model cannot serve as a blind EUVI test.
- The within-view validation split is a staggered pattern of 4 × 4 detector blocks. For camera index (v = 0, 1, 2) in AIA, EUVI, EUI order, form the sum of integer block coordinates. For the pair add (3v) and take the remainder modulo 10. For the triple add (2v) and take the remainder modulo 5. Remainder zero denotes validation. These blocks share event geometry and are used for model selection.

## Representation and rendering

Each input ray is clipped to the observation shell and the first intersection with the opaque photosphere. For this event, the support uses a voxel width of 0.005078125 solar radii, a three-pixel tolerance around projected target masks, and agreement in at least two visible cameras. The pair uses 49,331 active voxels and the triple uses 98,709.

The field normalizes HCI coordinates around the active bounding box, using 0.55 times its longest span for all three axes. Six dyadic sine/cosine bands yield 39 features including the normalized coordinates. A six-layer, width-128 ReLU MLP receives a skip connection at layer four. Softplus keeps the emission non-negative.

For each ray, sort its grid-plane crossings and test interval midpoints for membership. Integrate over the span from the first occupied interval to the last. Mask every sample so disjoint components do not fill empty space. With no absorption, predicted excess intensity is

$$
\widehat{\Delta I}_v = g_v \sum_{j=1}^{N} \mathbf{1}_{S}(x_j)\,\epsilon_\theta(x_j)\,\Delta s .
$$

Input differences retain their sign. A strictly positive emitter cannot describe dimming. The observation plots clip negative differences only for display. The two intensity panels use the same asinh transform and a common display scale. The branch panels sum estimated emission in orthogonal HCI projections and apply display smoothing. Neither operation changes the metrics.

## Training and scoring

The real-data rerun used CPU PyTorch, two threads, seed 304, 1,600 Adam steps and a cosine decay from 0.0003 to 0.00003. Each step draws 192 rays balanced by camera, with approximately 65% on target. There are 96 jittered integration points per training ray and 128 midpoints at evaluation. Measure the camera-balanced validation loss every 100 steps and select its minimum from step 400 onward. The pair selected step 900 and the triple selected step 1,200. Both loss histories are in [retraining.json](results/retraining.json).

The pointwise loss combines squared errors in linear and asinh-stretched intensity with weights 1 and 0.1. Interior regularization samples 512 positions per step. It penalizes the spatial gradient of log-normalized emission using a Charbonnier penalty, mean relative emission and squared log gains. Coefficients are 0.0003, 0.0008 and 0.01 respectively.

| Quantity | Evaluation set | Computation |
| --- | --- | --- |
| ROC AUC | EUVI impact parameter above one solar radius | Positive-negative ranking pairs, with half credit for ties |
| Silhouette IoU | All valid EUVI detector rays | TP / (TP + FP + FN) from exact ray intersections |
| Relative RMSE | Valid target pixels in held-out blocks, per training view | Square root of residual sum of squares divided by reference energy, with both sums inside the square root |

The silhouette threshold uses cumulative emission **before** component filtering. Keep six-connected regions contributing at least 5% of the total emission, or the largest by emission if none qualify. Reproject the selected voxels without thresholding the EUVI image. The three reported levels are a sensitivity analysis. The 90% level was also used in the earlier study. The full geometric support is the baseline. Apparent localization quality depends on the observer geometry and target annotations.

The earlier fit was independently evaluated with the rewritten ray traversal and field code. The pair used step 800 and the triple step 1,300. The earlier three-view field supplies the branch illustration. Height uses the maximum radial distance of a component's voxel centers minus the solar radius, taking one solar radius as 695.7 Mm.

## Sensitivity to initialization and sampling

The [five-run study](results/seeds.json) repeats the two-view protocol with seeds 7, 42, 137, 304 and 1024. Seed 304 is the original configuration. All five runs share the same event, calibration, masks, support, split, 1,600 steps and optimizer settings. The seed controls model initialization, ray selection, integration jitter and the sampling of regularization points. The EUVI scores do not select a checkpoint. The five resulting projections are correlated, so the sample standard deviation describes training variability only.

```bash
# Public aggregates, standard library only
python -m heliofield.stability

# Requires prepared local frames for the same event
python -m heliofield.stability --train private/two
```

ROC AUC measures pairwise ordering on the off-limb detector, where many negatives lie outside the support. IoU compares the geometry of a binary projection at a specific cumulative emission fraction. A similar AUC can coexist with very different IoU values. Report both and retain the failed runs.

## Geometry controls, ROC decomposition and brightness ranking

To separate geometric reach from intensity fitting in the archived two-view EUVI holdout (seed 304, step 800), [results/controls.json](results/controls.json) evaluates three additional controls against the same EUVI reference polygon $T$ (779 pixels) and signed background-subtracted brightness $D$:

- **Support padding sensitivity ($G_0$–$G_3$).** Define $S_p = \{\mathbf{x}\in V : \max(d_{\mathrm{AIA}}(\mathbf{x}), d_{\mathrm{EUI}}(\mathbf{x})) \le p\}$ for $p = 0, 1, 2, 3$ pixels, where $d_v(\mathbf{x})$ is the Euclidean pixel distance from the nearest projected pixel to the training polygon $M_v$. Projecting $S_p$ into EUVI yields masks $G_p$ ($G_3 = U$ is the training support). Comparing `N90` against `G0`–`G3`—and under deterministic integer translations of $T$ in $[-w, w]^2$ for $w \in \{1, 2, 3\}$ pixels—quantifies how much apparent IoU gain stems from pre-optimization mask dilation and registration timing (22.16 s at 1 AU, ~6.3 Mm leading-edge displacement).
- **Uniform-emission path-length control ($L$) and exact voxel integration ($B^{\mathrm{grid}}$).** Sorting all grid-plane intersections along each EUVI ray gives exact chord segments $\ell_{ij}$ in every active voxel $j \in S_3$ (implemented in `Grid.integrate` in [heliofield/rays.py](heliofield/rays.py)). Integrating unit emission yields the zero-training chord-length prediction $L_i = \sum_{j \in S_3} \ell_{ij}$; integrating voxel-center network values yields $B_i^{\mathrm{grid}} = \sum_{j \in S_3} \ell_{ij}\epsilon_\theta(\mathbf{x}_j)$, which checks sensitivity to 128-sample ray marching ($B_i$).
- **Exact off-limb ROC-AUC decomposition.** Because $L$, $B$ and $B^{\mathrm{grid}}$ are all strictly positive on $U = G_3$ and identically zero outside $U$, partitioning all positive–negative pairs by membership in $U$ gives

$$
A_{\mathrm{all}} = a(1-b) + \tfrac{1}{2}(1-a)(1-b) + ab\,A_U,
$$

where $a = |U \cap T| / |T| = 617 / 779$ and $b = |U \setminus T| / |\text{off-limb} \setminus T| = 483 / 41{,}017$. Only $ab = 0.009327$ (**0.93%**) of all off-limb pairs lie inside $U$, fixing $A_{\mathrm{all}} = 0.885469 + 0.009327\,A_U$. Evaluating binary discrimination inside $U$ (AUC and average precision) alongside Spearman rank correlation $\rho$ with signed EUVI brightening on $U$ (1,100 px), $T$ (779 px) and $H = U \cap T$ (617 px) isolates what intensity fitting actually adds.

```bash
# Audit every mask count, AUC decomposition identity and cross-check with metrics.json
python -m heliofield.controls
```

## The interactive figures

[Open the explorer](https://seership.github.io/Prominence3D/?lang=en) or open [docs/index.html](docs/index.html) from a local checkout. It needs no server or model downloads. The first scene shows two connected components of the archived three-view fit at one observation time. Drag to rotate, press the arrow keys to change angles, use + and − to zoom, and press Home to reset.

**Surface and mesh.** The [surface exporter](heliofield/surface.py) takes the retained components at 90% cumulative emission, smooths each occupancy mask with a Gaussian of σ = 0.9 voxels and applies marching cubes at level 0.5 with a stride of two voxels. The two meshes share a bounding-box center. Relative coordinates are rounded to 0.5 Mm and coincident vertices are merged. Only the coordinates and triangle indices are serialized. The [renderer](docs/renderer.js) uses orthographic projection, depth testing and interpolated shading. Shading conveys orientation. The height and emission estimates come from the original field, before smoothing. To run the exporter on a local model, install `python -m pip install ".[surface]"` and call `heliofield.surface.export(model, grid, destination)`.

**Emission.** This mode shows 72 orthographic projections of the retained emission volume. Each frame advances 5° around HCI Z at an elevation of 8°. Brightness accumulates on a detector at 1.4 pixels per Mm with identical smoothing and tone mapping for each frame. The two colors identify connected components. No temporal evolution is inferred.

**North arc.** The rotation shows one instant of the September 23, 2022 fit. The two surfaces use the six-connected regions of `cum90_sig5` in the CME archive (`rerun/v2_e2/summary/E2_stagger.npz`), with the same mesh extraction as above. Their shares of total emission are computed from the original `epsilon` grid. The camera starts at an azimuth of 87° and elevation of 7° in the viewer convention. The slider reports the azimuth. The side preset turns the camera by 90° to 177°. The scale bar updates as the model fits the frame.

The four panels are lossless crops of Figure 25 from the CME archive (`rerun/v2_e2/summary/figures/fig25_arc.png`, run `E2_stagger`). They show observed and reprojected brightening on the same linear color scale from 0 to 0.85. The NRMSE values come from `rerun/v2_e2/summary/brightness.csv` and measure brightening on the held-out target pixels within AIA and EUI (70 and 36 pixels, respectively). Both views contribute to the fit.

**Eruption time series.** The March 7, 2023 sequence combines seven calibrated SDO/AIA 304 Å keyframes with 111 observations from [Helioviewer](https://api.helioviewer.org/docs/v2/api/api_groups/jpeg2000.html) (source 13). Times are UTC exposure midpoints at the spacecraft. Playback steps through observations at 400 times the recorded pace, usually 36 seconds of solar time per frame. The fourth thumbnail selects the original 20:25:42.597 AIA exposure used in the three-view reconstruction.

The seven keyframes use the archive's AIA 304 Å color table and asinh stretch (0.01), with limits at the 1st and 99.9th percentiles of valid pixels in E1-05. Each uses columns 148–1527 and rows 246–1533 of the calibrated north-up crop, indexed from zero at the upper left. Each panel in the WebP strip measures 1080 × 1008 pixels.

The additional frames use the JPEG 2000 headers' T_OBS values and the corresponding north-up region (columns 2674–4053, rows 207–1494). We retained the local frames at the seven nearest sampling positions. A fixed display curve maps the JPEG 2000 grayscale values to the AIA palette, using the shared 20:15 exposure (FSN 272873830) for alignment and visual matching. The 675 × 630 panels are stored in chronological order in 4 × 4 WebP sheets. Compression and intensity processing differ between the two sources. Use calibrated FITS data for photometry.

**Held-out view.** Select a row in Validation or [open the EUVI comparison](https://seership.github.io/Prominence3D/?lang=en&layout=split#holdout). A separate two-camera fit produces the prediction for each seed. The observation and geometry panels are shared. Choose a seed and switch between brightness and silhouette errors, or drag the divider to compare aligned images. Changing the cumulative emission cutoff updates the silhouette, precision, recall and IoU. The continuous brightness prediction and its ROC AUC stay fixed for a given seed.

All panels use one crop. Tests verify the same target positions across all 15 error maps and the geometry baseline, then check the three pixel counts against the published statistics. Run `python -m tools.build_explorer` to refresh the summary data from those reports. Rendering new image assets with [display.py](heliofield/display.py) requires local predictions and the calibrated reference frame. Use `comparison(..., shared=True)` for seed 304 and `shared=False` for the four other runs.

## README figures

[The figure builder](tools/render_readme.cjs) uses the viewer's public meshes, projection atlases, observation tiles and light-theme color maps. Run these commands from the repository root with Node.js 22.12+ and npm to regenerate `branches.png`, `evolution.png`, `north-arc.png`, `euvi.png` and `orbit.gif` in `results/`. No model weights are needed. The published `controls.png` is supplied separately; its aggregate statistics can be checked from `results/controls.json`.

```bash
npm install --no-save --package-lock=false playwright@1.62.1 sharp@0.35.5
npx playwright install chromium
node tools/render_readme.cjs
```

Set `BROWSER_CHANNEL=msedge` to use an installed Microsoft Edge instead of downloading Chromium. Fonts and rasterization vary by platform.

- [Branches](results/branches.png) shows the SDO/AIA reference exposure beside two views of the archived three-view reconstruction at +17° elevation and a shared physical scale (azimuths 285° and 335°). The AIA exposure has a different viewing direction. [Evolution](results/evolution.png) uses keyframes 1, 3, 4, 5 and 7 of the AIA strip.
- [Orbit](results/orbit.gif) is a supplementary 72-frame animation pairing the rendered isosurface with a line-of-sight projection at identical center, physical scale, elevation and azimuth, starting at 335° and advancing 5° per frame.
- [North arc](results/north-arc.png) shows two independently framed views of the same mesh and both cameras' observations and reprojections. The NRMSE values are within-camera validation scores.
- [EUVI](results/euvi.png) uses the observation, prediction, geometry and 90% emission panels of the seed 304 atlas. Scores come from [the five-run study](results/seeds.json). The first two panels share a brightness mapping. Darker colors indicate higher excess intensity.

## Running on prepared frames

Use a local directory such as `private/`. Supply one NumPy archive per camera named `AIA.npz`, `EUI.npz` and, for evaluation or triple training, `EUVI.npz`. Each file must contain exactly the following arrays. No object or pickle data is needed.

| Key | Shape and type | Meaning |
| --- | --- | --- |
| `xy` | (N, 2) integer | Detector column and row |
| `origin` | (3,) float64 | Observer position in heliocentric inertial coordinates, solar radii |
| `direction` | (N, 3) float64 | Unit vectors from observer toward the Sun |
| `near`, `far` | (N,) float64 | Ordered distances along each ray, already clipped for occultation |
| `impact` | (N,) float64 | Distance of each line of sight from the Sun's center, solar radii |
| `delta` | (N,) float32 | Signed normalized event minus background intensity |
| `target`, `valid` | (N,) bool | Target indicator and background validity for each ray |

Each support file contains `lower` (three float64 coordinates of the lower outer corner), `pitch` (positive scalar), `mask` (3D Boolean array indexed x, y, z) and `views` (ordered Unicode array). Use `pair.npz` with AIA, EUI or `triple.npz` with AIA, EUVI, EUI. Generate each independently. The camera list is a provenance check, not proof of the preprocessing procedure.

Use separate input folders if the brightness scales differ. In this rerun, calibrated relative intensities were divided by 16.999717 for the pair and 11.369712 for the triple. The blind intensity plot converts predictions to the common display scale only after fitting. A change in scale does not affect rank-based AUC.

```bash
python -m heliofield.train private/two --pair
python -m heliofield.evaluate private/two runs/pair.pt --pair
python -m heliofield.train private/three
python -m heliofield.evaluate private/three runs/triple.pt
```

At evaluation the model checks the camera set and grid fingerprint. The pair evaluator only reads the EUVI frame and the pair support. Checkpoints contain the model and selection history. Keep them local. The aggregate audit in the [README](README.md) checks arithmetic and checkpoint selection from summary values. It cannot verify pixel labels, calibration or model provenance without the private inputs.
