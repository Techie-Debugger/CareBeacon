import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const SRC_DIR = path.resolve(process.cwd(), 'src');
const MAX_FILE_LINES = 200;
const MAX_FUNCTION_LINES = 45;
const MAX_COGNITIVE = 15;

const NESTING_KINDS = new Set([
  ts.SyntaxKind.IfStatement,
  ts.SyntaxKind.ForStatement,
  ts.SyntaxKind.ForInStatement,
  ts.SyntaxKind.ForOfStatement,
  ts.SyntaxKind.WhileStatement,
  ts.SyntaxKind.DoStatement,
  ts.SyntaxKind.SwitchStatement,
  ts.SyntaxKind.CatchClause,
  ts.SyntaxKind.ConditionalExpression,
]);

const LOGICAL_OPS = new Set([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
]);

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

function countMeaningfulLines(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !line.startsWith('//') &&
        !line.startsWith('*') &&
        !line.startsWith('/*'),
    ).length;
}

function computeCognitiveComplexity(node) {
  let score = 0;
  function visit(current, nesting) {
    const addsNesting = NESTING_KINDS.has(current.kind);
    if (addsNesting) {
      score += 1 + nesting;
    } else if (ts.isBinaryExpression(current) && LOGICAL_OPS.has(current.operatorToken.kind)) {
      score += 1;
    }
    ts.forEachChild(current, (child) => visit(child, addsNesting ? nesting + 1 : nesting));
  }
  visit(node, 0);
  return score;
}

function isFunctionNode(node) {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isArrowFunction(node) ||
    ts.isFunctionExpression(node)
  );
}

const files = walk(SRC_DIR);
const violations = [];

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  const rel = path.relative(process.cwd(), file);
  const meaningfulLines = countMeaningfulLines(content);
  if (meaningfulLines > MAX_FILE_LINES) {
    violations.push(
      `${rel}: ${String(meaningfulLines)} meaningful lines (limit ${String(MAX_FILE_LINES)})`,
    );
  }
  const sourceFile = ts.createSourceFile(file, content, ts.ScriptTarget.ES2022, true);
  function inspect(node) {
    if (isFunctionNode(node)) {
      const start = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line;
      const fnLines = countMeaningfulLines(content.slice(node.getStart(sourceFile), node.getEnd()));
      const cognitive = computeCognitiveComplexity(node);
      const name =
        node.name && ts.isIdentifier(node.name)
          ? node.name.text
          : `anonymous@L${String(start + 1)}`;
      if (fnLines > MAX_FUNCTION_LINES) {
        violations.push(
          `${rel}:${String(start + 1)} (${name}) has ${String(fnLines)} meaningful lines (limit ${String(MAX_FUNCTION_LINES)})`,
        );
      }
      if (cognitive > MAX_COGNITIVE) {
        violations.push(
          `${rel}:${String(start + 1)} (${name}) has cognitive complexity ${String(cognitive)} (limit ${String(MAX_COGNITIVE)})`,
        );
      }
    }
    ts.forEachChild(node, inspect);
  }
  inspect(sourceFile);
}

if (violations.length > 0) {
  console.error('Complexity/length violations found:');
  for (const v of violations) {
    console.error(` - ${v}`);
  }
  process.exit(1);
}

console.log(`Complexity & length check passed across ${String(files.length)} source files.`);
