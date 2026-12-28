import type {TSESLint, TSESTree} from '@typescript-eslint/utils';
import {AST_NODE_TYPES} from '@typescript-eslint/utils';
import {getFixedOutput, getGlobalDocumentScope, getMemberExpression, getMethodReference, getParentSkippingChainExpression} from '../utils.js';

export type PreferSelectDomRuleOptions = {
	allowReadabilityExceptions?: boolean;
};

type MessageIds = 'useSelectDom';
type Options = [PreferSelectDomRuleOptions?];

const querySelectorListener = 'CallExpression[callee.type=MemberExpression]:matches([callee.property.name=querySelector], [callee.property.name=querySelectorAll])';
const closestListener = 'CallExpression[callee.type=MemberExpression][callee.property.name=closest]';

export const preferSelectDom = {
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
