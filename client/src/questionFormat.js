// Preserve existing multiline code exactly. Only expand single-line snippets,
// and never split inside quoted strings or a for-loop header.
function expandSingleLine(code) {
  if (code.includes("\n")) return code;
  let result = "", quote = null, escaped = false, depth = 0, indent = 0;
  const newline = () => { result = result.trimEnd() + "\n" + "    ".repeat(indent); };
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (quote) {
      result += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; result += ch; continue; }
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "{") { result = result.trimEnd() + " {"; indent++; newline(); continue; }
    if (ch === "}") { indent = Math.max(0, indent - 1); newline(); result += "}"; if (code.slice(i + 1).trim()) newline(); continue; }
    if (ch === ";" && depth === 0) { result += ch; newline(); continue; }
    if (ch === " " && (result.endsWith("\n") || /\n\s+$/.test(result))) continue;
    result += ch;
  }
  return result.trim();
}

export function normalizeQuestion(value) {
  let text = String(value || "").replace(/\r\n/g, "\n");
  // Decode escaped line breaks only when the entire response is serialized text;
  // real code can contain literal \\n inside a string such as printf("\\n").
  if (!text.includes("\n") && text.includes("\\n")) text = text.replace(/\\n/g, "\n");
  // Models occasionally emit a fence and its code on the same line.
  text = text.replace(/```([a-zA-Z0-9_+-]*)([^\n`]*?)```/g, (_, language, code) => {
    const separator = code.search(/\s/);
    if (!code && language) return `\`\`\`${language}\n\`\`\``;
    if (separator < 0 && !code) return _;
    return `\n\n\`\`\`${language}\n${expandSingleLine(code.trim())}\n\`\`\`\n`;
  });
  // Put standalone fences on their own lines without consuming indentation.
  text = text.replace(/([^\n])(```(?:[a-zA-Z0-9_+-]+)?(?=\n))/g, "$1\n\n$2");
  if (text.includes("```")) {
    return text.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_, language, code) => `\`\`\`${language}\n${expandSingleLine(code.trim())}\n\`\`\``);
  }
  // Recover a common unfenced C-family snippet without rewriting prose.
  const marker = text.search(/#include\s*[<"]|\b(?:int|void)\s+main\s*\(/);
  if (marker >= 0) {
    const intro = text.slice(0, marker).replace(/(?:^|\s)(?:c|cpp)\s*$/i, "").trim();
    let code = text.slice(marker).trim();
    code = code.replace(/(#include\s*[<"][^>"\n]+[>"])\s*(?=\S)/, "$1\n");
    if (code.includes("\n")) {
      const lines = code.split("\n");
      code = lines.map(line => line.includes("{") && line.includes("}") ? expandSingleLine(line) : line).join("\n");
    } else code = expandSingleLine(code);
    return `${intro}\n\n\`\`\`c\n${code}\n\`\`\``;
  }
  return text;
}
