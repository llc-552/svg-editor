# SVG 插件的设计模式与扩展方法

**Lab 1 · Phase 2 · VS Code 插件实践**　|　[运行与截图](README.md) · [入口与两个提供器](../vscode-svg/src/extension.ts) · [解析器](../vscode-svg/src/outline.ts) · [示例文件](../vscode-svg/examples/example.svg)

在资源管理器里，`example.svg` 右边多了一个 `[]`。在大纲里，点击 `rect#start` 会跳到第 3 行。两项功能共用同一种扩展机制。**VS Code 决定何时请求数据、如何呈现结果，插件通过提供器（Provider）回答请求。** 两项功能的差别在于，前者为已有文件追加显示信息，后者把 XML 结构转换为编辑器能使用的符号树。

| 要解释的问题 | 当前实现 | 设计判断 |
|---|---|---|
| 谁发起调用？ | `activate` 注册对象，VS Code 回调其方法 | 控制反转，宿主控制调用时机 |
| 为什么能显示标记而不改文件？ | `SvgDecorationProvider` 返回独立的 `FileDecoration` | 具有装饰意图，组合工作由宿主完成 |
| 为什么解析器无需依赖 VS Code？ | `SvgSymbolProvider` 持有 `SvgOutline`，负责输入和输出转换 | 对象适配器 |
| 为什么任意层级都能用同一段代码处理？ | `ElementNode.children` 递归包含同类节点 | 体现组合模式的统一处理思路 |

## 1. 从激活到回调

[package.json](../vscode-svg/package.json) 中的 `main` 指向编译产物 `dist/extension.js`。启动完成、激活 XML 或 SVG 语言中的任一事件都可以触发扩展加载。启动完成这一项使文件标记不必等到用户打开 SVG 才能工作。

```mermaid
sequenceDiagram
    participant V as VS Code
    participant A as activate
    participant F as SvgDecorationProvider
    participant S as SvgSymbolProvider
    participant P as SvgOutline
    V->>A: activate(context)
    A->>V: registerFileDecorationProvider(F)
    A->>V: registerDocumentSymbolProvider(selector, S)
    Note over A,V: 两个注册句柄加入 context.subscriptions
    V->>F: provideFileDecoration(uri, token)
    F-->>V: FileDecoration 或 undefined
    V->>S: provideDocumentSymbols(document, token)
    S->>P: parse(document.getText())
    P-->>S: ElementNode[]
    S-->>V: DocumentSymbol[]
```

图中两次请求相互独立，顺序由宿主决定。注册时创建对象，实际请求到来时才查询文件或解析文本。注册函数返回的 `Disposable` 表示一次注册，扩展停用时宿主通过 `context.subscriptions` 释放它们。

**激活条件和文件筛选各管一步。** 打开普通 XML 也可能激活扩展。大纲提供器仍受路径模式 `**/*.[sS][vV][gG]` 限制。文件装饰注册没有这个选择器，因此提供器自己检查 URI 后缀。两处都接受大小写混合的 SVG 扩展名。

## 2. 文件标记与装饰器模式（Decorator）

### 2.1 追踪一次文件请求

`SvgDecorationProvider.provideFileDecoration` 先检查取消令牌和后缀，再异步调用 `workspace.fs.stat(uri)`。查询返回后再次检查取消状态，并用位运算检查 `FileType.File`。只有符合条件的文件才返回 `new vscode.FileDecoration("[]", "SVG")`。

| Explorer 中的对象 | 执行路径 | 用户看到的结果 |
|---|---|---|
| `example.svg` | 后缀匹配，具有文件类型位 | 文件名旁显示 `[]`，提示为 SVG |
| `folder.svg` | 后缀匹配，类型为目录 | 无标记 |
| `notes.txt` | 后缀不匹配，跳过文件查询 | 无标记 |
| 列出后被移除的 SVG | 查询失败，返回 `undefined` | 本提供器不贡献标记 |

### 2.2 与经典装饰器逐项对照

经典装饰器的关键在于**包装对象和被包装对象实现相同接口**。例如，`TooltipDecorator` 可以持有另一个 `FileDecorationProvider`，转发请求并丰富返回值。这样调用者始终只依赖提供器接口。

| 对照维度 | 经典对象装饰器 | 当前插件 |
|---|---|---|
| 扩展目的 | 保留原行为并追加职责 | 保留原文件显示并追加标记 |
| 接口 | 外层和内层都实现 Component | 文件节点与 `FileDecorationProvider` 承担不同职责 |
| 对象关系 | 装饰器持有被包装组件 | 提供器只收到 URI，没有持有 Explorer 节点或下一个提供器 |
| 调用关系 | 客户端 → 外层 → 内层，再逐层返回 | 宿主 → 提供器 → 返回元数据，宿主完成显示 |
| 多项扩展 | 包装顺序决定处理次序 | 提供器独立注册，显示组合由宿主控制 |

