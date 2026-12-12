const vscode = require("vscode");
const assert = require("node:assert/strict");
const { SvgDecorationProvider } = require("../dist/extension");

exports.run = async () => {
  const extension = vscode.extensions.getExtension("svg-lab.svg-explorer-outline");
  await extension.activate();
  const file = name => vscode.Uri.joinPath(vscode.workspace.workspaceFolders[0].uri, name);
  const provider = new SvgDecorationProvider();
  const token = new vscode.CancellationTokenSource();
  const badge = async name => (await provider.provideFileDecoration(file(name), token.token))?.badge;
  assert.equal(await badge("example.svg"), "[]");
  for (const name of ["folder.svg", "notes.txt", "missing.svg"]) assert.equal(await badge(name), undefined);
  token.dispose();
  console.log("SVG TEST badges passed");

  const doc = await vscode.workspace.openTextDocument(file("example.svg"));
  assert.equal(doc.isDirty, false);
  const editor = await vscode.window.showTextDocument(doc);
  const symbols = () => vscode.commands.executeCommand("vscode.executeDocumentSymbolProvider", doc.uri);
  const [root] = await symbols();
  assert.equal(root.name, "svg");
  const [rect, caption] = root.children[0].children;
  assert.equal(rect.name, "rect#start");
  assert.equal(rect.selectionRange.start.line, 2);
  assert.equal(doc.getText(rect.selectionRange), "rect");
  assert.equal(caption.children[1].name, "text");
  console.log("SVG TEST hierarchy and selection passed");

  const replace = text => editor.edit(b => b.replace(new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)), text));
  const original = doc.getText();
  try {
    await replace("<svg><g>");
    assert.deepEqual((await symbols()) ?? [], []);
    await replace("<svg>\n<path id='after'/>\n</svg>");
    assert.equal((await symbols())[0].children[0].name, "path#after");
    console.log("SVG TEST incomplete XML and unsaved edits passed");
  } finally {
    await replace(original);
    await vscode.commands.executeCommand("workbench.action.files.revert");
  }
};
