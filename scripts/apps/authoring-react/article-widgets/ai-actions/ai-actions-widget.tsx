import React from 'react';
import type {IArticle, IArticleSideWidgetComponentType, IContentProfile, IVocabularyItem} from 'superdesk-api';
import {
    Button,
    ContentDivider,
    EmptyState,
    Heading,
    IconButton,
    Loader,
    Spacer,
} from 'superdesk-ui-framework/react';
import {showModal} from '@sourcefabric/common';
import {sdApi} from 'api';
import ng from 'core/services/ng';
import {gettext, stripHtmlTags} from 'core/utils';
import {notify} from 'core/notify/notify';
import {dispatchInternalEvent} from 'core/internal-events';
import {dataApi} from 'core/helpers/CrudManager';
import {sanitizeHtmlContent} from 'core/helpers/sanitize-html-input';
import {openArticle} from 'core/get-superdesk-api-implementation';
import {authoringReactViewEnabled} from 'appConfig';
import {AuthoringWidgetHeading} from 'apps/dashboard/widget-heading';
import {AuthoringWidgetLayout} from 'apps/dashboard/widget-layout';
import {getLabelForFieldId} from 'apps/workspace/helpers/getLabelForFieldId';
import {getFieldsData} from '../../authoring-react';
import {authoringStorageIArticle} from '../../data-layer';
import {getFieldsAdapter} from '../../field-adapters';
import {getAvailableActions, reportOutcome, runAction} from './api';
import {
    getAngularFieldWrites,
    getArticleWithValues,
    getCopyPatch,
    getInitialWidgetState,
    getInputFields,
    getLanguageName,
    getNewItemData,
    getTargetLanguages,
    getUnreadableAnswerMessage,
    groupActions,
    isFieldsActionType,
    isFieldsResult,
    isOutputFieldAvailable,
    isPlainTextField,
    toErrorMessage,
    toStoredValue,
} from './helpers';
import {getFieldView} from './field-view';
import type {
    IAIActionsWidgetState,
    IAIFieldView,
    IAILanguage,
    IAIMediaTexts,
    IAvailableAIAction,
    IRunState,
} from './interfaces';
import {AIActionList} from './components/action-list';
import {AIActionResult} from './components/action-result';
import {AIFieldsModal} from './components/fields-modal';

export const AI_ACTIONS_WIDGET_ID = 'ai-actions';

// Can't call `gettext` in the top level
export const getAIActionsWidgetLabel = () => gettext('AI Actions');

const AI_STUDIO_PATH = '/ai-studio/editorial-actions';

type IState = IAIActionsWidgetState;

type IFieldValues = {[fieldId: string]: string};

export class AIActionsWidget extends React.PureComponent<IArticleSideWidgetComponentType, IState> {
    private unmounted = false;

    constructor(props: IArticleSideWidgetComponentType) {
        super(props);

        // Authoring passes back the state the widget had when it was mounted again
        this.state = getInitialWidgetState(props.initialState);
    }

    componentDidMount() {
        if (this.state.available.status === 'ready') {
            this.rerunOpenAction(this.state.available.actions);
        } else {
            this.loadActions();
        }
    }

    // Answers are not reported as discarded here: unmounting is also how pinning remounts the widget
    componentWillUnmount() {
        this.unmounted = true;
    }

    /** An action whose run was in flight when the widget was mounted again is run again */
    private rerunOpenAction(actions: Array<IAvailableAIAction>) {
        const {activeActionId, runs} = this.state;
        const action = actions.find(({_id}) => _id === activeActionId);

        if (action != null && runs[action._id] == null) {
            this.run(action);
        }
    }

    private loadActions = () => {
        this.setState({available: {status: 'loading'}});

        getAvailableActions(this.props.article._id).then(
            (actions) => {
                if (!this.unmounted) {
                    this.setState({available: {status: 'ready', actions}}, () => this.rerunOpenAction(actions));
                }
            },
            (error) => {
                if (!this.unmounted) {
                    this.setState({available: {status: 'error', message: toErrorMessage(error)}});
                }
            },
        );
    };

