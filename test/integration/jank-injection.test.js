const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { Point } = require("lumine");

describe("Jank C++ literal injection", () => {
  let editor;
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-c");
    await lumine.packages.activatePackage("language-javascript");
    await lumine.packages.activatePackage(path.resolve(__dirname, "../.."));
    editor = await lumine.workspace.open("injection.jank");
  });
  afterEach(() => editor.destroy());

  const scopesAt = (editor, row, column) =>
    editor.scopeDescriptorForBufferPosition([row, column]).getScopesArray();
  const cppLayers = (editor) =>
    editor.languageMode
      .getAllLanguageLayers()
      .filter((layer) => layer.grammar.scopeName === "source.cpp");

  it("parses the actual cpp/raw string content at its buffer offset and updates it after an edit", async () => {
    editor.setText('(cpp/raw "int answer = 42;")');
    assert.equal(await editor.whenGrammarSettled(), true);
    assert.equal(editor.getGrammar().scopeName, "source.clojure");
    assert.equal(editor.languageMode.tree.rootNode.hasError, false);
    const content = editor.languageMode.tree.rootNode.descendantsOfType("str_content")[0];
    assert.equal(content.text, "int answer = 42;");
    assert.ok(scopesAt(editor, 0, 10).includes("source.cpp"));
    assert.ok(!scopesAt(editor, 0, 9).includes("source.cpp"));
    assert.ok(!scopesAt(editor, 0, 26).includes("source.cpp"));
    const layers = cppLayers(editor);
    assert.equal(layers.length, 1);
    if (layers.length === 1) {
      assert.equal(layers[0].tree.rootNode.hasError, false);
      assert.equal(layers[0].tree.rootNode.startIndex, content.startIndex);
      assert.equal(layers[0].tree.rootNode.endIndex, content.endIndex);
    }
    editor.getBuffer().insert([0, 0], "; lead\n");
    assert.equal(await editor.whenGrammarSettled(), true);
    assert.ok(scopesAt(editor, 1, 10).includes("source.cpp"));
    assert.equal(cppLayers(editor).length, 1);
  });

  it("preserves js* while excluding unrelated heads and nonleading cpp/raw symbols", async () => {
    editor.setText(
      '(js* "const answer = 42;")\n(other/raw "int ignored = 1;")\n(identity cpp/raw "int ignored = 2;")',
    );
    assert.equal(await editor.whenGrammarSettled(), true);
    assert.ok(scopesAt(editor, 0, 6).includes("source.js"));
    assert.ok(!scopesAt(editor, 1, 12).includes("source.cpp"));
    assert.ok(!scopesAt(editor, 2, 20).includes("source.cpp"));
    assert.equal(cppLayers(editor).length, 0);
  });

  it("keeps injection content local inside a 6000-row Clojure parent", async () => {
    const lines = ["(do"];
    for (let index = 0; index < 6000; index++)
      lines.push(index === 3000 ? '  (cpp/raw "int local = 1;")' : `  value-${index}`);
    lines.push(")");
    editor.setText(lines.join("\n"));
    assert.equal(await editor.whenGrammarSettled(), true);
    assert.equal(editor.languageMode.tree.rootNode.hasError, false);
    const query = await editor.getGrammar().getQuery("injectionsQuery");
    const matches = query.matches(editor.languageMode.tree.rootNode, {
      startPosition: new Point(2998, 0),
      endPosition: new Point(3004, 0),
    });
    const captures = matches.flatMap((match) => match.captures);
    assert.equal(matches.length, 1);
    assert.ok(captures.length <= 3);
    assert.equal(
      captures.every(
        ({ node }) => node.startPosition.row === 3001 && node.endPosition.row === 3001,
      ),
      true,
    );
    assert.equal(
      captures.find((capture) => capture.name === "injection.content")?.node.text,
      "int local = 1;",
    );
    assert.ok(scopesAt(editor, 3001, 12).includes("source.cpp"));
    assert.ok(!scopesAt(editor, 3000, 2).includes("source.cpp"));
    assert.equal(cppLayers(editor).length, 1);
  });
});
