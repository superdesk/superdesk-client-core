import {OrderedMap} from 'immutable';
import {
    IArticle,
    IAuthoringFieldV2,
    IFieldsV2,
    IContentProfileV2,
    ICommonFieldConfig,
    IAuthoringStorage,
    IFieldsAdapter,
    IAuthoringAutoSave,
    IAuthoringActionType,
    IContentProfile,
    IVocabulary,
} from 'superdesk-api';
import ng from 'core/services/ng';
import {httpRequestJsonLocal} from 'core/helpers/network';
import {dataApi} from 'core/helpers/CrudManager';
import {authoringApiCommon} from 'apps/authoring-bridge/authoring-api-common';
import {generatePatch} from 'core/patch';
import {appConfig} from 'appConfig';
import {getLabelNameResolver} from 'apps/workspace/helpers/getLabelForFieldId';
import {AutoSaveHttp} from './auto-save-http';
import {isObject, noop, omit, pickBy} from 'lodash';
import {AUTOSAVE_TIMEOUT} from 'core/constants';
import {sdApi} from 'api';
import {getArticleAdapter} from './article-adapter';
import {gettext} from 'core/utils';
import {PACKAGE_ITEMS_FIELD_ID} from './fields/package-items';
import {description_text} from './field-adapters/description_text';
import {formatDateTime} from 'core/get-superdesk-api-implementation';
import {COMPANION_FIELD_IDS, FIELD_ID_TO_STORED_FIELD} from './data-layer-constants';

/**
 * Field `section` ('header' | 'content') is an authoring-react concept. Profiles created before it
 * (e.g. the stock "Text" profile) have none, and treating that as an error stopped authoring-react
 * from opening or switching to them. Default to "content" (legacy just rendered such fields) and warn.
 */
/**
 * The built-in fields angular's authoring header renders (authoring-header.html) whenever they are in the schema.
 * Media items have no content profile, so their editor config carries no `section`; angular still puts these
 * fields in the header, and so does authoring-react.
 */
const ANGULAR_HEADER_FIELD_IDS: ReadonlyArray<string> = [
    'slugline',
    'keywords',
    'language',
    'genre',
    'anpa_take_key',
    'place',
    'priority',
    'urgency',
    'anpa_category',
    'subject',
    'company_codes',
    'ednote',
    'authors',
];

export function resolveFieldSection(section: string | undefined, fieldId: string): 'header' | 'content' {
    if (section === 'header' || section === 'content') {
        return section;
    }

    if (section == null) {
        // A field with no section predates the header/content split: place it where angular does
        return ANGULAR_HEADER_FIELD_IDS.includes(fieldId) ? 'header' : 'content';
    }

    // eslint-disable-next-line no-console
    console.warn(
        `Content profile field "${fieldId}" has an unrecognized section "${section}"; defaulting to "content".`,
    );

    return 'content';
}

interface IProfileConfig {
    editor: {[fieldId: string]: any};
    schema: {[fieldId: string]: any};
    customFields: Array<IVocabulary>;
}

/**
 * Some fields require restructuring to work well in authoring-react.
 * When angular based authoring is removed, an update script should be written,
 * and this restructuring code dropped.
 */
function adjustId(fieldId: string): string {
    // some profile field ids (e.g. "sms") store their value under a different article field
    return FIELD_ID_TO_STORED_FIELD[fieldId] ?? fieldId;
}

/**
 * Vocabularies that back a profile field under another id, as angular's header reads them
 * (`helper_text.categories`, `helper_text.locators`).
 */
const FIELD_ID_TO_VOCABULARY_ID: {[fieldId: string]: string} = {
    anpa_category: 'categories',
    place: 'locators',
};

function getHelperText(fieldId: string): string | undefined {
    const vocabularyId = FIELD_ID_TO_VOCABULARY_ID[fieldId] ?? fieldId;
    const helperText = sdApi.vocabularies.getAll().get(vocabularyId)?.helper_text;

    return (helperText ?? '').trim().length > 0 ? helperText : undefined;
}

