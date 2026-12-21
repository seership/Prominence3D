# HelioField · 日珥喷发的三维神经场重建

[![checks](https://github.com/lsyhub/HelioField/actions/workflows/checks.yml/badge.svg)](https://github.com/lsyhub/HelioField/actions/workflows/checks.yml)
**[旋转三维模型](https://lsyhub.github.io/HelioField/?lang=zh)** · [拖动对比观测与预测](https://lsyhub.github.io/HelioField/?lang=zh&layout=split#holdout) · [五次训练结果](https://lsyhub.github.io/HelioField/?lang=zh#runs) · [方法与输入](METHODS.md) · [English](README.en.md)

用 PyTorch 从真实的多卫星极紫外观测中重建日珥的三维发射场。研究对象是 2023 年 3 月 7 日的一次喷发，观测波长为 304 Å。

*Sparse-view solar tomography in PyTorch. [Explore the 3D reconstruction and test the held-out view →](https://lsyhub.github.io/HelioField/?lang=en)*

<p align="center">
  <a href="https://lsyhub.github.io/HelioField/?lang=zh"><img src="results/orbit.gif" alt="三视角发射场的 72 幅旋转投影，金色与青色区分两条发射分支" width="512"></a>
</p>

上图从不同角度展示同一时刻的发射投影，金色与青色区分两条分支。点击进入演示后，可以上下左右旋转、双指缩放，也可以[单独查看青色分支的网格](https://lsyhub.github.io/HelioField/?lang=zh&mode=mesh&b=2&az=24&el=17)。点击链接图标可分享当前视角和实验设置。

## 只给两个视角，能在第三个视角找到日珥吗？

另一个模型只用 SDO/AIA 和 Solar Orbiter/EUI 拟合三维发射场，随后沿 STEREO-A/EUVI 的视线积分。EUVI 不参与支持域构建、模型拟合或选模。在 90% 累计发射量下，五次训练的轮廓交并比（IoU）为 **0.4776 ± 0.0385**，几何基线为 **0.4889**。下图展示原始重训设置（随机种子 304），这一次的 IoU 达到 **0.5344**。

![留出 EUVI 视角的背景差分观测、双视角模型预测、几何投影和发射主体的误差对照](results/euvi.png)

左侧两图使用相同的亮度映射。右侧两图中，青色代表命中，粉色代表误报，蓝色代表漏检。图片为目标区裁剪，指标按完整评估区域计算。

## 误差减少在哪里

纯几何方法把两个输入视角都允许的三维区域投影到 EUVI。模型进一步估计其中哪些位置贡献了主要发射。将体素按发射系数降序排列，累计到指定比例，再保留主要连通区域。

| EUVI 投影 | 命中 | 误报 | 漏检 | IoU ↑ |
| --- | ---: | ---: | ---: | ---: |
| 完整几何区域 | 617 | 483 | 162 | 0.4889 |
| 累计发射 85% | 569 | 291 | 210 | 0.5318 |
| **累计发射 90%** | **582** | **310** | **197** | **0.5344** |
| 累计发射 95% | 597 | 374 | 182 | 0.5178 |

在 90% 这一档，误报减少了 **173** 个像素，漏检增加了 **35** 个。右侧多出的预测区域缩小，但日珥末端仍有缺失。三个累计比例的结果都列在表中，便于核对结论对阈值的敏感性。

ROC AUC 使用日面外全部 41,796 个有效视线位置，其中 779 个属于目标。它衡量正负样本的亮度排序，不能解释成 89.22% 的像素分类准确率。这里检验的是同一次喷发的跨视角定位，尚未验证跨事件泛化。

## 换个随机种子，结论会变吗？

五次训练的日面外 **ROC AUC 均值为 0.8921**，但轮廓重叠对初始化与采样更敏感。在原定的 90% 累计发射量下，**2 次**超过几何基线。种子 304 的 4.55 个百分点提升是单次结果，不能代表平均表现。

| 随机种子 | 入选步数 | IoU · 85% | IoU · 90% | IoU · 95% | ROC AUC |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 7 | 800 | 0.4646 | 0.4588 | 0.4844 | 0.8921 |
| 42 | 1,100 | 0.4364 | 0.4473 | 0.4709 | 0.8921 |
| 137 | 800 | 0.4390 | 0.4472 | 0.4610 | 0.8920 |
| 304 | 900 | 0.5318 | 0.5344 | 0.5178 | 0.8922 |
| 1024 | 900 | 0.4841 | 0.5000 | 0.5154 | 0.8922 |
| **均值** | — | **0.4712** | **0.4776** | **0.4899** | **0.8921** |

五次都使用同一对相机、同一份数据划分和 1,600 个训练步。以 90% 档为例，IoU 的样本标准差为 0.0385。日面外许多背景像素落在候选区域之外，排序容易区分。要把发射分支的边界画准，模型还要判断候选区域内部哪些位置更亮。[在演示中切换阈值、对照每次结果](https://lsyhub.github.io/HelioField/?lang=zh#runs)。

## 三个视角能分辨出什么

加入 EUVI 后，单独训练三视角模型。在累计发射量达到 90% 的体素中，两个主要连通分支分别贡献约 57.8% 和 21.8% 的总发射。下图来自已有三视角模型的独立复算，颜色用于区分分支。

![重建三维发射场在日心惯性坐标系两个正交平面上的投影，两个分支的估计最大高度分别为 139.95 和 132.97 Mm](results/branches.png)

高度由模型中体素中心到光球表面的距离估计。稀疏视角下，多个空间分布可能产生相近的投影，因此这些高度仍有模型依赖性。

### 重训与已有模型复算

公开代码重新实现了射线积分、训练和评估。两组实验都使用同一次事件和相同几何约束。重训从随机初始化开始，复算则在本地读取已有模型，重新逐射线前向计算。三视角模型采用错位的 4 × 4 像素块验证，目标区误差包含模型没有命中的验证射线。

| 指标 | 本次重训 | 已有模型复算 |
| --- | ---: | ---: |
| 双视角 → EUVI，日面外 ROC AUC ↑ | 0.8922 | 0.8922 |
| 双视角 → EUVI，90% 轮廓 IoU ↑ | 0.5344 | 0.5226 |
| 三视角，AIA 验证 NRMSE ↓（157 像素） | 0.4567 | 0.3886 |
| 三视角，EUVI 验证 NRMSE ↓（150 像素） | 0.3751 | 0.3821 |
| 三视角，EUI 验证 NRMSE ↓（167 像素） | 0.3616 | 0.3499 |

种子 304 的重训改善了留出视角的轮廓重叠，AIA 验证误差却更高。两次运行的采样序列与优化轨迹不同，单次结果不足以判断某种训练方法普遍更优。

## 在本地核验

下载仓库后，直接打开 [docs/index.html](docs/index.html) 即可离线体验。在仓库根目录运行以下命令，用 Python 3.11 或更高版本的标准库复核 IoU、ROC AUC、NRMSE 和重训选模步骤。

```bash
python -m heliofield.audit
python -m heliofield.audit results/metrics.json
python -m heliofield.stability
```

安装依赖后可运行几何、反向传播、数据隔离和指标测试。

```bash
python -m pip install .
python -m unittest discover -s tests -v
```

**数据边界**　公开仓库提供算法代码、结果图、简化三维表面和[重训](results/retraining.json)、[复算](results/metrics.json)、[重复实验](results/seeds.json)的汇总指标。网页中的两条分支共用 2,818 个三角面表示，形状经过平滑和取整，仅用于观察空间结构。高度和发射量均取自简化前的模型。原始 FITS、训练样本和模型权重均保留在本地。完整重训需要自行准备射线和支持域，详见[输入约定与训练说明](METHODS.md)。

## 代码入口

| 文件 | 解决的问题 |
| --- | --- |
| [rays.py](heliofield/rays.py) | 如何截取可见射线，并找到射线穿过的有效体素 |
| [field.py](heliofield/field.py) | 如何将三维坐标映射为非负发射系数，再积分为二维增亮 |
| [train.py](heliofield/train.py) | 如何分层采样、约束空间梯度、在训练相机内选模 |
| [evaluation.py](heliofield/evaluation.py) | 如何分别检验跨视角定位和同视角亮度拟合 |
| [stability.py](heliofield/stability.py) | 如何在固定相机和训练预算下重复实验、核对跨种子差异 |
| [display.py](heliofield/display.py) | 如何从三维体素计算旋转投影并制作误差对照图 |
| [surface.py](heliofield/surface.py) · [renderer.js](docs/renderer.js) | 如何提取两条分支的简化表面，在浏览器里实时计算投影、遮挡和光照 |
| [figures.py](heliofield/figures.py) | 如何生成误差图与两个分支的正交投影 |

## 观测与方法来源

研究以多卫星联合观测和既有的事件预处理为基础。感谢 [NASA/SDO 与 AIA 科学团队](https://sdo.gsfc.nasa.gov/data/rules.php)、[STEREO/SECCHI 团队与 NRL](https://stereo-ssc.nascom.nasa.gov/) 及 [Solar Orbiter/EUI 团队](https://doi.org/10.24414/djgv-ff95) 提供观测。Solar Orbiter 是 ESA 与 NASA 合作的空间任务。EUI 仪器说明见 [Rochus 等，2020](https://doi.org/10.1051/0004-6361/201936663)。

太阳极紫外神经场的相关工作见 [Jarolim 等，SuNeRF](https://arxiv.org/abs/2401.16388)。本项目将问题限定在一次喷发的局部增亮，采用光学薄近似，不拟合吸收系数，也不预测 CME 传播轨迹。
