import type {TSESLint, TSESTree} from '@typescript-eslint/utils';
import {AST_NODE_TYPES} from '@typescript-eslint/utils';
import {fixWith, getArgumentsText, getLengthCheck, getMethodReference, getSelectDomCall, getSelectDomMethod, hasArrayBase, isGlobalBoolean, isLengthAccess, isTestPosition, isTestedForExistence, nonOptionalMethods, optionalCounterparts, throwingCounterparts} from '../utils.js';

type NoMisuseMessageIds =
	| 'useElementExists'
	| 'useElementExistsForLength'
	| 'useCountElements'
	| 'useSingleElement'
	| 'unnecessaryOptionalChain'
	| 'unnecessaryNonNull'
	| 'useThrowingMethod'
	| 'deadBranch'
	| 'useOptional';

export const noMisuse = {
	meta: {
		type: 'problem',
		fixable: 'code',
		hasSuggestions: true,
		messages: {
			useElementExists: 'Use select-dom\'s elementExists() instead of checking the result of $optional()',
			useElementExistsForLength: 'Use select-dom\'s elementExists() instead of checking the length of $$optional()',
			useCountElements: 'Use select-dom\'s countElements() instead of $$optional().length',
			useSingleElement: 'Use select-dom\'s {{replacement}}() instead of {{method}}(){{accessor}}',
			unnecessaryOptionalChain: '{{method}}() never returns undefined, use `{{replacement}}` instead of `?.`',
			unnecessaryNonNull: '{{method}}() never returns undefined, the non-null assertion is unnecessary',
			useThrowingMethod: 'Use {{replacement}}() instead of asserting that the result of {{method}}() is not null',
			deadBranch: '{{method}}() throws if nothing is found, so this check is pointless. Use {{replacement}}() if it can be missing',
			useOptional: 'Use {{replacement}}()',
		},
		schema: [],
	},
	create(context: Readonly<TSESLint.RuleContext<NoMisuseMessageIds, never[]>>) {
		const {sourceCode} = context;
		const listeners: TSESLint.RuleListener = {};

		// `Boolean($optional())`, `!$optional()` and `if ($optional())`
		const checkElementExists = (node: TSESTree.CallExpression) => {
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

		// `$()?.foo`
		const checkOptionalChain = (node: TSESTree.MemberExpression) => {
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

		// `$$optional().length` and `$$optional().length > 0`
		const checkLength = (node: TSESTree.MemberExpression) => {
			const found = getSelectDomCall(sourceCode, node.object);
			if (!isLengthAccess(node) || found?.method !== '$$optional' || hasArrayBase(found.call)) {
				return;
			}

			const callArguments = getArgumentsText(sourceCode, found.call);
			const check = getLengthCheck(node);
			if (check) {
				context.report({
					node: check.node,
					messageId: 'useElementExistsForLength',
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

		// `$$()[0]`, `$$().at(0)` and `$$().at(-1)`
		const checkSingleElement = (node: TSESTree.Node, object: TSESTree.Node, accessor: string, replacements: [string, string]) => {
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

		const checkFirstElement = (node: TSESTree.MemberExpression) => {
			if (
				node.computed
				&& !node.optional
				&& node.property.type === AST_NODE_TYPES.Literal
				&& node.property.value === 0
			) {
				checkSingleElement(node, node.object, '[0]', ['$', '$optional']);
			}
		};

		const checkAt = (node: TSESTree.CallExpression) => {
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
				checkSingleElement(node, callee.object, '.at(0)', ['$', '$optional']);
			} else if (
				argument?.type === AST_NODE_TYPES.UnaryExpression
				&& argument.operator === '-'
				&& argument.argument.type === AST_NODE_TYPES.Literal
				&& argument.argument.value === 1
			) {
				checkSingleElement(node, callee.object, '.at(-1)', ['lastElement', 'lastElementOptional']);
			}
		};

		// `$() ?? fallback`, `if (!$())` and `$$().length === 0`
		const reportDeadBranch = (call: TSESTree.CallExpression, method: string) => {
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

		const checkDeadCall = (node: TSESTree.CallExpression) => {
			const method = getSelectDomMethod(sourceCode, node.callee);
			// `$$` is covered by `checkDeadLength`, it returns an array which is always truthy
			if (method && method !== '$$' && isTestedForExistence(sourceCode, node, true)) {
				reportDeadBranch(node, method);
			}
		};

		const checkDeadLength = (node: TSESTree.MemberExpression) => {
			const found = getSelectDomCall(sourceCode, node.object);
			if (
				isLengthAccess(node)
				&& found?.method === '$$'
				&& (getLengthCheck(node) !== undefined || isTestedForExistence(sourceCode, node, false))
			) {
				reportDeadBranch(found.call, found.method);
			}
		};

		// `$()!` and `$optional()!`
		const checkNonNull = (node: TSESTree.TSNonNullExpression) => {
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

		listeners.CallExpression = node => {
			checkElementExists(node);
			checkAt(node);
			checkDeadCall(node);
		};

		listeners.MemberExpression = node => {
			checkOptionalChain(node);
			checkLength(node);
			checkFirstElement(node);
			checkDeadLength(node);
		};

		listeners.TSNonNullExpression = checkNonNull;

		return listeners;
	},
};