    /** Authoring-angular stubs `getLatestArticle` with an empty object, hence the fallback */
    private getLatestArticle(): IArticle {
        const latest = this.props.getLatestArticle?.();

        return latest?._id == null ? this.props.article : latest;
    }

    private getContentProfile(): IContentProfile | null {
        const profileId = this.props.article.profile;

        return profileId == null ? null : sdApi.contentProfiles.get(profileId) ?? null;
    }

    /** Authoring-angular passes no `readOnly`, so its own rule for widgets that edit is used */
    private isReadOnly(): boolean {
        if (this.props.readOnly != null) {
            return this.props.readOnly;
        }

        const {article} = this.props;
        const stage = article.task?.stage;

        return article._editable !== true || (stage != null && ng.get('desks').isReadOnlyStage(stage));
    }

    private getLanguages(): Array<IVocabularyItem> {
        return sdApi.vocabularies.getAll().get('languages')?.items ?? [];
    }

    private getOriginalLanguage(languages: Array<IVocabularyItem>, article: IArticle): IAILanguage | null {
        const name = getLanguageName(languages, article.language);

        return name == null ? null : {qcode: article.language, name};
    }

    private getFieldLabel = (fieldId: string): string => {
        return getLabelForFieldId(fieldId, sdApi.vocabularies.getCustomFieldVocabularies());
    };

    private setRun(actionId: string, run: IRunState) {
        if (!this.unmounted) {
            this.setState((state) => ({runs: {...state.runs, [actionId]: run}}));
        }
    }

    // A run whose answer was applied or copied was used, so it is not discarded
    private reportDiscarded(run: IRunState | undefined) {
        if (run?.status === 'done' && run.appliedIndex == null && !run.copied) {
            reportOutcome(run.result.event_id, {outcome: 'discarded'}).catch(() => {
                // The log missing an outcome must not bother the editor
            });
        }
    }

    private openAction = (action: IAvailableAIAction) => {
        if (isFieldsActionType(action.action_type)) {
            this.openFieldsModal(action);

            return;
        }

        this.setState({activeActionId: action._id});

        if (this.state.runs[action._id] == null) {
            this.run(action);
        }
    };

    private run = (action: IAvailableAIAction) => {
        this.reportDiscarded(this.state.runs[action._id]);
        this.setRun(action._id, {status: 'loading'});

        const article = this.getLatestArticle();

        runAction(action._id, article._id, getInputFields(article, action.input_fields)).then(
            (result) => {
                if (isFieldsResult(result)) {
                    this.setRun(action._id, {status: 'error', message: getUnreadableAnswerMessage()});
                } else {
                    this.setRun(action._id, {status: 'done', result, appliedIndex: null});
                }
            },
            (error) => this.setRun(action._id, {status: 'error', message: toErrorMessage(error)}),
        );
    };

    // One change for all values: each change starts from the same props, so a second would undo the first
    private applyToEditor = (values: IFieldValues, mediaTexts: IAIMediaTexts = {}) => {
        const article = this.getLatestArticle();
        const {contentProfile, fieldsData, onFieldsDataChange} = this.props;

        if (authoringReactViewEnabled && contentProfile != null && fieldsData != null && onFieldsDataChange != null) {
            const fieldIds = Object.keys(values);

            // Converted the same way authoring loads a field, so the editor gets its own format
            const fields = contentProfile.header.merge(contentProfile.content)
                .filter(({id}) => fieldIds.includes(id))
                .toMap();
            const converted = getFieldsData(
                getArticleWithValues(article, values, mediaTexts),
                fields,
                this.props.fieldsAdapter,
                this.props.authoringStorage,
                this.props.storageAdapter,
                article.language,
            );

            onFieldsDataChange(fieldsData.merge(converted));
        } else {
            getAngularFieldWrites(article, values, mediaTexts).forEach((field) => {
                dispatchInternalEvent('dangerouslyOverwriteAuthoringField', {itemId: article._id, field});
            });
        }
    };

