import {escape} from 'lodash';
import type {IArticle, IContentProfile} from 'superdesk-api';
import type {IAIActionType} from 'apps/ai-studio/interfaces';
import {isFieldEnabledInProfile} from 'apps/ai-studio/helpers/field-options';
import type {IAIActionGroup, IAvailableAIAction} from './interfaces';

/** Items the server can not run actions on: it looks items up in `archive` only */
const UNSUPPORTED_ITEM_TYPES = ['legal_archive', 'archived', 'externalsource'];

export function canRunActionsOn(article: IArticle): boolean {
    return !UNSUPPORTED_ITEM_TYPES.includes(article._type ?? '');
}

/** Groups follow this order; types the client does not know yet go last */
const ACTION_TYPE_ORDER: Array<IAIActionType> = ['suggestion', 'summary', 'rewrite', 'translation'];

/** Built-in text fields stored as plain text; the other built-in ones and custom text fields hold HTML */
const PLAIN_TEXT_FIELDS = ['headline', 'slugline', 'description_text', 'ednote'];

const BUILT_IN_TEXT_FIELDS = [...PLAIN_TEXT_FIELDS, 'abstract', 'body_html'];

function getTypeRank(actionType: string): number {
    const index = ACTION_TYPE_ORDER.indexOf(actionType as IAIActionType);

    return index === -1 ? ACTION_TYPE_ORDER.length : index;
}

/** Actions grouped by type, sorted by name inside each group */
export function groupActions(actions: Array<IAvailableAIAction>): Array<IAIActionGroup> {
    const groups = new Map<IAIActionType, Array<IAvailableAIAction>>();

    for (const action of actions) {
        groups.set(action.action_type, [...(groups.get(action.action_type) ?? []), action]);
    }

    return Array.from(groups.entries())
        .sort(([a], [b]) => getTypeRank(a) - getTypeRank(b) || a.localeCompare(b))
        .map(([actionType, items]) => ({
            actionType,
            actions: [...items].sort((a, b) => a.name.localeCompare(b.name, undefined, {sensitivity: 'base'})),
        }));
}

export function isBuiltInField(fieldId: string): boolean {
    return BUILT_IN_TEXT_FIELDS.includes(fieldId);
}

function getFieldValue(article: IArticle, fieldId: string): unknown {
    return isBuiltInField(fieldId) ? article[fieldId] : article.extra?.[fieldId];
}

/** Text of the input fields as the article holds them, for the run request */
export function getInputFields(article: IArticle, inputFields: Array<string>): {[fieldId: string]: string} {
    const fields: {[fieldId: string]: string} = {};

    for (const fieldId of inputFields) {
        const value = getFieldValue(article, fieldId);

        if (typeof value === 'string') {
            fields[fieldId] = value;
        }
    }

    return fields;
}

/** Answers are plain text; HTML fields get one paragraph per line */
export function toStoredValue(fieldId: string, text: string): string {
    if (PLAIN_TEXT_FIELDS.includes(fieldId)) {
        return text;
    }

    return text
        .split(/\n+/)
        .map((line) => line.trim())
        .filter((line) => line !== '')
        .map((line) => `<p>${escape(line)}</p>`)
        .join('');
}

/** The change that writes `value` to the field, custom fields being kept under `extra` */
export function getFieldPatch(article: IArticle, fieldId: string, value: string): Partial<IArticle> {
    if (isBuiltInField(fieldId)) {
        return {[fieldId]: value};
    }

    return {extra: {...(article.extra ?? {}), [fieldId]: value}};
}

/** Without a known profile the field is assumed to be there, so Apply is not blocked for nothing */
export function isOutputFieldAvailable(profile: IContentProfile | null | undefined, fieldId: string): boolean {
    return profile == null || isFieldEnabledInProfile(profile, fieldId);
}
