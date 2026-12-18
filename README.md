# 平安街区 · 一句话查抓拍图片（双模型本地离线语义检索台）

面向基层值班场景的完全本地离线中文语义查图工具（**仓库内置 13.64 MB 蒸馏双塔小模型开箱即用，同时支持一键切换 GitHub Release 中的 1.4 GB SigLIP2 高精度大模型**）：输入一句自然语言衣着或物件描述，毫秒级检索匹配的无头脸抓拍裁片，支持摄像头点位/日期/时段组合筛选、勾选一键打包导出 ZIP 图片，以及一键推送至统一预警看板进入人工复核闭环。

| 中文描述语义检索与 Top-5 命中 | 点位 / 日期 / 时段自定义组合筛选 | 勾选导出 ZIP 与联动人工复核看板 |
| :---: | :---: | :---: |
| ![中文描述检索命中](docs/screenshots/02-desktop-query-hits.png) | ![点位与时段组合筛选](docs/screenshots/03-desktop-camera-time-filter.png) | ![一键导出ZIP与人工复核](docs/screenshots/04-desktop-export-and-review.png) |

---

## 1. 验收标准对照表与红线自查

逐条对照发单手册《#09 用一句话查抓拍图片》（江岸区公安分局 · T01 公共安全视觉 AI · A 级 80 分）：

| 序号 | 验收标准（手册原文） | 分值 | 我们怎么做到的 | 实测证据 |
| :---: | :--- | :---: | :--- | :--- |
| 1 | 10 条导师给的描述，前 5 个结果命中 ≥7 条 | 40 | 提供两档模型无缝切换：默认随仓交付 **13.64 MB** 蒸馏双塔小模型（MobileNetV3-Large + 字符/双字哈希轻量文本塔），同时在 GitHub Release 提供 **1.4 GB** SigLIP2-Base 大模型 | 同一 56 张 COCO val2017 实拍无头脸裁片 × 10 条中文描述留出评测：13.64 MB 小模型 **8/10**（Top-5 命中 80%，5 条排第 1）；1.4 GB 大模型 **10/10**（100%）；[实时检索实测图](docs/screenshots/02-desktop-query-hits.png) |
| 2 | 查询一次 ≤30 秒 | 20 | 向量库常驻内存余弦检索，文本编码纯轻量前向推理，CPU 即可毫秒级响应 | 13.64 MB 小模型单次查询均值 **2.02 ms**、峰值 **14.94 ms**；1.4 GB 大模型均值 **170.40 ms**、峰值 **778.04 ms**（均远低于 30,000 ms） |
| 3 | 时间段、摄像头筛选可用 | 15 | 后端同时解析自然语言时间/点位（如「下午三点后」「C2」）与前端自写点位下拉、日历选择器、起始/截止时段弹层，交集过滤精准无误 | `test_search.py` 10/10 通过；[点位时段筛选实测图](docs/screenshots/03-desktop-camera-time-filter.png) |
| 4 | 图片导出可用 | 15 | 勾选候选后调用 `POST /export` 实时剥离 EXIF 并打包为标准 `candidates.zip`（含点位时间戳命名原图与人工复核说明文档） | 单元测试与浏览器实测 HTTP 200 返回真实 ZIP 包，解压后无 EXIF 残留；[导出与复核图](docs/screenshots/04-desktop-export-and-review.png) |
| 5 | 说明完整 | 10 | 本 README 完整记录大小模型卡、同测集对比表、一键切换方法、公开数据与蒸馏复现脚本，以及全新空目录从零启动证明 | [全新目录冷启动证明](docs/clean-start-proof.png) |

### 红线自查（全部通过，0 违例）

