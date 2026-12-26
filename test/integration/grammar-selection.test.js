const { describe, beforeEach, it } = require("node:test");
const assert = require("node:assert/strict");
// Boot shebangs and ordinary extensions resolve to the same Tree-sitter grammar.

describe("Clojure grammar selection", () => {
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-clojure");
  });

  it("prefers the Tree-sitter grammar for a boot shebang", () => {
    const grammar = lumine.grammars.selectGrammar("build.clj", "#!/usr/bin/env boot\n(ns build)\n");

    assert.equal(grammar.scopeName, "source.clojure");
    assert.equal(grammar.constructor.name, "TreeSitterGrammar");
  });

  it("prefers the Tree-sitter grammar for an ordinary namespace", () => {
    const grammar = lumine.grammars.selectGrammar("build.clj", "(ns build)\n");

    assert.equal(grammar.scopeName, "source.clojure");
    assert.equal(grammar.constructor.name, "TreeSitterGrammar");
  });
});