    private apply = (action: IAvailableAIAction, index: number) => {
        const run = this.state.runs[action._id];

        // Applying the answer that is applied already, a double click for instance, changes nothing
        if (run?.status !== 'done' || run.appliedIndex === index) {
            return;
        }

        this.applyToEditor({
            [action.output_field]: toStoredValue(action.output_field, run.result.suggestions[index].text),
        });
        this.setRun(action._id, {...run, appliedIndex: index});

        const report = {outcome: 'accepted', applied_index: index, user_action: 'apply'} as const;

        reportOutcome(run.result.event_id, report).catch(() => {
            // The log missing an outcome must not bother the editor
        });

        notify.success(gettext('Applied to {{field}}.', {field: this.getFieldLabel(action.output_field)}));
    };

    private copy = (text: string) => {
        this.notifyCopied(navigator.clipboard.writeText(text));
    };

    private copyField = (fieldId: string, text: string) => {
        if (isPlainTextField(fieldId)) {
            this.copy(text);
        } else {
            this.notifyCopied(navigator.clipboard.write([
                new ClipboardItem({
                    'text/html': new Blob([text], {type: 'text/html'}),
                    'text/plain': new Blob([stripHtmlTags(sanitizeHtmlContent(text))], {type: 'text/plain'}),
                }),
            ]));
        }
    };

    private copySuggestion = (action: IAvailableAIAction, text: string, index: number) => {
        // Read before the clipboard answers: a regenerate in between would start another run
        const run = this.state.runs[action._id];
        const copied = navigator.clipboard.writeText(text);

        this.notifyCopied(copied);

        copied.then(() => {
            // Reported once, and not after an apply, so it does not replace the apply
            if (run?.status === 'done' && run.appliedIndex == null && !run.copied) {
                this.setRun(action._id, {...run, copied: true});

                const report = {outcome: 'accepted', applied_index: index, user_action: 'copy'} as const;

                reportOutcome(run.result.event_id, report).catch(() => {
                    // The log missing an outcome must not bother the editor
                });
            }
        }, () => {
            // A failed copy is reported to the editor by notifyCopied
        });
    };

    private notifyCopied(copied: Promise<void>) {
        copied.then(
            () => notify.success(gettext('Copied to the clipboard.')),
            () => notify.error(gettext('Could not copy to the clipboard.')),
        );
    }

    private createArticle = (
        values: IFieldValues,
        mediaTexts: IAIMediaTexts,
        language: string | null,
    ): Promise<void> => {
        if (language != null) {
            return this.createTranslation(values, mediaTexts, language);
        }

        const article = this.getLatestArticle();
        const deskId = sdApi.desks.getActiveDeskId();
        const desk = deskId == null ? null : sdApi.desks.getDeskById(deskId);
        const task: IArticle['task'] = desk == null
            ? {user: article.task?.user}
            : {user: article.task?.user, desk: desk._id, stage: desk.working_stage};

        return dataApi.create<IArticle>('archive', {...getNewItemData(article, this.getContentProfile(), values), task})
            .then(
                (item) => {
                    openArticle(item._id, 'edit');
                },
                (error) => {
                    notify.error(gettext('The article could not be created.'));

                    return Promise.reject(error);
                },
            );
    };

    /**
     * The new item links to the saved article, so its unsaved changes are saved first.
     * Rejects when the user cancels or the article was never saved.
     */
    private getSavedArticle(): Promise<IArticle> {
        const saved = this.props.handleUnsavedChanges != null
            ? this.props.handleUnsavedChanges()
            : new Promise<IArticle | null>((onDone) => {
                dispatchInternalEvent('saveAuthoringChangesFirst', {itemId: this.props.article._id, onDone});
            }).then((item) => item ?? Promise.reject(new Error('Not saved')));

        return saved.then((article) => {
            // Version 0 is the empty draft a new article starts as, dropped if it is never saved
            if (article._current_version === 0) {
                notify.error(gettext('Save the article first.'));

                return Promise.reject(new Error('Never saved'));
            }

            return article;
        });
    }

