import {fileURLToPath} from 'node:url';
import {describe, it} from 'node:test';
import {RuleTester} from 'eslint';
import selectDom from './eslint-plugin.js';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const ruleTester = new RuleTester({
	parser: fileURLToPath(import.meta.resolve('@typescript-eslint/parser')),
	parserOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module',
	},
});

ruleTester.run('select-dom/prefer', selectDom.rules.prefer, {
	valid: [
		{
			code: 'import {$} from \'select-dom\';\n$(\'.item\');',
		},
		{
			code: 'element.firstChild.querySelector(\'.item\');',
			options: [{allowReadabilityExceptions: true}],
		},
	],
	invalid: [
		{
			code: 'document.querySelector(\'.item\');',
			errors: [{messageId: 'useSelectDom'}],
			output: 'import {$} from \'select-dom\';\n$(\'.item\');',
		},
		{
			code: 'import {$optional} from \'select-dom\';\ndocument.querySelector(\'.item\');',
			errors: [{messageId: 'useSelectDom'}],
			output: 'import {$optional, $} from \'select-dom\';\n$(\'.item\');',
		},
		{
			code: 'import * as selectDom from \'select-dom\';\ndocument.querySelector(\'.item\');',
			errors: [{messageId: 'useSelectDom'}],
			output: 'import * as selectDom from \'select-dom\';\nselectDom.$(\'.item\');',
		},
		{
			code: 'import {$ as select$} from \'select-dom\';\ndocument.querySelector(\'.item\');',
			errors: [{messageId: 'useSelectDom'}],
			output: 'import {$ as select$} from \'select-dom\';\nselect$(\'.item\');',
		},
		{
			code: 'const document = root;\ndocument.querySelector(\'.item\');',
			errors: [{messageId: 'useSelectDom'}],
			output: 'import {$} from \'select-dom\';\nconst document = root;\n$(\'.item\', document);',
		},
		{
			code: 'button.closest(\'form\')!;',
			errors: [{messageId: 'useSelectDom'}],
			output: 'import {closestElement} from \'select-dom\';\nclosestElement(\'form\', button);',
		},
		{
			code: 'import {closestElementOptional} from \'select-dom\';\nbutton.closest(\'form\');',
			errors: [{messageId: 'useSelectDom'}],
			output: 'import {closestElementOptional} from \'select-dom\';\nclosestElementOptional(\'form\', button);',
		},
	],
});
