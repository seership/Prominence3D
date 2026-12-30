<h1 align="center"><img src="docs/mark.svg" width="38" alt=""> Prominence3D</h1>

<p align="center">基于多视角极紫外观测的日珥喷发三维重建</p>

<p align="center">
  <a href="https://seership.github.io/Prominence3D/?lang=zh&amp;az=335&amp;el=17#field">交互式三维模型</a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=zh#evolution">70 分钟观测序列</a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=zh#north-arc">日珥北弧</a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=zh#validation">验证结果</a> ·
  <a href="https://github.com/seership/Prominence3D/archive/refs/heads/main.zip">下载公开版 ZIP</a> ·
  <a href="README.en.md">English</a>
</p>

Prominence3D 用 PyTorch 拟合日珥的三维神经发射场，沿各相机视线积分得到对应观测方向上的增亮分布。

[![2023 年 3 月 7 日 20:25 UTC 的 SDO/AIA 304 Å 观测，以及同一三视角重建在方位角 285° 和 335° 下的表面模型。橙色和青色分支在 285° 重叠，在 335° 分开。](results/branches.png)](https://seership.github.io/Prominence3D/?lang=zh&az=335&el=17#field)

左图为 SDO/AIA 304 Å 参考曝光，中图和右图为同一时刻三视角重建的表面模型（仰角均为 +17°）。方位角由 285° 转为 335° 后，原本在投影中重叠的两条分支逐渐分开。模型展示视角与 AIA 观测方向不同。

[旋转三维模型](https://seership.github.io/Prominence3D/?lang=zh&az=335&el=17#field) · [查看青色分支网格](https://seership.github.io/Prominence3D/?lang=zh&mode=mesh&b=2&az=24&el=17#field) · [查看发射投影](https://seership.github.io/Prominence3D/?lang=zh&mode=flux&az=335#field) · [360° 表面与发射投影对照动图（每帧 5°）](results/orbit.gif)

## 2023 年 3 月 7 日三视角重建

SDO/AIA、STEREO-A/EUVI 和 Solar Orbiter/EUI 从三个方向观测了这次喷发。模型使用 20:25 UTC 附近的同期 304 Å 图像，联合拟合三个视角的增亮分布。

橙色分支最大高度为 139.95 Mm（约 14.0 万千米），青色分支为 132.97 Mm（约 13.3 万千米），分别占模型总发射量的 57.8% 和 21.8%，合计 79.6%。高度以光球表面为起点，高度与发射量占比均由网格简化前的体素场计算。

三个观测方向不足以唯一确定三维发射分布，不同的空间结构可能产生相近的投影图像。

### SDO/AIA 观测序列

[![2023 年 3 月 7 日 19:45、20:15、20:25、20:35 和 20:55 UTC 的 SDO/AIA 304 Å 观测，中央为三维重建采用的参考帧。](results/evolution.png)](https://seership.github.io/Prominence3D/?lang=zh#evolution)

在太阳右上方边缘，20:15 UTC 可见细丝增亮，20:25 已能分辨两条分支；到 20:35，日珥顶部向外展开，右侧仍有一条细弧连向日面。[完整 70 分钟观测序列](https://seership.github.io/Prominence3D/?lang=zh#evolution)共 118 帧，支持连续播放与逐帧查看。三维重建仅使用 20:25 附近的同期观测。

## 2022 年 9 月 23 日日珥北弧

这次喷发由 SDO 和 Solar Orbiter 从相隔 165.8° 的两个方向观测。在左图视角下，橙色发射区遮挡了大部分青色区域；将模型旋转 90° 后，两者之间的间隙清晰可见。

[![日珥北弧在两个相差 90° 视角下的三维表面，以及 SDO/AIA 和 Solar Orbiter/EUI 的观测增亮与重投影增亮对照。](results/north-arc.png)](https://seership.github.io/Prominence3D/?lang=zh#north-arc)

两个发射区合计占模型总发射量的 90.0%。AIA 与 EUI 均参与拟合，在各自留出的目标像素上，归一化均方根误差（NRMSE）分别为 0.275 和 0.290。[旋转北弧并放大观测对照](https://seership.github.io/Prominence3D/?lang=zh#north-arc)

## EUVI 留出验证

在单独的双视角验证实验中，仅使用 2023 年 3 月 7 日的 AIA 和 EUI 图像训练。STEREO-A/EUVI 不参与支撑域构建、强度标定、训练或模型选择，仅在训练结束后用于投影评估。

[![种子 304 的 EUVI 观测增亮、双视角预测、几何基线与 90% 发射核心。绿色表示命中，红色表示误报，蓝色表示漏检。](results/euvi.png)](https://seership.github.io/Prominence3D/?lang=zh&seed=304&level=90&compare=error&layout=split#holdout)

在 90% 累计发射量阈值下，五次训练中轮廓交并比（IoU）最高的是种子 304。与几何基线相比，预测轮廓右侧的误报区域缩小、底部漏检区域扩大：误报减少 173 个像素，漏检增加 35 个像素，IoU 从 0.4889 提高到 0.5344（+4.55 个百分点）。

五次训练的日面外 ROC AUC 均值为 0.8921（范围 0.8920–0.8922）。因为各次训练共用同一几何支撑域，全图日面外 AUC 波动很小；预测轮廓对随机种子更敏感，90% 阈值下的平均 IoU 为 0.4776 ± 0.0385，五次中有两次高于几何基线。

[拖动对比观测与预测](https://seership.github.io/Prominence3D/?lang=zh&seed=304&layout=split#holdout) · [查看五个随机种子的结果](https://seership.github.io/Prominence3D/?lang=zh#validation)

### 累计发射量阈值与轮廓误差

该帧 EUVI 图像包含 779 个目标像素。将累计发射量阈值从 85% 提高到 95%，五次训练平均每次少漏检 48.6 个像素，多误报 61.6 个像素。

| 累计发射量 | 平均误报 | 平均漏检 | IoU 均值 ± 样本标准差 | IoU 高于几何基线 |
| ---: | ---: | ---: | ---: | ---: |
| 85% | 230.0 | 302.6 | 0.4712 ± 0.0391 | 1/5 |
| 90% | 256.8 | 283.6 | 0.4776 ± 0.0385 | 2/5 |
| 95% | 291.6 | 254.0 | 0.4899 ± 0.0258 | 2/5 |

95% 阈值下的平均 IoU 比几何基线（0.4889）高约 0.1 个百分点，五次训练中仍只有两次超过基线。五次训练均针对同一次喷发，无法据此为其他事件选定阈值。

[下载五次训练的逐项数据（CSV）](https://raw.githubusercontent.com/seership/Prominence3D/main/results/thresholds.csv) · [查看计算代码](heliofield/stability.py)

### 几何对照与内部亮度排序

以下对照采用已有双视角模型（种子 304，第 800 步）；上图的重训模型采用同一种子，选模步数为第 900 步。

几何支撑域由 AIA 和 EUI 的目标轮廓确定。将训练图像中的轮廓向外扩张 0 至 3 个像素，分别投影到 EUVI 视角得到 G0–G3；N85、N90、N95 为模型在三个累计发射量阈值下的发射核心。

[![左图比较 G0–G3 与 N85–N95 的 EUVI 轮廓 IoU；中图和右图对比均匀发射对照与神经发射场在 617 个可达目标像素上的预测与观测亮度分位。](results/controls.png)](https://seership.github.io/Prominence3D/?lang=zh#controls)

#### 支撑域扩张与轮廓 IoU

N90 的 IoU 为 0.5226，比训练时采用的 3 像素扩张支撑域 G3（0.4889）高 3.37 个百分点，略低于未扩张的纯几何支撑域 G0（0.5249）。在投影面积接近的条件下，G1（863 像素）与 N90（870 像素）的 IoU 分别为 0.5176 和 0.5226。

三幅观测经光行时校正后的最大时间差为 22.16 秒，对应约 6.3 Mm 的运动尺度。将 EUVI 目标轮廓在 $[-2, 2]^2$ 像素范围内作 25 种整数平移时，N90 的 IoU 有 19/25 次高于 G3，6/25 次高于 G0。

#### 日面外 ROC AUC 分解

EUVI 日面外区域共有 41,796 个像素（779 个目标像素、41,017 个背景像素），双视角投影支撑域 $U = G_3$ 覆盖其中 617 个目标像素和 483 个背景像素。

在全部正负样本对中，两端均落在 $U$ 内的仅占 0.93%（$298{,}011 / 31{,}952{,}243$）。各评分方法在支撑域外均输出零值，其余 99.07% 的样本对得分完全由共享几何支撑域决定。记支撑域内 AUC 为 $A_U$、全体日面外像素 AUC 为 $A_{\mathrm{all}}$，按六位小数表示为

$$
A_{\mathrm{all}} \approx 0.885469 + 0.009327\,A_U.
$$

即使支撑域内的排序完全反转，全图日面外 ROC AUC 的变动也不超过 0.01。

#### 目标内部亮度排序

均匀发射对照 $L$ 假设支撑域内发射强度处处相同，直接按视线穿过 $S_3$ 的总长度预测亮度，无需训练。

仅在 $U$（1,100 个像素）内区分目标与背景时，$L$ 的 AUC 为 0.785、平均精确率（AP）为 0.843，高于神经发射场 $B$ 的 0.725 和 0.713。当评估限定在支撑域覆盖的 617 个可达目标像素（$H = U \cap T$，几何可达性与目标归属均已固定）上时，预测亮度与 EUVI 观测增亮的 Spearman 秩相关系数 $\rho$ 从 $L$ 的 0.283 提高到 $B$ 的 0.659。将每条射线 128 点采样替换为分段常值体素场的精确积分 $B^{\mathrm{grid}}$ 后，$\rho$ 为 0.658，差异小于 0.001。

在这次喷发的留出检验中，强度拟合带来的改善主要体现在支撑域覆盖的日珥内部亮度排序上，接近 0.89 的全图日面外 ROC AUC 主要由几何支撑域决定。

<details>
<summary>展开几何扩张宽度（G0–G3）、均匀对照与亮度相关明细</summary>

| 轮廓 | 体素数 | 投影像素 | 命中 | 精确率 | 召回率 | IoU |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| G0（0 px 扩张） | 23,175 | 752 | 527 | 0.701 | 0.677 | **0.5249** |
| G1（1 px 扩张） | 30,347 | 863 | 560 | 0.649 | 0.719 | 0.5176 |
| G2（2 px 扩张） | 38,415 | 970 | 589 | 0.607 | 0.756 | 0.5078 |
| G3（3 px 扩张，训练支撑域） | 49,331 | 1,100 | 617 | 0.561 | 0.792 | 0.4889 |
| N85（85% 发射核心） | 14,287 | 796 | 532 | 0.668 | 0.683 | 0.5101 |
| N90（90% 发射核心） | 17,279 | 870 | 566 | 0.651 | 0.727 | 0.5226 |
| N95（95% 发射核心） | 23,204 | 971 | 595 | 0.613 | 0.764 | 0.5152 |

| 评分方式 | 日面外 AUC | 日面外 AP | 支撑域内 AUC | 支撑域内 AP | Spearman $\rho$（$U$, 1,100） | Spearman $\rho$（$T$, 779） | Spearman $\rho$（$H=U\cap T$, 617） |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 均匀视线长度 $L$（无训练） | 0.89279 | **0.672** | **0.785** | **0.843** | 0.545 | 0.266 | 0.283 |
| 神经发射场 $B$（128 点采样） | 0.89223 | 0.569 | 0.725 | 0.713 | **0.705** | **0.488** | **0.659** |
| 精确体素积分 $B^{\text{grid}}$ | 0.89222 | 0.569 | 0.724 | 0.713 | 0.705 | 0.488 | 0.658 |

完整数值和平移扰动范围见 [results/controls.json](results/controls.json)。运行 `python -m heliofield.controls` 可仅用 Python 标准库复核各项代数恒等式与交叉一致性。

</details>

<details>
<summary>展开五次训练、三个阈值与像素计数</summary>

| 种子 | 入选步数 | IoU · 85% | IoU · 90% | IoU · 95% | ROC AUC |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 7 | 800 | 0.4646 | 0.4588 | 0.4844 | 0.8921 |
| 42 | 1,100 | 0.4364 | 0.4473 | 0.4709 | 0.8921 |
| 137 | 800 | 0.4390 | 0.4472 | 0.4610 | 0.8920 |
| **304** | **900** | **0.5318** | **0.5344** | **0.5178** | 0.8922 |
| 1024 | 900 | 0.4841 | 0.5000 | 0.5154 | 0.8922 |
| 均值 | — | 0.4712 | 0.4776 | 0.4899 | 0.8921 |

| 种子 304 的投影 | 命中 | 误报 | 漏检 | IoU |
| --- | ---: | ---: | ---: | ---: |
| 几何基线 | 617 | 483 | 162 | 0.4889 |
| 85% | 569 | 291 | 210 | 0.5318 |
| 90% | 582 | 310 | 197 | 0.5344 |
| 95% | 597 | 374 | 182 | 0.5178 |

五次训练使用相同的观测、几何约束、数据划分和 1,600 步优化预算。百分比指连通区域筛选前的累计发射量；IoU 在完整有效探测区域计算，ROC AUC 比较 779 个目标像素与 41,017 个其他日面外像素的亮度排序。样本标准差仅反映这次喷发的训练波动，跨事件泛化仍待验证。

</details>

<details>
<summary>展开重训与已有模型的独立复算</summary>

| 指标 | 重训（种子 304） | 已有模型复算 |
| --- | ---: | ---: |
| 双视角 → EUVI，日面外 ROC AUC | 0.8922 | 0.8922 |
| 双视角 → EUVI，90% 轮廓 IoU | 0.5344 | 0.5226 |
| 三视角，AIA 验证 NRMSE（157 像素） | 0.4567 | 0.3886 |
| 三视角，EUVI 验证 NRMSE（150 像素） | 0.3751 | 0.3821 |
| 三视角，EUI 验证 NRMSE（167 像素） | 0.3616 | 0.3499 |

三视角结果用交错的 4 × 4 像素块验证。首图中的两条分支取自已有三视角模型。独立复算沿每条射线重新计算已有模型的投影，重训则从随机初始化权重开始。

</details>

## 本地查看与核验

下载仓库后，直接打开 [docs/index.html](docs/index.html) 即可离线使用交互式查看器。使用 Python 3.11 或更高版本的标准库即可核验[重训记录](results/retraining.json)、[已有模型指标](results/metrics.json)、[几何对照与 AUC 分解](results/controls.json)和[五次训练汇总](results/seeds.json)。

```bash
python -m heliofield.audit
python -m heliofield.audit results/metrics.json
python -m heliofield.controls
python -m heliofield.stability
python -m heliofield.stability --csv
```

<details>
<summary>安装依赖、运行测试与代码索引</summary>

```bash
python -m pip install .
python -m unittest discover -s tests -v
```

[射线穿越](heliofield/rays.py) → [神经发射场](heliofield/field.py) → [训练与选模](heliofield/train.py) → [投影评估](heliofield/evaluation.py) → [三维表面](heliofield/surface.py) → [浏览器渲染](docs/renderer.js)

公开文件包括算法、观测序列、简化网格、投影图和汇总指标；原始 FITS 文件、校准后的训练输入及模型权重未公开。完整训练需自行准备射线与空间约束，格式见[方法与输入约定](METHODS.md)。[重建 README 图表](METHODS.md#readme-figures)仅依赖仓库内的公开文件。

</details>

## 观测来源

感谢 [NASA/SDO 与 AIA 科学团队](https://sdo.gsfc.nasa.gov/data/rules.php)、[Helioviewer](https://helioviewer.org/)、[STEREO/SECCHI 团队与 NRL](https://stereo-ssc.nascom.nasa.gov/) 及 [Solar Orbiter/EUI 团队](https://doi.org/10.24414/djgv-ff95)。Solar Orbiter 是 ESA 与 NASA 合作的空间任务。[EUI 仪器说明](https://doi.org/10.1051/0004-6361/201936663)

<a href="https://github.com/seership/Prominence3D/actions/workflows/checks.yml"><img src="https://github.com/seership/Prominence3D/actions/workflows/checks.yml/badge.svg" alt="CI"></a> · [方法说明](METHODS.md) · [English](README.en.md)
