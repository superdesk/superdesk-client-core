import React from 'react';
import type {IArticle, IArticleSideWidgetComponentType, IContentProfile} from 'superdesk-api';
import {
    Button,
    ContentDivider,
    EmptyState,
    Heading,
    IconButton,
    Loader,
    Spacer,
} from 'superdesk-ui-framework/react';
import {sdApi} from 'api';
import ng from 'core/services/ng';
import {gettext} from 'core/utils';
import {notify} from 'core/notify/notify';
import {dispatchInternalEvent} from 'core/internal-events';
import {authoringReactViewEnabled} from 'appConfig';
import {AuthoringWidgetHeading} from 'apps/dashboard/widget-heading';
import {AuthoringWidgetLayout} from 'apps/dashboard/widget-layout';
import {getLabelForFieldId} from 'apps/workspace/helpers/getLabelForFieldId';
import {AIStudioRequestError} from 'apps/ai-studio/api';
import {getErrorMessage} from 'apps/ai-studio/helpers/issues';
import {getFieldsData} from '../../authoring-react';
import {getAvailableActions, reportOutcome, runAction} from './api';
import {
    getFieldPatch,
    getInitialWidgetState,
    getInputFields,
    getStoredFieldsMetaKey,
    groupActions,
    isBuiltInField,
    isOutputFieldAvailable,
    toStoredValue,
    withoutFieldsMeta,
} from './helpers';
import type {IAIActionsWidgetState, IAvailableAIAction, IRunState} from './interfaces';
import {AIActionList} from './components/action-list';
import {AIActionResult} from './components/action-result';

export const AI_ACTIONS_WIDGET_ID = 'ai-actions';

// Can't call `gettext` in the top level
export const getAIActionsWidgetLabel = () => gettext('AI Actions');

const AI_STUDIO_PATH = '/ai-studio/editorial-actions';

type IState = IAIActionsWidgetState;

function toErrorMessage(error: unknown): string {
    return error instanceof AIStudioRequestError
        ? getErrorMessage(error.body)
        : gettext('The server could not be reached.');
}

export class AIActionsWidget extends React.PureComponent<IArticleSideWidgetComponentType, IState> {
    private unmounted: boolean;

    constructor(props: IArticleSideWidgetComponentType) {
        super(props);

        // Authoring passes back the state the widget had when it was mounted again
        this.state = getInitialWidgetState(props.initialState);

        this.unmounted = false;
        this.loadActions = this.loadActions.bind(this);
        this.openAction = this.openAction.bind(this);
        this.run = this.run.bind(this);
        this.apply = this.apply.bind(this);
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

    private loadActions() {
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
    }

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

    private getFieldLabel(fieldId: string): string {
        return getLabelForFieldId(fieldId, sdApi.vocabularies.getCustomFieldVocabularies());
    }

    private setRun(actionId: string, run: IRunState) {
        if (!this.unmounted) {
            this.setState((state) => ({runs: {...state.runs, [actionId]: run}}));
        }
    }

    private reportDiscarded(run: IRunState | undefined) {
        if (run?.status === 'done' && run.appliedIndex == null) {
            reportOutcome(run.result.event_id, {outcome: 'discarded'}).catch(() => {
                // The log missing an outcome must not bother the editor
            });
        }
    }

    private openAction(action: IAvailableAIAction) {
        this.setState({activeActionId: action._id});

        if (this.state.runs[action._id] == null) {
            this.run(action);
        }
    }

    private run(action: IAvailableAIAction) {
        this.reportDiscarded(this.state.runs[action._id]);
        this.setRun(action._id, {status: 'loading'});

        const article = this.getLatestArticle();

        runAction(action._id, article._id, getInputFields(article, action.input_fields)).then(
            (result) => this.setRun(action._id, {status: 'done', result, appliedIndex: null}),
            (error) => this.setRun(action._id, {status: 'error', message: toErrorMessage(error)}),
        );
    }

    private applyToEditor(fieldId: string, value: string) {
        const article = this.getLatestArticle();
        const patch = getFieldPatch(article, fieldId, value);
        const {contentProfile, fieldsData, onFieldsDataChange} = this.props;

        if (authoringReactViewEnabled && contentProfile != null && fieldsData != null && onFieldsDataChange != null) {
            // Converted the same way authoring loads a field, so the editor gets its own format
            const fields = contentProfile.header.merge(contentProfile.content)
                .filter(({id}) => id === fieldId)
                .toMap();
            const converted = getFieldsData(
                {...withoutFieldsMeta(article, fieldId), ...patch},
                fields,
                this.props.fieldsAdapter,
                this.props.authoringStorage,
                this.props.storageAdapter,
                article.language,
            );

            onFieldsDataChange(fieldsData.set(fieldId, converted.get(fieldId)));
        } else {
            const [key] = Object.keys(patch);

            // The handler drops `fields_meta[key]`, which for a custom field is not its own entry
            if (!isBuiltInField(fieldId) && article.fields_meta != null) {
                dispatchInternalEvent('dangerouslyOverwriteAuthoringField', {
                    itemId: article._id,
                    field: {
                        key: 'fields_meta',
                        value: withoutFieldsMeta(article, getStoredFieldsMetaKey(fieldId)).fields_meta,
                    },
                });
            }

            dispatchInternalEvent('dangerouslyOverwriteAuthoringField', {
                itemId: article._id,
                field: {key, value: patch[key]},
            });
        }
    }

    private apply(action: IAvailableAIAction, index: number) {
        const run = this.state.runs[action._id];

        if (run?.status !== 'done') {
            return;
        }

        this.applyToEditor(action.output_field, toStoredValue(action.output_field, run.result.suggestions[index].text));
        this.setRun(action._id, {...run, appliedIndex: index});

        const report = {outcome: 'accepted', applied_index: index, user_action: 'apply'} as const;

        reportOutcome(run.result.event_id, report).catch(() => {
            // The log missing an outcome must not bother the editor
        });

        notify.success(gettext('Applied to {{field}}.', {field: this.getFieldLabel(action.output_field)}));
    }

    private copy(action: IAvailableAIAction, text: string) {
        // Read before the clipboard answers: a regenerate in between would start another run
        const run = this.state.runs[action._id];

        navigator.clipboard.writeText(text).then(
            () => {
                notify.success(gettext('Copied to the clipboard.'));

                // A copy after an apply is not reported, so it does not replace the apply
                if (run?.status === 'done' && run.appliedIndex == null) {
                    reportOutcome(run.result.event_id, {user_action: 'copy'}).catch(() => {
                        // The log missing an outcome must not bother the editor
                    });
                }
            },
            () => notify.error(gettext('Could not copy to the clipboard.')),
        );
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
                        onCopy={(text) => this.copy(action, text)}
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
                header={this.renderHeading()}
                body={this.renderListBody()}
            />
        );
    }
}