    // Made from the saved article, as the "Update" action makes it
    private createUpdate = (values: IFieldValues): Promise<void> => {
        const latest = this.getLatestArticle();

        return this.getSavedArticle().then((saved) => sdApi.article.createUpdate(saved)).then((update) =>
            // The create answer lacks the update's `_etag` and saved editor state
            sdApi.article.get(update._id)
                .then((item) => sdApi.article.patchThrowing(item, getCopyPatch(item, latest, values)))
                .catch(() => {
                    notify.error(gettext('The update was created, but the AI version could not be added to it.'));
                })
                .then(() => {
                    openArticle(update._id, 'edit');
                }),
        );
    };

    private createDuplicate = (values: IFieldValues): Promise<void> => {
        const latest = this.getLatestArticle();

        return this.getSavedArticle().then((saved) => sdApi.article.duplicateItem(saved).then(
            (duplicateId) => sdApi.article.get(duplicateId)
                .then((item) => sdApi.article.patchThrowing(item, getCopyPatch(item, latest, values)))
                .catch(() => {
                    notify.error(gettext('The duplicate was created, but the AI version could not be added to it.'));
                })
                .then(() => {
                    openArticle(duplicateId, 'edit');
                }),
            (error) => {
                notify.error(gettext('The duplicate could not be created.'));

                return Promise.reject(error);
            },
        ));
    };

    // Made from the saved article, as "Translate item to" makes it
    private createTranslation(values: IFieldValues, mediaTexts: IAIMediaTexts, language: string): Promise<void> {
        const latest = this.getLatestArticle();
        const originalId = this.props.article._id;

        return this.getSavedArticle().then((saved) => sdApi.article.translate(saved, language).then(
            (translation) => {
                // The server answers with the article itself when it is saved in that language already
                if (translation._id === originalId) {
                    notify.error(gettext('The article is saved in this language already.'));

                    return Promise.reject(new Error('Not translated'));
                }

                // The answer lacks the translation's `_etag` and saved editor state
                return sdApi.article.get(translation._id)
                    .then((item) => sdApi.article.patchThrowing(
                        item,
                        getCopyPatch(item, latest, values, mediaTexts),
                    ))
                    .catch(() => {
                        notify.error(
                            gettext('The translation was created, but the AI version could not be added to it.'),
                        );
                    })
                    .then(() => {
                        openArticle(translation._id, 'edit');
                    });
            },
            (error) => {
                notify.error(gettext('The translation could not be created.'));

                return Promise.reject(error);
            },
        ));
    }

    private openFieldsModal(action: IAvailableAIAction) {
        const article = this.getLatestArticle();
        const profile = this.getContentProfile();

        // Authoring-angular passes no storage nor adapters
        const authoringStorage = this.props.authoringStorage ?? authoringStorageIArticle;
        const fieldsAdapter = this.props.fieldsAdapter ?? getFieldsAdapter(authoringStorage);
        const getView = (fieldId: string, text: string, mediaTexts?: IAIMediaTexts): IAIFieldView => getFieldView(
            fieldId,
            text,
            {article, profile, fieldsAdapter, authoringStorage, label: this.getFieldLabel(fieldId)},
            mediaTexts,
        );
        const original = getInputFields(article, action.input_fields);
        const applicableFields = Object.keys(original).filter((fieldId) => isOutputFieldAvailable(profile, fieldId));
        const itemActions = sdApi.article.itemAction(this.props.article);
        const canCreateUpdate = action.user_actions.includes('create_update') && itemActions.re_write === true;
        const canCreateDuplicate = action.user_actions.includes('create_duplicate')
            && itemActions.duplicate === true;
        const isTranslation = action.action_type === 'translation';
        const languages = this.getLanguages();

        showModal(({closeModal}) => (
            <AIFieldsModal
                action={action}
                itemId={article._id}
                original={original}
                applicableFields={applicableFields}
                readOnly={this.isReadOnly()}
                canCreateUpdate={canCreateUpdate}
                canCreateDuplicate={canCreateDuplicate}
                languages={isTranslation ? getTargetLanguages(languages) : undefined}
                originalLanguage={this.getOriginalLanguage(languages, article)}
                getFieldView={getView}
                onApply={this.applyToEditor}
                onCreateArticle={this.createArticle}
                onCreateUpdate={this.createUpdate}
                onCreateDuplicate={this.createDuplicate}
                onCopy={this.copyField}
                closeModal={closeModal}
            />
        ));
    }

