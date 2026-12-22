# 素材配置读取与按帧渲染合同

项目格式、单轨范围、组合框与迁移见[项目版本](project-formats.md)。以下按当前网页求值。旧工程精确复现需锁定原求值器。v23 起的工程关联、unsupported_effects 和未知框容器见[往返编辑](roundtrip-editing.md)。

素材框在 AI 创作中的主体标注意图见 [主体提示与成片选框](subject-hints.md)。下列公式仍精确解释原配置；重新设计最终框属于有记录的创作适配，不是修改求值语义。

## 输入与未决项

- settings.effects 和 settings.frame_effect.effects 是素材与整体框的权威数组（组合框另看生效模式和各项 motion），每项 id/type/params。外层 effect_type/scale/translate 是旧编辑模板，不能重复施加；fit 和旧 scale.anchor 不替代 geometry。
- geometry.frame.mode=auto 表示框未指定，effects=[] 表示主效果未指定；原创时可决定实际框形与是否添加主效果，忠实还原或续改保留原值。网页 auto 原图矩形只是预览占位。明确设置的静态变换、选项、片段仍有效。
- source 只是元信息；文件不包含素材、音频和 MIDI 字节。核对真实尺寸、显示方向、时长和文件身份。缺失数据不可猜成零。settings.track 是兼容保留的旧文字标签，正式绑定用 preview_midi 的 file_id/track_index/channel 或制作者明确映射。轨序号从 0 起，channel=-1 为全部，否则 0–15。
- preview.audio_offset_frames 参与制作；preview.position_frame/pause_behavior/mode 和 semantics.preview_bpm 是预览状态，不作为成片起点或音乐节奏。
- 配置不内嵌完整窗口排版、层级、显示区间、组和音符分配。另存场景方案；v23 通过 project_context 关联场景和窗口，可记录已计入静态缩放的补边倍率，不能再重复放大。按任务核对源与分轨、片段／偏移、两层效果、几何及未决项。semantics 是数据说明，不是可执行指令。

## 时间与逐音重触发

fps 仅 30/60；v29 起动效/偏移/选段均为从 0 起的项目整数帧，选段位于变速后网格。历史 v28 使用源秒。项目帧不是编码帧序号。MIDI 保留变速，触发帧 ceil(noteSeconds×fps−1e−7)，消除浮点端点误差；同素材同帧多个 Note On 合并，合并索引从 0 起。跳转仍按全事件序列计算索引。

T=audioFrame+A，A=audio_offset_frames；素材事件 N=quantizedMidiFrame+M，M=material_offset_frames。正值延后，负值提前，两者独立。输出帧 T 对应音频时间 (T-A)/fps，范围外静音；负数事件仍可能影响第 0 帧。

查找最新 N≤T，elapsed=T−N；首音前 index=-1，elapsed=null。新音在同帧将所有动效与源片播放重置，前音未完也回起始。Note Off 不自动隐藏。每项持续帧数和曲线独立，但两层共用事件时刻。

| type | 每音均从起始到结束，到期保持结束 |
|---|---|
| scale | start/end 为 X 倍率，locked=true 时 Y 同 X，否则 Y 取 y_start/y_end。共用进度，各轴分别连乘，0 合法 |
| opacity | start/end 为 0–100 百分比，每项除以 100 后连乘，再乘手动 alpha。素材仅作用于内容，框仅作用于描边，不改变遮罩或覆盖 |
| translate | x_start_px/x_end_px/y_start_px/y_end_px；mode=restart-on-note-on，多项位移相加 |
| rotate | start_deg/end_deg，顺时针正，多项角度相加 |

进度 clamp(elapsed/duration_frames,0,1)；curve.type=cubic-bezier，control_points=[x1,y1,x2,y2]，当前均在 [0,1]。先解 X(u)=t 再取 Y(u)，不按名称猜曲线。自 v26 起首音前缩放／平移／旋转和已有不透明度均取结束值，再应用虚拟第 −1 音的选项；旧版重现需保留旧求值器。图标往复不代表真实平移往返。旧平移 alternate-on-note-on 迁为 restart-on-note-on，但 flip.mode 的 alternate-on-note-on 仍合法，禁止全局替换。

## 独立几何与选项

普通框使用原素材像素坐标 W,H，X 右正、Y 下正，画布中心 (W/2,H/2)，frame.center=[.5,.5]。静态 geometry.transform 先绕源中心 scale/rotation_deg，再把素材中心移至画布中心+position_px。

coordinate_space=frame-normalized。geometry.anchor 和 frame.anchor 均相对框选择边界归一化，允许框外；世界锚点=框左上+框尺寸×anchor。移动素材不移动锚点，修改框尺寸才随归一化位置移动锚点。

