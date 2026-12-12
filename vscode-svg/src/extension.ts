import * as vscode from "vscode";
import { SvgOutline, type ElementNode } from "./outline";

const svgPath = /\.svg$/i;

export class SvgDecorationProvider implements vscode.FileDecorationProvider {
  async provideFileDecoration(uri: vscode.Uri, token: vscode.CancellationToken) {
    if (token.isCancellationRequested || !svgPath.test(uri.path)) return;
    try {
      const { type } = await vscode.workspace.fs.stat(uri);
      if (!token.isCancellationRequested && (type & vscode.FileType.File)) {
        return new vscode.FileDecoration("[]", "SVG");
      }
    } catch {
      // Files may disappear between Explorer listing and stat.
      return;
    }
  }
}

export class SvgSymbolProvider implements vscode.DocumentSymbolProvider {
  constructor(private readonly outline: SvgOutline) {}

  provideDocumentSymbols(document: vscode.TextDocument, token: vscode.CancellationToken) {
    if (token.isCancellationRequested || !svgPath.test(document.uri.path)) return [];
    const convert = (node: ElementNode): vscode.DocumentSymbol => {
      const name = node.start + 1;
      const symbol = new vscode.DocumentSymbol(
        node.label, "",
        node.children.length ? vscode.SymbolKind.Namespace : vscode.SymbolKind.Object,
        new vscode.Range(document.positionAt(node.start), document.positionAt(node.end)),
        new vscode.Range(document.positionAt(name), document.positionAt(name + node.tag.length))
      );
      symbol.children = node.children.map(convert);
      return symbol;
    };
    return this.outline.parse(document.getText()).map(convert);
  }
}

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.window.registerFileDecorationProvider(new SvgDecorationProvider()),
    vscode.languages.registerDocumentSymbolProvider(
      { pattern: "**/*.[sS][vV][gG]" }, new SvgSymbolProvider(new SvgOutline())
    )
  );
}
