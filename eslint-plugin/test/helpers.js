import {fileURLToPath} from 'node:url';
import {describe, it} from 'node:test';
import {RuleTester} from 'eslint';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

export const ruleTester = new RuleTester({
	parser: fileURLToPath(import.meta.resolve('@typescript-eslint/parser')),
	parserOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module',
	},
});
