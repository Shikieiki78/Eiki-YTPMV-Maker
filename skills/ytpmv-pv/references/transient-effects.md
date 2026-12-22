# v24：震动、线性模糊与闪光

下文 v24 白闪公式仅对应历史 amount / white-mix-srgb，新版光强与线性偏移见 [v25 增量合同](note-preview-exposure.md)。

以下为 schema24 引入的规则。v23 的工程关联和未知数据保留规则不变。新增效果仍在 `settings.effects` 中，`id/type/params` 结构不变；`shake` 也可以放入 `settings.frame_effect.effects` 或生效的组合框分项 motion.effects，`blur/flash` 只允许在素材层。类别只影响选择面板，不分裂配置数组。

## v24 历史初始值（读取实际配置时用其参数）

| type | params（除曲线与时长） | 默认曲线 | duration_frames |
|---|---|---|---|
| shake | amplitude_px:20, frequency_hz:15, seed:1 | [0,0,1,1] | 10 |
| blur | x_px:50, y_px:0 | [0,0,1,1] | 10 |
| flash | amount:1 | [0,0.8,0.2,1]，预设三 | 10 |

这组初始值是本次产品需求，不是所有创作的审美要求。新建项目无论 30/60 fps 都先给 10 帧；用户切换已有项目帧率时，持续帧数按既有规则换算以保持时长，frequency_hz 不变。发白 amount 导出范围 0–1，界面显示 0–100%；像素和频率输入显示最多两位小数。

每个 Note On（同素材同项目帧去重后）从最大强度重新开始，曲线不来回、不累积。`u=clamp(elapsedFrames/duration_frames,0,1)`，`gain=1−cubicBezier(u)`；首音前和到达 duration_frames 后 gain=0。结束值固定零，无结束强度输入。曲线只改变 gain，不改变震动采样时间或频率。

## 震动的确定性定义

这是本项目定义的多方向往返扰动，不是 S_Shake/Twitch/wiggle 的源代码复刻。固定种子写入配置；同一效果每音重复同一局部轨迹，之后再按全层翻转/逐音旋转选项变换。不要用系统随机函数逐帧生成，也不要让种子随当前播放时间或帧请求顺序变化。

实际取样入口：`ProjectFrames.sample(layer, elapsedFrames, noteIndex, projectFps)`；30 帧工程必须传 fps，不能遗漏后误用默认 60。出框检测的 `prepare/createScan` 同样接受第 4 个 fps 参数。

相位 `p=elapsedFrames*frequency_hz*2/fps`，`n=floor(p)`，`v=p−n`，`q=v*v*(3−2*v)`。取相邻峰值向量 V(n)、V(n+1)，结果为：

```
translation = amplitude_px * gain * ((1-q)*V(n) + q*V(n+1))
```

每一对峰值方向相反，每一周期重新选择随机方向，所以每秒 frequency_hz 次往返；首帧向量模长恰好 amplitude_px，中间绝不超过当前包络幅度。V(n) 的角度为 `2*pi*H(seed,floor(n/2))/2^32 + (n%2)*pi`，向量为 `(cos(angle),sin(angle))`。H 使用明确的 uint32 算法：

```js
function H(seed, n) {
  let x = (seed ^ Math.imul(n + 1, 0x9e3779b9)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}
```

其他语言必须使用低 32 位乘积和无符号右移。算法实现见 `transient-effects.js`。震动的 XY 与已有平移相加，随后整体应用翻转/逐音旋转；素材与框独立。每音路径固定，因此出框检测遍历各方向和 0..duration 帧即可，不需要猜未来随机值。预览相机使用 ±amplitude_px 的保守边界。高频在低帧率下会发生采样混叠，这不靠改变曲线或偷偷限制频率解决。

## 线性模糊与白闪的像素合同

先按列表顺序处理素材像素特效，再进行静态素材变换、素材几何动效与选项，最后由独立动画的框裁切。像素特效不作用于框、描边、其他素材或 MG 背景。它们不改变源片段映射。动效预览/MIDI 预览中的像素和几何状态随同一个已解码帧提交；素材处理页不显示演奏特效。

**blur**：方向线段全长向量为 `(x_px*gain,y_px*gain)`，单位为原素材像素。均匀采样该线段 `−0.5..+0.5`，即默认 X=50 是横向总长度 50 px，而非半径 50；两轴非零形成斜向模糊，负数可改变斜线方向。相同正负整体反号不改变对称卷积。它是方向盒式模糊，不是高斯模糊；参数不声称与 AE 插件数值严格一一对应。

