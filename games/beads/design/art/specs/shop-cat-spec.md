# 镇店三花猫「咪豆」美术规格书（`WXG-T-1329` / 收编 `WXG-T-1224`）

- **项目**：`games/beads`（《千面拼豆》）· **角色正式名**：「咪豆」（2026-12-14 D-1 拍板）
- **上位依据**：
  - `games/beads/design/worldview-bible.md` v1.0（§2.2 镇店三花猫、§3 四层材质宪法、§8.2 五问护栏）
  - `games/beads/design/gdd/systems-index.md §3`（§3.1 `750×1334`、§3.9 包体红线 `4096 KB` 主包 / `20480 KB` 总包）
  - `production/specs/beads-phase3-ui-figma-and-cat-spec/spec.md`（`P3-A1` 契约）
  - Figma 设计稿：`PBIK3RbfGlfzFsAnd97ZsP` 页 `阶段3-留存与经济UI规范`（`907:444`）

---

## 1. 形象与配色锁（暖木绘本风）

- **形象定位**：圆润手作绘本风三花小猫，安静黏人、对散落彩豆充满好奇，是工坊的轻陪伴者而非推销员。
- **三花配色锁**：
  - 奶白主毛：`#FFF6E6`（柔暖奶油白，不刺眼）
  - 暖橙斑块：`#E89242`（与焦糖木 `#9C612B` 同温区协调）
  - 炭黑斑纹：`#2F2722`（用于耳朵/背斑/瞳孔，禁止纯黑 `#000000`）
  - 粉嫩耳尖与肉垫：`#F4A5AE`
- **视觉禁区**：⛔ 禁止硬边无倒角像素风（主界面立绘态）、禁止美漫粗黑描边、禁止赛博/写实冷光塑料质感。

---

## 2. 一期简化姿态规格与双套可切换资产（2026-12-18 定稿）

> **首期裁定（2026-12-18 用户拍板）**：二期再接 Spine/LoongBones 换装骨骼；首期采用 **3 个核心姿态（随机播放）+ 程序化微动效（`blit(w, h)` 零分配呼吸/挤压回弹）**，并**保留 `style2`（扁平矢量Q萌）与 `style5`（磨砂潮玩Q版）双套资产供切换**。

画布统一 `256×256` px（2× 设计分辨率对应 `128×128` dp），居中底对齐脚垫接触线，透明底无白边（`K-208`）。

| `ShopCatPose` | 中文名 | 文件名 | `style2` 实测 | `style5` 实测 | 程序化微动效（零额外帧） |
|---|---|---|---|---|---|
| `sunbathe` | 晒太阳 | `cat_midou_sunbathe.png` | **10.9 KB** | **11.3 KB** | 轻柔反相呼吸缩放（1.2s 周期） |
| `nap` | 打盹 | `cat_midou_nap.png` | **7.0 KB** | **8.9 KB** | 慢节奏微起伏（1.6s 周期） |
| `pounce_bead` | 扑豆 | `cat_midou_pounce.png` | **10.1 KB** | **11.3 KB** | Q 弹挤压回弹 + 点击短震 |
| **合计** | **3 姿态 × 双套** | — | **27.9 KB** | **31.5 KB** | **双套总计 59.4 KB（≤ 300 KB 上限）** |

- **扩展保留**：`tilt_inspect` / `celebrate` / `wait_door` 枚举保留在 `ShopCatPose` 契约中，首期渲染分别映射复用上述 3 张定稿图 + 对应程序化动作/气泡；二期接 Spine 后补齐全套动作。

---

## 3. 四场景精确设计坐标与出镜守则

坐标系：`750×1334` 顶向下设计坐标（`y-down`），热区均满足 `≥ TOUCH_MIN (88×88 dp)`。

| 场景 | 落位说明 | 设计坐标 `(x, y, w, h)` | 热区与互动 |
|---|---|---|---|
| **1. 主界面橱窗左桌角** | 橱窗木框左侧暖麻桌台面，与 `prev` / `announcements` / `clipBox` 零重叠 | `(18, 866, 128, 128)` | `128×128` 可点击（轻「喵」+ 短震 + 每日首摸 **+5 豆**）；气泡锚点 `(18, 812, 196, 44)` |
| **2. 工坊日历 / 每日备料单** | 弹窗内容区右下角（`S3-02` `907:521`） | `(470, 1016, 160, 88)` | 陪伴装饰 / 点击轻动作 |
| **3. 拼豆展厅「作品墙」空态** | 弹窗内容区右下角（`S3-03` 空态） | `(470, 960, 144, 144)` | 仅当 `作品墙` 无收藏时出镜陪伴 |
| **4. 成品明信片（Poster）** | `640×512` 离屏分享画布右下角印章旁 | `(486, 368, 120, 120)` | 静态盖章陪伴态（`sunbathe` 第 1 帧或 `celebrate`） |

