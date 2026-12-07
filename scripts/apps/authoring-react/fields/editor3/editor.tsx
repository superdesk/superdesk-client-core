import * as React from 'react';
import {
    IArticle,
    IAttachmentsValueOperational,
    IEditorComponentProps,
    IEditor3ValueOperational,
    IEditor3Config,
} from 'superdesk-api';
import {gettextPlural} from 'core/utils';
import {getInitialSpellcheckerData} from 'core/editor3/store';
import ng from 'core/services/ng';
import {Provider} from 'react-redux';
import {Editor3} from 'core/editor3/components';
import {
    setExternalOptions,
    EditorLimit,
    setHighlightCriteria,
    findPrev,
    findNext,
    replace,
    replaceAll,
    setSpellcheckerStatus,
    changeLimitConfig,
    multiReplace,
    patchHTMLonEditorState,
    setEditorStateFromItem,
    changeEditorState,
} from 'core/editor3/actions';
import {ReactContextForEditor3} from 'core/editor3/directive';
import {
    DEFAULT_UI_FOR_EDITOR_LIMIT,
    CharacterLimitUiBehavior,
    CharacterCountConfigModal,
} from 'apps/authoring/authoring/components/CharacterCountConfigButton';
import {showModal} from '@sourcefabric/common';
import {addEditorEventListener, dispatchEditorEvent} from '../../authoring-react-editor-events';
import {setFindCriteria} from './find-and-replace';
import {getAutocompleteSuggestions} from 'core/helpers/editor';
import {EditorState} from 'draft-js';
import {Select, Option} from 'superdesk-ui-framework/react';
import {appendText} from 'core/editor3/helpers/draftInsertEntity';
import {Spacer, SpacerBlock} from 'core/ui/components/Spacer';
import {canAddArticleEmbed} from 'core/editor3/components/article-embed/can-add-article-embed';
import {TextStatistics} from '../../../authoring/authoring/components/text-statistics';
import {isSpacerTreeEmpty} from '@sourcefabric/common';
import {ATTACHMENTS_FIELD_ID} from '../attachments';

interface IUserPreferences {
    characterLimitMode?: CharacterLimitUiBehavior;
}

type IProps = IEditorComponentProps<IEditor3ValueOperational, IEditor3Config, IUserPreferences>;

interface IState {
    /**
     * Wait until redux store is fully initialized before rendering the editor.
     * Initial spellchecking is done on `componentDidMount` and wouldn't work otherwise.
     */
    ready: boolean;

    /**
     * Whether changes in the editor reach `onChange` yet.
     * Text typed before that is not added to `fieldsData`.
     */
    subscribed: boolean;

    autocompleteSuggestions: Array<string>;
}

export class Editor extends React.PureComponent<IProps, IState> {
    private eventListenersToRemoveBeforeUnmounting: Array<() => void>;
    private unmountAbortController: AbortController;

    constructor(props: IProps) {
        super(props);

        this.state = {
            ready: false,
            subscribed: false,
            autocompleteSuggestions: [],
        };

        this.eventListenersToRemoveBeforeUnmounting = [];
        this.unmountAbortController = new AbortController();
    }

    getCharacterLimitPreference(): EditorLimit | null {
        if (typeof this.props.config.maxLength !== 'number') {
            return null;
        }

        return {
            ui: this.props.editorPreferences.characterLimitMode ?? DEFAULT_UI_FOR_EDITOR_LIMIT,
            chars: this.props.config.maxLength,
        };
    }

    syncPropsWithReduxStore() {
        const store = this.props.value.store;

        store.dispatch(setExternalOptions({
            editorFormat: this.props.config.editorFormat ?? [],
            singleLine: this.props.config.singleLine ?? false,
            readOnly: this.props.readOnly || this.props.config.readOnly,
            spellchecking: getInitialSpellcheckerData(ng.get('spellcheck'), this.props.language),
            limitConfig: this.getCharacterLimitPreference(),
            softLimitConfig: this.props.config.maxSoftLength,
            showFloatingCount: this.props.config.showFloatingCount ?? false,
            item: this.getItemForEditor(),
        }));
    }

