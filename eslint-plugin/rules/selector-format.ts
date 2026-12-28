import type {TSESLint} from '@typescript-eslint/utils';
import {AST_NODE_TYPES} from '@typescript-eslint/utils';
import {getSelectDomMethod, quoteString, selectorMethods, splitSelectors} from '../utils.js';

type SelectorFormatMessageIds = 'useArray' | 'useString';

export const selectorFormat = {
	meta: {
		type: 'suggestion',
		fixable: 'code',
		messages: {
			useArray: 'Instead of a single string, pass an array of selectors and add comments to each selector',
			useString: 'Use a string instead of an array with a single selector',
		},
		schema: [],
	},
	create(context: Readonly<TSESLint.RuleContext<SelectorFormatMessageIds, never[]>>) {
		const {sourceCode} = context;
		const listeners: TSESLint.RuleListener = {};

		listeners.CallExpression = node => {
			const [argument] = node.arguments;
			const method = getSelectDomMethod(sourceCode, node.callee);
			if (!argument || !method || !selectorMethods.has(method)) {
				return;
			}

			if (argument.type === AST_NODE_TYPES.ArrayExpression) {
				const [element, ...rest] = argument.elements;
				if (!element || rest.length > 0 || element.type === AST_NODE_TYPES.SpreadElement) {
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
				return;
			}

			if (
				argument.type !== AST_NODE_TYPES.Literal
				|| typeof argument.value !== 'string'
				|| argument.value.length < 20
				|| /:has|:is|:not/.test(argument.value)
			) {
				return;
			}

			const selectors = splitSelectors(argument.value);
			if (selectors.length < 2 || selectors.includes('')) {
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
