import {escape} from 'lodash';
import type {IArticle, IContentProfile} from 'superdesk-api';
import type {IAIActionType} from 'apps/ai-studio/interfaces';
import {isFieldEnabledInProfile} from 'apps/ai-studio/helpers/field-options';
import type {IAIActionGroup, IAIActionsWidgetState, IAvailableAIAction, IRunState} from './interfaces';

/**
 * The state the widget had before it was mounted again (pinned, unpinned, full view), or a fresh
 * one. Requests that were in flight then can not land any more, so they are dropped.
 */
export function getInitialWidgetState(saved: unknown): IAIActionsWidgetState {
    const fresh: IAIActionsWidgetState = {available: {status: 'loading'}, activeActionId: null, runs: {}};

    if (saved == null || typeof saved !== 'object' || !('runs' in saved) || !('available' in saved)) {
        return fresh;
    }

    const state = saved as IAIActionsWidgetState;
    const runs: {[actionId: string]: IRunState} = {};

    Object.entries(state.runs ?? {}).forEach(([actionId, run]) => {
        if (run?.status === 'done' || run?.status === 'error') {
            runs[actionId] = run;
        }
    });

    return {
        available: state.available?.status === 'ready' ? state.available : fresh.available,
        activeActionId: state.activeActionId ?? null,
        runs,
    };
}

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

/**
 * Key of a field's saved editor state in `fields_meta` as stored, which is what authoring-angular
 * works with. Authoring-react drops the `extra>` prefix of custom fields.
 */
export function getStoredFieldsMetaKey(fieldId: string): string {
    return isBuiltInField(fieldId) ? fieldId : `extra>${fieldId}`;
}

/**
 * The article without the saved editor state of one field. Editors read that state before the
 * text, so a new value for the field is only shown once it is gone.
 */
export function withoutFieldsMeta(article: IArticle, key: string): IArticle {
    if (article.fields_meta?.[key] == null) {
        return article;
    }

    const fieldsMeta = {...article.fields_meta};

    delete fieldsMeta[key];

    return {...article, fields_meta: fieldsMeta};
}

/** Without a known profile the field is assumed to be there, so Apply is not blocked for nothing */
export function isOutputFieldAvailable(profile: IContentProfile | null | undefined, fieldId: string): boolean {
    return profile == null || isFieldEnabledInProfile(profile, fieldId);
}
