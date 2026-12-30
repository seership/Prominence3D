<h1 align="center"><img src="docs/mark.svg" width="38" alt=""> Prominence3D</h1>

<p align="center"><strong>用多颗卫星的极紫外观测，重建日珥喷发的三维结构</strong></p>
<p align="center">
  <a href="https://seership.github.io/Prominence3D/?lang=zh&amp;az=335&amp;el=8#field"><strong>旋转三维模型</strong></a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=zh#evolution">播放 70 分钟喷发</a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=zh#north-arc">查看北弧</a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=zh#validation">实验验证</a> ·
  <a href="https://github.com/seership/Prominence3D/archive/refs/heads/main.zip">下载公开版 ZIP</a> ·
  <a href="README.en.md">English</a>
</p>

[![2023 年 3 月 7 日同一时刻的日珥。左侧为三维表面，右侧为同一角度的发射投影。转动视角时，两条分支先重合再分开。](results/orbit.gif)](https://seership.github.io/Prominence3D/?lang=zh&az=335&el=8#field)

**转动视角，两条看似相连的分支会逐渐分开。** 左图显示三维表面，右图把同一模型沿视线积分，显示这个方向上能看到的发射强度。动图绕同一时刻的模型旋转一周，每帧转动 5°。

## 三颗卫星看到的两条分支

2023 年 3 月 7 日，SDO、STEREO-A 和 Solar Orbiter 从三个方向拍到同一次喷发。Prominence3D 用 PyTorch 拟合三维空间中每个位置的发射强度，让模型从三个观测方向投影时都尽量接近实拍的增亮分布。

[![左侧是 SDO/AIA 304 Å 观测，右侧是三视角联合重建的两条分支及其估计高度和发射量占比。](results/branches.png)](https://seership.github.io/Prominence3D/?lang=zh&az=335&el=17#field)

橙色分支最高约 **14.0 万千米**，青色分支约 **13.3 万千米**。两者合计贡献模型总发射量的 **79.6%**。高度从光球表面算起，取自简化前的体素模型。有限的观测视角无法唯一确定三维形状。

[单独旋转青色分支的网格](https://seership.github.io/Prominence3D/?lang=zh&mode=mesh&b=2&az=24&el=17#field) · [切换到发射投影](https://seership.github.io/Prominence3D/?lang=zh&mode=flux&az=335#field)

### 从升起到消散的 70 分钟

[![SDO/AIA 在 19:45、20:15、20:25、20:35 和 20:55 UTC 拍到的日珥，中央画面是三维重建的参考帧。](results/evolution.png)](https://seership.github.io/Prominence3D/?lang=zh#evolution)

沿着太阳右上方的边缘看，20:15 UTC 时细丝开始增亮，20:25 已能分辨两条分支。再过十分钟，日珥顶部向外展开，右侧仍有一条细弧连向日面。[播放全部 118 帧观测](https://seership.github.io/Prominence3D/?lang=zh#evolution)，可逐帧查看这段变化。三维重建只使用 20:25 附近的同期观测。

## 一道北弧，两个发射区

2022 年 9 月 23 日，SDO 和 Solar Orbiter 的观测方向相隔 **165.8°**。从左图的方向看，橙色区域几乎遮住了青色区域。把模型转过 90°，两个区域之间的间隙就显现出来。

[![北弧的正面和侧面，以及 AIA、EUI 观测增亮与重投影增亮的逐一对照。](results/north-arc.png)](https://seership.github.io/Prominence3D/?lang=zh#north-arc)

两个区域合计贡献 **90.0%** 的发射量。两台相机都参与拟合，在各自留出的目标像素上，归一化均方根误差（NRMSE）分别为 **0.275** 和 **0.290**。[旋转北弧并放大观测对照](https://seership.github.io/Prominence3D/?lang=zh#north-arc)

## 用第三颗卫星检验预测

回到 2023 年的喷发，这次只用 AIA 和 EUI 训练。把 STEREO-A 的 EUVI 观测完整留到最后，检查模型能否从一个未参与训练的方向找到日珥。

[![种子 304 的 EUVI 实拍增亮、双视角预测、几何基线和 90% 发射主体。绿色为命中，红色为误报，蓝色为漏检。](results/euvi.png)](https://seership.github.io/Prominence3D/?lang=zh&seed=304&level=90&compare=error&layout=split#holdout)

**右侧红色区域缩小了，底部蓝色缺口却变大了。** 在 90% 累计发射量下，表现最好的一次训练（种子 304）比几何基线少误报 **173** 个像素，多漏检 **35** 个像素。轮廓交并比（IoU）从 0.4889 提高到 **0.5344**，提升 **4.55 个百分点**。

五次训练的日面外 **ROC AUC 均值为 0.8921**，各次结果落在 0.8920–0.8922 之间。全图 AUC 的波动很小，主要因为几何支撑域固定。轮廓边界对随机种子更敏感。90% 档的平均 IoU 为 **0.4776 ± 0.0385**，五次中有两次超过几何基线。

[拖动对比观测与预测](https://seership.github.io/Prominence3D/?lang=zh&seed=304&layout=split#holdout) · [逐次检查五个随机种子](https://seership.github.io/Prominence3D/?lang=zh#validation)

### 轮廓扩大后，能找回多少漏检？

同一帧 EUVI 图像中有 779 个目标像素。把累计发射量从 85% 提高到 95%，五次训练平均每次少漏检 **48.6** 个像素，同时多误报 **61.6** 个像素。

| 累计发射量 | 平均误报 | 平均漏检 | IoU 均值 ± 样本标准差 | IoU 高于几何基线 |
| ---: | ---: | ---: | ---: | ---: |
| 85% | 230.0 | 302.6 | 0.4712 ± 0.0391 | 1/5 |
| 90% | 256.8 | 283.6 | 0.4776 ± 0.0385 | 2/5 |
| 95% | 291.6 | 254.0 | 0.4899 ± 0.0258 | 2/5 |

95% 档的平均 IoU 比几何基线（0.4889）高约 0.1 个百分点，但只有两次训练超过基线。五次训练用的是同一次喷发，无法据此为其他事件选定阈值。

[下载五次训练的逐项数据（CSV）](https://raw.githubusercontent.com/seership/Prominence3D/main/results/thresholds.csv) · [查看计算代码](heliofield/stability.py)

### 几何对照与内部亮度检验：第三视角究竟检验了什么？

进一步对照已有双视角模型（种子 304，第 800 步）与**无需训练的几何对照**，可以拆清“几何约束”和“强度拟合”各自贡献了什么：

[![左侧比较不同边界扩展宽度（G0–G3）与发射核心（N85–N95）的 EUVI 轮廓 IoU；中右两图对比 617 个可达目标像素上，均匀视线长度对照与神经发射场的亮度分位排序。](results/controls.png)](https://seership.github.io/Prominence3D/?lang=zh#controls)

- **全图 ROC AUC 为何几乎不变**：在 41,796 个日面外像素（779 个目标、41,017 个背景）中，双视角支撑域 $U=G_3$ 覆盖 617 个目标与 483 个背景像素。仅有 **0.93%**（$298{,}011 / 31{,}952{,}243$）的正负样本对同时落在 $U$ 内，其余 **99.07%** 的配对完全由共享的几何零值区决定：$A_{\text{all}} = 0.885469 + 0.009327\,A_U$。因此即使内部排序差异显著，全图 ROC AUC 的波动也不超过 0.01。
- **区分轮廓 vs. 排序亮度，两者结果反转**：仅在支撑域 $U$（1,100 个像素）内区分目标与背景时，直接按视线穿过支撑域的长度预测亮度的**均匀发射对照 $L$** 反而更高（内部 AUC **0.785** vs. 神经场 **0.725**；内部 AP **0.843** vs. **0.713**）。但当任务转为**预测目标内部明暗次序**时，在全部 **617 个可达目标像素**（$H = U \cap T$，已固定几何可达性与目标归属）上，Spearman 秩相关 $\rho$ 从均匀长度对照的 **0.283** 提升至神经发射场的 **0.659**（精确体素面穿行积分 $B^{\text{grid}}$ 为 **0.658**，差异 $< 0.001$）。
- **轮廓 IoU 优势依赖训练前的扩张宽度**：已有模型 90% 发射核心（`N90`，IoU **0.5226**）比向外扩张 3 像素的支撑域（`G3`，**0.4889**）高出 3.37 个百分点，但略低于**未扩张的纯几何支撑域**（`G0`，IoU **0.5249**）；在与 `N90` 面积接近的 `G1`（863 vs. 870 像素）下差距为 0.5226 vs. 0.5176。将 EUVI 目标轮廓在 $[-2, 2]^2$ 像素（25 种平移，对应 22.16 秒曝光时间差引起的约 6.3 Mm 运动尺度）内平移时，`N90` 有 19/25 次优于 `G3`，但仅 6/25 次优于 `G0`。

在这帧快照中，第三视角为强度拟合提供的最清晰证据，是**可达日珥内部的亮度排序**，而非接近 0.89 的全图 ROC AUC。

<details>
<summary><strong>展开几何扩张宽度（G0–G3）、均匀对照与亮度相关明细</strong></summary>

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

完整数值与平移扰动范围见 [results/controls.json](results/controls.json)，可用 `python -m heliofield.controls` 仅凭标准库复核每一项代数恒等式与交叉一致性。

</details>

<details>
<summary><strong>展开五次训练、三个阈值与像素计数</strong></summary>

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

五次训练使用相同的观测、几何约束、数据划分和 1,600 步优化预算。百分比指连通区域筛选前的累计发射量。IoU 在完整有效探测区域计算，ROC AUC 比较 779 个目标像素与 41,017 个其他日面外像素的亮度排序。样本标准差只描述这次喷发的训练波动，跨事件泛化仍待验证。

</details>

<details>
<summary><strong>展开重训与已有模型的独立复算</strong></summary>

| 指标 | 重训（种子 304） | 已有模型复算 |
| --- | ---: | ---: |
| 双视角 → EUVI，日面外 ROC AUC | 0.8922 | 0.8922 |
| 双视角 → EUVI，90% 轮廓 IoU | 0.5344 | 0.5226 |
| 三视角，AIA 验证 NRMSE（157 像素） | 0.4567 | 0.3886 |
| 三视角，EUVI 验证 NRMSE（150 像素） | 0.3751 | 0.3821 |
| 三视角，EUI 验证 NRMSE（167 像素） | 0.3616 | 0.3499 |

三视角结果用交错的 4 × 4 像素块验证。首页两条分支取自已有三视角模型。独立复算沿每条射线重新计算投影，重训则从随机初始化开始。

</details>

## 本地查看与核验

下载仓库后，直接打开 [docs/index.html](docs/index.html) 即可离线查看。用 Python 3.11 或更高版本的标准库可以复核[重训记录](results/retraining.json)、[已有模型指标](results/metrics.json)、[几何对照与 AUC 分解](results/controls.json)和[五次训练汇总](results/seeds.json)。

```bash
python -m heliofield.audit
python -m heliofield.audit results/metrics.json
python -m heliofield.controls
python -m heliofield.stability
python -m heliofield.stability --csv
```

<details>
<summary><strong>安装依赖、运行测试与查看实现</strong></summary>

```bash
python -m pip install .
python -m unittest discover -s tests -v
```

[射线穿越](heliofield/rays.py) → [神经发射场](heliofield/field.py) → [训练与选模](heliofield/train.py) → [投影评估](heliofield/evaluation.py) → [三维表面](heliofield/surface.py) → [浏览器渲染](docs/renderer.js)

公开文件包括算法、观测序列、简化网格、投影图和汇总指标。原始 FITS、校准后的训练输入及权重未公开。完整训练需要自行准备射线和空间约束，详见[方法与输入约定](METHODS.md)。[重建首页图表](METHODS.md#readme-figures)只需要仓库中的公开文件。

</details>

## 观测来源

感谢 [NASA/SDO 与 AIA 科学团队](https://sdo.gsfc.nasa.gov/data/rules.php)、[Helioviewer](https://helioviewer.org/)、[STEREO/SECCHI 团队与 NRL](https://stereo-ssc.nascom.nasa.gov/) 及 [Solar Orbiter/EUI 团队](https://doi.org/10.24414/djgv-ff95)。Solar Orbiter 是 ESA 与 NASA 合作的空间任务。[EUI 仪器说明](https://doi.org/10.1051/0004-6361/201936663)

<a href="https://github.com/seership/Prominence3D/actions/workflows/checks.yml"><img src="https://github.com/seership/Prominence3D/actions/workflows/checks.yml/badge.svg" alt="CI"></a> · [方法说明](METHODS.md) · [English](README.en.md)
