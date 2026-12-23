# One Dark Pro Night Flat for Orca

基于 VS Code 的 One Dark Pro 扩展（`zhuangtongfa.material-theme`）中的 **One Dark Pro Night Flat** 主题转换而成的 Orca 外观主题插件，包含配套的编辑器配色、语法高亮与终端配色。

- 编辑器主题：One Dark Pro Night Flat（dark）
- 终端主题：One Dark Pro Night Flat

## 安装

在 Orca 中打开 **Settings → Appearance**，选择 **One Dark Pro Night Flat**，终端配色同时可选。

也可以通过 Orca CLI 安装：

```sh
orca plugin install cherry-game/one-dark-pro-night-flat-for-orca
```

或从插件目录页查看安装状态：

<https://www.onorca.dev/plugins/cherry-game/one-dark-pro-night-flat-for-orca>

## 来源与致谢

主题数据来自 VS Code 扩展 One Dark Pro（`zhuangtongfa.material-theme`）中的 **One Dark Pro Night Flat** 主题（`themes/OneDark-Pro-night-flat.json`）。

- One Dark Pro：<https://github.com/Binaryify/OneDark-Pro>
- 颜色映射与对比度修复规则参考 [stablyai/orca-plugins](https://github.com/stablyai/orca-plugins) 的 `tools/import-vscode-theme`

## 目录结构

```text
.
├── orca-plugin.json                      # Orca 插件清单
├── themes/
│   └── one-dark-pro-night-flat.json      # 编辑器主题 + tokenColors
├── terminal/
│   └── one-dark-pro-night-flat.json      # 终端 ANSI 16 色与光标/选区配色
├── scripts/
│   └── build.mjs                         # 从 VS Code One Dark Pro 主题重新生成主题文件
├── LICENSE                               # MIT 许可证
└── README.md
```

## 重新生成

修改或更新 VS Code 的 One Dark Pro 扩展后，可重新生成主题文件：

```sh
node scripts/build.mjs
```

脚本会自动查找已安装的 One Dark Pro 扩展目录，也可通过环境变量 `VSCODE_EXTENSIONS_DIR` 指定扩展所在目录。

## 许可

本项目采用 MIT 许可证，详见 [LICENSE](LICENSE)。
