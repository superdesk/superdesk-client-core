import React, {createRef, RefObject} from 'react';
import {
    IArticle,
    IAuthoringFieldV2,
    IContentProfileV2,
    IAuthoringAction,
    IVocabularyItem,
    IAuthoringStorage,
    IFieldsAdapter,
    IBaseRestApiResponse,
    IStorageAdapter,
    IPropsAuthoring,
    ITopBarWidget,
    IExposedFromAuthoring,
    IKeyBindings,
    IAuthoringOptions,
    IStoreValueIncomplete,
    IAuthoringSectionTheme,
    IAuthoringValidationErrors,
    IFieldsV2,
    IEditor3Config,
    IAuthoringReact,
} from 'superdesk-api';
import {Loader} from 'superdesk-ui-framework/react';
import * as Layout from 'superdesk-ui-framework/react/components/Layouts';
import {gettext} from 'core/utils';
import {AuthoringSection} from './authoring-section/authoring-section';
import {COMPANY_CODES_VOCABULARY_ID, shouldOfferCompanyCodes} from './field-adapters/company_codes';
import {
    PINNED_WIDGET_USER_PREFERENCE_SETTINGS,
    closedIntentionally,
    widgetReactIntegration,
} from 'apps/authoring/widgets/widgets';
import {AuthoringWidgetLayoutComponent} from './widget-layout-component';
import {WidgetHeaderComponent} from './widget-header-component';
import {registerToReceivePatches, unregisterFromReceivingPatches} from 'apps/authoring-bridge/receive-patches';
import {addInternalEventListener, dispatchInternalEvent} from 'core/internal-events';
import {
    showUnsavedChangesPrompt,
    IUnsavedChangesActionWithSaving,
} from 'core/ui/components/prompt-for-unsaved-changes';
import {assertNever} from 'core/helpers/typescript-helpers';
import {sdApi} from 'api';
import {
    AuthoringPrimaryToolbar,
    AuthoringSecondaryToolbar,
    AuthoringHeaderInfo,
} from './subcomponents/authoring-toolbar';
import {addInternalWebsocketEventListener, addWebsocketEventListener} from 'core/notification/notification';
import {AUTHORING_FIELD_PREFERENCES} from 'core/constants';
import {AuthoringActionsMenu} from './subcomponents/authoring-actions-menu';
import {Map} from 'immutable';
import {getField} from 'apps/fields';
import {preferences} from 'api/preferences';
import {addEditorEventListener, dispatchEditorEvent} from './authoring-react-editor-events';
import {previewAuthoringEntity} from './preview-article-modal';
import {WithKeyBindings} from './with-keybindings';
import {PinnedWidgetLayoutSync} from './pinned-widget-layout-sync';
import {ProofreadingThemeModal} from './toolbar/proofreading-theme-modal';
import {
    getEditorFontFamily,
    getEditorThemeDataTheme,
    IEditorTheme,
    IFontSizeOption,
} from 'apps/authoring/authoring/editor-themes';
import {showModal} from '@sourcefabric/common';
import {notify} from 'core/notify/notify';
import {isHttpApiError} from 'core/helpers/network';
import ng from 'core/services/ng';
import {focusFirstChildInput} from 'utils/focus-first-child-input';
import {isUnlockedFromAnotherSession} from './item-unlock';
import {EDITOR_3_FIELD_TYPE} from './fields/editor3';
import memoizeOne from 'memoize-one';
import {InlineToolbarContextProvider} from './toolbar-components/angular-integration';
import {ToolbarContextProvider} from './toolbar-components/integration-wrapper';

export function getFieldsData<T>(
    item: T,
    fields: Map<string, IAuthoringFieldV2>,
    fieldsAdapter: IFieldsAdapter<T>,
    authoringStorage: IAuthoringStorage<T>,
    storageAdapter: IStorageAdapter<T>,
    language: string,
) {
    return fields.map((field) => {
        const fieldEditor = getField(field.fieldType);

        const storageValue = (() => {
            if (fieldsAdapter[field.id]?.retrieveStoredValue != null) {
                return fieldsAdapter[field.id].retrieveStoredValue(item, authoringStorage, field.fieldConfig);
            } else {
                return storageAdapter.retrieveStoredValue(item, field.id, field.fieldType, field.fieldConfig);
            }
        })();

        const operationalValue = (() => {
            if (fieldEditor?.toOperationalFormat != null) {
                return fieldEditor.toOperationalFormat(
                    storageValue,
                    field.fieldConfig,
                    language,
                );
            } else {
                return storageValue;
            }
        })();

        return operationalValue;
    }).toMap();
}

function serializeFieldsDataAndApplyOnEntity<T extends IBaseRestApiResponse>(
    item: T,
    fieldsProfile: Map<string, IAuthoringFieldV2>,
    fieldsData: Map<string, unknown>,
    userPreferencesForFields: {[key: string]: unknown},
    fieldsAdapter: IFieldsAdapter<T>,
    storageAdapter: IStorageAdapter<T>,
    preferIncomplete: IStoreValueIncomplete,
): T {
    let result: T = item;

    fieldsProfile.forEach((field) => {
        const fieldEditor = getField(field.fieldType);
        const valueOperational = fieldsData.get(field.id);

        const storageValue = (() => {
            if (fieldEditor?.toStorageFormat != null) {
                return fieldEditor.toStorageFormat(
                    valueOperational,
                    field.fieldConfig,
                );
            } else {
                return valueOperational;
            }
        })();

        if (fieldsAdapter[field.id]?.storeValue != null) {
            result = fieldsAdapter[field.id].storeValue(storageValue, result, field.fieldConfig, preferIncomplete);
        } else {
            result = storageAdapter.storeValue(storageValue, field.id, result, field.fieldConfig, field.fieldType);
        }
    });

    return result;
}

export const SPELLCHECKER_PREFERENCE = 'spellchecker:status';

const MIN_HEADER_PADDING = 4;

const ANPA_CATEGORY = {
    vocabularyId: 'categories',
    fieldId: 'anpa_category',
};