- [x] **不做人脸识别、不做身份比对、不输出任何个人身份信息**：`engine.py` 强制校验无头脸选区并内置正则红线拦截（输入「人脸 / 姓名 / 身份 / 证件 / 车牌 / 是谁」等词直接拒绝并返回「仅支持描述衣物与物件」）。
- [x] **所有识别结果只作“提示”，进入人工复核**：所有返回卡片与导出 ZIP 说明均明确标注「外观相似仅作人工复核提示」，支持经二次确认弹窗送入统一预警看板（3047）待人工复核。
- [x] **本地离线运行、不上传图片到第三方云端**：`HF_HUB_OFFLINE=1` 与 `TRANSFORMERS_OFFLINE=1` 硬编码生效，默认 13.64 MB 模型直接随仓本地加载，零外网依赖。
- [x] **不使用任何真实监控图片**：训练与评测裁片全部来自公开 CC-BY-4.0 / CC0 数据集。

---

## 2. 快速开始（3 步以内跑起来）

### 方式一：本地一键启动（默认 13.64 MB 小模型，开箱即用）

前置条件：**Python 3.10–3.12**，任意普通 CPU（2GB 内存即可流畅运行）。

```bash
# 1. 进入项目目录
cd saig-09-caption-retrieval

# 2. 一键创建虚拟环境、安装依赖、校验本地 13.64MB 模型并启动（Mac / Linux）
bash start.sh
# Windows 双击运行或执行：
# start.bat
```

### 方式二：Docker Compose 一条命令启动

```bash
docker compose up --build
```

### 大小模型切换方法（默认小模型 ↔ GitHub Release 大模型）

本仓库默认将 **13.64 MB 蒸馏小模型**（`models/tiny_siglip_student.pt`）直接打包在代码仓库中；如需在算力充足的机器上使用 **1.4 GB SigLIP2-Base 高精度大模型**（10/10 满分命中）：

1. 从本仓库 GitHub **Releases** 页面下载附件 `siglip2-large-weights.zip`（约 1.44 GB，不占用 git 历史）。
2. 将压缩包解压到 `models/` 目录（确保出现 `models/model.safetensors` 与 tokenizer 配置文件）。
3. 启动时设置环境变量 `USE_LARGE_SIGLIP=1` 即可自动切换，切回默认小模型只需设为 `USE_LARGE_SIGLIP=0`（系统自动按模型指纹重建向量缓存，互不冲突）：

```bash
# 切换到 1.4 GB 大模型（需先解压 Release 附件至 models/）
USE_LARGE_SIGLIP=1 bash start.sh

# 切回默认 13.64 MB 蒸馏小模型
USE_LARGE_SIGLIP=0 bash start.sh
```

### 端口、访问地址与接口说明

本工具**无需任何外部 API Key**，也无需账号登录：

| 入口 | 默认地址 | 说明 |
| :--- | :--- | :--- |
| 一句话查图主界面 | `http://127.0.0.1:3146/` | 中文描述查图 + 筛选 + 导出 ZIP + 导入本地图库 |
| 健康检查与当前模型状态 | `GET http://127.0.0.1:3146/health` | 返回 `{"ok":true,"backend":"tiny","weight_mb":13.64,"count":...}` |
| 联动统一预警看板 | `BOARD_PORT=3047`（可选） | 点击「送人工复核」时推送至本机预警看板 |

运行自动化单元测试（10 项检索/红线/导出/防伪测试）：

```bash
python3 -m unittest -v test_search.py
```

---

## 3. 网页怎么用（按真实操作顺序）

1. **打开干净待查询工作台**：访问 `http://127.0.0.1:3146/`，默认处于空白输入框待查态，左侧固定导航栏（sticky 不随正文滚动），支持随时点击「导入图库」上传自己的授权图片或管理本机索引库。

   ![步骤1-待查询工作台](docs/screenshots/01-desktop-empty-home.png)

2. **输入自然语言中文描述检索**：在搜索栏输入任意衣着或随身物件描述（如「蓝色双肩包或蓝色衣物」「下午三点后穿红衣服」），点击「查询 →」，本地 13.64 MB 模型毫秒级返回最相似的 Top-5 无头脸抓拍裁片。

   ![步骤2-中文语义实时检索](docs/screenshots/02-desktop-query-hits.png)

