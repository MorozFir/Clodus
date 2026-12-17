import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseCommandLine } from "./shell.js";

const words = (text: string): string[][] =>
  parseCommandLine(text).commands.map((command) => [...command.words]);

describe("splitting", () => {
  it("returns no command for empty or blank input", () => {
    for (const text of ["", "   ", "\n\n", "  ;  "]) {
      expect(parseCommandLine(text)).toEqual({
        commands: [],
        unparsable: false,
      });
    }
  });

  it("splits on ; && || | & and newlines", () => {
    expect(words("a; b && c || d | e & f\ng")).toEqual([
      ["a"],
      ["b"],
      ["c"],
      ["d"],
      ["e"],
      ["f"],
      ["g"],
    ]);
  });

  it("keeps operators inside quotes", () => {
    expect(words(`echo "a;b" 'c && d' e\\;f`)).toEqual([
      ["echo", "a;b", "c && d", "e;f"],
    ]);
  });

  it("joins adjacent quoted and bare parts into one word", () => {
    expect(words(`echo a"b c"'d e'f`)).toEqual([["echo", "ab cd ef"]]);
  });

  it("joins a backslash-newline continuation", () => {
    expect(words("ls \\\n -la")).toEqual([["ls", "-la"]]);
  });

  it("honors escapes inside double quotes", () => {
    expect(words(`echo "a \\" b"`)).toEqual([["echo", 'a " b']]);
  });

  it("drops comments that start a word", () => {
    expect(words("ls # rm -rf x\nwc")).toEqual([["ls"], ["wc"]]);
    expect(words("echo a#b")).toEqual([["echo", "a#b"]]);
    expect(words(`echo "# not a comment"`)).toEqual([
      ["echo", "# not a comment"],
    ]);
  });

  it("flags an unbalanced quote as unparsable", () => {
    expect(parseCommandLine('echo "abc').unparsable).toBe(true);
    expect(parseCommandLine("echo 'abc").unparsable).toBe(true);
  });
});

describe("assignments", () => {
  it("separates leading environment assignments", () => {
    const [command] = parseCommandLine("FOO=1 BAR=two git diff").commands;
    expect(command?.assignments).toEqual(["FOO=1", "BAR=two"]);
    expect(command?.words).toEqual(["git", "diff"]);
  });

  it("keeps a bare assignment as a command without words", () => {
    const [command] = parseCommandLine("x=1").commands;
    expect(command?.assignments).toEqual(["x=1"]);
    expect(command?.words).toEqual([]);
  });

  it("treats a later key=value word as an argument", () => {
    const [command] = parseCommandLine("env a=b").commands;
    expect(command?.assignments).toEqual([]);
    expect(command?.words).toEqual(["env", "a=b"]);
  });
});

describe("redirects", () => {
  it.each([
    ["echo hi > out.txt", ">", "out.txt"],
    ["echo hi >out.txt", ">", "out.txt"],
    ["echo hi >> out.txt", ">>", "out.txt"],
    ["echo hi >| out.txt", ">|", "out.txt"],
    ["echo hi &> out.txt", "&>", "out.txt"],
    ["echo hi 2> err.txt", "2>", "err.txt"],
    ["echo hi 2>>err.txt", "2>>", "err.txt"],
    ["echo hi > 'a b.txt'", ">", "a b.txt"],
    ["cat < in.txt", "<", "in.txt"],
    ["cat <> rw.txt", "<>", "rw.txt"],
    ["exec 3<>rw.txt", "3<>", "rw.txt"],
    ["echo hi >& out.txt", ">&", "out.txt"],
    ["echo hi 2>& out.txt", "2>&", "out.txt"],
  ])("extracts %s", (text, op, target) => {
    const [command] = parseCommandLine(text).commands;
    expect(command?.redirects).toEqual([{ op, target }]);
    expect(command?.words.includes(target)).toBe(false);
  });

  it("recognizes a descriptor duplication", () => {
    const [command] = parseCommandLine("make 2>&1 >&2").commands;
    expect(command?.redirects).toEqual([
      { op: "2>&", target: "1" },
      { op: ">&", target: "2" },
    ]);
    expect(command?.words).toEqual(["make"]);
  });

  it("does not take a quoted > for a redirect", () => {
    const [command] = parseCommandLine(`echo ">" a`).commands;
    expect(command?.redirects).toEqual([]);
    expect(command?.words).toEqual(["echo", ">", "a"]);
  });

  it("keeps several redirects of one command", () => {
    const [command] = parseCommandLine("cmd > a.txt 2> b.txt").commands;
    expect(command?.redirects.map((r) => r.target)).toEqual(["a.txt", "b.txt"]);
  });
});

describe("heredocs", () => {
  it("skips the body so it is not parsed as commands", () => {
    const parsed = parseCommandLine(
      "cat > f.txt <<EOF\nrm -rf x\n; echo y\nEOF\nls",
    );
    expect(parsed.commands.map((c) => [...c.words])).toEqual([["cat"], ["ls"]]);
    expect(parsed.commands[0]?.redirects).toContainEqual({
      op: ">",
      target: "f.txt",
    });
  });

  it.each(["<<-EOF", "<<'EOF'", '<<"EOF"', "<< EOF"])(
    "accepts the marker form %s",
    (marker) => {
      const parsed = parseCommandLine(`cat ${marker}\nrm x\nEOF\nwc`);
      expect(parsed.commands.map((c) => [...c.words])).toEqual([
        ["cat"],
        ["wc"],
      ]);
    },
  );

  it("treats an unterminated heredoc as running to the end", () => {
    const parsed = parseCommandLine("cat <<EOF\nrm x\n");
    expect(parsed.commands.map((c) => [...c.words])).toEqual([["cat"]]);
  });
});