function convertWidth(width: string): number {
    if (width === 'full') {
        return 100;
    } else if (width === 'half') {
        return 50;
    } else if (width === 'third') {
        return 100 / 3;
    } else if (width === 'quarter') {
        return 25;
    } else {
        return 100;
    }
}

/**
 * Converts `editor` and `schema` of a content profile to header and content fields.
 * Fields are ordered by `editor[fieldId].order`.
 */
export function getProfileFields<T>(
    {editor, schema, customFields}: IProfileConfig,
    fieldsAdapter: IFieldsAdapter<T>,
    getLabelForFieldId: (fieldId: string) => string,
    getSection: (fieldId: string, editorItem: any) => 'header' | 'content',
): {header: IFieldsV2; content: IFieldsV2} {
    const fieldExists = (fieldId) => editor[fieldId] != null;

    /**
     * Companion fields (e.g. 'footer', 'media_description') have no data of their own and would
     * otherwise need unnecessary adapters / crash authoring-react while rendering. See
     * COMPANION_FIELD_IDS for the shared list.
     */
    const fieldsToOmit = COMPANION_FIELD_IDS;

    const fieldsOrdered =
        Object.keys(editor)
            .filter((key) => editor[key] != null && !fieldsToOmit.includes(key)) // don't take disabled ones
            .map((key) => {
                const result: {fieldId: string, editorItem: any} = {
                    fieldId: key,
                    editorItem: editor[key],
                };

                return result;
            })
            .sort((a, b) => a.editorItem.order - b.editorItem.order);

    let headerFields: IFieldsV2 = OrderedMap<string, IAuthoringFieldV2>();
    let contentFields: IFieldsV2 = OrderedMap<string, IAuthoringFieldV2>();

    for (const _field of fieldsOrdered) {
        const {editorItem} = _field;
        const fieldId = adjustId(_field.fieldId);

        const fieldEditor = editor[_field.fieldId] ?? {}; // unadjusted fieldId has to be used
        const fieldSchema = schema[_field.fieldId] ?? {}; // unadjusted fieldId has to be used
        const section = getSection(fieldId, editorItem);

        const commonConfigs: ICommonFieldConfig = {
            readOnly: fieldEditor.readonly === true,
            // Profiles created by superdesk-core set `required` only in the schema. Angular's header marks
            // required fields from the schema; its content area does not mark headline, abstract or body.
            required: fieldEditor.required === true || (section === 'header' && fieldSchema.required === true),
            allow_toggling: fieldEditor.allow_toggling === true,
            width: convertWidth(fieldEditor.sdWidth),
        };

        const fieldV2: IAuthoringFieldV2 | null = (() => {
            if (fieldsAdapter.hasOwnProperty(fieldId)) { // main, hardcoded fields
                const f: IAuthoringFieldV2 = fieldsAdapter[fieldId]
                    .getFieldV2(fieldEditor, fieldSchema, fieldExists);

                return {
                    ...f,
                    fieldConfig: {
                        ...commonConfigs,
                        ...f.fieldConfig, // adapter should be capable of overwriting common configs
                    },
                };
            } else { // custom fields
                const field = customFields.find(({_id}) => _id === fieldId);

                if (field?.custom_field_type == null) {
                    // A profile field with neither an adapter nor a custom field type (e.g. `company_codes` when its
                    // vocabulary does not exist) can't be rendered; skipping it keeps the rest of the editor usable.
                    // eslint-disable-next-line no-console
                    console.warn(`Content profile field "${fieldId}" is not supported by authoring-react; skipping.`);

                    return null;
                }

                const f: IAuthoringFieldV2 = {
                    id: fieldId,
                    name: getLabelForFieldId(fieldId),
                    fieldType: field.custom_field_type,
                    fieldConfig: {
                        ...commonConfigs,
                        ...(field.custom_field_config ?? {}),
                    },
                };

                return f;
            }
        })();

        if (fieldV2 == null) {
            continue;
        }

        if (section === 'header') {
            const helperText = fieldV2.helperText ?? getHelperText(fieldV2.id);

            headerFields = headerFields.set(
                fieldV2.id,
                helperText == null ? fieldV2 : {...fieldV2, helperText},
            );
        } else {
            contentFields = contentFields.set(fieldV2.id, fieldV2);
        }
    }

    return {header: headerFields, content: contentFields};
}