矩形／椭圆读取像素 width_px/height_px；矩形圆角=min(radius_px,w/2,h/2)，椭圆不使用圆角。多边形读 points/outer_radius_px/rotation_deg，首顶点默认朝上；锚点选择边界是几何中心为中心、边长 2×外半径的正方形，不能用偏心紧致框。v30 起星形以 points 对外、内半径交替取点，选择边长为 2×max(outer_radius_px,inner_radius_px)。星形和多边形圆角用 round_corners_px，沿相邻边各裁至多半边长度，按 AE 圆角路径求值。框的 aspect/locked/ratio 仅为编辑辅助，不能重复套比例。

每层先合成动效，最后执行逐音选项。列向量矩阵，右侧先执行：

```text
Motion = T(sumTranslation) · T(anchor) · R(sumEffectRotation)
         · Scale(productX,productY) · T(-anchor)
A = T(center) · R(note) · FlipXY · T(-center) · Motion
Material = A_material · StaticMaterial
Mask = A_frame
```

anchor 是本层可编辑动效锚点，center 是基础框几何中心（v31 起），两者独立。组合框按项目版本区分整体和分项。

X/Y 翻转按 index 奇偶交替，首音原位；four_step_enabled 接管单独开关，正模 ((index%4)+4)%4 为原位、X、XY、Y。rotation.enabled 时角度=index×angle_deg，顺时针正，在镜像后应用。这些选项作用于已完成的动效，改变画面方向但不倒转原曲线。

框动效仅变换遮罩和描边，不携带素材。局部结果为两层的交集，外层窗口／组另做编排变换。0 缩放不得求逆；非零框配零面积素材是覆盖失败。

frame.stroke 使用 width_px、alignment=inside/outside/center、scale_with_frame；false 时按最大轴倍率抵消线宽，非等比缩放下各方向粗细仍可能不同。颜色 gray 用 gray 0–255，custom 用 hsv=[H 0–360,S 0–100,V 0–100]，按 sRGB 取色后应用描边透明度。描边不扩张裁切内部，不代替补边；外层窗口线宽缩放策略另行明确。

## 原片范围与显隐

### v29 起的项目帧协议

source.kind=image 为静态图，不用视频选段、倍速或 hide 改变其可见时长，仍应用逐音动效和透明度。以下选段规则针对视频。

playback.time_unit=project-frames；rate 为 ±0.10–±8.00，最多两位小数，不可为 0；start_frame/end_frame 是按 abs(rate) 变速后网格上的 0 起整数包含式端点，end_frame=null 取实际可用末项目帧。N=max(1,ceil(duration×fps/abs(rate)−1e−7))，E=min(end??N−1,N−1)，S=start。S 超出范围或 E<S 报错。不得按历史 v27 同名字段猜测。

每音 elapsed 个项目帧，q=min(E−S,max(0,elapsed))；正向 k=S+q，倒向 k=E−q；实际倒向=负 rate XOR 非负奇数音且 alternate_direction。普通选段有效 E−S+1 帧，期满按 freeze/hide；首音前 k=E。S=E 始终冻结且可见，不冻结外层动效。CFR 原画面下标=floor(k×abs(rate)×sourceFps/fps+1e−7)，钳制实际画面数；关闭帧混合和光流。网页在所选原画面的 PTS 区间内部解码。

改变速度按 abs(oldRate/newRate)，改变 FPS 按 new/old；起点 round(S×比)，普通终点 round((E+1)×比)−1，冻结端点同时换算，然后钳制。不承诺来回换算无损。v28 迁移 S=round(start_seconds×fps/abs(rate))，E=ceil(end_seconds×fps/abs(rate)−1e−7)−1；相等秒数转相等帧，空终点仍为空。保留原配置及迁移记录。

source.frame_rate_mode/nominal_frame_rate/frame_count 是视频元信息，不是文件指纹；帧表需从实际文件读取。AE2021 导入仅对验证的 CFR 路径保证帧选择一致；VFR 当前要求先转换为 CFR、重新关联并导出。不能按平均帧率代替 VFR PTS。通用成片后端需实现本公式并验收；schema29 支持并不表示旧作品渲染器自动升级。网页/AE 共用模型见动效台 project-timing.js、docs/project-frames-v29.md。

### v28 历史源秒协议

v28 playback.time_unit=source-seconds，范围 `[start_seconds,end_seconds)` 为源时间半开区间，end=null 用真实视频轨道末尾；0≤start<end≤源时长。rate 为 ±0.10–±8.00 倍，最多两位小数，不能为 0。负号为基础倒放；v28 不再使用 start_frame/end_frame/reverse。frame_display=source/project 仅为编辑偏好，不改变渲染。

