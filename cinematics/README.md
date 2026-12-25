# SPICE 幕间过场

三段独立的无声动画。解压后用浏览器打开 [index.html](index.html)，点画面中央的播放键可以依次观看。也可以点下方或右侧的缩略图，直接播放其中一段。预览器使用本地文件，不需联网。

视频均为 1920 × 1080、16∶9、24 fps、H.264、YUV 4∶2∶0。MP4 只含画面，台词和时间提示保存在同名的简体中文 WebVTT 文件里。配乐母带、游戏主程序和存档与这些短片彼此独立。

| 幕间 | 视频 | 时长 | 中文字幕 | 剧情位置 |
| --- | --- | ---: | --- | --- |
| I → II | [第二只钟](01-second-clock.mp4) | 16 秒 | [VTT](01-second-clock.zh-CN.vtt) | 第 4 层结束，进入 `seq.intro` 前 |
| II → III | [第四盘磁带](02-tape-04.mp4) | 18 秒 | [VTT](02-tape-04.zh-CN.vtt) | `spi.outro` 后，`cpu.intro` 前 |
| III → IV | [一台大机器](03-one-machine.mp4) | 17.5 秒 | [VTT](03-one-machine.zh-CN.vtt) | `fpga.outro` 后，`mc.intro` 前 |

## 剧情衔接

以下内容涉及第七层的关键情节。

- **第二只钟**　收音机报时，Δ 和小伏在图纸上找到交叉反馈的办法。镜头里的 S 脉冲消失后，Q 继续亮着。短片取用了 `alu-7` 后原试玩版 `epilogue` 的广播与批注。正式接入时可从滴答声切入，省去重复对白和临时的「未完待续」。
- **第四盘磁带**　雨滴、空凳和翻页把时间从黎明前带到同步日后第一周。Δ 的外壳保持断电，所有灯都是环境光源。录音机的卷轴刚开始转动便淡出。下一幕从 Latot 的录音接下去。磁带标签的文字在字幕里，画面用三角形和凳子表现。
- **一台大机器**　先回看雷暴蓄电，再接到小伏的布线草图。六节旧电池与那节「设计费」分别点亮。地图标出修理铺、LEG 仓库、急诊备份间、电池铺、追电俱乐部五处据点。最后的红蓝线是接线计划，集群上线留在 `mc-4`。

## 以后接入时

[场次表](cuts.js) 提供 `id`、前后剧情锚点、时长、预览图和字幕时间码。时间单位是秒。视频用 `<id>.mp4`，字幕用 `<id>.zh-CN.vtt`。关卡名来自当前剧情规划，后续如有改名请同步调整锚点。

过场可以在主线幕间播放一次，允许跳过或在剧情回顾中重看。播完、跳过或加载失败都应能继续下一场。正式接入前，游戏的 `build.js` 不读取这个文件夹。

[原画与生成提示](source/ART.md) 给出八个场景的参考图和完整提示。动画源文件在 `source/`，其中 [clock.cjs](source/clock.cjs)、[tape.cjs](source/tape.cjs)、[network.cjs](source/network.cjs) 分别控制三段动画。

## 维护

只改字幕时，编辑 `cuts.js` 的 `cues`，在仓库根目录运行下列命令即可同步 VTT。无需重新编码视频。

```sh
node cinematics/source/captions.cjs
```

重新渲染用 Node.js 18 以上、`@napi-rs/canvas`（制作时使用 0.1.100）和支持 libx264 的 FFmpeg。渲染器从环境变量 `FFMPEG` 或 PATH 查找编码器。字盘和标签使用 Georgia、Consolas，替代字体的字距可能略有不同。第一段与第二段还使用项目的 [城市全景](../art/scenes/skyline.webp)。

```sh
node cinematics/source/render.cjs 1    # 单独重绘第一段
node cinematics/source/render.cjs      # 重绘全部三段
node tests/e2e-cinematics.js --full    # 在离线浏览器完整连播，需安装 Playwright 与 Chromium
```
