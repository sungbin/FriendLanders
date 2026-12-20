// Read literal data only. Never import or execute the supplied TypeScript.
import ts from 'typescript';
import { readFileSync } from 'node:fs';
export function fromSample(file) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const vars = new Map();
  function value(n) {
    if (ts.isStringLiteral(n)) return n.text;
    if (ts.isNumericLiteral(n)) return Number(n.text);
    if (n.kind === ts.SyntaxKind.NullKeyword) return null;
    if (ts.isIdentifier(n) && vars.has(n.text)) return vars.get(n.text);
    if (ts.isSatisfiesExpression(n) || ts.isParenthesizedExpression(n)) return value(n.expression);
    if (ts.isPrefixUnaryExpression(n) && n.operator === ts.SyntaxKind.MinusToken)
      return -value(n.operand);
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.SlashToken)
      return value(n.left) / value(n.right);
    if (n.getText(source) === 'Math.PI') return Math.PI;
    if (ts.isArrayLiteralExpression(n)) return n.elements.map(value);
    if (ts.isObjectLiteralExpression(n))
      return Object.fromEntries(
        n.properties.map((p) => {
          if (!ts.isPropertyAssignment(p)) throw Error('Expected literal property');
          return [p.name.text, value(p.initializer)];
        }),
      );
    throw Error('Unsupported expression at ' + n.getStart(source));
  }
  for (const stmt of source.statements) {
    if (ts.isImportDeclaration(stmt)) continue;
    if (!ts.isVariableStatement(stmt)) throw Error('Only declarations are supported');
    for (const d of stmt.declarationList.declarations) vars.set(d.name.text, value(d.initializer));
  }
  const { id, version, name, world, scene } = vars.get('stoneScene');
  if (world !== null) throw Error('Expected world: null');
  const names = ['pickup', 'carry', 'drop', 'return'];
  if (scene.timeline.length !== names.length) throw Error('Review timeline identifiers');
  scene.timeline.forEach((cut, i) => {
    cut.id = names[i];
  });
  return { id, version, name, world, scene };
}