**硬性出镜守则**：
1. **对局零节点**：`PLAYING` / `PAUSED` 阶段状态机整体挂起，渲染节点数恒为 `0`。
2. **克制表达**：每会话最多冒 `1` 次气泡，文案 `≤ 12` 字（或零文字）。
3. **分包未就绪降级**：分包未加载完成前**不渲染、不留空框、主界面布局零漂移**。

---

## 4. 配饰挂点规范（`catAccessoryId` 数据驱动）

- 锚点以咪豆中心为 `(0, 0)`（128×128 基准设计坐标）：
  - `neckOffset`: `(0, +18)` — 承接冬日格纹小围巾、铃铛小领结等颈部配饰
  - `headOffset`: `(0, -38)` — 承接春季雏菊花环、夏日小草帽等头部配饰
- 一期首发默认 `catAccessoryId = null`（不留空位）；季节包数据驱动直挂。

---

## 5. 微信分包与包体预算（硬上限 ≤ 300 KB）

| 资源项 | 落位路径 | 格式与压缩标准 | 帧数 | 单帧上限 | 预算小计 |
|---|---|---|---|---|---|
| 咪豆 6 姿态序列帧 | `games/beads/cocos/assets/textures/cat/`（进 `subpackages/textures`） | 256×256 PNG-8（`pngquant` + 去白边 `K-208`） | 16 帧 | ≤ 15 KB | **~210 KB** |
| 预留缓冲（首期配饰/冗余） | 同上分包 | PNG-8 | — | — | **~90 KB** |
| **合计** | **`subpackages/textures`（⛔ 严禁进主包 `mainres`）** | — | **16 帧** | — | **≤ 300 KB** |

---

## 6. AI 生图管线与抽卡规范（供 `P3-A2` 执行）

1. **三槽抽卡（`gpt-image-2.5-flare`）**：在 Figma `PBIK3RbfGlfzFsAnd97ZsP` 页 `AI拼豆图库` 以 `model: "gpt-image-2.5-flare"` 生成 `A / B / C` 三个三花猫形象候选，由用户目视拍板选定母版形象。
2. **定稿精修（`gpt-image-2.5-sunburst`）**：选定形象后，使用 `model: "gpt-image-2.5-sunburst"` 生成 6 姿态高精定稿图。
3. **抠图拆件（`gemini-3.1-flash-image` / Nano Banana 3）**：对定稿图做透明底抠图与单帧规整，再经 Python 脚本按 `K-208` 去白边与 8-bit 调色板量化落入 `final/assets/cat/` 与 `cocos/assets/textures/`。

- **核心提示词模板**：
  > `Cute chubby calico cat named Midou, warm orange, cream white, and charcoal black patches with soft pink inner ears, cozy storybook hand-painted woodcraft style, soft warm afternoon sunlight, clean silhouette, centered full body, solid flat cream background for clean cutout, no text, no watermark, no harsh black comic outline`

---

## 7. 五问护栏自查（`worldview-bible.md §8.2`）

| 护栏 | 自查结论 |
|---|---|
| **1. 场域问** | 对应暖木工坊橱窗边真实趴桌陪伴的三花店猫「咪豆」，主界面/签到/展厅空态/明信片自然融合 |
| **2. 层级问** | 属 L4 生机点缀层，柔和暖橙/奶白毛色绝不抢高饱和 L3 彩豆焦点，主界面热区与 12 按钮零重叠 |
| **3. 物性问** | 16 帧序列帧入 `subpackages/textures`（≤ 300 KB），点触配轻「喵」+ 短震，预留 `catAccessoryId` 挂点 |
| **4. 情绪问** | 纯陪伴与每日首摸 5 豆微惊喜，无催促红点、每会话气泡 ≤ 1 次且 ≤ 12 字，对局态 0 节点 |
| **5. 寿命问** | `ShopCatPose` 与 `catAccessoryId` 均纯数据驱动，未来四季换装零代码结构返工 |
