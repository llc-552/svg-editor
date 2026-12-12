const assert = require("node:assert/strict");
const test = require("node:test");
const { SvgOutline } = require("../dist/outline");
const outline = new SvgOutline();

test("preserves nested groups, order and anonymous elements", () => {
  const [root] = outline.parse(require("node:fs").readFileSync("examples/example.svg", "utf8"));
  assert.equal(root.label, "svg");
  const [flow] = root.children;
  assert.equal(flow.label, "g#flow");
  assert.deepEqual(flow.children.map(n => n.label), ["rect#start", "g#caption"]);
  assert.deepEqual(flow.children[1].children.map(n => n.label), ["circle", "text"]);
});

test("uses exact UTF-16 offsets with CRLF, comments, CDATA and quoted delimiters", () => {
  const path = "<path\r\n id='a&amp;b' data-x='>'/>";
  const group = "<g>😀" + path + "</g>";
  const src = "<?xml version='1.0'?>\r\n<svg><!--<fake/>--><![CDATA[<fake/>]]>" + group + "</svg>\r\n";
  const [root] = outline.parse(src);
  const [g] = root.children;
  assert.equal(root.children.length, 1);
  assert.equal(src.slice(g.start, g.end), group);
  const [leaf] = g.children;
  assert.equal(leaf.label, "path#a&b");
  assert.equal(src.slice(leaf.start, leaf.end), path);
  assert.equal(src.slice(root.start, root.end), "<svg><!--<fake/>--><![CDATA[<fake/>]]>" + group + "</svg>");
});

test("reparses edits, clears incomplete input and recovers", () => {
  assert.equal(outline.parse("<svg><rect/></svg>")[0].children[0].label, "rect");
  for (const xml of ["", "<svg><g>", "<svg><g></svg>", "<svg id='", "<html/>"]) {
    assert.deepEqual(outline.parse(xml), []);
  }
  assert.equal(outline.parse("<svg><path id='new'/></svg>")[0].children[0].label, "path#new");
});