function getInitialState<T extends IBaseRestApiResponse>(
    item: {saved: T; autosaved: T | null},
    profile: IContentProfileV2,
    userPreferencesForFields: IStateLoaded<T>['userPreferencesForFields'],
    spellcheckerEnabled: boolean,
    fieldsAdapter: IFieldsAdapter<T>,
    authoringStorage: IAuthoringStorage<T>,
    storageAdapter: IStorageAdapter<T>,
    language: string,
    validationErrors: IAuthoringValidationErrors,
    defaultTheme: IEditorTheme,
    proofReadingTheme: IEditorTheme,
): IStateLoaded<T> {
    const allFields = profile.header.merge(profile.content);

    const itemOriginal = item.saved;
    const itemWithChanges = item.autosaved ?? itemOriginal;

    const fieldsOriginal = getFieldsData(
        itemOriginal,
        allFields,
        fieldsAdapter,
        authoringStorage,
        storageAdapter,
        language,
    );

    const fieldsDataWithChanges: Map<string, unknown> = itemOriginal === itemWithChanges
        ? fieldsOriginal
        : getFieldsData(
            itemWithChanges,
            allFields,
            fieldsAdapter,
            authoringStorage,
            storageAdapter,
            language,
        );

    const toggledFields = {};

    allFields
        .filter((field) => field.fieldConfig.allow_toggling === true)
        .forEach((field) => {
            const val = fieldsDataWithChanges.get(field.id);

            const FieldEditorConfig = getField(field.fieldType);

            toggledFields[field.id] = FieldEditorConfig.hasValue(val);
        });

    const initialState: IStateLoaded<T> = {
        initialized: true,
        loading: false,
        itemOriginal: itemOriginal,
        itemWithChanges: itemWithChanges,
        itemAutosaved: item.autosaved ?? null,
        fieldsDataOriginal: fieldsOriginal,
        fieldsDataWithChanges: fieldsDataWithChanges,
        profile: profile,
        toggledFields: toggledFields,
        userPreferencesForFields,
        spellcheckerEnabled,
        validationErrors: validationErrors,
        allThemes: {
            default: defaultTheme,
            proofreading: proofReadingTheme,
        },
        proofreadingEnabled: false,
    };

    return initialState;
}

function getKeyBindingsFromActions<T>(actions: Array<ITopBarWidget<T>>): IKeyBindings {
    return actions
        .filter((action) => action.keyBindings != null)
        .reduce((acc, action) => {
            return {
                ...acc,
                ...action.keyBindings,
            };
        }, {});
}

export const getUiThemeFontSize = (value: IFontSizeOption) => {
    if (value === 'small') {
        return '1.4rem';
    } else if (value === 'medium') {
        return '1.6rem';
    } else if (value === 'large') {
        return '1.8rem';
    } else {
        assertNever(value);
    }
};

export const getUiThemeFontSizeHeading = (value: IFontSizeOption) => {
    if (value === 'small') {
        return '2.3rem';
    } else if (value === 'medium') {
        return '2.8rem';
    } else if (value === 'large') {
        return '3.2rem';
    } else {
        assertNever(value);
    }
};

/**
 * Default compact mode to true for editor3 fields in header.
 */
function setCompactMode(fields: IFieldsV2): IFieldsV2 {
    let result = fields;

    fields.forEach((field, key) => {
        if (field.fieldType === EDITOR_3_FIELD_TYPE) {
            const currentConfig = field.fieldConfig as IEditor3Config;
            const nextConfig: IEditor3Config = currentConfig.compact != null
                ? currentConfig
                : {
                    ...currentConfig,
                    compact: true,
                };

            result = result.set(key, {
                ...field,
                fieldConfig: nextConfig,
            });
        }
    });

    return result;
}

/**
 * Toggling a field "off" hides it and removes its values.
 * Toggling to "on", displays field's input and allows setting a value.
 *
 * Only fields that have toggling enabled in content profile will be present in this object.
 * `true` means field is available - `false` - hidden.
 */
export type IToggledFields = {[fieldId: string]: boolean};

interface IStateLoaded<T> {
    initialized: true;
    itemOriginal: T;
    itemWithChanges: T;

    /**
     * is needed for etag
     * and for passing it to schedule function
     * which needs it passed to retrieve extra autosave-specific values like lock_user
     */
    itemAutosaved: T | null;

    fieldsDataOriginal: Map<string, unknown>;
    fieldsDataWithChanges: Map<string, unknown>;
    profile: IContentProfileV2;
    userPreferencesForFields: {[key: string]: unknown};
    toggledFields: IToggledFields;
    spellcheckerEnabled: boolean;
    validationErrors: IAuthoringValidationErrors;

    /**
     * Prevents changes to state while async operation is in progress(e.g. saving).
     */
    loading: boolean;
    allThemes: {default: IEditorTheme, proofreading: IEditorTheme};
    proofreadingEnabled: boolean;
}

type IState<T> = {initialized: false} | IStateLoaded<T>;

