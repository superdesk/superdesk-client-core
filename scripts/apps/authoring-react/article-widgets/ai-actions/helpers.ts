import {escape} from 'lodash';
import type {IArticle, IContentProfile, IVocabularyItem} from 'superdesk-api';
import {getVocabularyItemNameTranslated, gettext} from 'core/utils';
import type {IAIActionType} from 'apps/ai-studio/interfaces';
import {AIStudioRequestError} from 'apps/ai-studio/api';
import {isFieldEnabledInProfile} from 'apps/ai-studio/helpers/field-options';
import {getErrorMessage} from 'apps/ai-studio/helpers/issues';
import type {
    IAIActionGroup,
    IAIActionsWidgetState,
    IAIFieldsResult,
    IAILanguage,
    IAIMediaTexts,
    IAIRunResult,
    IAvailableAIAction,
    IRunState,
} from './interfaces';

export function getUnreadableAnswerMessage(): string {
    return gettext('The answer could not be shown.');
}

/** A string is already a message for the editor */
export function toErrorMessage(error: unknown): string {
    if (typeof error === 'string') {
        return error;
    }

    return error instanceof AIStudioRequestError
        ? getErrorMessage(error.body)
        : gettext('The server could not be reached.');
}

/** Types that answer every input field, shown side by side with the original in a modal */
const FIELDS_ACTION_TYPES: Array<IAIActionType> = ['rewrite', 'translation'];

export function isFieldsActionType(actionType: IAIActionType): boolean {
    return FIELDS_ACTION_TYPES.includes(actionType);
}