因此，`FileDecoration` 是描述标记的数据对象。仅凭类名中的 Decoration 不能判定存在经典装饰器结构。当前实现也没有使用 TypeScript 的 `@decorator` 语法。

从适配器角度看，`SvgDecorationProvider` 把文件系统的类型信息转换为 Explorer 所需的结果，同时执行后缀筛选。文件系统查询通过 `vscode.workspace.fs` 直接完成，没有单独注入被适配对象。大纲提供器更完整地展示了对象适配器的各个角色。

## 3. 大纲与对象适配器（Adapter）

### 3.1 两个接口之间差了什么

| 模式角色 | 项目中的对象或接口 | 具体职责 |
|---|---|---|
| Client，客户 | VS Code 的文档符号服务 | 按选择器请求文档符号，供原生大纲使用 |
| Target，目标接口 | `vscode.DocumentSymbolProvider` | 接收文档和取消令牌，约定宿主能消费的符号结果 |
| Adapter，适配器 | `SvgSymbolProvider` | 读取缓冲区，调用解析器，转换层级、图标类型和位置 |
| Adaptee，被适配者 | `SvgOutline` | 通过 `parse(source)` 把字符串解析为 `ElementNode[]` |

`new SvgSymbolProvider(new SvgOutline())` 在入口处完成组合。构造函数接收解析器实例，提供器调用它的公开方法。解析器只依赖 saxes，可以在 Node.js 中直接测试。若以后更换解析库，只要保留节点结构与偏移约定，大纲转换逻辑就能继续使用。

### 3.2 为什么点击 rect#start 可以精确跳转

示例第 3 行的开头是四个空格，随后是 `<rect id="start" …/>`。解析器记录左尖括号的偏移 `start` 和元素结束后的偏移 `end`。适配器用 `document.positionAt` 把偏移转换成行列。

| 符号字段 | 产生方式 | 对应的界面行为 |
|---|---|---|
| `name` | 有 id 就取 `标签名#id`，否则取标签名 | 显示 `rect#start` 或 `text` |
| `range` | 从 `start` 到 `end`，左闭右开 | 表示完整元素范围，容器范围包括子树 |
| `selectionRange` | 从 `start + 1` 起取 `tag.length` 个 UTF-16 码元 | 定位到源码中的 `rect`，避开尖括号和属性 |
| `children` | 按源码顺序递归转换子节点 | 折叠和展开分组 |

第 3 行的 `r` 在第 6 列，API 的零基位置为 `(2, 5)`。若按显示名 `rect#start` 的长度计算选区，就会把源码中的空格和属性也选进去。测试因此同时检查行号与选区文本。