色彩与 alpha 使用预乘 RGBA 一起平均；源矩形外采样取最近边缘像素（clamp-to-edge），避免把画面外的黑色混入边缘。该操作不扩大素材范围，也不会自动填补真实的几何出框或素材内部透明洞。多条 blur 顺序执行，不能简单把向量相加。最终渲染可使用足够密集的均匀积分/采样；网页以最多 960 像素宽代理、双线性采样和最多 256 taps 近似，极大长度有近似误差。

**历史 v24 flash 白混合**：`w=amount*gain`；非预乘颜色为 `RGB_out=(1−w)*RGB_in+w`，alpha 不变。预乘实现为 `RGB_out=(1−w)*RGB_in+w*alpha`。本版在浏览器素材的编码 RGB 值上混合白色，不声称线性光曝光或 HDR 色彩管理。100% 将不透明素材变白；透明部分保留透明，避免给立绘画出白色矩形。

网页在 WebGL 中上传一次已解码/静态素材，并用纹理与双缓冲逐个处理活动特效。无活动像素特效则直接显示原素材，不读回像素、不额外解码/编码视频。WebGL 不可用或上下文丢失会明确提示预览失败并恢复原素材，不能视为特效已显示。着色器、边缘与采样规则见 `pixel-renderer.js`。

## 版本、回传与验收

- 这些效果从 schema24 引入，当前导出按[项目版本](project-formats.md)选版；保留种子、单位、曲线和时长，不把它们写回旧 scale/translate 模板。
- v23 的 `unsupported_effects` 不按名字猜测升级。既有正弦震动与新成对随机峰值不同，既有模糊配方也可能在变换后执行；自动替换会改变效果。需明确迁移并验证后，才移除旧配方，避免重复施加。
- 未支持项仍阻止完整出框安全结论。新原生震动能按帧几何检测；模糊与白闪不让本来出框的素材变得安全。最终排版仍必须重新检查全段。
- `verification/transient-effects.test.cjs` 检查确定性、30/60 fps、重触发、参数验证、层隔离、翻转顺序、边界及回零。
- `verification/transient-effects-browser.test.cjs` 检查 UI、分类、导入导出和真实 GPU 像素：水平/垂直方向、白色强度、alpha、边缘与叠加。它是网页预览验收，不等于离线视频后端已支持新增滤镜。

## 调研：Shake、wiggle、Twitch 和曝光度

- Adobe 的 [wiggle 参考](https://helpx.adobe.com/after-effects/desktop/work-with-expressions/expression-language-reference/expression-language-reference.html) 定义频率为每秒变化次数，并支持多层噪声。wiggle 不是只能缓慢游走；观感受频率、幅度、噪声细节和包络影响。
- Boris 的 [S_Shake 手册](https://borisfx.com/documentation/sapphire/ofx/shake/) 提供可重复的随机扰动、周期波动、多个模式以及运动模糊/边缘重复。相对单一 wiggle，它是一套更完整的画面震动工具；官方手册不公开其内部噪声算法。
- Video Copilot 的 [Twitch 说明](https://www.videocopilot.net/products/twitch/features/) 将它描述为随机时刻的随机值，再驱动滑动、模糊、亮度等算子，可控制触发的进出缓动。这与每音固定衰减包络的本版实现不同。
- 可阅读的参考代码：[KidsCanCode 的屏幕震动示例](https://kidscancode.org/godot_recipes/4.x/2d/screen_shake/index.html)，展示强度衰减与随机/噪声位移。这里仅参考设计思路，未复制商业插件或该示例的完整实现。
- Adobe 的 [Exposure 文档](https://helpx.adobe.com/after-effects/desktop/adjust-colors/work-with-color-correction-effects/color-correction-effects.html) 说明 Exposure 在线性光空间调整光强，以 f-stops 计量；+1 档等价于光强乘 2。Offset 调节阴影/中间调，Gamma 调节中间亮度响应。曝光乘法不会把纯黑直接变白，白色混合会，v24 旧闪光用白色混合，v25 起按 offset_mode 区分。亮度乘法本身成本低，完整 AE 曝光一致性主要涉及色彩空间/HDR，而非公式复杂度。
