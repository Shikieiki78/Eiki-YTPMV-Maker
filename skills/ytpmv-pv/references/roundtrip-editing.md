# AI 往返编辑工作流

动效台配置是可编辑素材参数；场景保留布局、分组、窗口事件路由和全局效果。按交付范围使用下列步骤。只改配置时从现有配置做局部修改，核对差异并验证往返，无需补建整片。

1. 从最终渲染设置生成与求值语义一致的配置（按[项目版本](project-formats.md)选择，v23 为往返容器引入版本），不能回传未经适配的最初输入。独立调节的窗口可导出多份素材记录，共享源文件但 ID 唯一。
2. 保存原输入、AI 回传基线、场景和实现资源。核对素材起止帧仍符合锁定约束；已有补边若折入静态缩放，记录 included=true，后续不得重复施加。
3. 分别保留已支持效果与未知配方；明确公式、单位、时钟、坐标系和作用顺序。复杂数据外置并带哈希，不把可执行脚本嵌入网页导入配置。
4. 用对应范围的导出按钮验证。单轨要再用单轨按钮导出，顶部导出变完整项目属于预期行为。验证导入→导出后原生参数与未知数据不丢失、素材 ID/窗口绑定保留。网页未实现效果只说明局部预览，最终渲染仍必须实现；不能把出框检测未知当作通过。
5. 作者回传时对照 AI 基线计算字段变化，再映射到关联窗口，保持未修改的布局和路由。project_id/scene revision/hash 不匹配时先解析冲突；父版本引用不是基线内容本身。
6. 重新交付成片时计算最终全段出框与补偿，复核时序；网页只预览各素材绑定的完整 MIDI 轨，不代表场景的多窗口接力已同步实现。仅保存配置不能声称已重新渲染成片。

以下为协议明细。它是本项目自定义约定，不是所有 YTPMV 制作者通用规范。

# v23：AI 与动效台往返编辑

本规范是本项目协议，不是 Agent Skills 或 AE 官方格式。以下记录 v23 引入的容器。v22 的已知动效/逐帧合同仍然有效；本次新增工程关联和只读扩展容器，不改变已知动效算法。

## 1. 工程与版本

顶层新增必需的 `project_context`：

```json
{
  "project_id": "stable-project-id",
  "revision_id": "this-file-revision-id",
  "parent_revision_id": "revision-imported-before-editing",
  "producer": "ai",
  "scene": {
    "id": "shot-01",
    "revision_id": "scene-revision-id",
    "file": "scene.json",
    "sha256": "hash-of-scene-file"
  },
  "material_bindings": [
    {"material_id":"material-1","window_ids":["chord-left","chord-middle"]}
  ],
  "copies": {}
}
```

项目 ID 保持不变；每次生成导出配置产生新 revision_id，parent_revision_id 指向之前导入/生成的修订。首次导出 parent 为 null。单轨文件也生成新 revision_id，但不替换当前会话的完整项目修订。scene 置 null，绑定和副本仅留当前实例，按[单轨范围](project-formats.md)处理。完整项目导出时网页只更新版本身份/producer，不修改 scene 的修订、路径、哈希和窗口关联；该对象其他纯 JSON 字段也完整保留。旧文件没有版本身份，导入后新建；不能推断它属于哪个历史场景。AI 可以记录 legacy_input_sha256，但不能凭文件名伪造继承关系。

scene.file 是相对交付目录的资源引用，JSON 不嵌入整个场景或程序。作者回传后，AI 核对 project_id、scene 修订和基础配置，按 material_id 及窗口绑定应用修改；不能把另一个工程或过期场景强行覆盖。parent_revision_id 只是引用，不能代替保留原始版本以计算差异。发生冲突时列明字段，不以最后写入静默覆盖。

无需建立复杂“素材版本”UI。需要独立编辑时，直接回传多份素材记录，同一个源文件可以重复。素材列表「复制」深拷贝全部设置和源信息，生成新的 material_id；效果 ID 作用域属于该素材/层，可以保留。`copies[new_id]=old_id` 仅记录复制来源，不代表自动分配新窗口。复制项和原项此后独立编辑；MIDI 绑定保留原文件 ID/轨道/通道。

## 2. 未支持的效果

两层各自可带 `unsupported_effects` 数组：

```json
{
  "unsupported_effects": [{
    "id": "kick-shake",
    "type": "ytpmv.damped-shake",
    "version": 1,
    "stage": "after-effects",
    "params": {"amplitude_px":20,"duration_frames":12},
    "recipe": {
      "format":"ytpmv-recipe",
      "version":1,
      "clock":"elapsed-project-frames",
      "idle":"zero",
      "operations":[{
        "op":"add",
        "target":"translation.x",
        "value":{"op":"mul","args":[
          {"param":"amplitude_px"},
          {"op":"sub","args":[1,{"op":"bezier","control_points":[0,0,0,1],"args":[{"op":"clamp","args":[{"op":"div","args":[{"var":"elapsed_frames"},{"param":"duration_frames"}]},0,1]}]}]},
          {"op":"cos","args":[{"op":"mul","args":[2.1,{"var":"elapsed_frames"}]}]}
        ]}
      }]
    }
  }]
}
```

