# 四季动效台 v1.0.0 项目格式

适用于顶层 `format=ytpmv-material-effects`，版本读顶层 `schema_version`。项目版本、软件版本、启动默认值和动效预设各自独立。网页接受 v1–40，配套 AE 导入器接受 v28–40。版本可读仍要核对具体功能、媒体和运行环境。旧配置保留原件，在副本迁移，勿只改版本号。

## 读入与选版

当前网页只导出 33/34、37/38、39/40。表中其余版本用于识别历史输入。

| 完整 | 单轨 | 识别与迁移 |
|---|---|---|
| 1–28 | — | 历史版本优先用当前网页迁移。v22 起叠加动效已有约定，v23 加工程关联，v24–26 引入瞬态、曝光与首音前规则，v27 有 rate/reverse，v28 用源秒。 |
| 29–30 | — | v29 起使用变速后项目整数帧，含两端。v30 增加星形及多边形类圆角。 |
| 31 | 32 | `settings.geometry.options_pivot="frame-center"` 自 v31 起必填。网页把更早项目改用框中心，旧配置直接进 AE 可能仍绕原锚点。精确复现先比较偏心锚点下的奇数音和首音前。 |
| 33 | 34 | 当前普通框。两层支持双轴缩放和不透明度，旧等比缩放迁移时补 `locked=true` 并将 Y 起止复制自 X。 |
| 35 | 36 | 历史双形状，`semantics.compound_frame=two-geometric-operands-then-boolean-then-frame-motion`。按 A、B 顺序迁移，B 的几何来自 `b.frame`，`operation` 变为一个运算。 |
| 37 | 38 | 只有旧形状列表时导出。`ordered-boolean-stack-exclusive-motion`，列表不写 `pivot_mode`，单形状的局部运动绕自身中心。 |
| 39 | 40 | 导出范围内任一列表使用 `frame-offset` 即选这组。`ordered-boolean-stack-frame-offset-pivots`，每个组合框都写 `pivot_mode`，混入的旧列表写 `shape-center`。 |

后三组的字符串均指 `semantics.compound_frame`。先选导出实例再判版本。单形状偏移或矩形、椭圆静态旋转也能产生新列表。以实际数据结构为准，不从视觉形状数或最大版本猜测。超出已知范围、标记矛盾或参数未知时保留原件，说明受影响的处理，不降级吞字段。

## 单轨与完整项目

完整项目不带 `export_scope`。单轨仅 v32/34/36/38/40，必须为 `export_scope="single-track"`。按以下约定核对生成结果。

- `materials` 仅当前实例，保留 ID、`material_offset_frames` 和两层设置。`preview.midi_sources` 仅一项，ID 匹配 `settings.preview_midi.file_id`，核对真实分轨和通道。
- `preview` 中 `audio_source=null`，`audio_offset_frames=0`，`position_frame=0`。不把原音频偏移加进 MIDI。`project_context.scene=null`，`material_bindings` 与 `copies` 仅留当前实例关联。单轨导出不推进整个项目的修订。
- 网页导入会替换列表，先保存当前工作。顶部重新导出得到完整项目。AE 单轨追加到同帧率、方形像素的现有合成，按内部第 0 帧对齐，保持目标尺寸、时长和音频。取回导入快照无法回写 AE 手调。
- 轨道视频是静音像素输出，和可编辑 JSON 分开。透明 PNG、纯色底 MP4 或彩色与亮度遮罩双 MP4，白色代表不透明，只合成一次。指定项目帧区间 [S,E] 时，输出第 i 帧读取 `S+floor(i×项目fps/输出fps)`，继承此前事件。完整范围有音频时从音频零点开始。单轨配置无需成片音频。

## 组合框求值

以下相对单个 `materials[i].settings`。模式键为 `compound_frame.motion_mode`，锚点规则为 `compound_frame.pivot_mode`，分项动效在 `compound_frame.parts[j].motion`。

`settings.compound_frame.parts` 顺序有意义。各项有唯一正整数 `id`、源像素 `offset_px`、顺时针 `angle_deg` 和 `motion`。第一项几何在 `settings.geometry.frame`，其余在各自 `frame`。多边形和星形还保留自身 `rotation_deg`。`operators` 比形状少一个，依次把已得结果与下一项做 `union / intersection / subtract / xor`。相减为前减后，空结果仍可参与后续并集。遮罩与描边共用最终路径，保留孔洞。

- `group` 先合并静态形状，再用 `settings.frame_effect` 驱动整体。
- `individual` 先按每项 `motion` 在本地轴缩放并完成各自运动，再合并。只支持 scale、rotate、translate、shake 与逐音选项，整体框动效不生效。两套参数均保留。
- `legacy-combined` 用于兼容旧双框同时启用的两级运动，先分项、再合并、最后整体。切换模式会改变画面。

`frame-offset` 的分项共用 `geometry.frame.anchor`，动效锚点按未旋转、未偏移的各选择框分别取最大宽 W 和最大高 H。令 C 为素材中心，P 为 C 加本项偏移。逐音选项绕 P，普通动效绕 `P+[(frame.anchor.x−0.5)×W,(frame.anchor.y−0.5)×H]`（anchor 实存二元数组）。单形状框也使用此偏移规则。多形状整体运动用静止合并轮廓边界定位，若为空则用所有静止选择框总边界。不要逐帧重算基准。素材层的 `geometry.anchor` 按上述静止合并边界归一化，素材逐音选项绕该边界中心。分项计算时，先按轮廓自身几何取点，用静态角度将锚点偏差换到本地坐标，在本地轴缩放，再叠加静态角与动效旋转，施加位移，最后绕分项中心执行逐音选项。

### 示例 · 圆向外扩，矩形保持不动

在一张 200 × 200 的素材上，用同心矩形和圆取**交集**。矩形限定鼓面的上下边，圆弧形成两侧。每次起音时圆先缩回，再向两边撑开。只让圆动，不动矩形和素材画面。以下是示例参数，可随构图调整。

按单轨按钮导出时，本例为 v40。以下是字段摘录，省略了其余必填项，不能直接当作导入文件。路径从 `materials[0].settings` 起算。

| 字段 | 本例设置 |
|---|---|
| `geometry.frame` | 第一项为 rectangle，宽 180、高 90，中心锚点，圆角 0 |
| `compound_frame` | `pivot_mode=frame-offset`，`motion_mode=individual`，`operators=["intersection"]` |
| `compound_frame.parts[0].motion.effects` | `[]`，保持矩形静止 |
| `compound_frame.parts[1].frame` | ellipse，宽高均为 160 |
| `compound_frame.parts[1].motion.effects[0]` | `type=scale`，params 中 `locked=true`，X、Y 起止均为 0.75 → 1，`duration_frames=12`，线性曲线 |
| 两项各自的 `offset_px`、`angle_deg` 和逐音选项 | 均为 [0,0]、0°，关闭翻转和逐音旋转 |

在 60 fps 下，若中间没有新音，触发后的第 0、6、12 帧轮廓宽度分别为 120、140、160，高度始终为 90，中心始终为 (100,100)。若上下边也在移动，检查是否误把缩放加到了整体框，或改动了矩形。整段动效放在圆的分项里，不能再叠一次整体缩放。

按[播放合同](material-playback.md)求值，按[往返合同](roundtrip-editing.md)保留扩展。可在技能目录用 Node 运行 `node scripts/check-release.cjs "四季动效台解压目录"`，仅加载可信发行版。该示例抽查实际模块，不对任意项目、AE 宿主或成片作认证。
