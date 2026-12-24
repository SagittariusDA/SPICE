# SPICE：静电纪元

一款电路解谜游戏。从一个晶体管开始，一步步搭出门电路、半加器，沿着真实的计算机发展史往上走。
全程用鼠标或手指拖零件、连导线就能玩；右侧实时显示 SPICE 网表，熟手也可以直接改网表来搭电路。

## 直接玩

下载 [`SPICE-MVP.html`](SPICE-MVP.html)，用浏览器打开即可，不用联网、不用安装。
（这是 `node build.js` 生成的单文件版本，每次发版时更新。）

当前版本 v1.3：

- 三个层级：晶体管、门电路、半加器，共 16 关主线、30 关支线练习；
- 每拿到一个新零件，都有几关可选的支线，专门练这个零件；
- 剧情对话、提示、历史档案，以及可回顾的剧情记录；
- 「设置」→「语言」可切换界面语言（翻译文件放进 `text/i18n/` 后重新构建即可出现）。

## 从源码构建

需要 Node.js 18 以上。

```
node build.js          # 生成 dist/SPICE-MVP.html
node --test tests/     # 单元测试
node tests/e2e.js      # 浏览器测试（需要 Playwright 和 Chromium），其余见 tests/e2e-*.js
```

## 目录

| 目录 | 内容 |
|---|---|
| `src/` | 游戏代码；每关一个文件在 `src/levels/` |
| `text/` | 全部剧情文本（`story.zh-CN.json`、`side-*.json`），以及请其他 AI 改写文本的提示词 |
| `text/i18n/` | 多语言：中文原文导出、翻译提示词、操作说明（见 `text/i18n/README.md`） |
| `art/` | 立绘（WebP）、立绘提示词和说明 |
| `tools/` | 文本检查、多语言导出 / 检查 / 合并等工具 |
| `tests/` | 单元测试和浏览器测试 |
| `docs/` | 设计约定（`CONTRACT.md`）、关卡说明和每一轮开发记录 |

## 换文本、换立绘、加语言

游戏里不能改文本和立绘，都通过文件来换，然后重新运行 `node build.js`：

- 剧情文本：见 `text/README.md`；
- 立绘：见 `art/README.md`；
- 翻译：见 `text/i18n/README.md`。