export function getArticleContentProfile<T>(
    item: IArticle,
    fieldsAdapter: IFieldsAdapter<T>,
): Promise<IContentProfileV2> {
    interface IFakeScope {
        schema: any;
        editor: any;
        fields: any;
    }

    let fakeScope: Partial<IFakeScope> = {};

    return Promise.all([
        getLabelNameResolver(),
        ng.get('content').setupAuthoring(item.profile, fakeScope, item),
    ]).then((res) => {
        const [getLabelForFieldId] = res;

        const {editor, fields, schema} = fakeScope;
        const fieldExists = (fieldId) => fakeScope.editor[fieldId] != null;

        /**
         * Insert a field which alongside the adapter will use the media field type
         * to enable viewing and editing of the original media item.
         */
        if (['picture', 'audio', 'video', 'graphic'].includes(item.type)) {
            editor['_media_self'] = {
                'order': 0,
                'sdWidth': 'full',
                'section': 'content',
                'enabled': true,
            };
        }

        const {header, content} = getProfileFields(
            {editor, schema, customFields: fields},
            fieldsAdapter,
            getLabelForFieldId,
            (fieldId, editorItem) => resolveFieldSection(editorItem.section, fieldId),
        );

        let contentFields = content;

        // TODO: write an upgrade script and remove hardcoding
        // after angular based authoring is removed from the codebase
        if (['picture', 'audio', 'video', 'graphic'].includes(item.type)) {
            const description_field = description_text.getFieldV2(
                fakeScope.editor,
                fakeScope.schema,
                fieldExists,
            );

            contentFields = contentFields.set(description_field.id, description_field);
        }

        const profile: IContentProfileV2 = {
            id: item.profile,
            name: 'test content profile',
            header: header,
            content: contentFields,
        };

        return profile;
    });
}

/**
 * Angular authoring shows these fields of the `composite` profile for a package:
 * the ones its header supports, plus the headline.
 */
const PACKAGE_PROFILE_FIELD_IDS: Array<string> = [
    'slugline',
    'keywords',
    'language',
    'genre',
    'place',
    'priority',
    'urgency',
    'anpa_category',
    'subject',
    'ednote',
    'authors',
    'anpa_take_key',
    'headline',
];

function getPackageItemsField(): IAuthoringFieldV2 {
    return {
        id: 'groups',
        name: gettext('Package items'),
        fieldType: PACKAGE_ITEMS_FIELD_ID,
        fieldConfig: {
            readOnly: false,
            allow_toggling: false,
            required: false, // angular saves a package without items, and so does the server
        },
    };
}

/**
 * Packages use the `composite` content profile whatever `item.profile` says. Its fields go to the
 * header (SDESK-7719), apart from the headline, which is a content field in every profile.
 */
