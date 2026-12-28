import type {TSESLint, TSESTree} from '@typescript-eslint/utils';
import {AST_NODE_TYPES, ASTUtils} from '@typescript-eslint/utils';

export const importSource = 'select-dom';

// Functions that throw if nothing is found, and their non-throwing counterparts
export const optionalCounterparts = new Map([
	['$', '$optional'],
	['$$', '$$optional'],
	['lastElement', 'lastElementOptional'],
	['closestElement', 'closestElementOptional'],
	['$closest', '$closestOptional'],
]);

// Functions that return `undefined` if nothing is found, and their throwing counterparts
export const throwingCounterparts = new Map([
	['$optional', '$'],
	['lastElementOptional', 'lastElement'],
	['closestElementOptional', 'closestElement'],
	['$closestOptional', '$closest'],
]);

// Functions that take selectors as first argument
export const selectorMethods = new Set([
	...optionalCounterparts.keys(),
	...optionalCounterparts.values(),
	'elementExists',
	'assertElementExists',
	'countElements',
]);

// Splits a selector into strings, brackets, commas and everything else, without ever dropping a character
export const selectorTokens = /\\.|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[([)\],]|[^\\"'()[\],]+|[\s\S]/g;

// Functions that never return `undefined`, so `?.` on their result is pointless
export const nonOptionalMethods = new Set([...optionalCounterparts.keys(), '$$optional']);

// Whether `array.length <operator> <number>` checks that there's at least one item
export const lengthChecks = new Map([
	['> 0', true],
	['>= 1', true],
	['!== 0', true],
	['!= 0', true],
	['=== 0', false],
	['== 0', false],
	['< 1', false],
	['<= 0', false],
]);

export function getParentSkippingChainExpression(node: TSESTree.Node): TSESTree.Node | undefined {
	if (node.parent?.type === AST_NODE_TYPES.ChainExpression) {
		return node.parent.parent ?? undefined;
	}

	return node.parent;
}

export function getMemberExpression(node: TSESTree.CallExpression): TSESTree.MemberExpression | undefined {
	return node.callee.type === AST_NODE_TYPES.MemberExpression ? node.callee : undefined;
}

export function getGlobalDocumentScope(
	sourceCode: TSESLint.SourceCode,
	node: TSESTree.Node,
	object: TSESTree.Expression,
): boolean {
	if (
		object.type !== AST_NODE_TYPES.Identifier
		|| object.name !== 'document'
	) {
		return false;
	}

	let scope = sourceCode.getScope?.(node);
	while (scope) {
		if (scope.variables.some(variable => variable.name === 'document')) {
			return false;
		}

		scope = scope.upper ?? undefined;
	}

	return true;
}

export function getLastImportDeclaration(program: TSESTree.Program): TSESTree.ImportDeclaration | undefined {
	for (const statement of [...program.body].reverse()) {
		if (statement.type === AST_NODE_TYPES.ImportDeclaration) {
			return statement;
		}
	}

	return undefined;
}

export function getSelectDomImport(
	program: TSESTree.Program,
): TSESTree.ImportDeclaration | undefined {
	return program.body.find(
		(statement): statement is TSESTree.ImportDeclaration =>
			statement.type === AST_NODE_TYPES.ImportDeclaration
			&& statement.importKind !== 'type'
			&& statement.source.value === importSource,
	);
}

type TextEdit = {
	range: TSESTree.Range;
	text: string;
};

export function applyTextEdits(source: string, edits: TextEdit[]): string {
	return [...edits]
		.sort((a, b) => b.range[0] - a.range[0])
		.reduce(
			(text, edit) => text.slice(0, edit.range[0]) + edit.text + text.slice(edit.range[1]),
			source,
		);
}

export function getImportEdit(
	sourceCode: TSESLint.SourceCode,
	method: string,
): TextEdit | undefined {
	const program = sourceCode.ast;
	const selectDomImport = getSelectDomImport(program);

	if (selectDomImport?.type === AST_NODE_TYPES.ImportDeclaration) {
		const hasMatchingLocalImport = selectDomImport.specifiers.some(
			specifier =>
				specifier.type === AST_NODE_TYPES.ImportSpecifier
				&& specifier.local.name === method,
		);

		if (
			hasMatchingLocalImport
			|| hasReusableMethodReference(sourceCode, method)
		) {
			return;
		}

		const hasNamespaceImport = selectDomImport.specifiers.some(
			specifier => specifier.type === AST_NODE_TYPES.ImportNamespaceSpecifier,
		);

		if (!hasNamespaceImport) {
			const defaultSpecifiers = selectDomImport.specifiers
				.filter(specifier => specifier.type !== AST_NODE_TYPES.ImportSpecifier)
				.map(specifier => sourceCode.getText(specifier));
			const namedSpecifiers = [
				...selectDomImport.specifiers
					.filter((specifier): specifier is TSESTree.ImportSpecifier => specifier.type === AST_NODE_TYPES.ImportSpecifier)
					.map(specifier => sourceCode.getText(specifier)),
				method,
			];

			return {
				range: selectDomImport.range,
				text: `import ${[
					...defaultSpecifiers,
					`{${namedSpecifiers.join(', ')}}`,
				].join(', ')} from '${importSource}';`,
			};
		}
	}

	const importText = `import {${method}} from '${importSource}';`;
	const lastImportDeclaration = getLastImportDeclaration(program);

	if (lastImportDeclaration) {
		return {
			range: [lastImportDeclaration.range[1], lastImportDeclaration.range[1]],
			text: `\n${importText}`,
		};
	}

	const firstStatement = program.body[0];
	const insertionIndex = firstStatement?.range[0] ?? 0;

	return {
		range: [insertionIndex, insertionIndex],
		text: `${importText}\n`,
	};
}

export function hasReusableMethodReference(
	sourceCode: TSESLint.SourceCode,
	method: string,
): boolean {
	return getMethodReference(sourceCode, method) !== method;
}

export function getMethodReference(
	sourceCode: TSESLint.SourceCode,
	method: string,
): string {
	const selectDomImport = getSelectDomImport(sourceCode.ast);
	if (!selectDomImport) {
		return method;
	}

	for (const specifier of selectDomImport.specifiers) {
		if (
			specifier.type === AST_NODE_TYPES.ImportSpecifier
			&& specifier.imported.type === AST_NODE_TYPES.Identifier
			&& specifier.imported.name === method
		) {
			return specifier.local.name;
		}

		if (specifier.type === AST_NODE_TYPES.ImportNamespaceSpecifier) {
			return `${specifier.local.name}.${method}`;
		}
	}

	return method;
}

export function getFixedOutput(
	sourceCode: TSESLint.SourceCode,
	node: TSESTree.Node,
	replacementText: string,
	method: string,
): string | undefined {
	if (sourceCode.ast.sourceType !== 'module') {
		return;
	}

	const edits: TextEdit[] = [
		{
			range: node.range,
			text: replacementText,
		},
	];
	const importEdit = getImportEdit(sourceCode, method);
	if (importEdit) {
		edits.push(importEdit);
	}

	return applyTextEdits(sourceCode.text, edits);
}

export function findVariable(sourceCode: TSESLint.SourceCode, node: TSESTree.Identifier) {
	const scope = sourceCode.getScope?.(node);
	return scope && ASTUtils.findVariable(scope, node);
}

export function getSelectDomMethod(
	sourceCode: TSESLint.SourceCode,
	callee: TSESTree.Node,
): string | undefined {
	const isNamespaceCall = callee.type === AST_NODE_TYPES.MemberExpression
		&& !callee.computed
		&& callee.property.type === AST_NODE_TYPES.Identifier;
	const identifier = isNamespaceCall ? callee.object : callee;
	if (identifier.type !== AST_NODE_TYPES.Identifier) {
		return;
	}

	const definition = findVariable(sourceCode, identifier)?.defs[0];
	if (
		definition?.parent?.type !== AST_NODE_TYPES.ImportDeclaration
		|| definition.parent.source.value !== importSource
	) {
		return;
	}

	if (isNamespaceCall && definition.node.type === AST_NODE_TYPES.ImportNamespaceSpecifier) {
		return (callee.property as TSESTree.Identifier).name;
	}

	if (!isNamespaceCall && definition.node.type === AST_NODE_TYPES.ImportSpecifier) {
		return definition.node.imported.name;
	}

	return undefined;
}

export function isGlobalBoolean(sourceCode: TSESLint.SourceCode, node: TSESTree.Node): boolean {
	return node.type === AST_NODE_TYPES.Identifier
		&& node.name === 'Boolean'
		&& !findVariable(sourceCode, node)?.defs.length;
}

export function fixWith(
	sourceCode: TSESLint.SourceCode,
	node: TSESTree.Node,
	replacementText: string,
	method: string,
) {
	return (fixer: TSESLint.RuleFixer) => {
		const output = getFixedOutput(sourceCode, node, replacementText, method);
		return output
			? fixer.replaceTextRange([0, sourceCode.text.length], output)
			: null;
	};
}

// Only splits on commas that separate selectors, not the ones in `:where(a, b)` or `[title="a,b"]`
export function splitSelectors(selector: string): string[] {
	const parts = [''];
	let depth = 0;
	for (const [token] of selector.matchAll(selectorTokens)) {
		if (token === ',' && depth === 0) {
			parts.push('');
			continue;
		}

		if (token === '(' || token === '[') {
			depth++;
		} else if (token === ')' || token === ']') {
			depth--;
		}

		parts[parts.length - 1] += token;
	}

	return parts.map(part => part.trim());
}

export function quoteString(value: string, quote: string): string {
	return quote + value.replaceAll('\\', '\\\\').replaceAll(quote, `\\${quote}`).replaceAll('\n', '\\n') + quote;
}

export function isTestPosition(node: TSESTree.Node): boolean {
	const {parent} = node;
	switch (parent?.type) {
		case AST_NODE_TYPES.IfStatement:
		case AST_NODE_TYPES.ConditionalExpression:
		case AST_NODE_TYPES.WhileStatement:
		case AST_NODE_TYPES.DoWhileStatement:
		case AST_NODE_TYPES.ForStatement: {
			return parent.test === node;
		}

		default: {
			return false;
		}
	}
}

export function getSelectDomCall(sourceCode: TSESLint.SourceCode, node: TSESTree.Node) {
	if (node.type === AST_NODE_TYPES.CallExpression) {
		const method = getSelectDomMethod(sourceCode, node.callee);
		if (method) {
			return {call: node, method};
		}
	}

	return undefined;
}

export function getArgumentsText(sourceCode: TSESLint.SourceCode, call: TSESTree.CallExpression): string {
	return call.arguments.map(argument => sourceCode.getText(argument)).join(', ');
}

// `$$` and `$$optional` accept an array as base element, their single-element counterparts don't
export function hasArrayBase(call: TSESTree.CallExpression): boolean {
	return call.arguments[1]?.type === AST_NODE_TYPES.ArrayExpression;
}

export function isLengthAccess(node: TSESTree.MemberExpression): boolean {
	return !node.computed
		&& !node.optional
		&& node.property.type === AST_NODE_TYPES.Identifier
		&& node.property.name === 'length';
}

export function getLengthCheck(node: TSESTree.MemberExpression) {
	const {parent} = node;
	if (
		parent.type !== AST_NODE_TYPES.BinaryExpression
		|| parent.left !== node
		|| parent.right.type !== AST_NODE_TYPES.Literal
		|| typeof parent.right.value !== 'number'
	) {
		return;
	}

	const exists = lengthChecks.get(`${parent.operator} ${parent.right.value}`);
	return exists === undefined ? undefined : {node: parent, exists};
}

export function isNullish(node: TSESTree.Node): boolean {
	return (node.type === AST_NODE_TYPES.Identifier && node.name === 'undefined')
		|| (node.type === AST_NODE_TYPES.Literal && node.raw === 'null');
}

// Whether the value is only used to check if it's truthy, or (optionally) nullish
export function isTestedForExistence(
	sourceCode: TSESLint.SourceCode,
	node: TSESTree.Node,
	includeNullishChecks: boolean,
): boolean {
	if (isTestPosition(node)) {
		return true;
	}

	const {parent} = node;
	switch (parent?.type) {
		case AST_NODE_TYPES.LogicalExpression: {
			return parent.left === node;
		}

		case AST_NODE_TYPES.UnaryExpression: {
			return parent.operator === '!';
		}

		case AST_NODE_TYPES.CallExpression: {
			return parent.arguments.length === 1
				&& parent.arguments[0] === node
				&& isGlobalBoolean(sourceCode, parent.callee);
		}

		case AST_NODE_TYPES.BinaryExpression: {
			return includeNullishChecks
				&& ['==', '===', '!=', '!=='].includes(parent.operator)
				&& isNullish(parent.left === node ? parent.right : parent.left);
		}

		default: {
			return false;
		}
	}
}
