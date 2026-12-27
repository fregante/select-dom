import assert from 'node:assert/strict';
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
			code: 'import {$$optional} from \'select-dom\';\n$$optional(\'.item\')?.length;',
			errors: [{messageId: 'unnecessaryOptionalChain'}],
			output: 'import {$$optional} from \'select-dom\';\n$$optional(\'.item\').length;',
		},
		{
			code: 'import {lastElement} from \'select-dom\';\nlastElement(\'.item\')?.parentElement?.id;',
			errors: [{messageId: 'unnecessaryOptionalChain'}],
			output: 'import {lastElement} from \'select-dom\';\nlastElement(\'.item\').parentElement?.id;',
		},
	],
});

ruleTester.run('select-dom/prefer-count-elements', selectDom.rules['prefer-count-elements'], {
	valid: [
		'import {$$optional} from \'select-dom\';\nconst items = $$optional(\'.item\');',
		'import {$$} from \'select-dom\';\n$$(\'.item\').length;',
		'$$optional(\'.item\').length;',
		'import {$$optional} from \'select-dom\';\n$$optional(\'.item\', [first, second]).length;',
		'import {$$optional} from \'select-dom\';\nitems.length;',
	],
	invalid: [
		{
			code: 'import {$$optional} from \'select-dom\';\n$$optional(\'.item\').length;',
			errors: [{messageId: 'useCountElements'}],
			output: 'import {$$optional, countElements} from \'select-dom\';\ncountElements(\'.item\');',
		},
		{
			code: 'import {$$optional} from \'select-dom\';\n$$optional(\'.item\', element).length;',
			errors: [{messageId: 'useCountElements'}],
			output: 'import {$$optional, countElements} from \'select-dom\';\ncountElements(\'.item\', element);',
		},
		{
			code: 'import {$$optional} from \'select-dom\';\n$$optional(\'.item\').length > 1;',
			errors: [{messageId: 'useCountElements'}],
			output: 'import {$$optional, countElements} from \'select-dom\';\ncountElements(\'.item\') > 1;',
		},
		{
			code: 'import * as selectDom from \'select-dom\';\nselectDom.$$optional(\'.item\').length;',
			errors: [{messageId: 'useCountElements'}],
			output: 'import * as selectDom from \'select-dom\';\nselectDom.countElements(\'.item\');',
		},
		{
			code: 'import {$$optional as all, countElements as count} from \'select-dom\';\nall(\'.item\').length;',
			errors: [{messageId: 'useCountElements'}],
			output: 'import {$$optional as all, countElements as count} from \'select-dom\';\ncount(\'.item\');',
		},
		...[
			['> 0', ''],
			['>= 1', ''],
			['!== 0', ''],
			['!= 0', ''],
			['=== 0', '!'],
			['== 0', '!'],
			['< 1', '!'],
			['<= 0', '!'],
		].map(([check, negation]) => ({
			code: `import {$$optional} from 'select-dom';\nif ($$optional('.item').length ${check}) {}`,
			errors: [{messageId: 'useElementExists'}],
			output: `import {$$optional, elementExists} from 'select-dom';\nif (${negation}elementExists('.item')) {}`,
		})),
	],
});

ruleTester.run('select-dom/prefer-single-element', selectDom.rules['prefer-single-element'], {
	valid: [
		'import {$$} from \'select-dom\';\n$$(\'.item\')[1];',
		'import {$$} from \'select-dom\';\n$$(\'.item\').at(1);',
		'import {$$} from \'select-dom\';\n$$(\'.item\').at(-2);',
		'import {$$} from \'select-dom\';\n$$(\'.item\', [first, second])[0];',
		'import {$$} from \'select-dom\';\nconst [first] = $$(\'.item\');',
		'$$(\'.item\')[0];',
		'import {$$optional} from \'select-dom\';\nitems[0];',
	],
	invalid: [
		{
			code: 'import {$$} from \'select-dom\';\n$$(\'.item\')[0];',
			errors: [{messageId: 'useSingleElement'}],
			output: 'import {$$, $} from \'select-dom\';\n$(\'.item\');',
		},
		{
			code: 'import {$$optional} from \'select-dom\';\n$$optional(\'.item\', element)[0];',
			errors: [{messageId: 'useSingleElement'}],
			output: 'import {$$optional, $optional} from \'select-dom\';\n$optional(\'.item\', element);',
		},
		{
			code: 'import {$$} from \'select-dom\';\n$$(\'.item\').at(0);',
			errors: [{messageId: 'useSingleElement'}],
			output: 'import {$$, $} from \'select-dom\';\n$(\'.item\');',
		},
		{
			code: 'import {$$} from \'select-dom\';\n$$(\'.item\').at(-1);',
			errors: [{messageId: 'useSingleElement'}],
			output: 'import {$$, lastElement} from \'select-dom\';\nlastElement(\'.item\');',
		},
		{
			code: 'import {$$optional} from \'select-dom\';\n$$optional(\'.item\').at(-1)?.id;',
			errors: [{messageId: 'useSingleElement'}],
			output: 'import {$$optional, lastElementOptional} from \'select-dom\';\nlastElementOptional(\'.item\')?.id;',
		},
		{
			code: 'import {$$} from \'select-dom\';\n$$<HTMLDivElement>(\'.item\')[0];',
			errors: [{messageId: 'useSingleElement'}],
			output: 'import {$$, $} from \'select-dom\';\n$<HTMLDivElement>(\'.item\');',
		},
		{
			code: 'import * as selectDom from \'select-dom\';\nselectDom.$$(\'.item\')[0];',
			errors: [{messageId: 'useSingleElement'}],
			output: 'import * as selectDom from \'select-dom\';\nselectDom.$(\'.item\');',
		},
		{
			code: 'import {$$ as all, $ as one} from \'select-dom\';\nall(\'.item\')[0];',
			errors: [{messageId: 'useSingleElement'}],
			output: 'import {$$ as all, $ as one} from \'select-dom\';\none(\'.item\');',
		},
	],
});

