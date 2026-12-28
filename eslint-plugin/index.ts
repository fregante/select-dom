import {preferSelectDom} from './rules/prefer.js';
import {noMisuse} from './rules/no-misuse.js';
import {selectorFormat} from './rules/selector-format.js';

export type {PreferSelectDomRuleOptions} from './rules/prefer.js';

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
