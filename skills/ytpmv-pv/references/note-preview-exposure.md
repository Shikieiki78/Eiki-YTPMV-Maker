# v25：闪光光强、偏移与单音帧预览

以下为 schema25 引入的曝光规则。v22 几何与时序、v23 往返协议、v24 震动与模糊保持原有定义。菜单中的正方形仅是类型示意，不作为正式求值来源。

## flash 的配置与公式

```json
{
  "id": "flash-1",
  "type": "flash",
  "params": {
    "exposure_ev": 0,
    "offset": 1,
    "offset_mode": "linear-add",
    "duration_frames": 10,
    "curve": {"type":"cubic-bezier","control_points":[0,0.8,0.2,1]}
  }
}
```

界面「光强」单位 EV，滑条 −5..5，手输 −20..20；「偏移」显示百分比 −100..100%，保存为 −1..1。默认光强 0 EV、偏移 100%，仍为 10 帧与预设三。持续帧数、曲线、每音重启、仅作用于素材层的规则不变。

每帧 `gain=1−bezier(clamp(elapsed/duration,0,1))`，`EV=exposure_ev*gain`，`O=offset*gain`；首音前与到期后两者为零。曲线影响 EV 和偏移，而非直接对倍率进行插值。相同帧同时提交源片像素、像素效果与几何。

对每个非预乘 sRGB 通道 C：

```
decode(C) = C/12.92                         if C <= 0.04045
            ((C+0.055)/1.055)^2.4           otherwise
L = clamp(decode(C) * 2^EV + O, 0, 1)
encode(L) = 12.92*L                        if L <= 0.0031308
            1.055*L^(1/2.4)-0.055          otherwise
```

alpha 保持原值；预乘实现先除 alpha，处理后再乘回，alpha=0 保持全透明。+1 EV 将线性光强乘 2，单独曝光不会把纯黑变白；偏移 +100% 使非透明部分全白。负偏移可以压暗。无活动像素效果时直接显示原素材。

这是本项目明确规定的 SDR sRGB 算法，参照 [Adobe Exposure 的线性光与曝光档位定义](https://helpx.adobe.com/after-effects/desktop/adjust-colors/work-with-color-correction-effects/color-correction-effects.html)，并不承诺完整复刻 AE 的色彩管理、HDR 或 Gamma Correction。网页使用 8 位 WebGL 缓冲；最终后端应遵守同样的钳位与顺序。多条像素效果按 effects 中的顺序处理，每条 flash 处理后钳位到 SDR 范围。

## 旧白闪兼容

v24 的 `amount` 是编码 RGB 上的白色混合，不能直接当作线性光偏移。导入迁移为：

```
exposure_ev = 0
offset = old.amount
offset_mode = "white-mix-srgb"
```

并删除 amount，其他字段保持不变。兼容模式偏移范围 0..1；先做线性曝光（如用户后来设置 EV），再按 `O=offset*gain` 执行 `RGB=(1−O)*RGB+O`，alpha 不变。界面偏移滑条的悬停提示注明旧白色混合模式；重新导出仍保留该模式。新添加的闪光使用 linear-add，不按效果名称猜测迁移未知配方。

这保证旧文件加载后视觉不变。不能忽略 offset_mode，否则同为 50% 的纯黑会分别得到约 188（线性偏移）和 128（旧白混合），产生明显差异。

## 单音预览的时钟边界

- 动效预览新增 BPM / 单音循环。BPM 仍使用原来的逐音索引、素材偏移与翻转选项；MIDI 对轨完全不变。
- 有动效时，D 是素材与生效框层最长 duration_frames。没有动效时改用变速后含两端的选段帧数 N，循环 0..N−1，滑条最大 N−1，同端点或静态图片停在 0；未知效果不能据名字推断持续时间。
- 有动效时帧号从 0 起，0 是起始状态，D 是结束状态；时长 D 表示 D 个项目帧间隔。滑条包含 0..D，便于检查精确终点。单音循环播放 0..D−1，周期为 D/fps 秒，随后重新从起始状态播放。
- 拖动或输入预览帧会暂停并显示第一个音（noteIndex=0），无素材时间偏移。两层共用同一 elapsed。视频按[播放方向和项目帧](material-playback.md)取帧，超过选段按原 freeze/hide 处理；不改变选段、不拉伸视频。
- 单音循环始终预览第一个音，不累计逐音翻转或往返源播放。测试连续演奏及方向交替仍用 BPM 或触发单音。
- 预览模式与滑条不写入制作参数；不能用预览总时长截断音乐，也不能由单音循环推断成片素材应循环播放。

## 验证范围

`verification/note-preview-exposure-browser.test.cjs` 验证合并时长、首末帧、循环与暂停、BPM 索引、真实视频源帧同步、SVG 图标居中、正方形菜单、GPU EV/偏移/alpha/旧白混合像素，以及 v24→v25 迁移和 v25 往返。不能仅凭网页通过宣称最终渲染已支持。
