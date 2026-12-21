import type {
    IArticle,
    IAuthoringFieldV2,
    IAuthoringStorage,
    IContentProfile,
    IEditor3Config,
    IFieldAdapter,
    IFieldsAdapter,
} from 'superdesk-api';
import {EDITOR_THEME_DEFAULT} from 'apps/authoring/authoring/editor-theme';
import {getAuthoringSectionTheme} from '../../authoring-react';
import {getEditor3Field} from '../../fields/editor3';
import {convertToRaw} from 'draft-js';
import {getFieldAssociations} from 'core/editor3/html/from-html';
import {getContentStateFromStoredStringEditor3} from '../../field-adapters';
import {getArticleWithValues} from './helpers';
import type {IAIFieldView, IAIMediaTexts} from './interfaces';

interface IFieldViewParams {
    article: IArticle;
    profile: IContentProfile | null;
    fieldsAdapter: IFieldsAdapter<IArticle>;
    authoringStorage: IAuthoringStorage<IArticle>;
    label: string;
}

// A field without an adapter, like a custom field whose vocabulary is gone, is read as plain editor3
function getField(
    fieldId: string,
    adapter: IFieldAdapter<IArticle> | undefined,
    profile: IContentProfile | null,
): IAuthoringFieldV2 {
    if (adapter == null) {
        return {id: fieldId, name: fieldId, fieldType: 'editor3', fieldConfig: {}};
    }

    return adapter.getFieldV2(
        profile?.editor?.[fieldId] ?? {},
        profile?.schema?.[fieldId] ?? {},
        (id) => profile?.editor?.[id] != null,
    );
}

/**
 * Loads the text the way authoring loads a field, so HTML shows as the editor's own blocks. The
 * editor is always editor3, not looked up in the field registry, which authoring-angular leaves empty.
 * `mediaTexts` go to the body's media, as Apply gives them.
 */
export function getFieldView(
    fieldId: string,
    text: string,
    params: IFieldViewParams,
    mediaTexts?: IAIMediaTexts,
): IAIFieldView {
    const {article, profile, fieldsAdapter, authoringStorage, label} = params;
    const adapter = fieldsAdapter[fieldId];
    const field = getField(fieldId, adapter, profile);
    const config: IEditor3Config = {...field.fieldConfig as IEditor3Config, showStatistics: false};
    const item = getArticleWithValues(article, {[fieldId]: text}, mediaTexts);
    const stored = adapter?.retrieveStoredValue != null
        ? adapter.retrieveStoredValue(item, authoringStorage, config)
        : {
            rawContentState: convertToRaw(
                getContentStateFromStoredStringEditor3(text, config, getFieldAssociations(fieldId, item.associations)),
            ),
        };
    const editor3 = getEditor3Field();

    // Always the article's: loading an editor sets the spellchecker's language, shared with the article's editor
    const language = article.language ?? '';

    // The modal is not themed, so the default theme, not the user's
    const {fieldTheme, ...theme} = getAuthoringSectionTheme(EDITOR_THEME_DEFAULT);

    return {
        field: {...field, name: label, fieldConfig: config},
        value: editor3.toOperationalFormat(stored as any, config, language),
        language,
        uiTheme: {...theme, fontSize: fieldTheme[fieldId]?.fontSize},
        editor: editor3.editorComponent,
    };
}