export class AuthoringReact<T extends IBaseRestApiResponse>
    extends React.PureComponent<IPropsAuthoring<T>, IState<T>>
    implements IAuthoringReact<T> {
    private cleanupFunctionsToRunBeforeUnmounting: Array<() => void>;
    private _mounted: boolean;
    private componentRef: HTMLElement | null;
    public fieldRefs: {[fieldId: string]: RefObject<HTMLDivElement> | null};
    private prepareHeaderFields: typeof setCompactMode;

    constructor(props: IPropsAuthoring<T>) {
        super(props);

        this.state = {
            initialized: false,
        };

        this.save = this.save.bind(this);
        this.forceLock = this.forceLock.bind(this);
        this.discardUnsavedChanges = this.discardUnsavedChanges.bind(this);
        this.initiateClosing = this.initiateClosing.bind(this);
        this.handleFieldChange = this.handleFieldChange.bind(this);
        this.handleFieldsDataChange = this.handleFieldsDataChange.bind(this);
        this.handleUnsavedChanges = this.handleUnsavedChanges.bind(this);
        this.computeLatestEntity = this.computeLatestEntity.bind(this);
        this.setUserPreferences = this.setUserPreferences.bind(this);
        this.cancelAutosave = this.cancelAutosave.bind(this);
        this.getVocabularyItems = this.getVocabularyItems.bind(this);
        this.toggleField = this.toggleField.bind(this);
        this.updateItemWithChanges = this.updateItemWithChanges.bind(this);
        this.showThemeConfigModal = this.showThemeConfigModal.bind(this);
        this.onItemChange = this.onItemChange.bind(this);
        this.setLoadingState = this.setLoadingState.bind(this);
        this.reinitialize = this.reinitialize.bind(this);
        this.setRef = this.setRef.bind(this);
        this.getItemAndAutosave = this.getItemAndAutosave.bind(this);
        this.prepareHeaderFields = memoizeOne(setCompactMode);

        this.fieldRefs = {};
        const setStateOriginal = this.setState.bind(this);

        this.setState = (...args) => {
            const {state} = this;

            // disallow changing state while loading (for example when saving is in progress)
            const allow: boolean = (() => {
                if (state.initialized !== true) {
                    return true;
                } else if (args[0]['loading'] === false) {
                    // it is allowed to change state while loading
                    // only if it sets loading to false
                    return true;
                } else {
                    return state.loading === false;
                }
            })();

            if (allow) {
                setStateOriginal(...args);
            }
        };

        widgetReactIntegration.pinWidget = () => {
            const nextPinnedWidget = this.props.sideWidget.pinnedId != null ? null : this.props.sideWidget.activeId;
            const update = {
                type: 'string',
                _id: nextPinnedWidget,
            };

            sdApi.preferences.update(PINNED_WIDGET_USER_PREFERENCE_SETTINGS, update);

            // Pinned state can change, but the active widget shouldn't change
            // from this function
            this.props.onSideWidgetChange({
                activeId: this.props.sideWidget.activeId,
                pinnedId: nextPinnedWidget,
            });
        };

        widgetReactIntegration.getActiveWidget = () => {
            return this.props.sideWidget?.activeId;
        };

        widgetReactIntegration.getPinnedWidget = () => {
            return this.props.sideWidget?.pinnedId;
        };

        widgetReactIntegration.closeActiveWidget = () => {
            closedIntentionally.value = false;
            this.props.onSideWidgetChange({
                activeId: this.props.sideWidget?.pinnedId,
                pinnedId: this.props.sideWidget?.pinnedId,
            });
        };

        widgetReactIntegration.WidgetHeaderComponent = WidgetHeaderComponent;
        widgetReactIntegration.WidgetLayoutComponent = AuthoringWidgetLayoutComponent;

        widgetReactIntegration.disableWidgetPinning = props.disableWidgetPinning ?? false;

        this.cleanupFunctionsToRunBeforeUnmounting = [];

        this.componentRef = null;
    }

    setRef(ref: HTMLElement) {
        this.componentRef = ref;
    }

    setLoadingState(state: IStateLoaded<T>, loading: boolean): Promise<void> {
        return new Promise<void>((resolve) => {
            this.setState({
                ...state,
                loading,
            }, () => {
                setTimeout(() => {
                    /**
                     * Timeout is used to wait until the view re-renders with a loading indicator.
                     * This is a workaround for rare scenarios where a field has a lot of data
                     * and takes a long time to synchronously serialize to storage format causing
                     * the browser to lock up for some time.
                     *
                     * Without the timeout, loading indicator would only get shown AFTER the long task had finished.
                     */
                    resolve();
                });
            });
        });
    }

    initiateUnmounting(): Promise<void> {
        if (!this.state.initialized) {
            return Promise.resolve();
        } else {
            return this.props.authoringStorage.autosave.flush();
        }
    }

    cancelAutosave(): Promise<void> {
        const {authoringStorage} = this.props;

        authoringStorage.autosave.cancel();

        if (this.state.initialized && this.state.itemAutosaved != null) {
            return authoringStorage.autosave.delete(this.state.itemOriginal['_id'], this.state.itemAutosaved._etag);
        } else {
            return Promise.resolve();
        }
    }

    private showThemeConfigModal(state: IStateLoaded<T>) {
        showModal(({closeModal}) => {
            return (
                <ProofreadingThemeModal
                    onHide={closeModal}
                    onThemeChange={(res) => {
                        this.setState({
                            ...state,
                            allThemes: {
                                default: res.default,
                                proofreading: res.proofreading,
                            },
                        });
                    }}
                />
            );
        });
    }

    private computeEntity(state: IStateLoaded<T>, options?: {preferIncomplete?: IStoreValueIncomplete}): T {
        const allFields = state.profile.header.merge(state.profile.content);

        return serializeFieldsDataAndApplyOnEntity(
            state.itemWithChanges,
            allFields,
            state.fieldsDataWithChanges,
            state.userPreferencesForFields,
            this.props.fieldsAdapter,
            this.props.storageAdapter,
            options?.preferIncomplete ?? false,
        );
    }

    /**
     * This is a relatively computationally expensive operation that serializes all fields.
     * It is meant to be called when an article is to be saved/autosaved.
     */
    computeLatestEntity(options?: {preferIncomplete?: IStoreValueIncomplete}): T {
        const state = this.state;

        if (state.initialized !== true) {
            throw new Error('Authoring not initialized');
        }

        return this.computeEntity(state, options);
    }

    handleFieldChange(fieldId: string, data: unknown) {
        const {state} = this;

        if (state.initialized !== true) {
            throw new Error('can not change field value when authoring is not initialized');
        }

        const {onFieldChange} = this.props;
        const fieldsDataUpdated = state.fieldsDataWithChanges.set(fieldId, data);

        this.setState({
            ...state,
            fieldsDataWithChanges: onFieldChange == null
                ? fieldsDataUpdated
                : onFieldChange(
                    fieldId,
                    fieldsDataUpdated,
                    // `this.state` still holds the previous value here, so `computeLatestEntity`
                    // would hand the consumer an item one edit behind
                    (options) => this.computeEntity({...state, fieldsDataWithChanges: fieldsDataUpdated}, options),
                ),
        });
    }

    handleFieldsDataChange(fieldsData: Map<string, unknown>): void {
        const {state} = this;

        if (state.initialized) {
            this.setState({
                ...state,
                fieldsDataWithChanges: fieldsData,
            });
        }
    }

    hasUnsavedChanges() {
        if (this.state.initialized) {
            return (this.state.itemOriginal !== this.state.itemWithChanges)
                || (this.state.fieldsDataOriginal !== this.state.fieldsDataWithChanges);
        } else {
            return false;
        }
    }

    getVocabularyItems(vocabularyId): Array<IVocabularyItem> {
        const vocabulary = sdApi.vocabularies.getAll().get(vocabularyId);

        // a profile can enable a field whose vocabulary does not exist (e.g. `language` without `languages`)
        if (vocabulary == null) {
            return [];
        }

        if (vocabularyId === ANPA_CATEGORY.vocabularyId) {
            return vocabulary.items;
        }

        // without options the dropdown hides itself, which is how angular hides company codes
        if (vocabularyId === COMPANY_CODES_VOCABULARY_ID) {
            const fieldsData = this.state.initialized ? this.state.fieldsDataWithChanges : null;
            const offered = fieldsData != null && shouldOfferCompanyCodes(
                fieldsData.get(COMPANY_CODES_VOCABULARY_ID),
                fieldsData.get(ANPA_CATEGORY.fieldId),
                fieldsData.get('subject'),
            );

            return offered ? vocabulary.items : [];
        }

        const anpaCategoryQcodes: Array<string> = this.state.initialized ?
            (this.state.fieldsDataWithChanges.get(ANPA_CATEGORY.fieldId) as Array<any> ?? [])
            : [];

        if (vocabulary.service == null || vocabulary.service?.all != null) {
            return vocabulary.items.filter(
                (vocabularyItem) => {
                    if (vocabularyItem.service == null) {
                        return true;
                    } else {
                        return anpaCategoryQcodes.some((qcode) => vocabularyItem.service[qcode] != null);
                    }
                },
            );
        } else if (anpaCategoryQcodes.some((qcode) => vocabulary.service?.[qcode] != null)) {
            return vocabulary.items;
        } else {
            return [];
        }
    }

    private getItemAndAutosave(): Promise<{autosaved: T; saved: T}> {
        const {authoringStorage, itemId} = this.props;

        return Promise.all([
            authoringStorage.autosave.get(itemId).catch(() => null),
            authoringStorage.getEntity(itemId),
        ]).then(([autosaved, saved]) => ({autosaved, saved}));
    }

    componentDidMount() {
        const authThemes = ng.get('authThemes');

        this._mounted = true;

        const {authoringStorage} = this.props;

        Promise.all(
            [
                this.getItemAndAutosave().then((item) => {
                    const itemCurrent = item.autosaved ?? item.saved;

                    return authoringStorage.getContentProfile(itemCurrent, this.props.fieldsAdapter).then((profile) => {
                        return {item, profile};
                    });
                }),
                authoringStorage.getUserPreferences(),
                authThemes.get('theme'),
                authThemes.get('proofreadTheme'),
            ],
        ).then((res) => {
            const [{item, profile}, userPreferences, defaultTheme, proofReadingTheme] = res;

            const spellcheckerEnabled =
                userPreferences[SPELLCHECKER_PREFERENCE].enabled
                ?? userPreferences[SPELLCHECKER_PREFERENCE].default
                ?? true;

            profile.header.merge(profile.content).forEach(({id}) => {
                this.fieldRefs[id] = createRef();
            });

            const initialState = getInitialState(
                item,
                profile,
                userPreferences[AUTHORING_FIELD_PREFERENCES] ?? {},
                spellcheckerEnabled,
                this.props.fieldsAdapter,
                this.props.authoringStorage,
                this.props.storageAdapter,
                this.props.getLanguage(item.autosaved ?? item.saved),
                {},
                defaultTheme,
                proofReadingTheme,
            );

            this.props.onEditingStart?.(initialState.itemWithChanges);

            this.setState(initialState);

            if (this.componentRef != null && this.props.autoFocus !== false) {
                this.cleanupFunctionsToRunBeforeUnmounting.push(focusFirstChildInput(this.componentRef).cancel);
            }
        });

        registerToReceivePatches(this.props.itemId, (patch) => {
            const {state} = this;

            if (state.initialized) {
                this.setState({
                    ...state,
                    itemWithChanges: {
                        ...state.itemWithChanges,
                        ...patch,
                    },
                });
            }
        });

        this.cleanupFunctionsToRunBeforeUnmounting.push(
            addEditorEventListener('spellchecker__request_status', (event) => {
                if (this.state.initialized) {
                    event.detail(this.state.spellcheckerEnabled);
                }
            }),
        );

        this.cleanupFunctionsToRunBeforeUnmounting.push(
            addInternalEventListener(
                'replaceAuthoringDataWithChanges',
                (event) => {
                    const {state} = this;
                    const article = event.detail;

                    if (state.initialized) {
                        this.setState(this.updateItemWithChanges(state, article));
                    }
                },
            ),
        );

        this.cleanupFunctionsToRunBeforeUnmounting.push(
            addInternalEventListener(
                'dangerouslyOverwriteAuthoringData',
                (event) => {
                    if (event.detail.item._id === this.props.itemId) {
                        const patch = event.detail.item;

                        const {state} = this;

                        if (state.initialized) {
                            if (state.itemOriginal === state.itemWithChanges) {
                                /**
                                 * if object references are the same before patching
                                 * they should be the same after patching too
                                 * in order for checking for changes to work correctly
                                 * (reference equality is used for change detection)
                                 */

                                const patched = {
                                    ...state.itemOriginal,
                                    ...patch,
                                };

                                this.setState({
                                    ...state,
                                    itemOriginal: patched,
                                    itemWithChanges: patched,
                                });
                            } else {
                                this.setState({
                                    ...state,
                                    itemWithChanges: {
                                        ...state.itemWithChanges,
                                        ...patch,
                                    },
                                    itemOriginal: {
                                        ...state.itemOriginal,
                                        ...patch,
                                    },
                                });
                            }
                        }
                    }
                },
            ),
        );

        /**
         * Update UI when locked in another session,
         * regardless whether by same or different user.
         */
        this.cleanupFunctionsToRunBeforeUnmounting.push(
            addInternalWebsocketEventListener('item:lock', (data) => {
                const {user, lock_session, lock_time, _etag} = data.extra;

                const state = this.state;

                if (state.initialized && (state.itemOriginal._id === data.extra.item)) {
                    this.patchLockFields(state, {
                        _etag,
                        lock_session,
                        lock_time,
                        lock_user: user,
                        lock_action: 'edit',
                    });
                }
            }),
        );

        this.cleanupFunctionsToRunBeforeUnmounting.push(
            addInternalWebsocketEventListener('item:unlock', (data) => {
                const state = this.state;

                if (
                    state.initialized
                    && isUnlockedFromAnotherSession(state.itemOriginal, data.extra, sdApi.user.getSessionId())
                ) {
                    this.patchLockFields(state, {
                        lock_session: null,
                        lock_time: null,
                        lock_user: null,
                        lock_action: null,
                    });

                    ng.get('confirm').unlock(data.extra.user, (state.itemOriginal as unknown as IArticle).headline);
                }
            }),
        );

        this.cleanupFunctionsToRunBeforeUnmounting.push(
            addInternalEventListener(
                'dangerouslyOverwriteAuthoringField',
                (event) => {
                    if (event.detail.itemId === this.props.itemId) {
                        const patch = {[event.detail.field.key]: event.detail.field.value};

                        const {state} = this;

                        if (state.initialized) {
                            if (state.itemOriginal === state.itemWithChanges) {
                                /**
                                 * if object references are the same before patching
                                 * they should be the same after patching too
                                 * in order for checking for changes to work correctly
                                 * (reference equality is used for change detection)
                                 */

                                const patched = {
                                    ...state.itemOriginal,
                                    ...patch,
                                };

                                this.setState({
                                    ...state,
                                    itemOriginal: patched,
                                    itemWithChanges: patched,
                                });
                            } else {
                                this.setState({
                                    ...state,
                                    itemWithChanges: {
                                        ...state.itemWithChanges,
                                        ...patch,
                                    },
                                    itemOriginal: {
                                        ...state.itemOriginal,
                                        ...patch,
                                    },
                                });
                            }
                        }
                    }
                },
            ),
        );

        /**
         * Reload item if updated while locked in another session.
         * Unless there are unsaved changes.
         */
        this.cleanupFunctionsToRunBeforeUnmounting.push(
            addWebsocketEventListener('resource:updated', (event) => {
                const {_id, resource} = event.extra;
                const state = this.state;

                if (state.initialized !== true) {
                    return;
                }

                if (
                    this.props.resourceNames.includes(resource) !== true
                    || state.itemOriginal._id !== _id
                ) {
                    return;
                }

                if (authoringStorage.isLockedInCurrentSession(state.itemOriginal)) {
                    return;
                }

                if (this.hasUnsavedChanges()) {
                    return;
                }

                this.getItemAndAutosave().then((item) => {
                    this.setState(getInitialState(
                        item,
                        state.profile,
                        state.userPreferencesForFields,
                        state.spellcheckerEnabled,
                        this.props.fieldsAdapter,
                        this.props.authoringStorage,
                        this.props.storageAdapter,
                        this.props.getLanguage(item.autosaved ?? item.saved),
                        state.validationErrors,
                        state.allThemes.default,
                        state.allThemes.proofreading,
                    ));
                });
            }),
        );

        /**
         * marked_desks can change from outside this editor (the monitoring list, or another
         * session). Listen to 'item:marked_desks' and update here to avoid having stale marks.
         */
        this.cleanupFunctionsToRunBeforeUnmounting.push(
            addInternalWebsocketEventListener('item:marked_desks', (event) => {
                const {item_id, mark_id, marked, user_marked, date_marked} = event.extra;
                const state = this.state;

                if (state.initialized !== true || state.itemOriginal._id !== item_id) {
                    return;
                }

                const current = (state.itemWithChanges as unknown as IArticle).marked_desks ?? [];
                const alreadyMarked = current.some((desk) => desk.desk_id === mark_id);
                const shouldMark = marked === 1;

                if (shouldMark === alreadyMarked) {
                    return;
                }

                const nextMarkedDesks = shouldMark
                    ? [...current, {desk_id: mark_id, user_marked: user_marked!, date_marked: date_marked!}]
                    : current.filter((desk) => desk.desk_id !== mark_id);

                dispatchInternalEvent('dangerouslyOverwriteAuthoringData', {
                    item: {_id: item_id, marked_desks: nextMarkedDesks},
                });
            }),
        );

        this.cleanupFunctionsToRunBeforeUnmounting.push(
            addInternalEventListener('dangerouslyForceReloadAuthoring', () => {
                const state = this.state;

                if (state.initialized !== true) {
                    return;
                }

                this.getItemAndAutosave().then((item) => {
                    this.setState(getInitialState(
                        item,
                        state.profile,
                        state.userPreferencesForFields,
                        state.spellcheckerEnabled,
                        this.props.fieldsAdapter,
                        this.props.authoringStorage,
                        this.props.storageAdapter,
                        this.props.getLanguage(item.autosaved ?? item.saved),
                        state.validationErrors,
                        state.allThemes.default,
                        state.allThemes.proofreading,
                    ));
                });
            }),
        );
    }

    componentWillUnmount() {
        this._mounted = false;

        const state = this.state;

        if (state.initialized) {
            this.props.onEditingEnd?.(state.itemWithChanges);
        }

        unregisterFromReceivingPatches();

        for (const fn of this.cleanupFunctionsToRunBeforeUnmounting) {
            fn();
        }
    }

    componentDidUpdate(_prevProps, prevState: IState<T>) {
        const {authoringStorage} = this.props;
        const state = this.state;

        if (
            state.initialized
            && prevState.initialized
            && authoringStorage.isLockedInCurrentSession(state.itemOriginal)
        ) {
            const articleChanged = (state.itemWithChanges !== prevState.itemWithChanges)
                || (state.fieldsDataWithChanges !== prevState.fieldsDataWithChanges);

            if (articleChanged) {
                if (this.hasUnsavedChanges()) {
                    authoringStorage.autosave.schedule(
                        () => {
                            return this.computeLatestEntity({preferIncomplete: true});
                        },
                        (autosaved) => {
                            // Not `state` from above: other fields may have changed during the request.
                            if (this.state.initialized) {
                                this.setState({
                                    ...this.state,
                                    itemAutosaved: autosaved,
                                });
                            }
                        },
                        state.itemAutosaved,
                    );
                }
            }
        }
    }

    handleUnsavedChanges(state: IStateLoaded<T>): Promise<T> {
        return new Promise((resolve, reject) => {
            if (!this.hasUnsavedChanges()) {
                resolve(state.itemOriginal);
                return;
            }

            return showUnsavedChangesPrompt(true).then(({action, closePromptFn}) => {
                if (action === IUnsavedChangesActionWithSaving.cancelAction) {
                    closePromptFn();
                    reject();
                } else if (action === IUnsavedChangesActionWithSaving.discardChanges) {
                    this.discardUnsavedChanges(state).then(() => {
                        closePromptFn();

                        if (this.state.initialized) {
                            resolve(this.state.itemOriginal);
                        }
                    });
                } else if (action === IUnsavedChangesActionWithSaving.save) {
                    this.save(state).then(() => {
                        closePromptFn();

                        if (this.state.initialized) {
                            resolve(this.state.itemOriginal);
                        }
                    }).catch((e) => {
                        // Since we don't give modal control to the developer using authoring react
                        // we close the prompt and return an error
                        closePromptFn();
                        reject();
                    });
                } else {
                    assertNever(action);
                }
            });
        });
    }

    save(state: IStateLoaded<T>): Promise<T> {
        const {authoringStorage} = this.props;

        if ((this.props.validateBeforeSaving ?? true) === true) {
            const {profile} = state;
            const allFields = profile.header.merge(profile.content);

            let validationErrors = Map<string, string>(); // fieldId, errorMessage

            allFields.forEach((field) => {
                const fieldType = getField(field.fieldType);
                const fieldValue = state.fieldsDataWithChanges.get(field.id);

                const error = ((): string | null => {
                    if (!fieldType.hasValue(fieldValue)) {
                        return field.fieldConfig.required === true ? gettext('Field is required') : null;
                    } else if (fieldType.validate != null) {
                        return fieldType.validate(fieldValue, field.fieldConfig);
                    } else {
                        return null;
                    }
                })();

                if (error != null) {
                    validationErrors = validationErrors.set(field.id, error);
                }
            });

            if (validationErrors.size > 0) {
                const firstErrorFieldId = validationErrors.keySeq().first();

                this.setState({
                    ...state,
                    validationErrors: validationErrors.toObject(),
                }, () => {
                    const makeVisible = this.props.makeVisible ?? (() => Promise.resolve());

                    makeVisible().then(() => {
                        this.fieldRefs[firstErrorFieldId]?.current.scrollIntoView({behavior: 'smooth'});
                    });
                });

                return Promise.reject('validation errors were found');
            }
        }

        // the catch cannot tell which step rejected, and only a finished deletion really deletes
        let autosaveDeleted = false;

        return this.setLoadingState(state, true)
            .then(() => this.cancelAutosave())
            .then(() => {
                autosaveDeleted = true;

                return authoringStorage.saveEntity(
                    this.computeLatestEntity(),
                    state.itemOriginal,
                );
            })
            .catch((error) => {
                // placed before the state rebuilding below, so a failure to rebuild after a
                // successful save is not reported as the item not being saved
                if (this._mounted) {
                    /**
                     * Carrying over a deleted autosave would leave the reference pointing at
                     * nothing, and the next cancel (a retried save, or closing while discarding)
                     * would ask for it again. Nothing handles that rejection on the discard path.
                     *
                     * Clearing `loading` is the only change the setState guard allows while loading.
                     */
                    this.setLoadingState({
                        ...state,
                        itemAutosaved: autosaveDeleted ? null : state.itemAutosaved,
                    }, false);

                    // same conditions `componentDidUpdate` uses: nothing is worth autosaving
                    // once the lock is gone or there are no changes left
                    if (authoringStorage.isLockedInCurrentSession(state.itemOriginal) && this.hasUnsavedChanges()) {
                        authoringStorage.autosave.schedule(
                            () => this.computeLatestEntity({preferIncomplete: true}),
                            (autosaved) => {
                                // the object form is required: this class overrides `setState`
                                // and reads `args[0]['loading']` off it
                                if (this.state.initialized) {
                                    this.setState({
                                        ...this.state,
                                        itemAutosaved: autosaved,
                                    });
                                }
                            },
                            null,
                        );
                    }
                }

                const serverMessage = isHttpApiError(error)
                    ? error._issues?.['validator exception'] ?? error._error?.message
                    : null;

                notify.error(
                    serverMessage != null
                        ? gettext('Error. Item not updated: {{message}}', {message: serverMessage})
                        : gettext('Error. Item not updated.'),
                );

                return Promise.reject(error);
            })
            .then((item: T) => {
                let nextState: IStateLoaded<T>;

                try {
                    // `cancelAutosave()` above deleted the autosave document, so there is no
                    // autosave to reference anymore. Passing it here would leave `itemAutosaved`
                    // pointing at a non-existent resource and make the next autosave fail.
                    nextState = getInitialState(
                        {saved: item, autosaved: null},
                        state.profile,
                        state.userPreferencesForFields,
                        state.spellcheckerEnabled,
                        this.props.fieldsAdapter,
                        this.props.authoringStorage,
                        this.props.storageAdapter,
                        this.props.getLanguage(item),
                        {}, // clear validation errors
                        state.allThemes.default,
                        state.allThemes.proofreading,
                    );
                } catch (error) {
                    // the item is saved; only the editor state could not be rebuilt for it,
                    // and the editor holds an outdated etag from here on
                    if (this._mounted) {
                        this.setLoadingState({...state, itemAutosaved: null}, false);
                    }

                    notify.error(
                        gettext('Item was saved, but the editor could not be updated. Please reload the page.'),
                    );

                    throw error;
                }

                if (this._mounted) {
                    this.setState(nextState);
                }

                return item;
            });
    }

    /**
     * Only patches lock fields, so unsaved changes are preserved.
     * FINISH: remove IArticle usage
     */
    patchLockFields(state: IStateLoaded<T>, patch: Partial<IArticle>): void {
        if (!this.hasUnsavedChanges()) {
            /**
             * if object references are the same before patching
             * they should be the same after patching too
             * in order for checking for changes to work correctly
             * (reference equality is used for change detection)
             */

            const patched = {
                ...state.itemOriginal,
                ...patch,
            };

            this.setState({
                ...state,
                itemOriginal: patched,
                itemWithChanges: patched,
            });
        } else {
            this.setState({
                ...state,
                itemOriginal: {
                    ...state.itemOriginal,
                    ...patch,
                },
                itemWithChanges: {
                    ...state.itemWithChanges,
                    ...patch,
                },
            });
        }
    }

    /**
     * Unlocks article from other user that holds the lock
     * and locks for current user.
     */
    forceLock(state: IStateLoaded<T>): void {
        const {authoringStorage} = this.props;

        authoringStorage.forceLock(state.itemOriginal);
    }

    discardUnsavedChanges(state: IStateLoaded<T>): Promise<void> {
        return this.cancelAutosave().then(() => {
            return new Promise((resolve) => {
                const stateNext: IStateLoaded<T> = {
                    ...state,
                    itemWithChanges: state.itemOriginal,
                    fieldsDataWithChanges: state.fieldsDataOriginal,
                };

                this.setState(stateNext, () => {
                    resolve();
                });
            });
        });
    }

    /**
     * Closing is initiated, the logic to handle unsaved changes runs
     * and unless closing is cancelled by user action in the UI this.props.onClose is called.
     */
    initiateClosing(state: IStateLoaded<T>): void {
        const {authoringStorage} = this.props;

        this.setLoadingState(state, true).then(() => {
            authoringStorage.closeAuthoring(
                this.computeLatestEntity(),
                state.itemOriginal,
                this.hasUnsavedChanges(),
                () => {
                    authoringStorage.autosave.cancel();

                    if (state.itemAutosaved == null) {
                        return Promise.resolve();
                    }

                    return authoringStorage.autosave.delete(state.itemOriginal._id, state.itemAutosaved._etag);
                },
                () => this.props.onClose(),
            ).then(() => {
                /**
                 * The promise will also resolve
                 * if user decides to cancel closing.
                 */
                if (this._mounted) {
                    this.setLoadingState(state, false);
                }
            });
        });
    }

    setUserPreferences(val: IStateLoaded<T>['userPreferencesForFields']) {
        const state = this.state;

        if (state.initialized !== true) {
            return;
        }

        preferences.update(AUTHORING_FIELD_PREFERENCES, val);

        this.setState({
            ...state,
            userPreferencesForFields: val,
        });
    }

    toggleField(fieldId: string) {
        if (!this.state.initialized) {
            return;
        }

        const {profile, itemWithChanges, toggledFields, fieldsDataWithChanges} = this.state;
        const allFields = profile.header.merge(profile.content);
        const field = allFields.get(fieldId);
        const FieldEditorConfig = getField(field.fieldType);
        const {fieldsAdapter, getLanguage} = this.props;

        const toggledValueNext: boolean = !toggledFields[fieldId];

        const onToggledOn = fieldsAdapter[fieldId]?.onToggledOn ?? FieldEditorConfig.onToggledOn;

        /**
         * When toggled to "off", clear current value by setting an empty one.
         * Removing a value entirely wouldn't work, because our REST API
         * doesn't support patches that can remove keys.
         *
         * When toggled to "on", set value returned from `onToggledOn` if it is defined.
         */
        const fieldValuesNext = toggledValueNext === true
            ? onToggledOn == null ?
                fieldsDataWithChanges
                : fieldsDataWithChanges.set(
                    fieldId,
                    onToggledOn({
                        language: getLanguage(this.state.itemWithChanges),
                        config: field.fieldConfig,
                        editorPreferences: this.state.userPreferencesForFields[field.id],
                        fieldsData: this.state.fieldsDataWithChanges,
                    }),
                )
            : fieldsDataWithChanges.set(
                fieldId,
                FieldEditorConfig.getEmptyValue(field.fieldConfig, getLanguage(itemWithChanges)),
            );

        this.setState({
            ...this.state,
            toggledFields: {
                ...toggledFields,
                [fieldId]: toggledValueNext,
            },
            fieldsDataWithChanges: fieldValuesNext,
        });
    }

    updateItemWithChanges(state: IStateLoaded<T>, itemPartial: Partial<T>): IStateLoaded<T> {
        const {profile} = state;
        const fields = profile.header.merge(profile.content);

        const itemPatched = {
            ...state.itemWithChanges,
            ...itemPartial,
        };

        const fieldsDataNext = getFieldsData(
            itemPatched,
            fields,
            this.props.fieldsAdapter,
            this.props.authoringStorage,
            this.props.storageAdapter,
            this.props.getLanguage(itemPatched),
        );

        return {
            ...state,
            itemWithChanges: itemPatched,
            fieldsDataWithChanges: fieldsDataNext,
        };
    }

    onItemChange(state: IStateLoaded<T>, itemWithChanges: T) {
        this.setState({
            ...state,
            itemWithChanges,
        });
    }

    /**
     * Use this method sparingly. It is performance intensive.
     * It was added to make it possible to update data from outside authoring-react component.
     * The reason it is needed, is that authoring-react treats `fieldsData` as a source of truth
     * and when outside code sends updated `{item:T }` there is not other way for authoring-react
     * to apply it to `fieldsData`, but to re-initialize.
     */
    reinitialize(
        state: IStateLoaded<T>,
        itemWithUpdates: T,
        newProfile?: IContentProfileV2,
    ) {
        const item: {
            saved: T;
            autosaved: T;
        } = {
            saved: state.itemOriginal,
            autosaved: itemWithUpdates,
        };

        if (newProfile != null) {
            newProfile.header.merge(newProfile.content).forEach((x) => {
                this.fieldRefs[x.id] = createRef();
            });
        }

        this.setState(getInitialState(
            item,
            newProfile ?? state.profile,
            state.userPreferencesForFields,
            state.spellcheckerEnabled,
            this.props.fieldsAdapter,
            this.props.authoringStorage,
            this.props.storageAdapter,
            this.props.getLanguage(item.autosaved ?? item.saved),
            state.validationErrors,
            state.allThemes.default,
            state.allThemes.proofreading,
        ));
    }

    public getExposed(): IExposedFromAuthoring<T> {
        const {state} = this;

        if (state.initialized === false) {
            throw new Error('Can\'t get exposed if state isn\'t loaded');
        }

        const {onClose, authoringStorage, fieldsAdapter, storageAdapter, sideWidget} = this.props;

        return {
            item: state.itemWithChanges,
            contentProfile: state.profile,
            getLatestItem: this.computeLatestEntity,
            fieldsData: state.fieldsDataWithChanges,
            handleFieldsDataChange: this.handleFieldsDataChange,
            hasUnsavedChanges: () => this.hasUnsavedChanges(),
            handleUnsavedChanges: () => this.handleUnsavedChanges(state),
            discardUnsavedChanges: () => this.discardUnsavedChanges(state),
            save: () => this.save(state),
            initiateClosing: () => this.initiateClosing(state),
            keepChangesAndClose: () => onClose(),
            onItemChange: (item: T) => this.onItemChange(state, item),
            stealLock: () => this.forceLock(state),
            authoringStorage: authoringStorage,
            storageAdapter: storageAdapter,
            fieldsAdapter: fieldsAdapter,
            sideWidget: sideWidget?.activeId,
            toggleTheme: () => {
                this.setState({
                    ...state,
                    proofreadingEnabled: !state.proofreadingEnabled,
                });
            },
            proofreadingEnabled: state.proofreadingEnabled,
            printPreview: () => {
                previewAuthoringEntity(
                    state.itemWithChanges,
                    state.profile,
                    state.fieldsDataWithChanges,
                );
            },
            configureTheme: () => {
                this.showThemeConfigModal(state);
            },
            toggleSideWidget: (id) => {
                const activeWidgetId = this.props.sideWidget?.activeId;

                this.props.onSideWidgetChange({
                    activeId: id,
                    pinnedId: id === activeWidgetId ? activeWidgetId : this.props.sideWidget?.pinnedId,
                });
            },
            reinitialize: (item, profile) => {
                // Read this.state at call time. This runs after the dropdown's async step, so the
                // `state` captured by the closure can be stale (e.g. an _etag bumped by a save in
                // between); reinitializing from it would use outdated data.
                if (this.state.initialized) {
                    this.reinitialize(this.state, item, profile);
                }
            },
            getValidationErrors: () => {
                return state.validationErrors;
            },
            setValidationErrors: (validationErrors) => {
                this.setState({
                    ...state,
                    validationErrors,
                });
            },
            spellchecker: {
                enabled: state.spellcheckerEnabled,
                setSpellcheckerStatus: (enabled) => {
                    this.setState({
                        ...state,
                        spellcheckerEnabled: enabled,
                    });

                    dispatchEditorEvent('spellchecker__set_status', enabled);

                    preferences.update(SPELLCHECKER_PREFERENCE, {
                        type: 'bool',
                        enabled: enabled,
                        default: true,
                    });
                },
            },
        };
    }

    render() {
        const state = this.state;
        const {getLanguage, getSidePanel} = this.props;

        if (state.initialized !== true) {
            return null;
        }

        const exposed = this.getExposed();
        const authoringOptions: IAuthoringOptions<T> | null = this.props.getInlineToolbarActions != null
            ? this.props.getInlineToolbarActions(exposed)
            : null;
        const readOnly = state.initialized ? authoringOptions?.readOnly : false;
        const OpenWidgetComponent = getSidePanel == null ? null : this.props.getSidePanel(exposed, readOnly);
        const authoringActions = this.props.getActions?.(exposed) ?? [];
        const keyBindingsFromAuthoringActions: IKeyBindings = authoringActions.reduce((acc, action) => {
            return {
                ...acc,
                ...(action.keyBindings ?? {}),
            };
        }, {});

        const widgetsCount = this.props.getSidebarWidgetsCount(exposed);
        const widgetKeybindings: IKeyBindings = {};

        for (let i = 0; i < widgetsCount; i++) {
            widgetKeybindings[`ctrl+alt+${i + 1}`] = () => {
                const nextWidgetId = this.props.getSideWidgetIdAtIndex(exposed.item, i, readOnly);

                // the widget refuses to open for this item; opening it would blank the panel
                if (nextWidgetId == null) {
                    return;
                }

                this.props.onSideWidgetChange({
                    activeId: nextWidgetId,
                    pinnedId: this.props.sideWidget?.pinnedId,
                });
            };
        }

        const primaryToolbarWidgets: Array<ITopBarWidget<T>> = authoringOptions?.actions ?? [];

        if (authoringActions.length > 0) {
            primaryToolbarWidgets.push({
                group: 'end',
                priority: 0.4,
                component: () => (
                    <AuthoringActionsMenu getActions={() => authoringActions} />
                ),
                availableOffline: true,
            });
        }

        const extraPrimaryToolbarWidgets = this.props.getAuthoringPrimaryToolbarWidgets?.(exposed) ?? [];
        const secondaryToolbarWidgets = this.props.getSecondaryToolbarWidgets?.(exposed) ?? [];

        const allKeyBindings: IKeyBindings = {
            ...getKeyBindingsFromActions(secondaryToolbarWidgets),
            ...getKeyBindingsFromActions(authoringOptions?.actions ?? []),
            ...keyBindingsFromAuthoringActions,
            ...widgetKeybindings,
        };

        const activeTheme = state.proofreadingEnabled ? state.allThemes.proofreading : state.allThemes.default;

        const uiTheme: IAuthoringSectionTheme = {
            // Colours resolve against the `sd-editor--theme-*` class around the content section.
            backgroundColor: 'var(--sd-editor-color-surface-main)',
            backgroundColorSecondary: 'var(--sd-editor-color-surface-subdued)',
            textColor: 'var(--sd-editor-color-text-default)',
            fontFamily: getEditorFontFamily(activeTheme.font),
            fieldTheme: {
                headline: {
                    fontSize: getUiThemeFontSizeHeading(activeTheme.headline),
                },
                abstract: {
                    fontSize: getUiThemeFontSize(activeTheme.abstract),
                },
                body_html: {
                    fontSize: getUiThemeFontSize(activeTheme.body),
                },
            },
        };

        const isPinned = this.props.sideWidget?.pinnedId != null;
        const allWidgets = primaryToolbarWidgets.concat(extraPrimaryToolbarWidgets);

        const inlineToolbarContextValue = {
            exposed: exposed,
            setFullWidth: authoringOptions?.inlineToolbarContext?.setFullWidth ?? null,
            fullWidth: authoringOptions?.inlineToolbarContext?.fullWidth ?? false,
        };

        const toolbarContextValue = {
            exposed: exposed,
            authoringStorage: this.props.authoringStorage,
        };

        return (
            <InlineToolbarContextProvider
                exposed={inlineToolbarContextValue.exposed}
                setFullWidth={inlineToolbarContextValue.setFullWidth}
                fullWidth={inlineToolbarContextValue.fullWidth}
            >
                <ToolbarContextProvider
                    exposed={toolbarContextValue.exposed}
                    authoringStorage={toolbarContextValue.authoringStorage}
                    readOnly={readOnly === true}
                >
                    <div style={{display: 'contents'}} className={this.props.className} ref={this.setRef}>
                        {state.loading && (<Loader overlay />)}

                        <WithKeyBindings keyBindings={allKeyBindings}>
                            <Layout.AuthoringFrame
                                // Both bars go in the frame's header slot, which spans the side tab
                                // columns, so the side tabs and their panels start below them.
                                header={allWidgets.length < 1 && secondaryToolbarWidgets.length < 1 ? null : (
                                    <React.Fragment>
                                        {allWidgets.length > 0 && (
                                            <AuthoringPrimaryToolbar
                                                entity={state.itemWithChanges}
                                                widgets={allWidgets}
                                            />
                                        )}
                                        {secondaryToolbarWidgets.length > 0 && (
                                            <AuthoringSecondaryToolbar
                                                entity={state.itemWithChanges}
                                                widgets={secondaryToolbarWidgets}
                                            />
                                        )}
                                    </React.Fragment>
                                )}
                                main={(
                                    <Layout.AuthoringMain
                                        noPaddingForContent
                                        hideCollapseButton={state.profile.content.count() < 1}
                                        headerCollapsed={this.props.headerCollapsed}
                                        headerPadding={{
                                            top: 8,
                                            bottom: state.profile.header.count() < 1 ? 8 : undefined,
                                            inlineEnd: allWidgets.length === 1 ? MIN_HEADER_PADDING : undefined,
                                            inlineStart: allWidgets.length === 1
                                                ? MIN_HEADER_PADDING
                                                : undefined,
                                        }}
                                        authoringHeader={(
                                            <div style={{width: '100%'}}>
                                                {this.props.headerToolbar != null && (
                                                    <AuthoringHeaderInfo
                                                        entity={state.itemWithChanges}
                                                        widgets={this.props.headerToolbar(exposed) ?? []}
                                                    />
                                                )}
                                                <AuthoringSection
                                                    fieldRefs={this.fieldRefs}
                                                    fields={this.prepareHeaderFields(state.profile.header)}
                                                    fieldsData={state.fieldsDataWithChanges}
                                                    onChange={this.handleFieldChange}
                                                    reinitialize={(item) => {
                                                        this.reinitialize(state, item);
                                                    }}
                                                    language={getLanguage(state.itemWithChanges)}
                                                    userPreferencesForFields={state.userPreferencesForFields}
                                                    useHeaderLayout
                                                    setUserPreferencesForFields={this.setUserPreferences}
                                                    getVocabularyItems={this.getVocabularyItems}
                                                    toggledFields={state.toggledFields}
                                                    toggleField={this.toggleField}
                                                    readOnly={readOnly}
                                                    validationErrors={state.validationErrors}
                                                    item={state.itemWithChanges}
                                                    computeLatestEntity={this.computeLatestEntity}
                                                    fieldTemplate={this.props.fieldTemplate}
                                                />
                                            </div>
                                        )}
                                    >
                                        {state.profile.content.count() < 1 ? null : (
                                            <div
                                                className={`theme-editor sd-editor--theme-${activeTheme.theme}`}
                                                data-theme={getEditorThemeDataTheme(activeTheme.theme)}
                                            >
                                                <AuthoringSection
                                                    fieldRefs={this.fieldRefs}
                                                    uiTheme={uiTheme}
                                                    editorTheme={activeTheme}
                                                    fields={state.profile.content}
                                                    fieldsData={state.fieldsDataWithChanges}
                                                    onChange={this.handleFieldChange}
                                                    reinitialize={(item) => {
                                                        this.reinitialize(state, item);
                                                    }}
                                                    language={getLanguage(state.itemWithChanges)}
                                                    userPreferencesForFields={state.userPreferencesForFields}
                                                    setUserPreferencesForFields={this.setUserPreferences}
                                                    getVocabularyItems={this.getVocabularyItems}
                                                    toggledFields={state.toggledFields}
                                                    toggleField={this.toggleField}
                                                    readOnly={readOnly}
                                                    validationErrors={state.validationErrors}
                                                    item={state.itemWithChanges}
                                                    computeLatestEntity={this.computeLatestEntity}
                                                    fieldTemplate={this.props.fieldTemplate}
                                                />
                                            </div>
                                        )}
                                    </Layout.AuthoringMain>
                                )}
                                sideOverlay={!isPinned && OpenWidgetComponent != null && OpenWidgetComponent}
                                sideOverlayOpen={!isPinned && OpenWidgetComponent != null}
                                sidePanel={isPinned && OpenWidgetComponent != null && OpenWidgetComponent}
                                sidePanelOpen={isPinned && OpenWidgetComponent != null}
                                sideBar={this.props.getSidebar?.(exposed, readOnly)}
                            />
                        </WithKeyBindings>

                        {/*
                          * Deliberately outside the frame. The frame routes everything it is
                          * given into a side widget slot, and those slots clip: the overlay
                          * track is a zero-width column and the pinned track sets
                          * `overflow-x: hidden`.
                          */}
                        {this.props.getOverlayPanel?.(exposed)}

                        {isPinned && OpenWidgetComponent != null && (
                            <PinnedWidgetLayoutSync getContainer={() => this.componentRef} />
                        )}
                    </div>
                </ToolbarContextProvider>
            </InlineToolbarContextProvider>
        );
    }
}
