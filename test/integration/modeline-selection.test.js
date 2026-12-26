const { describe, beforeEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("clojure modeline selection", () => {
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-clojure");
  });
  it("selects exact Vim aliases", () => {
    for (const field of ["ft", "filetype", "syntax"]) {
      const source = "# vim: set " + field + "=" + "clojure" + ":";
      assert.equal(
        lumine.grammars.selectGrammar("extensionless", source).scopeName,
        "source.clojure",
        source,
      );
    }
  });
  it("rejects aliases that only start with the language name", () => {
    for (const field of ["ft", "filetype", "syntax"])
      for (const suffix of ["ish", "_extra", "-extra", ".extra"]) {
        const source = "# vim: set " + field + "=" + "clojure" + suffix + ":";
        assert.notEqual(
          lumine.grammars.selectGrammar("extensionless", source).scopeName,
          "source.clojure",
          source,
        );
      }
  });
  it("bounds supported Emacs mode aliases", () => {
    for (const alias of ["clojure", "clojurescript"]) {
      assert.equal(
        lumine.grammars.selectGrammar("extensionless", ";; -*- mode: " + alias + " -*-").scopeName,
        "source.clojure",
      );
      for (const suffix of ["ish", "_extra", "-extra", ".extra"]) {
        const source = ";; -*- mode: " + alias + suffix + " -*-";
        assert.notEqual(
          lumine.grammars.selectGrammar("extensionless", source).scopeName,
          "source.clojure",
          source,
        );
      }
    }
  });
});