export function isFieldsResult(result: IAIRunResult): result is IAIFieldsResult {
    return 'fields' in result && result.fields != null;
}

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
        // the widget shows only suggestions
        if ((run?.status === 'done' && Array.isArray(run.result?.suggestions)) || run?.status === 'error') {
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

export function isPlainTextField(fieldId: string): boolean {
    return PLAIN_TEXT_FIELDS.includes(fieldId);
}

function getFieldValue(article: IArticle, fieldId: string): unknown {
    return isBuiltInField(fieldId) ? article[fieldId] : article.extra?.[fieldId];
}

/** Text left once HTML is dropped: the server's test for a field to answer */
export function hasText(value: string): boolean {
    return (new DOMParser().parseFromString(value, 'text/html').body.textContent ?? '').trim() !== '';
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

/** Suggestions are plain text; HTML fields get one paragraph per line */
export function toStoredValue(fieldId: string, text: string): string {
    if (isPlainTextField(fieldId)) {
        return text;
    }

    return text
        .split(/\n+/)
        .map((line) => line.trim())
        .filter((line) => line !== '')
        .map((line) => `<p>${escape(line)}</p>`)
        .join('');
}

/** Custom fields go under `extra` */
export function getFieldsPatch(article: IArticle, values: {[fieldId: string]: string}): Partial<IArticle> {
    const patch: Partial<IArticle> = {};
    const custom: {[fieldId: string]: string} = {};

    Object.entries(values).forEach(([fieldId, value]) => {
        if (isBuiltInField(fieldId)) {
            patch[fieldId] = value;
        } else {
            custom[fieldId] = value;
        }
    });

    if (Object.keys(custom).length > 0) {
        patch.extra = {...(article.extra ?? {}), ...custom};
    }

    return patch;
}

/**
 * Key of a field's saved editor state in `fields_meta` as stored, which is what authoring-angular
 * works with. Authoring-react drops the `extra>` prefix of custom fields.
 */
export function getStoredFieldsMetaKey(fieldId: string): string {
    return isBuiltInField(fieldId) ? fieldId : `extra>${fieldId}`;
}

/**
 * The article without the saved editor state of the given fields. Editors read that state before
 * the text, so a new value for a field is only shown once it is gone.
 */
export function withoutFieldsMeta(article: IArticle, keys: Array<string>): IArticle {
    const present = keys.filter((key) => article.fields_meta?.[key] != null);

    if (present.length === 0) {
        return article;
    }

    const fieldsMeta = {...article.fields_meta};

    present.forEach((key) => {
        delete fieldsMeta[key];
    });

    return {...article, fields_meta: fieldsMeta};
}

const BODY_MEDIA_KEY_PREFIX = 'editor_';

/** A key with no media is skipped: an entry needs the whole media item, not only its texts */
export function withTranslatedMedia(
    associations: IArticle['associations'],
    mediaTexts: IAIMediaTexts,
): IArticle['associations'] {
    const result = {...(associations ?? {})};

    Object.entries(mediaTexts).forEach(([key, texts]) => {
        if (result[key] != null) {
            result[key] = {...result[key], ...texts};
        }
    });

    return result;
}

/** Editors build the body's media from `associations`, never from the HTML, so `mediaTexts` go there */
export function getArticleWithValues(
    article: IArticle,
    values: {[fieldId: string]: string},
    mediaTexts: IAIMediaTexts = {},
): IArticle {
    const result: IArticle = {...withoutFieldsMeta(article, Object.keys(values)), ...getFieldsPatch(article, values)};

    return values.body_html == null
        ? result
        : {...result, associations: withTranslatedMedia(article.associations, mediaTexts)};
}

/**
 * Applied one after the other, but all built from the same article, so custom fields share one
 * `extra` and one `fields_meta` write.
 */
export function getAngularFieldWrites(
    article: IArticle,
    values: {[fieldId: string]: string},
    mediaTexts: IAIMediaTexts = {},
): Array<{key: string; value: unknown}> {
    const writes: Array<{key: string; value: unknown}> = [];
    const customKeys = Object.keys(values)
        .filter((fieldId) => !isBuiltInField(fieldId))
        .map(getStoredFieldsMetaKey);

    // The overwrite handler drops `fields_meta[key]`, which for a custom field is not its own entry
    if (customKeys.length > 0 && article.fields_meta != null) {
        writes.push({key: 'fields_meta', value: withoutFieldsMeta(article, customKeys).fields_meta});
    }

    // before the body, whose editor rebuilds its media from the associations as they are then
    if (values.body_html != null && Object.keys(mediaTexts).length > 0) {
        writes.push({key: 'associations', value: withTranslatedMedia(article.associations, mediaTexts)});
    }

    Object.entries(getFieldsPatch(article, values)).forEach(([key, value]) => {
        writes.push({key, value});
    });

    return writes;
}

/** For a stored item that no editor has open */
export function getStoredItemPatch(item: IArticle, values: {[fieldId: string]: string}): Partial<IArticle> {
    const patch = getFieldsPatch(item, values);
    const {fields_meta} = withoutFieldsMeta(item, Object.keys(values).map(getStoredFieldsMetaKey));

    return fields_meta === item.fields_meta ? patch : {...patch, fields_meta};
}

/**
 * For an update or a translation, which the server copies from the saved article. A new body takes
 * the associations of `latest`, whose media keys follow the edited body, with `mediaTexts` given to
 * its media. Saved media the edited body lacks are removed.
 */
export function getCopyPatch(
    item: IArticle,
    latest: IArticle,
    values: {[fieldId: string]: string},
    mediaTexts: IAIMediaTexts = {},
): Partial<IArticle> {
    const patch = getStoredItemPatch(item, values);

    if (values.body_html == null) {
        return patch;
    }

    const associations: IArticle['associations'] = {};

    Object.keys(item.associations ?? {})
        .filter((key) => key.startsWith(BODY_MEDIA_KEY_PREFIX))
        .forEach((key) => {
            associations[key] = null;
        });

    return {...patch, associations: {...associations, ...withTranslatedMedia(latest.associations, mediaTexts)}};
}

/**
 * Copied to a new item along with the content profile's fields, as the server does for an update.
 * `associations` holds the body's media.
 */
const NEW_ITEM_FIELDS = ['type', 'language', 'associations', 'extra', 'place', 'organisation', 'person', 'keywords'];

/** Saved editor state is not copied, so editors load the values */
export function getNewItemData(
    article: IArticle,
    profile: IContentProfile | null,
    values: {[fieldId: string]: string},
): Partial<IArticle> {
    const data: Partial<IArticle> = {};

    for (const field of [...NEW_ITEM_FIELDS, ...Object.keys(profile?.schema ?? {})]) {
        if (article[field] != null && article[field] !== '') {
            data[field] = article[field];
        }
    }

    return {...data, ...getFieldsPatch(article, values), profile: article.profile};
}

/** Without a known profile the field is assumed to be there, so Apply is not blocked for nothing */
export function isOutputFieldAvailable(profile: IContentProfile | null | undefined, fieldId: string): boolean {
    return profile == null || isFieldEnabledInProfile(profile, fieldId);
}

/** The active ones, the article's own included: a copy made with "Translate item to" still has the original's text */
export function getTargetLanguages(items: Array<IVocabularyItem>): Array<IAILanguage> {
    return items
        .filter(({is_active}) => is_active !== false)
        .map((item) => ({qcode: item.qcode, name: getVocabularyItemNameTranslated(item)}));
}

/** Falls back to the code for a language not in the vocabulary */
export function getLanguageName(items: Array<IVocabularyItem>, qcode: string | null | undefined): string | null {
    if (qcode == null || qcode === '') {
        return null;
    }

    const item = items.find((language) => language.qcode === qcode);

    return item == null ? qcode : getVocabularyItemNameTranslated(item);
}
