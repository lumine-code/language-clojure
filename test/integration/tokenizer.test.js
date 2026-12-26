const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { Point } = require("lumine");

const queryDir = path.join(__dirname, "../..", "grammars");

describe("Clojure grammars", () => {
  let editor;
  let languageMode;

  beforeEach(async () => {
    await lumine.packages.activatePackage("language-c");
    await lumine.packages.activatePackage("language-javascript");
    await lumine.packages.activatePackage("language-clojure");
  });

  afterEach(() => editor?.destroy());

  async function setUp(text, scopeName = "source.clojure") {
    editor = await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName(scopeName));
    editor.setText(text);
    languageMode = editor.getBuffer().languageMode;
    await languageMode.ready;
  }

  function scopesAt(row, text, occurrence = 0) {
    const line = editor.lineTextForBufferRow(row);
    let column = -1;
    for (let i = 0; i <= occurrence; i++) column = line.indexOf(text, column + 1);
    assert.notEqual(column, -1);
    return editor.scopeDescriptorForBufferPosition([row, column]).getScopesArray();
  }

  async function rawCaptures(startRow, endRow) {
    const options =
      startRow == null
        ? undefined
        : {
            startPosition: new Point(startRow, 0),
            endPosition: new Point(endRow, 0),
          };
    const capturesQuery = await editor.getGrammar().getQuery("highlightsQuery");
    const queryRoot = editor.getSyntaxNodeAtBufferPosition([0, 0], (node) => !node.parent);
    return capturesQuery.captures(queryRoot, options);
  }

  it("tokenizes the editor using tree-sitter parser", async () => {
    lumine.config.set("language-clojure.dismissTag", true);
    lumine.config.set("language-clojure.commentTag", false);
    await runGrammarTests(path.join(__dirname, "../../spec/fixtures", "tokens.clj"), /;/);
  });

  it("tokenizes EDN using tree-sitter parser", async () => {
    lumine.config.set("language-clojure.dismissTag", true);
    await runGrammarTests(path.join(__dirname, "../../spec/fixtures", "tokens.edn"), /;/);
  });

  it("tokenizes the editor using tree-sitter, but with all default configs toggled", async () => {
    lumine.config.set("language-clojure.dismissTag", false);
    lumine.config.set("language-clojure.commentTag", true);
    await runGrammarTests(path.join(__dirname, "../../spec/fixtures", "config-toggle.clj"), /;/);
  });

  it("folds Clojure code", async () => {
    await runFoldsTests(path.join(__dirname, "../../spec/fixtures", "tree-sitter-folds.clj"), /;/);
  });

  it("keeps use calls, namespace clauses, and identifiers valid", async () => {
    await setUp(`(use 'foo.bar)
(clojure.core/use 'foo.bar)
(ns example (:use [foo.bar]))
(let [use identity] use)
foo/use
:use`);

    assert.ok(scopesAt(0, "use").includes("entity.name.function.clojure"));
    assert.ok(scopesAt(1, "use").includes("entity.name.function.clojure"));
    assert.ok(scopesAt(2, ":use").includes("constant.keyword.clojure"));
    assert.ok(scopesAt(3, "use", 0).includes("meta.symbol.clojure"));
    assert.ok(scopesAt(3, "use", 1).includes("meta.symbol.clojure"));
    assert.ok(scopesAt(4, "use").includes("meta.symbol.clojure"));
    assert.ok(scopesAt(5, ":use").includes("constant.keyword.clojure"));

    for (const [row, token, occurrence] of [
      [0, "use"],
      [1, "use"],
      [2, ":use"],
      [3, "use", 0],
      [3, "use", 1],
      [4, "use"],
      [5, ":use"],
    ]) {
      const scopes = scopesAt(row, token, occurrence);
      assert.ok(!scopes.includes("invalid.deprecated.clojure"));
      assert.ok(!scopes.includes("keyword.control.clojure"));
    }
  });

  it("keeps unbounded EDN collections and string delimiters leaf-rooted", () => {
    const queries = ["edn-only-highlights.scm", "clojure-edn-highlights.scm"]
      .map((name) => fs.readFileSync(path.join(queryDir, name), "utf8"))
      .join("\n");

    assert.doesNotMatch(queries, /\((?:list_lit|vec_lit|map_lit|set_lit)\s*\n\s*["[]/);
    for (const type of ["list_lit", "vec_lit", "map_lit", "set_lit", "str_lit"]) {
      assert.ok(queries.includes(`(#is? test.childOfType ${type})`));
    }
    assert.ok(queries.includes(String.raw`(("\"" @punctuation.definition.string.begin.clojure)`));
    assert.ok(queries.includes('adjust.endBeforeFirstMatchOf "\\\\r?\\\\n?$"'));
  });

  it("keeps Clojure call-list captures leaf-rooted", () => {
    const query = fs.readFileSync(path.join(queryDir, "clojure-highlights.scm"), "utf8");

    assert.doesNotMatch(query, /\(list_lit\s*\n\s*["(]/);
    assert.ok(query.includes('(#is? test.matchAt "firstNamedChild ^ns$")'));
    assert.ok(query.includes('(#is? test.matchAt "previousNamedSibling /def")'));
    assert.ok(query.includes('(#is? test.childOfType "list_lit anon_fn_lit")'));
  });

  it("preserves collection, string, and CRLF comment scopes", async () => {
    await setUp(`; generated\r
(foo ["value"] {:key "value"} #{:value})
""`);

    assert.ok(scopesAt(0, ";").includes("comment.line.semicolon.clojure"));
    assert.ok(scopesAt(1, "(").includes("punctuation.section.expression.begin.clojure"));
    assert.ok(scopesAt(1, "[").includes("punctuation.section.vector.begin.clojure"));
    assert.ok(scopesAt(1, "]").includes("punctuation.section.vector.end.clojure"));
    assert.ok(scopesAt(1, "{", 0).includes("punctuation.section.map.begin.clojure"));
    assert.ok(scopesAt(1, "}", 0).includes("punctuation.section.map.end.clojure"));
    assert.ok(scopesAt(1, "#{").includes("punctuation.section.set.begin.clojure"));
    assert.ok(scopesAt(1, "}", 1).includes("punctuation.section.set.end.clojure"));
    assert.ok(scopesAt(1, '"', 0).includes("punctuation.definition.string.begin.clojure"));
    assert.ok(scopesAt(1, '"', 1).includes("punctuation.definition.string.end.clojure"));
    assert.ok(!scopesAt(1, "(").includes("comment.line.semicolon.clojure"));
    assert.ok(scopesAt(2, '"', 0).includes("punctuation.definition.string.begin.clojure"));
    assert.ok(scopesAt(2, '"', 1).includes("punctuation.definition.string.end.clojure"));
  });

  it("keeps leaf-rooted EDN captures viewport-local", async () => {
    await setUp(
      `(
  [
    {:key "value"}
  ]
)`,
      "source.edn",
    );

    const captures = (await rawCaptures(2, 5)).filter(
      (capture) =>
        capture.name.startsWith("punctuation.section.") ||
        capture.name.startsWith("punctuation.definition.string."),
    );
    assert.equal(
      captures.every((capture) => capture.node.startPosition.row >= 2),
      true,
    );
    assert.equal(
      captures.some(
        (capture) =>
          capture.name === "punctuation.definition.string.begin.clojure" &&
          capture.node.startPosition.row === 2,
      ),
      true,
    );
    assert.equal(
      captures.some(
        (capture) =>
          capture.name === "punctuation.section.vector.end.clojure" &&
          capture.node.startPosition.row === 3,
      ),
      true,
    );
    assert.equal(
      captures.some(
        (capture) =>
          capture.name === "punctuation.section.list.end.clojure" &&
          capture.node.startPosition.row === 4,
      ),
      true,
    );
  });

  it("bounds raw work inside a 6000-row list parent", async () => {
    const lines = ["(benchmark"];
    for (let i = 0; i < 6000; i++) lines.push(`  value-${i}`);
    lines.push(")");
    await setUp(lines.join("\r\n"));

    const tileCaptures = await rawCaptures(2998, 3004);
    assert.ok(tileCaptures.length <= 64);
    assert.equal(
      tileCaptures
        .filter((capture) => capture.name.startsWith("punctuation.section.list."))
        .every(
          (capture) =>
            capture.node.startPosition.row >= 2998 && capture.node.startPosition.row < 3004,
        ),
      true,
    );
  });
});
