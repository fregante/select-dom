import {preferSelectDom} from './eslint-plugin/rules/prefer.js';
import {noMisuse} from './eslint-plugin/rules/no-misuse.js';
import {selectorFormat} from './eslint-plugin/rules/selector-format.js';

export type {PreferSelectDomRuleOptions} from './eslint-plugin/rules/prefer.js';

type RecommendedConfig = {
	plugins: Record<string, unknown>;
	rules: Record<string, 'error'>;
};

const rules = {
	prefer: preferSelectDom,
	'no-misuse': noMisuse,
	'selector-format': selectorFormat,
};

const recommended: RecommendedConfig = {
	plugins: {},
	rules: Object.fromEntries(Object.keys(rules).map(name => [`select-dom/${name}`, 'error' as const])),
};

const plugin = {
	rules,
	configs: {recommended},
};

recommended.plugins['select-dom'] = plugin;

export default plugin;
