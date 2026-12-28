import selectDom from 'select-dom/eslint-plugin';
import {ruleTester} from './helpers.js';

ruleTester.run('select-dom/selector-format', selectDom.rules['selector-format'], {
	valid: [
		'import {$} from \'select-dom\';\n$(\'.a, .b\');',
		'import {$} from \'select-dom\';\n$(\'.long-selector-a .long-selector-b\');',
		'import {$} from \'select-dom\';\n$(\'.long-selector-a:not(.x), .long-selector-b\');',
		'import {$} from \'select-dom\';\n$(\'[data-x="a,b,c,d,e,f,g,h,i,j,k"]\');',
		'import {$} from \'select-dom\';\n$(\'.long-selector-a, \');',
		'import {$} from \'select-dom\';\n$([\'.long-selector-a\', \'.long-selector-b\']);',
		'$(\'.long-selector-a, .long-selector-b\');',
		'import {$} from \'select-dom\';\nfoo(\'.long-selector-a, .long-selector-b\');',
		'import {$} from \'select-dom\';\n$(\'.item\');',
		'import {$} from \'select-dom\';\n$([\'.a\', \'.b\']);',
		'import {$} from \'select-dom\';\n$([...selectors]);',
		'import {$} from \'select-dom\';\n$([]);',
		'$([\'.item\']);',
		'import {$} from \'select-dom\';\nfoo([\'.item\']);',
	],
	invalid: [
		{
			code: 'import {$} from \'select-dom\';\n$(\'.long-selector-a, .long-selector-b\');',
			errors: [{messageId: 'useArray'}],
			output: 'import {$} from \'select-dom\';\n$([\'.long-selector-a\', \'.long-selector-b\']);',
		},
		{
			code: 'import {$$optional} from \'select-dom\';\n$$optional(".long-selector-a,.long-selector-b , .c", element);',
			errors: [{messageId: 'useArray'}],
			output: 'import {$$optional} from \'select-dom\';\n$$optional([".long-selector-a", ".long-selector-b", ".c"], element);',
		},
		{
			code: 'import {$} from \'select-dom\';\n$(\'[data-x="a,b"], .long-selector-b\');',
			errors: [{messageId: 'useArray'}],
			output: 'import {$} from \'select-dom\';\n$([\'[data-x="a,b"]\', \'.long-selector-b\']);',
		},
		{
			code: 'import {$} from \'select-dom\';\n$(\'.long-selector-a, [title=\\\'a, b\\\']\');',
			errors: [{messageId: 'useArray'}],
			output: 'import {$} from \'select-dom\';\n$([\'.long-selector-a\', \'[title=\\\'a, b\\\']\']);',
		},
		{
			code: 'import * as selectDom from \'select-dom\';\nselectDom.elementExists(\'.long-selector-a, .long-selector-b\');',
			errors: [{messageId: 'useArray'}],
			output: 'import * as selectDom from \'select-dom\';\nselectDom.elementExists([\'.long-selector-a\', \'.long-selector-b\']);',
		},
		{
			code: 'import {$} from \'select-dom\';\n$([\'.item\']);',
			errors: [{messageId: 'useString'}],
			output: 'import {$} from \'select-dom\';\n$(\'.item\');',
		},
		{
			code: 'import {$$} from \'select-dom\';\n$$([\'.item\'], element);',
			errors: [{messageId: 'useString'}],
			output: 'import {$$} from \'select-dom\';\n$$(\'.item\', element);',
		},
		{
			code: 'import {closestElement} from \'select-dom\';\nclosestElement([".item"], element);',
			errors: [{messageId: 'useString'}],
			output: 'import {closestElement} from \'select-dom\';\nclosestElement(".item", element);',
		},
		{
			code: 'import {$} from \'select-dom\';\n$([\n\t// Comment\n\t\'.item\',\n]);',
			errors: [{messageId: 'useString'}],
			output: null,
		},
	],
});
