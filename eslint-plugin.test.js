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

ruleTester.run('select-dom/no-misuse', selectDom.rules['no-misuse'], {
	valid: [
		'import {$optional} from \'select-dom\';\nconst found = $optional(\'.item\');',
		'import {$optional} from \'select-dom\';\n$optional(\'.item\')?.textContent;',
		'import {$} from \'select-dom\';\n$(\'.item\').textContent;',
		'Boolean($optional(\'.item\'));',
		'$(\'.item\')?.textContent;',
		'import {$optional} from \'select-dom\';\nconst Boolean = String;\nBoolean($optional(\'.item\'));',
		'import {$optional} from \'select-dom\';\nfunction test($optional) {\n\treturn Boolean($optional(\'.item\'));\n}',
	],
	invalid: [
		{
			code: 'import {$optional} from \'select-dom\';\nBoolean($optional(\'.item\'));',
			errors: [{messageId: 'useElementExists'}],
			output: 'import {$optional, elementExists} from \'select-dom\';\nelementExists(\'.item\');',
		},
		{
			code: 'import {$optional} from \'select-dom\';\nBoolean($optional(\'.item\', element));',
			errors: [{messageId: 'useElementExists'}],
			output: 'import {$optional, elementExists} from \'select-dom\';\nelementExists(\'.item\', element);',
		},
		{
			code: 'import * as selectDom from \'select-dom\';\nBoolean(selectDom.$optional(\'.item\'));',
			errors: [{messageId: 'useElementExists'}],
			output: 'import * as selectDom from \'select-dom\';\nselectDom.elementExists(\'.item\');',
		},
		{
			code: 'import {$optional as optional, elementExists as exists} from \'select-dom\';\nBoolean(optional(\'.item\'));',
			errors: [{messageId: 'useElementExists'}],
			output: 'import {$optional as optional, elementExists as exists} from \'select-dom\';\nexists(\'.item\');',
		},
		{
			code: 'import {$} from \'select-dom\';\n$(\'.item\')?.textContent;',
			errors: [{messageId: 'unnecessaryOptionalChain'}],
			output: 'import {$} from \'select-dom\';\n$(\'.item\').textContent;',
		},
		{
			code: 'import {$ as select} from \'select-dom\';\nselect(\'.item\')?.textContent;',
			errors: [{messageId: 'unnecessaryOptionalChain'}],
			output: 'import {$ as select} from \'select-dom\';\nselect(\'.item\').textContent;',
		},
		{
			code: 'import {$$} from \'select-dom\';\n$$(\'.item\')?.[0];',
			errors: [{messageId: 'unnecessaryOptionalChain'}],
			output: 'import {$$} from \'select-dom\';\n$$(\'.item\')[0];',
		},
		{
			code: 'import * as selectDom from \'select-dom\';\nselectDom.closestElement(\'form\', button)?.id;',
			errors: [{messageId: 'unnecessaryOptionalChain'}],
			output: 'import * as selectDom from \'select-dom\';\nselectDom.closestElement(\'form\', button).id;',
		},
		{
			code: 'import {lastElement} from \'select-dom\';\nlastElement(\'.item\')?.parentElement?.id;',
			errors: [{messageId: 'unnecessaryOptionalChain'}],
			output: 'import {lastElement} from \'select-dom\';\nlastElement(\'.item\').parentElement?.id;',
		},
	],
});