    /**
     * Without the attachments field in the profile, attachments added from the widget are kept on the article.
     */
    getAttachments(props: IProps): IArticle['attachments'] {
        if (props.fieldsData.has(ATTACHMENTS_FIELD_ID)) {
            const attachments = props.fieldsData.get(ATTACHMENTS_FIELD_ID) as IAttachmentsValueOperational | undefined;

            return (attachments ?? []).map(({id}) => ({attachment: id}));
        } else {
            return props.item?.attachments ?? [];
        }
    }

    getItemForEditor(): Partial<IArticle> {
        return {
            language: this.props.language, // required for annotations to work
            attachments: this.getAttachments(this.props), // listed by the link dialog
        };
    }

    /**
     * Can be called multiple times.
     */
    initializeEditor() {
        if (this.state.ready === true || this.state.subscribed === true) {
            this.setState({ready: false, subscribed: false});
        }

        const store = this.props.value.store;

        this.syncPropsWithReduxStore();

        getAutocompleteSuggestions(this.props.editorId, this.props.language).then((autocompleteSuggestions) => {
            this.setState({ready: true, autocompleteSuggestions});

            // setting initial spellchecker status (and marking spelling issues)
            dispatchEditorEvent('spellchecker__request_status', (status) => {
                this.props.value.store.dispatch(
                    setSpellcheckerStatus(
                        status,
                        this.unmountAbortController.signal,
                    ),
                );
            });

            /**
             * Avoid triggering `onChange` when nothing has actually changed.
             * Spellchecker modifies inline styles (instead of being implemented as a decorator)
             * and thus makes it impossible to check in a performant manner whether there
             * were any actual changes when comparing 2 content states.
             */
            setTimeout(() => {
                store.subscribe(() => {
                    const contentState = store.getState().editorState.getCurrentContent();

                    if (this.props.value.contentState !== contentState) {
                        this.props.onChange({store, contentState});
                    }
                });

                // a timer from an earlier initialization must not mark the current store as subscribed
                if (!this.unmountAbortController.signal.aborted && store === this.props.value.store) {
                    this.setState({subscribed: true});
                }
            }, 1000);
        });
    }