![实测点击 rect#start 后，面包屑显示层级，状态栏显示第 3 行第 6 列](images/vscode-svg-outline.jpg)

### 3.3 组合结构与事件回调

`SvgOutline.parse` 为每次请求新建解析器和栈。`opentagstart` 记录起点，`opentag` 将节点追加到父节点并压栈，`closetag` 出栈并补齐终点。自闭合标签也会触发关闭事件。解析失败就丢弃本次的局部树，下一次请求从当前缓冲区重新开始。

叶子和容器都使用 `ElementNode`。叶子的 `children` 为空数组，所以同一条 `node.children.map(convert)` 就能处理两者。这体现了组合模式（Composite）统一操作单个对象和对象集合的思路。代码用递归数据结构表达它，没有额外创建 Leaf 和 Composite 两个类。图标也直接按是否有子节点选择，因此空的 `<g/>` 使用叶子图标。

这里有两层回调。外层由 VS Code 请求符号，内层由 saxes 发出解析事件。编辑后大纲更新依靠宿主重新调用提供器，插件没有另行订阅文档变更，也不维护一份可能过期的符号缓存。

## 4. 如何扩展插件

下面两段是**可选改造示例**，用于说明扩展位置。当前发布的插件只包含文件标记和原生大纲。示例沿用 `src/extension.ts` 顶部已有的导入。

### 4.1 为已有标记增加文件名提示

如果只想改固定提示文字，直接修改 `FileDecoration` 的第二个参数就够了。如果提示规则需要独立开关、复用或叠加，可以引入真正的装饰器。将以下类放到 `activate` 之前。

```ts
class TooltipDecorator implements vscode.FileDecorationProvider {
  constructor(private readonly inner: vscode.FileDecorationProvider) {}

  get onDidChangeFileDecorations() {
    return this.inner.onDidChangeFileDecorations;
  }

  async provideFileDecoration(uri: vscode.Uri, token: vscode.CancellationToken) {
    if (token.isCancellationRequested) return;
    const base = await this.inner.provideFileDecoration(uri, token);
    if (!base || token.isCancellationRequested) return;

    const file = uri.path.split("/").pop();
    const result = new vscode.FileDecoration(
      base.badge, [base.tooltip, file].filter(Boolean).join(" · "), base.color
    );
    result.propagate = base.propagate;
    return result;
  }
}
```

在 `activate` 中将原来传给 `registerFileDecorationProvider` 的参数换成 `new TooltipDecorator(new SvgDecorationProvider())`。只注册最外层对象。替换后，调用链为 **VS Code → TooltipDecorator → SvgDecorationProvider**。内层负责判断文件资格，外层保留标记、颜色和传播设置，追加文件名，并转发内层可能提供的变化事件。

**验证方法**　悬停在 `example.svg` 上应看到 `SVG · example.svg`，标记仍为 `[]`。目录和文本文件仍无标记。移除外层包装即可恢复原行为，无需改动文件筛选逻辑。

### 4.2 新增标签悬停提示

要让光标悬停在标签名上时显示元素名称与直接子元素数量，可以让另一个提供器复用 `SvgOutline`。大纲提供器和悬停提供器各自适配一种 VS Code 接口，彼此无需调用。

```ts
class SvgHoverProvider implements vscode.HoverProvider {
  constructor(private readonly outline: SvgOutline) {}

  provideHover(doc: vscode.TextDocument, pos: vscode.Position,
               token: vscode.CancellationToken) {
    if (token.isCancellationRequested) return;
    const offset = doc.offsetAt(pos);
    let nodes = this.outline.parse(doc.getText());
    while (nodes.length) {
      const node = nodes.find(n => n.start <= offset && offset < n.end);
      if (!node) return;
      const from = node.start + 1;
      const to = from + node.tag.length;
      if (from <= offset && offset < to) {
        const text = new vscode.MarkdownString().appendText(
          node.label + " · 直接子元素 " + node.children.length
        );
        return new vscode.Hover(text, new vscode.Range(
          doc.positionAt(from), doc.positionAt(to)
        ));
      }
      nodes = node.children;
    }
  }
}
```

将原 `activate` 替换为下列版本。这里保留原有文件标记，若同时采用上一节的装饰器，只需换掉第一个注册参数。

```ts
export function activate(context: vscode.ExtensionContext) {
  const selector = { pattern: "**/*.[sS][vV][gG]" };
  const outline = new SvgOutline();
  context.subscriptions.push(
    vscode.window.registerFileDecorationProvider(new SvgDecorationProvider()),
    vscode.languages.registerDocumentSymbolProvider(selector, new SvgSymbolProvider(outline)),
    vscode.languages.registerHoverProvider(selector, new SvgHoverProvider(outline))
  );
}
```

**验证方法**　按 F5 打开示例。悬停在第 2 行的 `g` 上应显示 `g#flow · 直接子元素 2`，第 3 行的 `rect` 应显示 `rect#start · 直接子元素 0`。悬停在属性值上或 XML 尚未闭合时，本提供器不返回提示。使用 `appendText` 可以让 id 里的 Markdown 特殊字符按普通文本显示。

两个提供器共享的是无状态解析器实例，每次请求仍会各自解析。对大型文件可以先测量耗时，再考虑按文档对象和版本缓存结果。缓存必须在编辑后失效，否则新增换行会使定位偏移过期。

## 5. 修改位置与回归验证

| 需求 | 首选修改位置 | 建议验证 |
|---|---|---|
| 支持 `path`、`defs` 等新标签 | 当前通用解析已能保留它们，只需增加样例 | 核对层级与标签名，避免自动补 id |
| 给空分组使用容器图标 | `SvgSymbolProvider` 中的 `SymbolKind` 选择逻辑 | 对比 `<g/>`、普通叶子和非空组 |
| 外部状态改变时刷新标记 | 提供器实现 `onDidChangeFileDecorations`，变化时发出受影响的 URI | 检查状态恢复后旧标记消失，并释放事件资源 |
| 新增编辑器能力 | 实现对应 Provider，在 `activate` 注册并托管返回值 | 确认作用范围、取消行为及原有大纲 |

**与 Phase 1 的复用边界**　[XmlSvgCodec](../src/infrastructure/svg/XmlSvgCodec.ts) 为编辑命令构造领域模型，会检查画布、补齐缺失 id。大纲必须忠实反映源码，且要保留偏移。[ShapeVisitor](../src/domain/traversal/ShapeVisitor.ts) 固定列出六种类型，不能直接覆盖任意 XML 标签。这里保留了有序树与深度优先遍历的思路，后续编辑器功能可直接复用 `SvgOutline`。

在 `vscode-svg` 目录运行 `npm test` 可执行[解析单元测试](../vscode-svg/tests/unit.test.cjs)。文件标记、真实文档符号查询和未保存编辑恢复由[宿主测试](../vscode-svg/tests/host.cjs)覆盖，需按[启动说明](../vscode-svg/README.md)单独运行。最后手动点击大纲节点，确认编辑器仍以文本方式打开并跳转到正确行列。第 4 节新增行为需另行验证。