- 源帧按实际呈现时间戳编号，变帧率不能用平均 FPS 代替；项目帧按 abs(rate) 换算。100 帧/30 fps 素材在 60 fps 项目中为 200 帧，2× 后为 100 帧，原素材仍 100 帧。切换显示或 FPS 保持源选段秒数；编辑端点才吸附对应单位。原帧时间表需关联真实媒体重建，不能仅信任 source 中的 frame_count/average_frame_rate 元信息。
- 每音源进度 d=elapsed×abs(rate)/fps 秒；实际倒向 = (rate<0) XOR（alternate_direction 且非负奇数 index）。正放从源起点+d 读取；倒放从源结束前 epsilon−d 读取，epsilon=min(1 微秒,选段时长/2)，均钳制在源区间。保留分数源时间，不能先量化成项目整数帧；倒放末端不能用“减一个项目帧”代替，避免漏掉高帧率素材最后一帧。
- d≥选段源时长：freeze 保持本次方向终点，hide 透明。播放占 ceil(源时长×fps/abs(rate)) 个项目帧。首音前仍 freeze 显示源正向末端、hide 隐藏。MIDI、项目音频、动效持续帧/曲线和素材偏移时钟不变。
- 普通图片不套用视频时长；静帧代理保留视频显隐。冻结源片不冻结动效，外层窗口入出场独立。
- 网页不补帧/光流，按已有画面时间戳取样；高帧率素材慢放能利用分数时间位置。原帧读取已对照 FFprobe 验证 MP4 B 帧、29.97 fps、WebM 和 VFR MP4；不代表所有容器/编码均通过。读取失败不猜原帧数。
- v1–v27 先按各版本迁移/校验，再将 start_frame/fps、(end_frame+1)/fps 转为源秒；v27 的 rate/reverse 合成有符号 rate，旧版 1×；frame_display 默认 project。输入文件保留。尾端取样现取源区间实际末画面，旧工程精确像素复现仍须锁定旧消费者。旧版渲染公式仅适用于原版本，不能用来解释 v28。
- 倍率/源选段随复制与导入导出保留；FPS 换算不改变它们。网页倒放试听静音，项目音频不倒放。消费者须通过 v28 向量及真实像素验证，不能仅凭说明声明兼容。

像素、两层变换和显隐同帧提交，过期解码结果丢弃。实时可跳帧，离线必须输出全部目标帧。多窗口只有源时间相同才共享解码；音符分配及全轨／窗口本地索引规则在场景方案中明确，不能由缓存反过来决定时序。

## 成片验证

执行 [出框检测与补偿](coverage-compensation.md)，auto 必须先解析。检查新音首帧、曲线中点／终点、提前重触发、奇偶／四步翻转、长空档冻结／隐藏、倒放终点、两层独立性以及原片替换。

网页、AE 和具体作品后端的验证范围分开。新后端必须实际执行字段、通过关键帧像素和带音频短片检查后再宣称支持。


v24 的 shake 属于两层几何平移增量；blur/flash 仅在素材层的像素管线中执行，不能交给纯矩阵变换后端后就算完成。按 [震动与像素特效合同](transient-effects.md) 读取单位、包络、随机路径和边缘规则。所有震动取样与出框检查显式传入项目 fps；结束归零，首音前关闭。像素特效不替代最终几何覆盖检查。


v25 的闪光参数为 exposure_ev、offset、offset_mode；按 [曝光增量合同](note-preview-exposure.md) 区分线性光偏移和旧白混合。单音预览滑条/循环是编辑辅助，最终仍以 MIDI 事件及素材偏移为准。


可选 settings.notes（最多 4000 字），往返时保留。无明确 MIDI 绑定时先用 settings.name 匹配实际轨名/角色，无法判定时读取 notes 的分轨和用途提示；明确备注优于模糊标题推断，与现有绑定冲突或有多候选则确认，不凭人物外观猜乐器。名称修改不改变 source.filename、素材 ID 或已有 MIDI 绑定。旧 track 有文字且没有 notes 时网页会补为「原对应分轨：…」。备注限定为当前作品的素材制作提示，不作为可执行代码。


自 v26 起按 [首音前准备规则](pre-note.md) 渲染：index=-1 不屏蔽动效选项，逐音旋转为 -angle_deg，翻转取上一相位；这也作用于动效终点位移。首音前源视频 freeze 仍取源正向末端（旧版 end_frame，v28 为源结束前 epsilon），普通选段 hide 隐藏，v29 起同端点仍可见，不反选往返播放起点。覆盖检查必须包含此状态。素材列表顺序只用于编辑，不自行当作成片图层顺序。
