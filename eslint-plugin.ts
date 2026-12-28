import type {TSESLint, TSESTree} from '@typescript-eslint/utils';
import {AST_NODE_TYPES, ASTUtils} from '@typescript-eslint/utils';

export type PreferSelectDomRuleOptions = {
	allowReadabilityExceptions?: boolean;
};

type MessageIds = 'useSelectDom';
type Options = [PreferSelectDomRuleOptions?];
type NoMisuseMessageIds = 'useElementExists' | 'unnecessaryOptionalChain';
type PreferCountElementsMessageIds = 'useCountElements' | 'useElementExists';
type PreferSingleElementMessageIds = 'useSingleElement';
type NoDeadBranchMessageIds = 'deadBranch' | 'useOptional';
type NoNonNullAssertionMessageIds = 'unnecessaryNonNull' | 'useThrowingMethod';
type PreferSelectorArrayMessageIds = 'useArray';
type PreferSelectorStringMessageIds = 'useString';
type RecommendedConfig = {
	plugins: Record<string, unknown>;
	rules: Record<string, 'error'>;
};

const querySelectorListener = 'CallExpression[callee.type=MemberExpression]:matches([callee.property.name=querySelector], [callee.property.name=querySelectorAll])';
const closestListener = 'CallExpression[callee.type=MemberExpression][callee.property.name=closest]';

const importSource = 'select-dom';

// Functions that throw if nothing is found, and their non-throwing counterparts
const optionalCounterparts = new Map([
	['$', '$optional'],
	['$$', '$$optional'],
	['lastElement', 'lastElementOptional'],
	['closestElement', 'closestElementOptional'],
	['$closest', '$closestOptional'],
]);

// Functions that return `undefined` if nothing is found, and their throwing counterparts
const throwingCounterparts = new Map([
	['$optional', '$'],
	['lastElementOptional', 'lastElement'],
	['closestElementOptional', 'closestElement'],
	['$closestOptional', '$closest'],
]);

// Functions that take selectors as first argument
const selectorMethods = new Set([
	...optionalCounterparts.keys(),
	...optionalCounterparts.values(),
	'elementExists',
	'assertElementExists',
	'countElements',
]);