    private renderHeading() {
        return (
            <AuthoringWidgetHeading
                widgetId={AI_ACTIONS_WIDGET_ID}
                widgetName={getAIActionsWidgetLabel()}
                editMode={false}
            />
        );
    }

    private renderEmptyState() {
        const canConfigure = sdApi.user.hasPrivilege('ai_studio');

        return (
            <Spacer v gap="16" alignItems="center" noWrap>
                <EmptyState
                    title={gettext('No AI actions available')}
                    description={canConfigure
                        ? gettext('Set up AI actions for this content profile in AI Studio.')
                        : gettext('Ask an administrator to set up AI actions.')
                    }
                    illustration="2"
                    size="small"
                />
                {canConfigure && (
                    <Button
                        text={gettext('Open AI Studio')}
                        style="hollow"
                        size="small"
                        onClick={() => {
                            window.location.hash = AI_STUDIO_PATH;
                        }}
                    />
                )}
            </Spacer>
        );
    }

    private renderListBody() {
        const {available} = this.state;

        switch (available.status) {
            case 'loading':
                return <Loader overlay />;
            case 'error':
                return (
                    <Spacer v gap="8" alignItems="center" noWrap>
                        <Heading type="h6" align="center">{available.message}</Heading>
                        <Button text={gettext('Retry')} style="hollow" onClick={this.loadActions} />
                    </Spacer>
                );
            case 'ready':
                return available.actions.length === 0
                    ? this.renderEmptyState()
                    : <AIActionList groups={groupActions(available.actions)} onOpen={this.openAction} />;
        }
    }

    private renderActionView(action: IAvailableAIAction) {
        const run: IRunState = this.state.runs[action._id] ?? {status: 'loading'};
        const fieldAvailable = isOutputFieldAvailable(this.getContentProfile(), action.output_field);

        return (
            <AuthoringWidgetLayout
                // the side padding of the header title, so the body lines up with it
                bodyClassName="px-2"
                header={(
                    <div>
                        {this.renderHeading()}
                        <div className="p-1">
                            <Spacer h gap="8" noGrow justifyContent="start" alignItems="center">
                                <IconButton
                                    size="small"
                                    icon="arrow-left"
                                    ariaValue={gettext('Back to AI actions')}
                                    onClick={() => this.setState({activeActionId: null})}
                                />
                                <Heading type="h4">{action.name}</Heading>
                            </Spacer>
                        </div>
                        <ContentDivider type="solid" margin="none" />
                    </div>
                )}
                body={(
                    <AIActionResult
                        action={action}
                        run={run}
                        outputFieldLabel={this.getFieldLabel(action.output_field)}
                        canApply={fieldAvailable && !this.isReadOnly()}
                        outputFieldMissing={!fieldAvailable}
                        onApply={(index) => this.apply(action, index)}
                        onCopy={(text, index) => this.copySuggestion(action, text, index)}
                        onRetry={() => this.run(action)}
                    />
                )}
                footer={run.status === 'done' ? (
                    <Button
                        text={gettext('Regenerate')}
                        style="hollow"
                        onClick={() => this.run(action)}
                    />
                ) : undefined}
            />
        );
    }

    render() {
        const {available, activeActionId} = this.state;
        const activeAction = available.status === 'ready' && activeActionId != null
            ? available.actions.find(({_id}) => _id === activeActionId)
            : undefined;

        if (activeAction != null) {
            return this.renderActionView(activeAction);
        }

        return (
            <AuthoringWidgetLayout
                // the side padding of the header title, so the body lines up with it
                bodyClassName="px-2"
                header={this.renderHeading()}
                body={this.renderListBody()}
            />
        );
    }
}