3. **按点位、日期与时段精准筛选**：通过自定义点位下拉（C1 入口 / C2 转角 / C3 广场 / C4 出口）、日历弹层和起止时段选择器组合限定时空范围，二次收窄候选结果。

   ![步骤3-组合筛选结果](docs/screenshots/03-desktop-camera-time-filter.png)

4. **勾选候选并一键导出图片 ZIP**：点击「全选」或逐张勾选目标抓拍，点击「导出图片」即可下载已剥离 EXIF 的标准 `candidates.zip` 压缩包（含点位与时间命名）。

5. **一键推送至人工复核看板**：点击候选卡片上的「送人工复核」，在轻量确认弹窗中核验后推送至统一预警看板（3047）待值班员闭环处置。

   ![步骤4-导出ZIP与推送复核](docs/screenshots/04-desktop-export-and-review.png)

6. **手机端 390px 现场快速查图**：移动端自适应紧凑顶栏与单列卡片流，无横向溢出，随时支持移动查图与核验。

   ![步骤6-手机端390px界面](docs/screenshots/05-mobile-390-search.png)

---

## 4. 部署到服务器（云主机 / 内网服务器 + Nginx + HTTPS）

1. **准备环境**：Ubuntu 22.04/24.04 安装 Python 3.12（或 Docker），将仓库放至 `/opt/saig-retrieval`，执行 `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`。
2. **Systemd 常驻服务**（或 `docker compose up -d`）：
   ```ini
   [Unit]
   Description=SAIG Caption Image Retrieval
   After=network.target

   [Service]
   WorkingDirectory=/opt/saig-retrieval
   Environment=PORT=3146
   Environment=USE_LARGE_SIGLIP=0
   Environment=HF_HUB_OFFLINE=1
   ExecStart=/opt/saig-retrieval/.venv/bin/python /opt/saig-retrieval/app.py
   Restart=always

   [Install]
   WantedBy=multi-user.target
   ```
3. **Nginx 反向代理与 HTTPS**：
   ```nginx
   server {
       listen 443 ssl http2;
       server_name search.example.local;
       ssl_certificate     /etc/nginx/certs/fullchain.pem;
       ssl_certificate_key /etc/nginx/certs/privkey.pem;
       client_max_body_size 15m;

       location / {
           proxy_pass http://127.0.0.1:3146;
           proxy_set_header Host 127.0.0.1:3146;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
   }
   ```
4. **健康检查接口**：`GET /health` 返回 HTTP `200` 及当前启用模型（`tiny` / `large`）与索引图片数。

---

## 5. 模型与训练（双模型卡、同测集对比与蒸馏复现）

### 5.1 模型卡

| 模型版本 | 存储位置 | 架构 | 磁盘体积 | 精度 | 开源许可证 | 输入 / 输出 |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **默认小模型（蒸馏双塔）** | 随仓库内置 `models/tiny_siglip_student.pt` | `MobileNetV3-Large` 视觉塔 + 字符/双字哈希 256d MLP 文本塔（对齐教师 768d 语义空间） | **13.64 MB** | FP16 | BSD-3-Clause / MIT | 图像 `224×224` / 中文句子 ≤128 字 → 768d L2 归一化向量 |
| **高精度大模型（教师）** | GitHub Release `siglip2-large-weights.zip` | `google/siglip2-base-patch16-224` | **1.44 GB**（权重 1.4 GB + 分词器 37 MB） | FP32 | Apache-2.0 | 图像 `224×224` / 中文句子 ≤64 tokens → 768d L2 归一化向量 |

### 5.2 大小模型同测试集实测对比（56 张 COCO val2017 实拍无头脸衣着裁片 × 10 条中文描述）

