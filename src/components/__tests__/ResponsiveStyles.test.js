import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const stylesPath = path.resolve(process.cwd(), "src/styles.css");
const css = fs.readFileSync(stylesPath, "utf-8");

function extractMaxWidth480Block(source) {
  const start = source.indexOf("@media (max-width: 480px)");
  if (start === -1) return "";
  const openBrace = source.indexOf("{", start);
  let depth = 0;
  for (let i = openBrace; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(openBrace + 1, i);
    }
  }
  return "";
}

describe("Responsive mobile CSS rules (<= 480px)", () => {
  const mobileBlock = extractMaxWidth480Block(css);

  it("defines a @media (max-width: 480px) block in src/styles.css", () => {
    expect(mobileBlock.length).toBeGreaterThan(0);
  });

  it("wraps SendPayment label rows and quick amount chips without overflow", () => {
    expect(mobileBlock).toMatch(/\.stellar-ui-label-row[\s\S]*?flex-wrap:\s*wrap/);
    expect(mobileBlock).toMatch(/\.stellar-ui-quick-amounts[\s\S]*?flex-wrap:\s*wrap/);
    expect(mobileBlock).toMatch(/\.stellar-ui-chip[\s\S]*?max-width:\s*100%/);
  });

  it("wraps TransactionHistory rows and long amounts cleanly", () => {
    expect(mobileBlock).toMatch(/\.stellar-ui-history-item[\s\S]*?flex-wrap:\s*wrap/);
    expect(mobileBlock).toMatch(/\.stellar-ui-history-amount[\s\S]*?overflow-wrap:\s*anywhere/);
    expect(mobileBlock).toMatch(/\.stellar-ui-history-right[\s\S]*?max-width:\s*100%/);
  });

  it("constrains copy buttons and Balance amounts on narrow viewports", () => {
    expect(mobileBlock).toMatch(/\.stellar-ui-copy-btn[\s\S]*?max-width:\s*100%/);
    expect(mobileBlock).toMatch(/\.stellar-ui-balance-amount[\s\S]*?overflow-wrap:\s*anywhere/);
  });
});