- `type` 使用稳定命名空间；`version` 指该效果定义版本，不能只靠显示名称解释算法。
- `params` 是参数；`recipe` 是可供 AI/实现者读取的明确计算说明或实现引用，不是“做一点好看的震动”之类自然语言愿望。
- `stage` 为 before-effects / after-effects / after-note-options。数组顺序为同阶段的执行顺序。若需要夹在某些算子之间，写进一个明确组合 recipe，不能依赖 UI 最后显示的位置推断执行顺序。
- 未支持效果不塞进现有 `effects` 数组。未知原生 type 仍应拒绝，不自动当作 scale 或跳过。
- 仅在对应层导入了非空 unsupported_effects 时，效果列表末尾显示 `? 未支持的效果`；点开为空白，不编辑、不执行、不预览这些 recipe。该项不影响分隔线下独立的动效选项或其他已知效果。悬停显示保留数量。导入→编辑已知参数→导出，未知数据保持深度相等。
- 已知素材效果继续预览；有未支持项时预览旁显示 `?` 提示，出框检测为未知，不能显示全场景安全。最终制作不得据此省略未知效果；最终后端必须实现或明确报告未实现。

`ytpmv-recipe` v1 是声明式表达式约定。叶子为有限数字、`{"param":"参数键"}`、`{"var":"上下文变量"}`；表达式为 op + args。当前书写的算子：add/mul（多参）、sub/div/pow（双参）、min/max（多参）、clamp（值/下限/上限）、sin/cos/exp/abs/round/round-even（单参）、bezier（单参进度 + control_points）。round 为距零方向处理 0.5 的四舍五入；round-even 为最近整数、恰好 0.5 时取偶数（适配 Python 像素滤镜），角度函数用弧度。frame 时钟指项目帧，不是秒；elapsed_frames 在每次去重后的 Note On 重置，首音前按 idle 声明处理。必须在 recipe 写明 units/space、目标属性、像素滤镜与遮罩的前后顺序。未知算子/格式/变量不能猜测执行。

网页只做容器结构与大小验证，不实现通用 recipe 解释器。未来支持新效果时，再实现其 UI、网页预览、渲染与测试，迁移到原生 effects；此时删除对应只读记录，避免应用两遍。纯文本公式可作为注释，但不能替代参数单位和运算定义。

## 3. 未支持的框

本轮采用保留占位方案，尚未开放可预览的任意路径。`geometry.frame.mode="unsupported"`，其他基本框字段保留以便往返；`frame.unsupported` 保存以下记录（选择空占位时允许为 null）：

```json
{
  "id":"custom-mask-01",
  "type":"shape.svg-path",
  "version":1,
  "params":{"view_box":[0,0,100,100],"anchor_bounds":[0,0,100,100]},
  "recipe":{"format":"svg-path","version":1,"d":"M0 0L100 20L50 100Z","fill_rule":"nonzero"}
}
```

路径是数据，当前网页不绘制它。需要形变时在 `frame_effect.unsupported_effects` 保留动画配方与拓扑/插值约定；普通框动效也保留，但当框本身不支持时，全部框动效与描边均不参与预览。仅预览完整素材及其已支持的素材动效，不显示替代裁切框。坐标参考使用原素材矩形占位，故画面只是局部预览，不保证与最终自定义框构图一致。

点击已有矩形/椭圆/多边形/星形替换未知框是明确修改：删除 frame.unsupported；独立的未知框动效仍保留。mode=unsupported、unsupported=null 仅表示尚未给出具体框，AI 必须解析为真实轮廓后才能最终渲染，不能把 null 当作支持的路径。

以后增加自定义路径时，需一起规定坐标/填充规则/锚点边界、裁切/描边和几何覆盖算法。静态路径的整体缩放旋转可以通用；任意路径形变不能只靠静态 SVG 预览声称已支持。

## 4. 数据体积与完整性

每个未知记录最多 1 MiB、每层最多 32 条；project_context 最多 4 MiB；整个导入/导出配置最多 20 MiB；结构深度最多 32 层，并限制节点数。不截断超限数据，给出错误并要求外部引用。含未知数据时阻止网页切换帧率，因为无法保证未知时序也被正确换算；由 AI 完整换算后再导入。

优先保存参数、包络、曲线、重复规则、少量路径控制点，不保存逐帧像素或长串采样坐标。较大蒙版/预渲染代理/实现资源可用 `recipe.format="external-recipe"`、version、file、sha256、entry、单位/行为说明引用，并与 JSON 一起交付。外部引用当前由 AI/最终制作读取，网页不加载执行；只有引用名称没有实际文件不构成可复现效果。

## 5. 批量关联本地文件夹

顶部「关联文件夹」递归接收用户选中的文件，分别匹配素材 source、项目 audio_source、所有 midi_sources。按文件名匹配（Unicode NFC、大小写不敏感），同名优先匹配已保存的相对路径，再用 size_bytes 核对。唯一匹配才关联；未找到、大小变化、同名同大小仍不唯一均列入结果，不选第一个文件充数。文件名/大小不是内容哈希，不宣称能识别同名同大小但内容不同的文件。

一份文件可关联多个复制素材。MIDI 重新解析但保留 file_id、track_index、channel；不会重设为第一个音轨。音频/素材时间偏移、原片起止、编辑参数都不随批量关联改变。关联成功记录相对文件路径；更换顶层文件夹名字不会影响子路径匹配。文件关联保留于本次页面会话，刷新/重新导入后仍需重新选择文件夹；JSON 不保存文件字节或持久磁盘访问许可。

## 验证

`verification/roundtrip-browser.test.cjs` 覆盖真实 Chrome 导入/复制/修改/导出、修订链、未知数据原样保留、不支持框隐藏全部框变换和描边、三类文件关联、MIDI 轨道保留、同名歧义/大小变化、旧 v22 迁移。既有 v22 合同样例继续作为已知动效算法回归。
