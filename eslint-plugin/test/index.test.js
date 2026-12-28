import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import selectDom from 'select-dom/eslint-plugin';

describe('select-dom recommended config', () => {
	it('enables every rule as an error', () => {
		const {recommended} = selectDom.configs;
		assert.equal(recommended.plugins['select-dom'], selectDom);
		assert.deepEqual(recommended.rules, {
			'select-dom/prefer': 'error',
			'select-dom/no-misuse': 'error',
			'select-dom/selector-format': 'error',
		});
	});
});