export function getPackageContentProfile<T>(
    compositeProfile: IContentProfile | null,
    fieldsAdapter: IFieldsAdapter<T>,
    getLabelForFieldId: (fieldId: string) => string,
): IContentProfileV2 {
    const packageItemsField = getPackageItemsField();

    if (compositeProfile == null) {
        const headlineField: IAuthoringFieldV2 = {
            id: 'headline',
            name: gettext('Headline'),
            fieldType: 'editor3',
            fieldConfig: {
                required: true,
            },
        };

        return {
            id: 'packages-profile',
            name: gettext('Packages profile'),
            header: OrderedMap<string, IAuthoringFieldV2>(),
            content: OrderedMap([
                [headlineField.id, headlineField],
                [packageItemsField.id, packageItemsField],
            ]),
        };
    }

    const editor = pickBy(
        compositeProfile.editor ?? {},
        (editorItem, fieldId) => editorItem != null
            && editorItem.enabled !== false
            && PACKAGE_PROFILE_FIELD_IDS.includes(fieldId)
            && fieldsAdapter.hasOwnProperty(adjustId(fieldId)),
    );

    const {header, content} = getProfileFields(
        {editor, schema: compositeProfile.schema ?? {}, customFields: []},
        fieldsAdapter,
        getLabelForFieldId,
        (fieldId) => fieldId === 'headline' ? 'content' : 'header',
    );

    return {
        id: compositeProfile._id,
        name: compositeProfile.label,
        header: header,
        content: content.set(packageItemsField.id, packageItemsField),
    };
}

function getPackagesContentProfile<T>(fieldsAdapter: IFieldsAdapter<T>): Promise<IContentProfileV2> {
    const compositeProfile = sdApi.contentProfiles.getAll()
        .find((profile) => (profile.type as string) === 'composite') ?? null;

    return getLabelNameResolver().then((getLabelForFieldId) => getPackageContentProfile(
        compositeProfile,
        fieldsAdapter,
        getLabelForFieldId,
    ));
}

export function omitFields(
    item: Partial<IArticle>,
    omitId: boolean = false, // useful when patching
): Partial<IArticle> {
    /**
     * TODO: try getting rid of these when angular based monitoring is dropped.
     * When sending patches, these fields will automatically be excluded by patching algorithm
     * When receiving patches, server should be fixed if it sends invalid data.
     */

    const customFields = [
        '_latest_version',
        'revert_state',
        'expiry',
        '_current_version',
        'original_id',
        'ingest_version',
        'refs',
        'linked_in_packages',
    ];

    const baseApiFields = [
        '_created',
        '_links',
        '_updated',
        '_etag',
        '_status',
    ];

    if (omitId) {
        baseApiFields.push('_id');
    }

    return {...omit(item, [...customFields, ...baseApiFields])};
}

export const authoringStorageIArticle: IAuthoringStorage<IArticle> = {
    autosave: new AutoSaveHttp(AUTOSAVE_TIMEOUT),
    getEntity: (id) => {
        // TODO: take published items into account

        const adapter = getArticleAdapter();

        return dataApi.findOne<IArticle>('archive', id).then((saved) => adapter.toAuthoringReact(saved));
    },
    isLockedInCurrentSession: (article) => sdApi.article.isLockedInCurrentSession(article),
    forceLock(entity) {
        return sdApi.article.unlock(entity._id)
            .then(() => sdApi.article.lock(entity._id))
            .then((article) => {
                const adapter = getArticleAdapter();

                return adapter.toAuthoringReact(article);
            });
    },
    saveEntity: (current, original) => {
        const adapter = getArticleAdapter();

        return authoringApiCommon.saveBefore(current, original).then((_current) => {
            const id = original._id;
            const etag = original._etag;

            let diff = generatePatch(original, _current);

            // Object patching is overriding fields of object type with diff.
            // If we make changes to such a field it is not saved correctly.
            // So we need to add all fields which are of object type to the diff object.
            Object.keys(diff).forEach((key) => {
                if (isObject(diff[key])) {
                    diff[key] = _current[key];
                }
            });

            // when object has changes, send entire object to avoid server dropping keys
            if (diff.fields_meta != null) {
                diff.fields_meta = _current.fields_meta;

                // The server rebuilds every `fields_meta` field the patch leaves out, as HTML for all but
                // headline, slugline and description_text. An unchanged plain-text field like byline would come
                // back as `<p>…</p>`, so send each one's current value, which the server keeps.
                Object.keys(_current.fields_meta ?? {}).forEach((fieldId) => {
                    if (!diff.hasOwnProperty(fieldId) && typeof _current[fieldId] === 'string') {
                        diff[fieldId] = _current[fieldId];
                    }
                });
            }

            // when object has changes, send entire object to avoid server dropping keys
            if (diff.extra != null) {
                diff.extra = _current.extra;
            }

            // when object has changes, send entire object to avoid server dropping keys
            if (diff.associations != null) {
                diff.associations = _current.associations;
            }

            diff = adapter.fromAuthoringReact(diff);

            const queryString = appConfig.features.publishFromPersonal === true
                ? '?publish_from_personal=true'
                : '';

            return httpRequestJsonLocal<IArticle>({
                method: 'PATCH',
                path: `/archive/${id}${queryString}`,
                payload: omitFields(diff),
                headers: {
                    'If-Match': etag,
                },
            }).then((next) => {
                authoringApiCommon.saveAfter(next, original);

                return adapter.toAuthoringReact(next);
            });
        });
    },
    getContentProfile: (item, fieldsAdapter) => {
        if (item.type === 'composite') {
            return getPackagesContentProfile(fieldsAdapter);
        } else {
            return getArticleContentProfile(item, fieldsAdapter);
        }
    },
    closeAuthoring: (current, original, hasUnsavedChanges, cancelAutosave, doClose) => {
        const unlockArticle = (id: string) => httpRequestJsonLocal<void>({
            method: 'POST',
            payload: {},
            path: `/archive/${id}/unlock`,
        });

        return authoringApiCommon.closeAuthoring(
            original,
            hasUnsavedChanges,
            () => authoringStorageIArticle.saveEntity(current, original).then(() => undefined),
            () => unlockArticle(original._id),
            cancelAutosave,
            doClose,
        );
    },
    getUserPreferences: () => sdApi.preferences.getAll(),
};