    componentDidMount() {
        this.initializeEditor();

        /**
         *
         * FIND AND REPLACE
         *
         */

        this.eventListenersToRemoveBeforeUnmounting.push(
            addEditorEventListener('find_and_replace__find', (event) => {
                const {editorId, text, caseSensitive} = event.detail;

                if (editorId !== this.props.editorId) {
                    return;
                }

                setFindCriteria(this.props.value.store, text, caseSensitive);
            }),
        );

        this.eventListenersToRemoveBeforeUnmounting.push(
            addEditorEventListener('find_and_replace__find_distinct', (event) => {
                const {editorId, matches, caseSensitive} = event.detail;

                if (editorId !== this.props.editorId) {
                    return;
                }

                const diff = matches.reduce((acc, key) => {
                    acc[key] = '';

                    return acc;
                }, {});

                this.props.value.store.dispatch(
                    setHighlightCriteria({diff, caseSensitive}),
                );
            }),
        );

        this.eventListenersToRemoveBeforeUnmounting.push(
            addEditorEventListener('find_and_replace__request_for_current_selection_index', (event) => {
                dispatchEditorEvent(
                    'find_and_replace__receive_current_selection_index',
                    {editorId: this.props.editorId, selectionIndex: this.props.value.store.getState().searchTerm.index},
                );
            }),
        );

        this.eventListenersToRemoveBeforeUnmounting.push(
            addEditorEventListener('find_and_replace__find_prev', (event) => {
                const {editorId} = event.detail;

                if (editorId !== this.props.editorId) {
                    return;
                }

                this.props.value.store.dispatch(findPrev());
            }),
        );

        this.eventListenersToRemoveBeforeUnmounting.push(
            addEditorEventListener('find_and_replace__find_next', (event) => {
                const {editorId} = event.detail;

                if (editorId !== this.props.editorId) {
                    return;
                }

                this.props.value.store.dispatch(findNext());
            }),
        );

        this.eventListenersToRemoveBeforeUnmounting.push(
            addEditorEventListener('find_and_replace__replace', (event) => {
                const {editorId, replaceWith, replaceAllMatches} = event.detail;

                if (editorId !== this.props.editorId) {
                    return;
                }

                if (replaceAllMatches) {
                    this.props.value.store.dispatch(replaceAll(replaceWith));
                } else {
                    this.props.value.store.dispatch(replace(replaceWith));
                }
            }),
        );

        this.eventListenersToRemoveBeforeUnmounting.push(
            addEditorEventListener('find_and_replace__multi_replace', (event) => {
                const {editorId, replaceWith} = event.detail;

                if (editorId !== this.props.editorId) {
                    return;
                }

                this.props.value.store.dispatch(multiReplace(replaceWith));
            }),
        );

        this.eventListenersToRemoveBeforeUnmounting.push(
            addEditorEventListener('authoring__patch_html', (event) => {
                const {editorId, editorState, html} = event.detail;

                if (editorId !== this.props.editorId) {
                    return;
                }

                this.props.value.store.dispatch(patchHTMLonEditorState({editorState, html, simpleReplace: false}));
            }),
        );

        this.eventListenersToRemoveBeforeUnmounting.push(
            addEditorEventListener('authoring__update_editor_state', (event) => {
                const {editorId, article} = event.detail;

                if (editorId !== this.props.editorId) {
                    return;
                }

                this.props.value.store.dispatch(setEditorStateFromItem(article, editorId));
            }),
        );

        this.eventListenersToRemoveBeforeUnmounting.push(
            addEditorEventListener('spellchecker__set_status', (event) => {
                this.props.value.store.dispatch(
                    setSpellcheckerStatus(
                        event.detail,
                        this.unmountAbortController.signal,
                    ),
                );
            }),
        );
    }

    componentWillUnmount() {
        this.unmountAbortController.abort();
        for (const fn of this.eventListenersToRemoveBeforeUnmounting) {
            fn();
        }
    }

    componentDidUpdate(prevProps: IProps) {
        if (this.props.value.store !== prevProps.value.store) {
            this.initializeEditor();
        } else if (
            this.props.config !== prevProps.config
            || this.props.readOnly !== prevProps.readOnly
            || this.props.config.readOnly !== prevProps.config.readOnly
            || this.props.editorPreferences !== prevProps.editorPreferences
            || this.props.language !== prevProps.language
        ) {
            this.syncPropsWithReduxStore();
        } else if (
            this.props.fieldsData.get(ATTACHMENTS_FIELD_ID) !== prevProps.fieldsData.get(ATTACHMENTS_FIELD_ID)
            || this.props.item?.attachments !== prevProps.item?.attachments
        ) {
            this.props.value.store.dispatch(setExternalOptions({item: this.getItemForEditor()}));
        }
    }

