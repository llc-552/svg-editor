# SVG Explorer & Outline

在资源管理器中为 SVG 文件显示 `[]`，在原生大纲中按层级显示元素。点击节点可定位到起始标签。编辑时若 XML 暂不完整，大纲会清空，补全后自动恢复。

## 安装与演示

使用 VS Code 1.85 或更高版本。打开扩展视图，选择「… → 从 VSIX 安装」，选取 svg-explorer-outline-1.0.0.vsix。安装后打开源码仓库中的 examples 文件夹，点击 example.svg 并展开资源管理器下方的「大纲」。

如果在其他工作区中点击大纲跳到了图片预览，选择「重新打开编辑器的方式 → 配置 *.svg 的默认编辑器 → 文本编辑器」。也可在该工作区的 .vscode/settings.json 中合并以下配置。示例文件夹已包含它。

```json
{
  "workbench.editorAssociations": { "*.svg": "default" }
}
```

若看不到标记，请检查 explorer.decorations.badges 是否启用。

## 从源码运行

安装 Node.js 22.14+ 和 npm，在 VS Code 中单独打开 vscode-svg 文件夹。在终端运行下列命令，再按 F5 选择 SVG demo。新窗口会打开 examples 文件夹。

```sh
npm ci --ignore-scripts
npm test
npm run package
```

最后一条命令仅在需要重新生成 VSIX 时执行。扩展运行时无需额外安装 Node.js。

## 宿主测试

在 vscode-svg 目录用 PowerShell 运行，需有 code 命令。测试在独立窗口临时编辑示例并还原，窗口在测试结束后退出。可在临时目录下的 profile/logs 中检索 SVG TEST。

```powershell
npm run build
$run = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
code --new-window --user-data-dir="$run/profile" --extensions-dir="$run/extensions" --extensionDevelopmentPath="$PWD" --extensionTestsPath="$PWD/tests/host.cjs" "$PWD/examples" --skip-welcome --skip-release-notes
```
