import { SaxesParser } from "saxes";

export interface ElementNode {
  tag: string;
  label: string;
  start: number;
  end: number;
  children: ElementNode[];
}

export class SvgOutline {
  parse(source: string): ElementNode[] {
    const roots: ElementNode[] = [];
    const stack: ElementNode[] = [];
    const parser = new SaxesParser();
    // At opentagstart only the tag name and its delimiter have been consumed.
    // Saxes positions and VS Code offsets both count UTF-16 code units.
    let start = 0;
    parser.on("opentagstart", () => {
      start = source.lastIndexOf("<", parser.position - 1);
    });
    parser.on("opentag", ({ name, attributes }) => {
      const id = attributes.id;
      const node: ElementNode = {
        tag: name, label: id ? name + "#" + id : name,
        start, end: parser.position, children: []
      };
      const siblings = stack.at(-1)?.children ?? roots;
      siblings.push(node);
      stack.push(node);
    });
    // Saxes also emits closetag for self-closing elements.
    parser.on("closetag", () => {
      stack.pop()!.end = parser.position;
    });
    try {
      parser.write(source).close();
    } catch {
      // Never return a partial tree with stale or unfinished ranges.
      return [];
    }
    return roots[0]?.tag.split(":").at(-1) === "svg" ? roots : [];
  }
}
