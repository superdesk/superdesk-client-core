const ts = require('typescript');

// TypeScript keeps BigInt literals as they are, and webpack 4 can't parse them.
const replaceBigIntLiterals = (context) => {
    const visit = (node) => ts.isBigIntLiteral(node)
        ? context.factory.createCallExpression(
            context.factory.createIdentifier('BigInt'),
            undefined,
            [context.factory.createStringLiteral(node.text.slice(0, -1))]
        )
        : ts.visitEachChild(node, visit, context);

    return (sourceFile) => ts.visitNode(sourceFile, visit);
};

/**
 * Downlevels the syntax used by exiftool and zeroperl so that webpack 4 can parse it.
 */
module.exports = function exiftoolLoader(source) {
    return ts.transpileModule(source, {
        compilerOptions: {target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.ESNext},
        transformers: {before: [replaceBigIntLiterals]},
    }).outputText;
};
