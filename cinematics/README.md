# SPICE 幕间过场

三段动画各有一首原创纯器乐配乐，共 51.5 秒。解压后用浏览器打开 [index.html](index.html)，点画面中央的播放键可以依次观看。也可以点缩略图直接播放其中一段。点扬声器或按 `M` 切换静音，宽屏界面可以用滑杆调音量。切换短片时保留音量与静音状态。预览器使用本地文件，不需联网。

视频均为 1920 × 1080、16∶9、24 fps、H.264、YUV 4∶2∶0。成片自带 48 kHz AAC 立体声配乐，台词和时间提示保存在同名的简体中文 WebVTT 文件里。原始无声画面保存在 [silent/](silent/)。

| 幕间 | 视频 | 时长 | 中文字幕 | 剧情位置 |
| --- | --- | ---: | --- | --- |
| I → II | [第二只钟](01-second-clock.mp4) | 16 秒 | [VTT](01-second-clock.zh-CN.vtt) | 第 4 层结束，进入 `seq.intro` 前 |
| II → III | [第四盘磁带](02-tape-04.mp4) | 18 秒 | [VTT](02-tape-04.zh-CN.vtt) | `spi.outro` 后，`cpu.intro` 前 |
| III → IV | [一台大机器](03-one-machine.mp4) | 17.5 秒 | [VTT](03-one-machine.zh-CN.vtt) | `fpga.outro` 后，`mc.intro` 前 |

## 配乐

三段音乐使用 Sound 分别创作，按分镜调整重音和响度，保留乐器自然收尾。第二段收窄了钢琴和大提琴的声像，方便用单声道扬声器听。以下 WAV 均为 48 kHz、16 位立体声，从对应成片的第 0 帧开始对齐。MP3 可供单独试听。

| 曲名 | 镜头与音乐 | 文件 |
| --- | --- | --- |
| 第二只钟 | 高低两组拨奏交错报时。图纸上的反馈线闭合后，只留下明亮的尾音。 | [WAV](score/01-second-clock.wav) · [MP3](score/01-second-clock.mp3) |
| 第四盘磁带 | 空凳出现时大提琴接过钢琴的旋律。翻页后，开头的短句随磁带特写再现。 | [WAV](score/02-tape-04.wav) · [MP3](score/02-tape-04.mp3) |
| 一台大机器 | 雷击引出低音重拍，电池亮起时琶音加快。镜头切到小伏，弦乐展开，地图连线时两者汇合。 | [WAV](score/03-one-machine.wav) · [MP3](score/03-one-machine.mp3) |

## 剧情衔接

以下内容涉及第七层的关键情节。

- **第二只钟**　收音机报时，Δ 和小伏在图纸上找到交叉反馈的办法。镜头里的 S 脉冲消失后，Q 继续亮着。短片取用了 `alu-7` 后原试玩版 `epilogue` 的广播与批注。正式接入时可从滴答声切入，省去重复对白和临时的「未完待续」。
- **第四盘磁带**　雨滴、空凳和翻页把时间从黎明前带到同步日后第一周。Δ 的外壳保持断电，所有灯都是环境光源。录音机的卷轴刚开始转动便淡出。下一幕从 Latot 的录音接下去。磁带标签的文字在字幕里，画面用三角形和凳子表现。
- **一台大机器**　先回看雷暴蓄电，再接到小伏的布线草图。六节旧电池与那节「设计费」分别点亮。地图标出修理铺、LEG 仓库、急诊备份间、电池铺、追电俱乐部五处据点。最后的红蓝线是接线计划，集群上线留在 `mc-4`。

## 游戏内播放

第 4、7、10 层的收尾对白后各有一段动画。第一次进入下一幕前播放，跳过或播完就写入存档。中途关掉页面，再点「继续游戏」可以从该片开头重看。已进入后续章节的旧存档可从「剧情回顾」直接播放，不会被送回前一幕。第一段在收音机响起时接替广播，对话回顾里保留了完整的文字稿。

点画面或按空格暂停和继续，按 M 切换静音，按 C 切换字幕，按 Esc 跳过或返回回顾。启用「减少动态效果」时，动画等你点播放。浏览器不支持影片格式时，玩家仍可从回顾里读到字幕。

游戏内使用 [ingame/](ingame/) 下的 1280 × 720 成片，沿用 24 fps 和原 AAC 声轨。前两段采用新版悬空轨道城市，根目录的 1080p 文件保留了早期构图。场次表 [cuts.js](cuts.js) 同时提供进出剧情的位置、时长、片名与字幕时间。游戏字幕以影片自身进度为准。播放期间曲库暂停，结束后再进入下一段音乐。

[原画与生成提示](source/ART.md) 给出八个场景的参考图和完整提示。动画源文件在 `source/`，其中 [clock.cjs](source/clock.cjs)、[tape.cjs](source/tape.cjs)、[network.cjs](source/network.cjs) 分别控制三段动画。

## 维护

只改字幕时，编辑 `cuts.js` 的 `cues`，在仓库根目录运行下列命令即可同步 VTT。无需重新编码视频。

```sh
node cinematics/source/captions.cjs
```

只改音乐时，替换 `score/` 中的 WAV，再运行 `node cinematics/source/score.cjs`。可在命令后附加编号 1、2 或 3。脚本检查配乐采样数，生成 MP3 并将音轨封装到成片，保留原画面码流。

重新渲染会依次生成无声原片、配乐版、MP3 和字幕。需要 Node.js 18 以上、`@napi-rs/canvas`（制作时使用 0.1.100）和支持 libx264、AAC、libmp3lame 的 FFmpeg。渲染器从环境变量 `FFMPEG` 或 PATH 查找编码器。字盘和标签使用 Georgia、Consolas，替代字体的字距可能略有不同。第一段与第二段还使用项目的 [城市全景](../art/scenes/skyline.webp)。

```sh
node cinematics/source/render.cjs 1    # 单独重绘第一段
node cinematics/source/render.cjs      # 重绘全部三段
node cinematics/source/ingame.cjs    # 更新游戏内的 720p 版，使用当前画稿与原声轨
node build.js
node tests/e2e-score.js --full       # 游戏内的六首曲目和三段动画
node tests/e2e-cinematics.js --full    # 在离线浏览器完整连播，需 Playwright 和支持 H.264、AAC 的 Chromium
```