// Splits a selector into strings, brackets, commas and everything else, without ever dropping a character
const selectorTokens = /\\.|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[([)\],]|[^\\"'()[\],]+|[\s\S]/g;

// Functions that never return `undefined`, so `?.` on their result is pointless
const nonOptionalMethods = new Set([...optionalCounterparts.keys(), '$$optional']);

// Whether `array.length <operator> <number>` checks that there's at least one item
const lengthChecks = new Map([
	['> 0', true],
	['>= 1', true],
	['!== 0', true],
	['!= 0', true],
	['=== 0', false],
	['== 0', false],
	['< 1', false],
	['<= 0', false],
]);

function getParentSkippingChainExpression(node: TSESTree.Node): TSESTree.Node | undefined {
	if (node.parent?.type === AST_NODE_TYPES.ChainExpression) {
		return node.parent.parent ?? undefined;
	}

	return node.parent;
}

function getMemberExpression(node: TSESTree.CallExpression): TSESTree.MemberExpression | undefined {
	return node.callee.type === AST_NODE_TYPES.MemberExpression ? node.callee : undefined;
}

function getGlobalDocumentScope(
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

function getLastImportDeclaration(program: TSESTree.Program): TSESTree.ImportDeclaration | undefined {
	for (const statement of [...program.body].reverse()) {
		if (statement.type === AST_NODE_TYPES.ImportDeclaration) {
			return statement;
		}
	}

	return undefined;
}

function getSelectDomImport(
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

function applyTextEdits(source: string, edits: TextEdit[]): string {
	return [...edits]
		.sort((a, b) => b.range[0] - a.range[0])
		.reduce(
			(text, edit) => text.slice(0, edit.range[0]) + edit.text + text.slice(edit.range[1]),
			source,
		);
}

function getImportEdit(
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

function hasReusableMethodReference(
	sourceCode: TSESLint.SourceCode,
	method: string,
): boolean {
	return getMethodReference(sourceCode, method) !== method;
}

function getMethodReference(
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

function getFixedOutput(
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

function findVariable(sourceCode: TSESLint.SourceCode, node: TSESTree.Identifier) {
	const scope = sourceCode.getScope?.(node);
	return scope && ASTUtils.findVariable(scope, node);
}

function getSelectDomMethod(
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

function isGlobalBoolean(sourceCode: TSESLint.SourceCode, node: TSESTree.Node): boolean {
	return node.type === AST_NODE_TYPES.Identifier
		&& node.name === 'Boolean'
		&& !findVariable(sourceCode, node)?.defs.length;
}

function fixWith(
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
function splitSelectors(selector: string): string[] {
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

function quoteString(value: string, quote: string): string {
	return quote + value.replaceAll('\\', '\\\\').replaceAll(quote, `\\${quote}`).replaceAll('\n', '\\n') + quote;
}

function isTestPosition(node: TSESTree.Node): boolean {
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

function getSelectDomCall(sourceCode: TSESLint.SourceCode, node: TSESTree.Node) {
	if (node.type === AST_NODE_TYPES.CallExpression) {
		const method = getSelectDomMethod(sourceCode, node.callee);
		if (method) {
			return {call: node, method};
		}
	}

	return undefined;
}

function getArgumentsText(sourceCode: TSESLint.SourceCode, call: TSESTree.CallExpression): string {
	return call.arguments.map(argument => sourceCode.getText(argument)).join(', ');
}

// `$$` and `$$optional` accept an array as base element, their single-element counterparts don't
function hasArrayBase(call: TSESTree.CallExpression): boolean {
	return call.arguments[1]?.type === AST_NODE_TYPES.ArrayExpression;
}

function getLengthCheck(node: TSESTree.MemberExpression) {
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

function isNullish(node: TSESTree.Node): boolean {
	return (node.type === AST_NODE_TYPES.Identifier && node.name === 'undefined')
		|| (node.type === AST_NODE_TYPES.Literal && node.raw === 'null');
}

// Whether the value is only used to check if it's truthy, or (optionally) nullish
function isTestedForExistence(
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

const preferSelectDom = {
	meta: {
		type: 'suggestion',
		fixable: 'code',
		messages: {
			useSelectDom: 'Use select-dom\'s {{replacement}}() instead of .{{method}}()',
		},
		schema: [
			{
				type: 'object',
				additionalProperties: false,
				properties: {
					allowReadabilityExceptions: {
						type: 'boolean',
					},
				},
			},
		],
	},
	create(context: Readonly<TSESLint.RuleContext<MessageIds, Options>>) {
		const {sourceCode} = context;
		const [{allowReadabilityExceptions = false} = {}] = context.options;
		const listeners: TSESLint.RuleListener = {};

		listeners[closestListener] = (node: TSESTree.Node) => {
			if (node.type !== AST_NODE_TYPES.CallExpression) {
				return;
			}

			const memberExpression = getMemberExpression(node);
			if (!memberExpression) {
				return;
			}

			const selector = node.arguments[0];
			if (!selector) {
				return;
			}

			const parent = getParentSkippingChainExpression(node);
			const isNonNull = parent?.type === AST_NODE_TYPES.TSNonNullExpression;
			const replacement = isNonNull ? 'closestElement' : 'closestElementOptional';
			const methodReference = getMethodReference(sourceCode, replacement);
			const nodeToReplace = isNonNull ? parent : node;

			context.report({
				node,
				messageId: 'useSelectDom',
				data: {replacement, method: 'closest'},
				fix(fixer) {
					const objectText = sourceCode.getText(memberExpression.object);
					const output = getFixedOutput(
						sourceCode,
						nodeToReplace,
						`${methodReference}(${sourceCode.getText(selector)}, ${objectText})`,
						replacement,
					);

					return output
						? fixer.replaceTextRange([0, sourceCode.text.length], output)
						: null;
				},
			});
		};

		listeners[querySelectorListener] = (node: TSESTree.Node) => {
			if (node.type !== AST_NODE_TYPES.CallExpression) {
				return;
			}

			const memberExpression = getMemberExpression(node);
			if (!memberExpression) {
				return;
			}

			const {object} = memberExpression;
			if (
				allowReadabilityExceptions
				&& object.type !== AST_NODE_TYPES.Identifier
				&& object.type !== AST_NODE_TYPES.ThisExpression
			) {
				return;
			}

			const {property} = memberExpression;
			if (
				memberExpression.computed
				|| property.type !== AST_NODE_TYPES.Identifier
			) {
				return;
			}

			const {name: method} = property;
			const replacement = method === 'querySelectorAll' ? '$$' : '$';
			const methodReference = getMethodReference(sourceCode, replacement);
			const callArguments = node.arguments.map(argument => sourceCode.getText(argument));
			if (!getGlobalDocumentScope(sourceCode, node, object)) {
				callArguments.push(sourceCode.getText(object));
			}

			context.report({
				node,
				messageId: 'useSelectDom',
				data: {replacement, method},
				fix(fixer) {
					const output = getFixedOutput(
						sourceCode,
						node,
						`${methodReference}(${callArguments.join(', ')})`,
						replacement,
					);

					return output
						? fixer.replaceTextRange([0, sourceCode.text.length], output)
						: null;
				},
			});
		};

		return listeners;
	},
};

const noMisuse = {
	meta: {
		type: 'suggestion',
		fixable: 'code',
		messages: {
			useElementExists: 'Use select-dom\'s elementExists() instead of checking the result of $optional()',
			unnecessaryOptionalChain: '{{method}}() never returns undefined, use `{{replacement}}` instead of `?.`',
		},
		schema: [],
	},
	create(context: Readonly<TSESLint.RuleContext<NoMisuseMessageIds, never[]>>) {
		const {sourceCode} = context;
		const listeners: TSESLint.RuleListener = {};

		listeners.CallExpression = node => {
			const [argument, ...rest] = node.arguments;
			// `Boolean($optional())` is replaced as a whole, `if ($optional())` and `!$optional()` only replace the call
			const call = argument?.type === AST_NODE_TYPES.CallExpression && rest.length === 0 && isGlobalBoolean(sourceCode, node.callee)
				? argument
				: node;
			if (
				getSelectDomMethod(sourceCode, call.callee) !== '$optional'
				|| !(call !== node || isTestPosition(node) || (node.parent.type === AST_NODE_TYPES.UnaryExpression && node.parent.operator === '!'))
			) {
				return;
			}

			context.report({
				node,
				messageId: 'useElementExists',
				fix: fixWith(
					sourceCode,
					node,
					`${getMethodReference(sourceCode, 'elementExists')}(${getArgumentsText(sourceCode, call)})`,
					'elementExists',
				),
			});
		};

		listeners.MemberExpression = node => {
			if (!node.optional || node.object.type !== AST_NODE_TYPES.CallExpression) {
				return;
			}

			const method = getSelectDomMethod(sourceCode, node.object.callee);
			const token = sourceCode.getTokenAfter(node.object, {filter: token => token.value === '?.'});
			if (!method || !nonOptionalMethods.has(method) || !token) {
				return;
			}

			context.report({
				loc: token.loc,
				messageId: 'unnecessaryOptionalChain',
				data: {method, replacement: node.computed ? '[]' : '.'},
				fix: fixer => fixer.replaceText(token, node.computed ? '' : '.'),
			});
		};

		return listeners;
	},
};

const preferCountElements = {
	meta: {
		type: 'suggestion',
		fixable: 'code',
		messages: {
			useCountElements: 'Use select-dom\'s countElements() instead of $$optional().length',
			useElementExists: 'Use select-dom\'s elementExists() instead of checking the length of $$optional()',
		},
		schema: [],
	},
	create(context: Readonly<TSESLint.RuleContext<PreferCountElementsMessageIds, never[]>>) {
		const {sourceCode} = context;
		const listeners: TSESLint.RuleListener = {};

		listeners.MemberExpression = node => {
			if (
				node.computed
				|| node.optional
				|| node.property.type !== AST_NODE_TYPES.Identifier
				|| node.property.name !== 'length'
			) {
				return;
			}

			const found = getSelectDomCall(sourceCode, node.object);
			if (found?.method !== '$$optional' || hasArrayBase(found.call)) {
				return;
			}

			const callArguments = getArgumentsText(sourceCode, found.call);
			const check = getLengthCheck(node);
			if (check) {
				context.report({
					node: check.node,
					messageId: 'useElementExists',
					fix: fixWith(
						sourceCode,
						check.node,
						`${check.exists ? '' : '!'}${getMethodReference(sourceCode, 'elementExists')}(${callArguments})`,
						'elementExists',
					),
				});
				return;
			}

			context.report({
				node,
				messageId: 'useCountElements',
				fix: fixWith(
					sourceCode,
					node,
					`${getMethodReference(sourceCode, 'countElements')}(${callArguments})`,
					'countElements',
				),
			});
		};

		return listeners;
	},
};

const preferSingleElement = {
	meta: {
		type: 'suggestion',
		fixable: 'code',
		messages: {
			useSingleElement: 'Use select-dom\'s {{replacement}}() instead of {{method}}(){{accessor}}',
		},
		schema: [],
	},
	create(context: Readonly<TSESLint.RuleContext<PreferSingleElementMessageIds, never[]>>) {
		const {sourceCode} = context;
		const listeners: TSESLint.RuleListener = {};

		const check = (node: TSESTree.Node, object: TSESTree.Node, accessor: string, replacements: [string, string]) => {
			const found = getSelectDomCall(sourceCode, object);
			if (!found || hasArrayBase(found.call) || (found.method !== '$$' && found.method !== '$$optional')) {
				return;
			}

			const replacement = replacements[found.method === '$$' ? 0 : 1];
			// Keep the type arguments and arguments as they are
			const callSuffix = sourceCode.text.slice(found.call.callee.range[1], found.call.range[1]);
			context.report({
				node,
				messageId: 'useSingleElement',
				data: {replacement, method: found.method, accessor},
				fix: fixWith(sourceCode, node, `${getMethodReference(sourceCode, replacement)}${callSuffix}`, replacement),
			});
		};

		listeners.MemberExpression = node => {
			if (
				node.computed
				&& !node.optional
				&& node.property.type === AST_NODE_TYPES.Literal
				&& node.property.value === 0
			) {
				check(node, node.object, '[0]', ['$', '$optional']);
			}
		};

		listeners.CallExpression = node => {
			const {callee} = node;
			const [argument] = node.arguments;
			if (
				node.arguments.length !== 1
				|| node.optional
				|| callee.type !== AST_NODE_TYPES.MemberExpression
				|| callee.computed
				|| callee.optional
				|| callee.property.type !== AST_NODE_TYPES.Identifier
				|| callee.property.name !== 'at'
			) {
				return;
			}

			if (argument?.type === AST_NODE_TYPES.Literal && argument.value === 0) {
				check(node, callee.object, '.at(0)', ['$', '$optional']);
			} else if (
				argument?.type === AST_NODE_TYPES.UnaryExpression
				&& argument.operator === '-'
				&& argument.argument.type === AST_NODE_TYPES.Literal
				&& argument.argument.value === 1
			) {
				check(node, callee.object, '.at(-1)', ['lastElement', 'lastElementOptional']);
			}
		};

		return listeners;
	},
};

const noDeadBranch = {
	meta: {
		type: 'suggestion',
		hasSuggestions: true,
		messages: {
			deadBranch: '{{method}}() throws if nothing is found, so this check is pointless. Use {{replacement}}() if it can be missing',
			useOptional: 'Use {{replacement}}()',
		},
		schema: [],
	},
	create(context: Readonly<TSESLint.RuleContext<NoDeadBranchMessageIds, never[]>>) {
		const {sourceCode} = context;
		const listeners: TSESLint.RuleListener = {};

		const report = (call: TSESTree.CallExpression, method: string) => {
			const replacement = optionalCounterparts.get(method);
			if (!replacement) {
				return;
			}

			context.report({
				node: call,
				messageId: 'deadBranch',
				data: {method, replacement},
				suggest: [{
					messageId: 'useOptional',
					data: {replacement},
					fix: fixWith(sourceCode, call.callee, getMethodReference(sourceCode, replacement), replacement),
				}],
			});
		};

		listeners.CallExpression = node => {
			const method = getSelectDomMethod(sourceCode, node.callee);
			// `$$` is covered below, it returns an array which is always truthy
			if (method && method !== '$$' && isTestedForExistence(sourceCode, node, true)) {
				report(node, method);
			}
		};

		listeners.MemberExpression = node => {
			if (
				node.computed
				|| node.optional
				|| node.property.type !== AST_NODE_TYPES.Identifier
				|| node.property.name !== 'length'
			) {
				return;
			}

			const found = getSelectDomCall(sourceCode, node.object);
			if (found?.method === '$$' && (getLengthCheck(node) !== undefined || isTestedForExistence(sourceCode, node, false))) {
				report(found.call, found.method);
			}
		};

		return listeners;
	},
};

const noNonNullAssertion = {
	meta: {
		type: 'suggestion',
		fixable: 'code',
		messages: {
			unnecessaryNonNull: '{{method}}() never returns undefined, the non-null assertion is unnecessary',
			useThrowingMethod: 'Use {{replacement}}() instead of asserting that the result of {{method}}() is not null',
		},
		schema: [],
	},
	create(context: Readonly<TSESLint.RuleContext<NoNonNullAssertionMessageIds, never[]>>) {
		const {sourceCode} = context;
		const listeners: TSESLint.RuleListener = {};

		listeners.TSNonNullExpression = node => {
			const found = getSelectDomCall(sourceCode, node.expression);
			if (!found) {
				return;
			}

			const token = sourceCode.getLastToken(node);
			if (nonOptionalMethods.has(found.method) && token) {
				context.report({
					node,
					messageId: 'unnecessaryNonNull',
					data: {method: found.method},
					fix: fixer => fixer.remove(token),
				});
				return;
			}

			const replacement = throwingCounterparts.get(found.method);
			if (replacement) {
				const callSuffix = sourceCode.text.slice(found.call.callee.range[1], found.call.range[1]);
				context.report({
					node,
					messageId: 'useThrowingMethod',
					data: {method: found.method, replacement},
					fix: fixWith(sourceCode, node, `${getMethodReference(sourceCode, replacement)}${callSuffix}`, replacement),
				});
			}
		};

		return listeners;
	},
};

const preferSelectorArray = {
	meta: {
		type: 'suggestion',
		fixable: 'code',
		messages: {
			useArray: 'Instead of a single string, pass an array of selectors and add comments to each selector',
		},
		schema: [],
	},
	create(context: Readonly<TSESLint.RuleContext<PreferSelectorArrayMessageIds, never[]>>) {
		const {sourceCode} = context;
		const listeners: TSESLint.RuleListener = {};

		listeners.CallExpression = node => {
			const [argument] = node.arguments;
			if (
				argument?.type !== AST_NODE_TYPES.Literal
				|| typeof argument.value !== 'string'
				|| argument.value.length < 20
				|| /:has|:is|:not/.test(argument.value)
			) {
				return;
			}

			const method = getSelectDomMethod(sourceCode, node.callee);
			const selectors = splitSelectors(argument.value);
			if (!method || !selectorMethods.has(method) || selectors.length < 2 || selectors.includes('')) {
				return;
			}

			// String literals always start with their quote
			const quote = sourceCode.getText(argument).charAt(0);
			context.report({
				node: argument,
				messageId: 'useArray',
				fix: fixer => fixer.replaceText(argument, `[${selectors.map(selector => quoteString(selector, quote)).join(', ')}]`),
			});
		};

		return listeners;
	},
};

const preferSelectorString = {
	meta: {
		type: 'suggestion',
		fixable: 'code',
		messages: {
			useString: 'Use a string instead of an array with a single selector',
		},
		schema: [],
	},
	create(context: Readonly<TSESLint.RuleContext<PreferSelectorStringMessageIds, never[]>>) {
		const {sourceCode} = context;
		const listeners: TSESLint.RuleListener = {};

		listeners.CallExpression = node => {
			const [argument] = node.arguments;
			if (argument?.type !== AST_NODE_TYPES.ArrayExpression || argument.elements.length !== 1) {
				return;
			}

			const [element] = argument.elements;
			const method = getSelectDomMethod(sourceCode, node.callee);
			if (!element || element.type === AST_NODE_TYPES.SpreadElement || !method || !selectorMethods.has(method)) {
				return;
			}

			context.report({
				node: argument,
				messageId: 'useString',
				// Comments are the reason to use arrays, don't drop them
				fix: sourceCode.getCommentsInside(argument).length > 0
					? null
					: fixer => fixer.replaceText(argument, sourceCode.getText(element)),
			});
		};

		return listeners;
	},
};

const rules = {
	prefer: preferSelectDom,
	'no-misuse': noMisuse,
	'no-dead-branch': noDeadBranch,
	'no-non-null-assertion': noNonNullAssertion,
	'prefer-selector-array': preferSelectorArray,
	'prefer-selector-string': preferSelectorString,
	'prefer-count-elements': preferCountElements,
	'prefer-single-element': preferSingleElement,
};

const recommended: RecommendedConfig = {
	plugins: {},
	rules: Object.fromEntries(Object.keys(rules).map(name => [`select-dom/${name}`, 'error' as const])),
};

const plugin = {
	rules,
	configs: {recommended},
};

// The plugin must be the same object that users register, or ESLint refuses to merge the configs
recommended.plugins['select-dom'] = plugin;

export default plugin;
