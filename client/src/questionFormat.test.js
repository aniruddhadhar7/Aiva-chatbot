import { strict as assert } from "node:assert";
import { test } from "node:test";
import { normalizeQuestion } from "./questionFormat.js";

test("keeps a properly formatted fenced snippet intact", () => {
  const input = 'What happens?\n\n```c\nint main() {\n    printf("hello; world");\n    return 0;\n}\n```';
  assert.equal(normalizeQuestion(input), input);
});
test("recovers and formats the reported flattened C question", () => {
  const input = 'What will be the output?\n\nc #include <stdio.h>\n\nint main() { int x = 5; int y = x++ + ++x; printf("%d", y); return 0; }';
  const output = normalizeQuestion(input);
  assert.match(output, /```c\n#include <stdio\.h>\n/);
  assert.match(output, /int main\(\) \{\n {4}int x = 5;\n {4}int y = x\+\+ \+ \+\+x;\n {4}printf\("%d", y\);\n {4}return 0;\n\}/);
});
test("keeps semicolons in for headers and strings", () => {
  const output = normalizeQuestion('Question\n```c\nint main() { for (int i=0; i<2; i++) { printf("a;b"); } }\n```');
  assert.match(output, /for \(int i=0; i<2; i\+\+\)/);
  assert.match(output, /printf\("a;b"\)/);
});
test("preserves a literal newline escape inside code strings", () => {
  const input = 'Question\n```c\nint main() {\n    printf("hello\\n");\n}\n```';
  assert.equal(normalizeQuestion(input), input);
});
