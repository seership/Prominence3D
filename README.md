<h1 align="center"><img src="docs/mark.svg" width="38" alt=""> Prominence3D</h1>

<p align="center"><strong>用多颗卫星的极紫外观测，重建日珥喷发的三维结构</strong></p>
<p align="center">
  <a href="https://seership.github.io/Prominence3D/?lang=zh&amp;az=335&amp;el=8#field"><strong>旋转三维模型</strong></a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=zh#evolution">播放 70 分钟喷发</a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=zh#north-arc">查看北弧</a> ·
  <a href="https://seership.github.io/Prominence3D/?lang=zh#validation">实验验证</a> ·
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

五次训练的日面外 **ROC AUC 均值为 0.8921**，各次结果落在 0.8920–0.8922 之间。模型对亮度的排序很稳定，轮廓边界对随机种子更敏感。90% 档的平均 IoU 为 **0.4776 ± 0.0385**，五次中有两次超过几何基线。

[拖动对比观测与预测](https://seership.github.io/Prominence3D/?lang=zh&seed=304&layout=split#holdout) · [逐次检查五个随机种子](https://seership.github.io/Prominence3D/?lang=zh#validation)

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

下载仓库后，直接打开 [docs/index.html](docs/index.html) 即可离线查看。用 Python 3.11 或更高版本的标准库可以复核[重训记录](results/retraining.json)、[已有模型指标](results/metrics.json)和[五次训练汇总](results/seeds.json)。

```bash
python -m heliofield.audit
python -m heliofield.audit results/metrics.json
python -m heliofield.stability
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
