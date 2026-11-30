import { readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import ts from 'typescript';

function onlyTypeSpecifiers(node) {
  const clause = ts.isExportDeclaration(node) ? node.exportClause : node.importClause;
  if (node.isTypeOnly || clause?.isTypeOnly) return true;
  if (!clause || clause.name) return false;
  const named = ts.isExportDeclaration(node) ? clause : clause.namedBindings;
  return Boolean(named?.elements?.length && named.elements.every((specifier) => specifier.isTypeOnly));
}

function isConstantValue(value) {
  if (!value) return false;
  if (ts.isAsExpression(value) || ts.isSatisfiesExpression(value) || ts.isParenthesizedExpression(value))
    return isConstantValue(value.expression);
  if (
    ts.isStringLiteralLike(value) ||
    ts.isNumericLiteral(value) ||
    [
      ts.SyntaxKind.RegularExpressionLiteral,
      ts.SyntaxKind.TrueKeyword,
      ts.SyntaxKind.FalseKeyword,
      ts.SyntaxKind.NullKeyword,
    ].includes(value.kind)
  )
    return true;
  if (ts.isArrayLiteralExpression(value))
    return value.elements.length > 0 && value.elements.every(isConstantValue);
  if (ts.isObjectLiteralExpression(value))
    return (
      value.properties.length > 0 &&
      value.properties.every((p) => ts.isPropertyAssignment(p) && isConstantValue(p.initializer))
    );
  if (ts.isBinaryExpression(value)) return isConstantValue(value.left) && isConstantValue(value.right);
  return (
    ts.isNewExpression(value) &&
    ts.isIdentifier(value.expression) &&
    ['Set', 'Map'].includes(value.expression.text) &&
    value.arguments?.length > 0 &&
    value.arguments.every(isConstantValue)
  );
}

const paths = readdirSync('src', { recursive: true }).filter((f) => /\.(?:ts|[cm]?jsx?|css|html)$/.test(f));
const failures = [];
let largest = { path: '', lines: 0 };
for (const entry of paths) {
  const file = 'src/' + entry.replaceAll('\\', '/'),
    body = readFileSync(file, 'utf8');
  const lines = body.trimEnd().split(/\r?\n/).length;
  if (lines > largest.lines) largest = { path: file, lines };
  if (lines > 600) failures.push(file + ' has ' + lines + ' lines (maximum 600)');
  if (/\.[cm]?jsx?$/.test(file))
    failures.push(file + ' contains handwritten runtime JavaScript; use TypeScript');
  if (!file.endsWith('.ts')) continue;
  const ast = ts.createSourceFile(file, body, ts.ScriptTarget.Latest, true);
  const classes = ast.statements.some(ts.isClassDeclaration);
  function checkLocalConstants(node) {
    if (
      ts.isVariableStatement(node) &&
      !ts.isSourceFile(node.parent) &&
      node.declarationList.flags & ts.NodeFlags.Const
    ) {
      for (const d of node.declarationList.declarations) {
        if (
          ts.isIdentifier(d.name) &&
          /^[A-Z][A-Z0-9_]+$/.test(d.name.text) &&
          isConstantValue(d.initializer)
        )
          failures.push(file + ' declares a fixed local setting outside constants/: ' + d.name.text);
      }
    }
    ts.forEachChild(node, checkLocalConstants);
  }
  if (!file.includes('/constants/')) checkLocalConstants(ast);
  for (const s of ast.statements) {
    if ((ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s)) && !file.includes('/interfaces/'))
      failures.push(file + ' declares ' + s.name.text + ' outside interfaces');
    if (
      classes &&
      (ts.isFunctionDeclaration(s) ||
        (ts.isVariableStatement(s) &&
          s.declarationList.declarations.some(
            (d) =>
              d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer)),
          )))
    )
      failures.push(file + ' has a module-level helper beside a class');
    if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) {
        const name = d.name.getText(ast);
        if (classes) failures.push(file + ' declares module state or a constant beside a class: ' + name);
        else if (
          s.declarationList.flags & ts.NodeFlags.Const &&
          !file.includes('/constants/') &&
          (/^[A-Z][A-Z_0-9]*$/.test(name) || isConstantValue(d.initializer))
        )
          failures.push(file + ' declares a module constant outside constants/: ' + name);
      }
    }
  }
  const boundary = file.startsWith('src/adapters/inbound/dashboard/routes/')
    ? 'dashboard'
    : file.startsWith('src/adapters/inbound/cli/')
      ? 'CLI'
      : file.startsWith('src/adapters/inbound/mcp/')
        ? 'MCP'
        : file.startsWith('src/adapters/inbound/utils/')
          ? 'CLI/MCP'
          : undefined;

  function checkDependency(spec, typeOnly) {
    if (
      (boundary || file.startsWith('src/application/') || file.startsWith('src/domain/')) &&
      /^(?:@aws-sdk\/|@huggingface\/|onnxruntime-node\b|web-tree-sitter\b|tree-sitter-wasms\b|better-sqlite3\b|sqlite-vec\b|node-pty\b|chokidar\b|glob(?:\/|$)|dotenv\b|proper-lockfile\b|(?:node:)?(?:fs|sqlite|child_process|module)(?:\/|$))/.test(
        spec,
      )
    )
      failures.push(file + ' imports infrastructure directly: ' + spec);
    if (!spec.startsWith('.')) return;
    const dest = relative(process.cwd(), resolve(dirname(file), spec)).replaceAll('\\', '/');
    if (
      boundary &&
      (dest.startsWith('src/adapters/outbound/') ||
        dest.startsWith('src/bootstrap/') ||
        dest.startsWith('src/cli/') ||
        (boundary && boundary !== 'dashboard' && dest.startsWith('src/adapters/inbound/dashboard/')) ||
        (dest.startsWith('src/application/') &&
          !(dest.startsWith('src/application/ports/interfaces/') && typeOnly)))
    )
      failures.push(file + ' bypasses a ' + boundary + ' application port: ' + dest);
    if (file.startsWith('src/domain/') && !dest.startsWith('src/domain/'))
      failures.push(file + ' imports ' + dest);
    if (file.startsWith('src/application/') && !/^src\/(application|domain)\//.test(dest))
      failures.push(file + ' imports ' + dest);
  }
  function checkImports(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      checkDependency(node.moduleSpecifier.text, onlyTypeSpecifiers(node));
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require')) &&
      node.arguments.length
    ) {
      if (ts.isStringLiteralLike(node.arguments[0])) checkDependency(node.arguments[0].text, false);
      else if (boundary)
        failures.push(file + ' uses a computed module specifier inside a ' + boundary + ' adapter');
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteralLike(node.argument.literal)
    ) {
      checkDependency(node.argument.literal.text, true);
    }
    ts.forEachChild(node, checkImports);
  }
  checkImports(ast);
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else
  console.log(
    paths.length + ' source files checked. Largest: ' + largest.path + ' (' + largest.lines + ' lines).',
  );