class AutoSaveKill implements IAuthoringAutoSave<IArticle> {
    get() {
        // null - not an empty object - is the contract for "no autosaved data"; see IAuthoringAutoSave
        return Promise.resolve(null);
    }

    delete() {
        return Promise.resolve();
    }

    schedule(
        getItem: () => IArticle,
        callback: (autosaved: IArticle) => void,
    ) {
        callback(getItem());
    }

    cancel() {
        // noop
    }

    flush(): Promise<void> {
        return Promise.resolve();
    }
}

export const getAuthoringStorageIArticleKillOrTakedown = (
    action: IAuthoringActionType,
): IAuthoringStorage<IArticle> => ({
    ...authoringStorageIArticle,
    autosave: new AutoSaveKill(),
    getEntity: (id) => {
        return authoringStorageIArticle.getEntity(id).then((saved) => {
            return sdApi.article.getItemPatchWithKillOrTakedownTemplate(saved, action).then((patch) => {
                return {
                    ...saved,
                    ...patch,
                };
            });
        });
    },
    saveEntity: () => new Promise(noop),
});

export const authoringStorageIArticleCorrect: IAuthoringStorage<IArticle> = {
    ...authoringStorageIArticle,
    autosave: new AutoSaveKill(),
    getEntity: (id) => {
        return authoringStorageIArticle.getEntity(id).then((saved) => {
            const newItem = {...saved};

            newItem.flags.marked_for_sms = false;
            newItem.sms_message = '';

            const {override_ednote_for_corrections, override_ednote_template} = appConfig;

            const date = formatDateTime(newItem.versioncreated);

            if (override_ednote_for_corrections && override_ednote_template == null) {
                const lineBreak = '\r\n\r\n';
                const slugline = newItem.slugline ? '"' + newItem.slugline + '"' : '';

                newItem.ednote = gettext(
                    'In the story {{slugline}} sent at: {{date}}.{{lineBreak}}This is a corrected repeat.',
                    {slugline, date, lineBreak},
                );
            } else if (override_ednote_for_corrections) {
                newItem.ednote = override_ednote_template
                    .replace('{date}', date)
                    .replace('{slugline}', newItem.slugline ?? '');
            }

            delete newItem.fields_meta['ednote'];

            return newItem;
        });
    },
    saveEntity: () => new Promise(noop),
};