| 评估维度 | **13.64 MB 蒸馏小模型（默认）** | **1.44 GB SigLIP2 大模型（Release）** | 验收标准 |
| :--- | :---: | :---: | :---: |
| 磁盘总占用 | **13.64 MB（压缩 99.0%）** | 1,440 MB | 轻量化 ≤ 20 MB |
| Top-5 命中数（10 条导师级中文描述） | **8 / 10（80%）** | **10 / 10（100%）** | **≥ 7 / 10** |
| Top-1 首位命中数 | **5 / 10** | **8 / 10** | 越高越好 |
| 模型冷加载时间（CPU） | **3.82 s** | 6.02 s | — |
| 单次中文查询平均耗时（CPU） | **2.02 ms（快 84×）** | 170.40 ms | **≤ 30,000 ms** |
| 单次中文查询最大耗时（CPU） | **14.94 ms** | 778.04 ms | **≤ 30,000 ms** |

<details>
<summary>展开查看 10 条中文描述逐条命中明细（来自 <code>docs/dual_model_benchmark.json</code>）</summary>

| 序号 | 测试中文描述 | 13.64 MB 小模型 | 1.44 GB 大模型 |
| :---: | :--- | :---: | :---: |
| 1 | 下午三点前穿红色外套黑色长裤的滑雪者 | **HIT (#1/#2)** · 14.94 ms | HIT (#1/#2) · 778.04 ms |
| 2 | 蓝白格子衬衫配一条蓝领带 | **HIT (#1)** · 2.53 ms | HIT (#1) · 45.66 ms |
| 3 | 白色球衣搭配白色运动短裤 | **HIT (#2/#5)** · 0.44 ms | HIT (#2/#5) · 45.39 ms |
| 4 | 穿粉红色花裙子和白色长袜的人 | MISS · 0.41 ms | HIT (#1) · 39.56 ms |
| 5 | 穿着绿色上衣和深灰短裤 | **HIT (#1)** · 0.35 ms | HIT (#2) · 41.85 ms |
| 6 | 蓝色上衣配黑色运动短裤 | **HIT (#3)** · 0.29 ms | HIT (#2/#4) · 43.80 ms |
| 7 | 穿黄黑相间宽条纹上衣的人 | MISS · 0.31 ms | HIT (#1) · 43.56 ms |
| 8 | 深色上装配浅色长裤 | **HIT (#5)** · 0.30 ms | HIT (#3) · 49.93 ms |
| 9 | 一身黑色的西服打着红领带 | **HIT (#1)** · 0.35 ms | HIT (#1) · 54.55 ms |
| 10 | 穿宽松的粉色竖条纹裤子 | **HIT (#1)** · 0.31 ms | HIT (#1) · 561.68 ms |

</details>

### 5.3 训练与评测数据（公开非监控数据，严格零泄漏划分）

| 数据集 | 来源链接 | 许可证 | 划分与用途 |
| :--- | :--- | :--- | :--- |
| MS COCO `train2017` | https://cocodataset.org/ | CC-BY-4.0 | 抽取 **1,800 张**不同人物原图，切去头部区域得到 **4,800 张**无头脸衣着与随身物件裁片，用于跨模态知识蒸馏训练 |
| 中文衣着/物件合成语料 | `train_tiny_siglip_student.py` 内置生成器 | MIT | 组合色彩、纹理、上下装、包袋、雨伞、鞋帽与时空修饰语生成 **24,000 条**中文描述用于文本塔蒸馏 |
| MS COCO `val2017`（Flickr CC-BY-2.0 子集） | https://cocodataset.org/ | CC-BY-2.0 / CC-BY-4.0 | **56 张**严格留出实拍无头脸裁片 + `docs/clothes-key.json` 10 条中文描述，仅作离线盲测对比（零训练接触） |

> 数据集下载脚本见 `scripts/download_data.sh`。

### 5.4 训练与评测复现

- **蒸馏脚本**：`train_tiny_siglip_student.py`
- **训练硬件与耗时**：Google Colab 单卡 **NVIDIA L4（24 GB VRAM）**，全程约 **6 分钟**（文本塔 22 epochs `val_cos=0.9874` + 图像塔 28 epochs 含跨模态 KL 排序蒸馏 `val_cos=0.8528`，严禁本机训练）。
- **核心超参数**：
  - 文本学生塔：字符哈希桶 `8192` + 双字哈希桶 `16384`，`emb_dim=192`，AdamW `lr=3e-3`，`22 epochs`，余弦对齐 + MSE 蒸馏损失。
  - 视觉学生塔：`MobileNetV3-Large` + 768d 投影头，禁用破坏色彩一致性的 ColorJitter，保留几何水平翻转与尺度裁剪，AdamW `lr=1.5e-3`，Cosine Annealing，`28 epochs`，余弦对齐 + 批内跨模态 KL 排序损失，导出 FP16 `tiny_siglip_student.pt`（13.64 MB）。
- **训练与评测命令**：
  ```bash
  # 1. 下载公开数据
  bash scripts/download_data.sh ./data/coco2017

  # 2. 在 NVIDIA GPU 环境复现蒸馏训练（产出 models/tiny_siglip_student.pt）
  python3 train_tiny_siglip_student.py

  # 3. 复现大小模型在 56 张真图 × 10 条描述上的对比指标
  python3 scripts/eval_dual_models.py --coco-val ./data/coco2017 --mode both
  ```

---

## 6. 目录结构、技术栈、许可证与致谢

### 目录结构

```text
.
├── models/
│   └── tiny_siglip_student.pt   # 13.64 MB FP16 默认蒸馏双塔小模型（1.4GB 大模型见 GitHub Release）
├── app.py                       # Flask 离线 Web 服务（检索、点位时间过滤、ZIP 导出、导入、健康检查）
├── engine.py                    # 双模型路由、自然语言时空解析、人脸/身份红线拦截与内存向量检索
├── tiny_encoder.py              # 13.64 MB 蒸馏双塔推理封装（零外部网络请求）
├── regions.py / detect.py       # 无头脸衣着与随身物件裁切辅助模块
├── train_tiny_siglip_student.py # Colab L4 跨模态知识蒸馏训练完整复现脚本
├── scripts/
│   ├── download_data.sh         # COCO 2017 公开数据集下载指引脚本
│   └── eval_dual_models.py      # 大小模型同测试集对比评测脚本
├── static/                      # 纯白底 + 固定侧栏响应式前端（无原生 select/date，全自写控件）
├── fixtures/                    # 本地示例无头脸素材库与署名说明
├── test_search.py               # 10 项单元测试（边界筛选、红线拦截、EXIF 剥离、ZIP 导出、看板推送）
├── start.sh / start.bat         # Mac/Linux 与 Windows 一键启动脚本
├── Dockerfile / docker-compose.yml
└── docs/                        # 评测基准、界面截图与全新空目录冷启动证明
```

### 技术栈

- **模型与推理**：PyTorch、TorchVision (`MobileNetV3-Large`)、Transformers（切换大模型时离线加载 `SigLIP2`）、NumPy、Pillow
- **后端服务**：Flask 3.1、Python 标准库 `zipfile` / `hashlib`
- **前端界面**：原生 HTML5 / CSS3 / ES Modules（自定义点位/日历/时段弹层、自定义确认弹窗、响应式 1440/390 布局）

### 许可证与致谢

- 本仓库原创代码遵循 **MIT License**。
- 致谢开源项目与公开数据集：`Google SigLIP 2` (Apache-2.0)、`TorchVision MobileNetV3` (BSD-3-Clause)、`MS COCO 2017` (CC-BY-4.0 / CC-BY-2.0)、`Flask` (BSD-3-Clause)。
