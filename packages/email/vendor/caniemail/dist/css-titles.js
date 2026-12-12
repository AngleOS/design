/* eslint-disable func-names */
import { getFeatures } from './features.js';
import { fromTitleEntries, getTitleMatches } from './helpers.js';
const features = getFeatures().css;
const keys = [...features.keys()];
const propertyNameRegex = /^[a-z-]+$/;
const propertyTitleValues = {
    'block-size & inline-size': ['block-size', 'inline-size'],
    'border-inline & border-block': ['border-inline', 'border-block'],
    'border-inline & border-block individual logical properties': [
        'border-block-end',
        'border-block-start',
        'border-inline-end',
        'border-inline-start'
    ],
    'border-inline & border-block longhand properties': [
        'border-block-color',
        'border-block-style',
        'border-block-width',
        'border-inline-color',
        'border-inline-style',
        'border-inline-width'
    ],
    'border-radius logical properties': [
        'border-end-end-radius',
        'border-end-start-radius',
        'border-start-end-radius',
        'border-start-start-radius'
    ],
    'color-scheme CSS property': ['color-scheme'],
    'css column properties': [
        'column-count',
        'column-fill',
        'column-gap',
        'column-rule',
        'column-rule-color',
        'column-rule-style',
        'column-rule-width',
        'column-span',
        'column-width',
        'columns'
    ],
    'gap, column-gap, row-gap': ['column-gap', 'gap', 'row-gap'],
    'grid-template-* properties': [
        'grid-template',
        'grid-template-areas',
        'grid-template-columns',
        'grid-template-rows'
    ],
    'margin-block-start & margin-block-end': ['margin-block-end', 'margin-block-start'],
    'margin-inline & margin-block': ['margin-block', 'margin-inline'],
    'margin-inline-start & margin-inline-end': ['margin-inline-end', 'margin-inline-start'],
    'padding-block-start & padding-block-end': ['padding-block-end', 'padding-block-start'],
    'padding-inline & padding-block': ['padding-block', 'padding-inline'],
    'padding-inline-start & padding-inline-end': ['padding-inline-end', 'padding-inline-start']
};
const propertyValueTitleValues = {
    'fit-content, min-content, max-content': ['fit-content', 'max-content', 'min-content'],
    'system-ui, ui-serif, ui-sans-serif, ui-rounded, ui-monospace': [
        'system-ui',
        'ui-monospace',
        'ui-rounded',
        'ui-sans-serif',
        'ui-serif'
    ]
};
export const atRuleTitles = fromTitleEntries(keys.map((title) => {
    if (!title.startsWith('@'))
        return void 0;
    return { title, value: title.replace(/^@/, '') };
}));
export const functionTitles = fromTitleEntries(keys.map((title) => {
    if (title.startsWith(':'))
        return void 0;
    if (title === 'CSS Variables (Custom Properties)') {
        return {
            title,
            value: 'var'
        };
    }
    if (!title.includes('()'))
        return void 0;
    const matches = /([a-z-]+)\(\)/.exec(title);
    if (matches === null) {
        throw new Error(`Could not determine function name in ${title}`);
    }
    return { title, value: matches[1] };
}));
export const keywordTitles = fromTitleEntries(keys.map((title) => {
    if (!title.includes(' keyword'))
        return void 0;
    return {
        title,
        value: title.replace(/ keyword$/, '')
    };
}));
export const propertyValuePairTitles = fromTitleEntries(keys.map((title) => {
    const matches = /([a-z-]+):\s*([a-z-]+)/.exec(title);
    if (matches === null)
        return void 0;
    return { title, value: [matches[1], matches[2]] };
}));
// Map of property titles to the properties they support
export const propertyTitles = fromTitleEntries(keys.map((title) => {
    if (propertyTitleValues[title])
        return { title, value: propertyTitleValues[title] };
    if (title === 'left, right, top, bottom') {
        return {
            title,
            value: ['left', 'right', 'top', 'bottom']
        };
    }
    const trimmedTitle = title
        .trim()
        .replace(/ shorthand$/, '')
        .replace(/ property$/, '');
    if (propertyNameRegex.test(trimmedTitle))
        return { title, value: [trimmedTitle] };
    return void 0;
}));
export const unitTitles = fromTitleEntries(keys.map((title) => {
    if (!title.endsWith(' unit'))
        return void 0;
    return { title, value: title.replace(/ unit$/, '') };
}));
export const getMatchingPropertyValuePairTitles = ({ propertyName, propertyValue }) => getTitleMatches(propertyValuePairTitles, '', (value) => value[0] === propertyName && value[1] === propertyValue);
export const getMatchingAtRuleTitles = ({ atRules }) => getTitleMatches(atRuleTitles, atRules);
export const getMatchingFunctionTitles = ({ propertyValue }) => {
    const matchingFunctionNames = [];
    // Match `<function>(` (e.g. `max(`, `calc(`)
    const valueFunctionNames = new Set([...propertyValue.matchAll(/([a-z-]+)\(/g)].map((match) => match[1]));
    for (const [functionName, functionTitle] of Object.entries(functionTitles)) {
        if (valueFunctionNames.has(functionName)) {
            matchingFunctionNames.push(functionTitle);
        }
        valueFunctionNames.delete(functionName);
    }
    return matchingFunctionNames;
};
export const getMatchingKeywordTitles = ({ propertyValue }) => getTitleMatches(keywordTitles, propertyValue);
export const getMatchingPropertyTitles = ({ propertyName }) => getTitleMatches(propertyTitles, propertyName, (values) => values.some((value) => value === propertyName || propertyName.startsWith(`${value}-`)));
export const getMatchingPropertyValueTitles = ({ propertyValue }) => getTitleMatches(propertyValueTitleValues, propertyValue, (values) => values.some((value) => new RegExp(`(^|[\\s,])${value}([\\s,]|$)`).test(propertyValue)));
export const getMatchingUnitTitles = ({ propertyValue }) => getTitleMatches(unitTitles, propertyValue, (value) => {
    if (value === 'initial') {
        return /\binitial\b/.test(propertyValue);
    }
    return new RegExp(`\\d${value}`).test(propertyValue);
});