const deadBranch = (code, replacement, output) => ({
	code: `import {$, $$, lastElement, $closest} from 'select-dom';\n${code}`,
	errors: [{messageId: 'deadBranch', suggestions: [{messageId: 'useOptional', output: `import {$, $$, lastElement, $closest, ${replacement}} from 'select-dom';\n${output}`}]}],
	output: null,
});

ruleTester.run('select-dom/no-dead-branch', selectDom.rules['no-dead-branch'], {
	valid: [
		'import {$optional} from \'select-dom\';\n$optional(\'.item\') ?? fallback;',
		'import {$optional} from \'select-dom\';\nif ($optional(\'.item\')) {}',
		'import {$} from \'select-dom\';\nconst element = $(\'.item\');',
		'import {$} from \'select-dom\';\n$(\'.item\').textContent || fallback;',
		'import {$} from \'select-dom\';\nfoo($(\'.item\'));',
		'import {$} from \'select-dom\';\n$(\'.item\') === element;',
		'import {$$} from \'select-dom\';\nconst count = $$(\'.item\').length;',
		'import {$$} from \'select-dom\';\n$$(\'.item\').length > 1;',
		'import {$$optional} from \'select-dom\';\nif ($$optional(\'.item\').length) {}',
		'$(\'.item\') ?? fallback;',
		'$$(\'.item\').length === 0;',
	],
	invalid: [
		deadBranch('$(\'.item\') ?? fallback;', '$optional', '$optional(\'.item\') ?? fallback;'),
		deadBranch('$(\'.item\') || fallback;', '$optional', '$optional(\'.item\') || fallback;'),
		deadBranch('$(\'.item\') && other();', '$optional', '$optional(\'.item\') && other();'),
		deadBranch('if ($(\'.item\')) {}', '$optional', 'if ($optional(\'.item\')) {}'),
		deadBranch('$(\'.item\') ? 1 : 2;', '$optional', '$optional(\'.item\') ? 1 : 2;'),
		deadBranch('if (!$(\'.item\')) {}', '$optional', 'if (!$optional(\'.item\')) {}'),
		deadBranch('Boolean($(\'.item\'));', '$optional', 'Boolean($optional(\'.item\'));'),
		deadBranch('$(\'.item\') === undefined;', '$optional', '$optional(\'.item\') === undefined;'),
		deadBranch('null !== $(\'.item\');', '$optional', 'null !== $optional(\'.item\');'),
		deadBranch('$(\'.item\', element) == null;', '$optional', '$optional(\'.item\', element) == null;'),
		deadBranch('lastElement(\'.item\') ?? fallback;', 'lastElementOptional', 'lastElementOptional(\'.item\') ?? fallback;'),
		deadBranch('$closest(\'.item\', element) ?? fallback;', '$closestOptional', '$closestOptional(\'.item\', element) ?? fallback;'),
		deadBranch('$$(\'.item\').length === 0;', '$$optional', '$$optional(\'.item\').length === 0;'),
		deadBranch('$$(\'.item\').length > 0;', '$$optional', '$$optional(\'.item\').length > 0;'),
		deadBranch('if ($$(\'.item\').length) {}', '$$optional', 'if ($$optional(\'.item\').length) {}'),
		deadBranch('!$$(\'.item\').length;', '$$optional', '!$$optional(\'.item\').length;'),
		{
			code: 'import * as selectDom from \'select-dom\';\nselectDom.$(\'.item\') ?? fallback;',
			errors: [{messageId: 'deadBranch', suggestions: [{messageId: 'useOptional', output: 'import * as selectDom from \'select-dom\';\nselectDom.$optional(\'.item\') ?? fallback;'}]}],
			output: null,
		},
	],
});

describe('select-dom recommended config', () => {
	it('enables every rule as an error', () => {
		const {recommended} = selectDom.configs;
		assert.equal(recommended.plugins['select-dom'], selectDom);
		assert.deepEqual(recommended.rules, {
			'select-dom/prefer': 'error',
			'select-dom/no-misuse': 'error',
			'select-dom/no-dead-branch': 'error',
			'select-dom/prefer-count-elements': 'error',
			'select-dom/prefer-single-element': 'error',
		});
	});
});