describe("wrappers", () => {
  it("replaces bash -c with the commands of the inner string", () => {
    const parsed = parseCommandLine(`bash -c 'git diff; ls -la'`);
    expect(parsed.commands.map((c) => [...c.words])).toEqual([
      ["git", "diff"],
      ["ls", "-la"],
    ]);
    expect(parsed.commands.every((c) => !c.opaque)).toBe(true);
  });

  it.each([
    `sh -c "echo a > f"`,
    "bash -lc 'echo a > f'",
    "zsh -c 'echo a > f'",
    "/bin/bash -c 'echo a > f'",
  ])("unwraps %s", (text) => {
    const [command] = parseCommandLine(text).commands;
    expect(command?.words).toEqual(["echo", "a"]);
    expect(command?.redirects).toEqual([{ op: ">", target: "f" }]);
  });

  it("unwraps eval with joined arguments", () => {
    expect(words(`eval "ls -la"`)).toEqual([["ls", "-la"]]);
    expect(words("eval ls -la")).toEqual([["ls", "-la"]]);
  });

  it("inspects the inner string once: a second wrapper stays and is opaque", () => {
    const parsed = parseCommandLine(`bash -c "bash -c 'rm x'"`);
    expect(parsed.commands).toHaveLength(1);
    expect(parsed.commands[0]?.words.slice(0, 2)).toEqual(["bash", "-c"]);
    expect(parsed.commands[0]?.opaque).toBe(true);
  });

  it("does not unwrap a script invocation", () => {
    expect(words("bash script.sh -c")).toEqual([["bash", "script.sh", "-c"]]);
    expect(words("bash -c")).toEqual([["bash", "-c"]]);
  });

  it.each([
    `bash --noprofile -c "rm t/a.test.ts"`,
    `bash --norc --noprofile -c "rm t/a.test.ts"`,
    `bash -o pipefail -c "rm t/a.test.ts"`,
    `bash -eo pipefail -c "rm t/a.test.ts"`,
    `bash +o history -c "rm t/a.test.ts"`,
    `bash -O extglob -c "rm t/a.test.ts"`,
    `bash --rcfile /tmp/rc -c "rm t/a.test.ts"`,
    `bash --init-file /tmp/rc -c "rm t/a.test.ts"`,
    `bash -e -u -c "rm t/a.test.ts"`,
    `bash -ec "rm t/a.test.ts"`,
    `bash -c -- "rm t/a.test.ts"`,
    `sh --posix -c "rm t/a.test.ts"`,
    `/bin/zsh -o errexit -c "rm t/a.test.ts"`,
  ])("unwraps %s", (text) => {
    const parsed = parseCommandLine(text);
    expect(parsed.commands.map((c) => [...c.words])).toEqual([
      ["rm", "t/a.test.ts"],
    ]);
    expect(parsed.commands.every((c) => !c.opaque)).toBe(true);
  });

  it.each([
    `bash --unknown-option -c "rm x"`,
    `bash --some-option=1 -c "rm x"`,
  ])("marks %s opaque when the options cannot be read", (text) => {
    const [command] = parseCommandLine(text).commands;
    expect(command?.opaque).toBe(true);
    expect(command?.words[0]).toBe("bash");
  });

  it.each([
    "bash -n script.sh",
    "bash -e script.sh",
    "bash -o pipefail script.sh",
    "bash --noprofile script.sh",
    "bash -- script.sh",
    "bash - ",
    "bash",
  ])("keeps %s a plain command", (text) => {
    const parsed = parseCommandLine(text);
    expect(parsed.commands).toHaveLength(1);
    expect(parsed.commands[0]?.opaque).toBe(false);
    expect(parsed.commands[0]?.words[0]).toBe("bash");
  });

  it("flags an unbalanced inner string as unparsable", () => {
    expect(parseCommandLine(`bash -c 'echo "a'`).unparsable).toBe(true);
  });
});

describe("command substitution", () => {
  it("adds the commands of $( ) and backticks to the list", () => {
    const parsed = parseCommandLine("echo $(rm src/x.test.ts) `rm other`");
    expect(parsed.commands.map((c) => c.words[0])).toEqual([
      "echo",
      "rm",
      "rm",
    ]);
  });

  it("inspects substitutions inside double quotes but not single quotes", () => {
    expect(
      parseCommandLine(`echo "$(rm a)"`).commands.map((c) => c.words[0]),
    ).toEqual(["echo", "rm"]);
    expect(
      parseCommandLine(`echo '$(rm a)'`).commands.map((c) => c.words[0]),
    ).toEqual(["echo"]);
  });

  it("keeps a substitution with spaces inside one word", () => {
    expect(words("echo $(date +%s) x")[0]).toEqual([
      "echo",
      "$(date +%s)",
      "x",
    ]);
  });
});

describe("robustness", () => {
  it("never throws on arbitrary input", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 120 }), (text) => {
        expect(() => parseCommandLine(text)).not.toThrow();
      }),
      { numRuns: 300 },
    );
  });

  it("never throws on shell-looking input", () => {
    const piece = fc.constantFrom(
      "a",
      " ",
      "'",
      '"',
      "\\",
      ";",
      "&&",
      "|",
      ">",
      "<<",
      "$(",
      ")",
      "`",
      "\n",
      "#",
      "=",
      "bash -c ",
    );
    fc.assert(
      fc.property(fc.array(piece, { maxLength: 30 }), (parts) => {
        expect(() => parseCommandLine(parts.join(""))).not.toThrow();
      }),
      { numRuns: 300 },
    );
  });
});