    render() {
        if (this.state.ready !== true) {
            return null;
        }

        const Container = this.props.container;

        const store = this.props.value.store;
        const {config} = this.props;
        const characterLimitConfig = this.getCharacterLimitPreference();
        const plainText = this.props.value.contentState.getPlainText();
        const invalidCharsDetected = (config.disallowedCharacters ?? []).filter((char) => plainText.includes(char));
        const showStatistics = config.showStatistics ?? true;

        const miniToolbar = (
            <Spacer v gap="0" noWrap>
                <Spacer h gap="8" noWrap>
                    {
                        showStatistics && (
                            <TextStatistics
                                text={this.props.value.contentState.getPlainText()}
                                language={this.props.language}
                                limit={this.props.config.maxLength}
                                singleLine={config.singleLine ?? false}
                            />
                        )
                    }

                    {
                        characterLimitConfig != null && (
                            <div>
                                <button
                                    onClick={() => {
                                        showModal(({closeModal}) => (
                                            <CharacterCountConfigModal
                                                closeModal={closeModal}
                                                value={characterLimitConfig.ui}
                                                onChange={(ui) => {
                                                    const nextValue: EditorLimit = {
                                                        ...characterLimitConfig,
                                                        ui: ui,
                                                    };

                                                    this.props.onEditorPreferencesChange({
                                                        characterLimitMode: ui,
                                                    });

                                                    this.props.value.store.dispatch(
                                                        changeLimitConfig(nextValue),
                                                    );
                                                }}
                                            />
                                        ));
                                    }}
                                >
                                    <i className="icon-settings" />
                                </button>
                            </div>
                        )
                    }
                </Spacer>

                {
                    invalidCharsDetected.length > 0 && (
                        <div
                            style={{
                                display: 'flex',
                                gap: '10px',
                                alignItems: 'center',
                                justifyContent: 'end',
                            }}
                        >
                            <div className="editor3-invalid-chars-error">
                                {gettextPlural(
                                    invalidCharsDetected.length,
                                    'Character {{chars}} is not allowed',
                                    'The following characters are not allowed {{chars}}',
                                    {chars: invalidCharsDetected.join(' ')},
                                )}
                            </div>
                        </div>
                    )
                }
            </Spacer>
        );

        const options = this.props.config.vocabularyId != null
            ? this.props.getVocabularyItems(this.props.config.vocabularyId)
            : null;

        const HelperComponent = this.props.config.helperComponent;

        return (
            <Container
                /**
                 * if spacer is empty, pass undefined
                 * to allow consumers apply conditional logic based on presence of mini toolbar
                 */
                miniToolbar={isSpacerTreeEmpty(miniToolbar) ? undefined : miniToolbar}
            >
                {
                    HelperComponent != null && (
                        <HelperComponent
                            language={this.props.language}
                            readOnly={this.props.readOnly}
                            onChange={(value) => {
                                this.props.onChange(value);
                            }}
                        />
                    )
                }

                <Provider store={store}>
                    <ReactContextForEditor3.Provider value={store}>
                        {
                            options != null && (
                                <>
                                    <Select
                                        value=""
                                        onChange={(value) => {
                                            const editorState: EditorState = this.props.value.store
                                                .getState().editorState;

                                            this.props.value.store.dispatch(
                                                changeEditorState(appendText(value as string, editorState)),
                                            );
                                        }}
                                        label=""
                                        labelHidden
                                    >
                                        <Option value="" />
                                        {
                                            options.map((vocabularyItem, i) => (
                                                <Option key={i} value={vocabularyItem.value}>
                                                    {vocabularyItem.value}
                                                </Option>
                                            ))
                                        }
                                    </Select>
                                    <SpacerBlock v gap="16" />
                                </>
                            )
                        }

                        <div
                            className={this.props.config.compact ?? false ? 'sd-input-style' : undefined}
                            data-editor3-subscribed={this.state.subscribed}
                        >
                            <Editor3
                                expandable={this.props.config.expandable}
                                uiTheme={this.props.uiTheme}
                                scrollContainer=".sd-editor-content__main-container"
                                singleLine={config.singleLine ?? false}
                                cleanPastedHtml={config.cleanPastedHtml ?? false}
                                autocompleteSuggestions={this.state.autocompleteSuggestions}
                                canAddArticleEmbed={(srcId: string) => canAddArticleEmbed(srcId, this.props.item._id)}
                            />
                        </div>
                    </ReactContextForEditor3.Provider>
                </Provider>
            </Container>
        );
    }
}
