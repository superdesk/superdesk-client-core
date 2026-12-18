import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
    Button,
    ButtonGroup,
    Heading,
    Modal,
    ResizablePanels,
    Spacer,
    SubNav,
    Text,
} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import {notify} from 'core/notify/notify';
import {reportOutcome, runAction} from '../api';
import {getUnreadableAnswerMessage, hasText, isFieldsResult, toErrorMessage} from '../helpers';
import type {
    IAIFieldAnswer,
    IAIFieldsResult,
    IAIFieldView,
    IAIOutcome,
    IAIRunOptions,
    IAvailableAIAction,
} from '../interfaces';
import {AIField} from './field';
import {AIFieldAnswer} from './field-answer';

type IFieldValues = {[fieldId: string]: string};

// Each column scrolls on its own, under its header bar
const columnStyle: React.CSSProperties = {display: 'flex', flexDirection: 'column', height: '100%'};
const columnBodyStyle: React.CSSProperties = {flex: 1, overflowY: 'auto'};

export interface IAIFieldsModalProps {
    action: IAvailableAIAction;
    itemId: string;

    /**
     * Input fields as the editor had them on open. Empty ones are sent too, or the server would
     * read the saved value, but only fields with text are answered and shown.
     */
    original: IFieldValues;

    /** Fields in the item's content profile, the ones Apply writes */
    applicableFields: Array<string>;
    readOnly: boolean;
    canCreateUpdate: boolean;

    getFieldView(fieldId: string, text: string): IAIFieldView;

    onApply(values: IFieldValues): void;

    /** Rejects after telling the user why the item could not be created */
    onCreateArticle(values: IFieldValues): Promise<void>;
    onCreateUpdate(values: IFieldValues): Promise<void>;

    onCopy(fieldId: string, text: string): void;
    closeModal(): void;
}

type IAnswersState =
    {status: 'loading'}
    | {status: 'error'; message: string}
    | {
        status: 'done';
        fields: {[fieldId: string]: IAIFieldAnswer};
        views: {[fieldId: string]: IAIFieldView};
    };

type ICreateAction = 'create_article' | 'create_update';

function reportOutcomes(eventIds: Array<string>, outcome: IAIOutcome) {
    eventIds.forEach((eventId) => {
        reportOutcome(eventId, outcome).catch(() => {
            // The log missing an outcome must not bother the editor
        });
    });
}

/**
 * Runs on open. Every answer is reported once, when the modal closes: accepted when applied or
 * made into a new item, discarded otherwise.
 */
export function AIFieldsModal(props: IAIFieldsModalProps) {
    const [answers, setAnswers] = useState<IAnswersState>({status: 'loading'});

    // Fields being run again on their own
    const [regeneratingFields, setRegeneratingFields] = useState<Array<string>>([]);
    const [creating, setCreating] = useState<ICreateAction | null>(null);

    const [originalViews] = useState(() => {
        const views: {[fieldId: string]: IAIFieldView} = {};

        Object.keys(props.original)
            .filter((fieldId) => hasText(props.original[fieldId]))
            .forEach((fieldId) => {
                views[fieldId] = props.getFieldView(fieldId, props.original[fieldId]);
            });

        return views;
    });

    const answerEventIds = useRef<Array<string>>([]);

    // answers a later run replaced
    const replacedEventIds = useRef<Array<string>>([]);
    const isClosed = useRef(false);

    // false for an answer that came in after the modal was closed, which nobody saw
    const keepAnswerEvent = useCallback((eventId: string): boolean => {
        if (isClosed.current) {
            reportOutcomes([eventId], 'discarded');

            return false;
        }

        answerEventIds.current.push(eventId);

        return true;
    }, []);

    const {action, itemId, original, getFieldView} = props;

    const toAnswerViews = useCallback((fields: {[fieldId: string]: IAIFieldAnswer}) => {
        const views: {[fieldId: string]: IAIFieldView} = {};

        Object.keys(fields).forEach((fieldId) => {
            views[fieldId] = getFieldView(fieldId, fields[fieldId].text);
        });

        return views;
    }, [getFieldView]);

    const requestAnswers = useCallback((options: IAIRunOptions): Promise<IAIFieldsResult> => {
        return runAction(action._id, itemId, original, options).then((result) => {
            if (isFieldsResult(result)) {
                return result;
            }

            keepAnswerEvent(result.event_id);

            return Promise.reject(getUnreadableAnswerMessage());
        });
    }, [action, itemId, original, keepAnswerEvent]);

    const requestAllAnswers = useCallback(() => {
        replacedEventIds.current.push(...answerEventIds.current);
        answerEventIds.current = [];
        setAnswers({status: 'loading'});

        requestAnswers({}).then(
            (result) => {
                if (keepAnswerEvent(result.event_id)) {
                    setAnswers({status: 'done', fields: result.fields, views: toAnswerViews(result.fields)});
                }
            },
            (error) => {
                if (!isClosed.current) {
                    setAnswers({status: 'error', message: toErrorMessage(error)});
                }
            },
        );
    }, [keepAnswerEvent, requestAnswers, toAnswerViews]);

    useEffect(() => {
        requestAllAnswers();

        return () => {
            isClosed.current = true;
        };
    }, []);

    // Stable, so the memoized answer rows do not re-render on every change
    const regenerateField = useCallback((fieldId: string) => {
        const stopRegenerating = (fieldIds: Array<string>) => fieldIds.filter((id) => id !== fieldId);

        setRegeneratingFields((current) => [...current, fieldId]);

        requestAnswers({refresh_fields: [fieldId]}).then(
            (result) => {
                if (keepAnswerEvent(result.event_id)) {
                    const answer = result.fields[fieldId];

                    // Answers first: React 16 renders after each update here, and the other order
                    // would show the old answer as settled for one render
                    if (answer != null) {
                        const views = toAnswerViews({[fieldId]: answer});

                        setAnswers((current) => (
                            current.status === 'done'
                                ? {
                                    ...current,
                                    fields: {...current.fields, [fieldId]: answer},
                                    views: {...current.views, ...views},
                                }
                                : current
                        ));
                    }

                    setRegeneratingFields(stopRegenerating);
                }
            },
            (error) => {
                if (!isClosed.current) {
                    notify.error(toErrorMessage(error));
                    setRegeneratingFields(stopRegenerating);
                }
            },
        );
    }, [keepAnswerEvent, requestAnswers, toAnswerViews]);

    const getAnswers = (fieldIds: Array<string>): IFieldValues => {
        const values: IFieldValues = {};

        if (answers.status === 'done') {
            fieldIds.forEach((fieldId) => {
                if (answers.fields[fieldId] != null) {
                    values[fieldId] = answers.fields[fieldId].text;
                }
            });
        }

        return values;
    };

    const closeWithOutcome = (outcome: IAIOutcome) => {
        if (isClosed.current) {
            return;
        }

        isClosed.current = true;
        reportOutcomes(answerEventIds.current, outcome);
        reportOutcomes(replacedEventIds.current, 'discarded');
        answerEventIds.current = [];
        replacedEventIds.current = [];
        props.closeModal();
    };

    const cancel = () => {
        if (creating == null) {
            closeWithOutcome('discarded');
        }
    };

    const apply = () => {
        props.onApply(getAnswers(props.applicableFields));
        closeWithOutcome('accepted');
    };

    const createItemFromAnswers = (createAction: ICreateAction, createItem: () => Promise<void>) => {
        setCreating(createAction);

        createItem().then(
            () => closeWithOutcome('accepted'),
            () => {
                if (!isClosed.current) {
                    setCreating(null);
                }
            },
        );
    };

    const createArticle = () => {
        createItemFromAnswers('create_article', () => props.onCreateArticle(getAnswers(Object.keys(original))));
    };

    const createUpdate = () => {
        createItemFromAnswers('create_update', () => props.onCreateUpdate(getAnswers(Object.keys(original))));
    };

    const {applicableFields, readOnly, canCreateUpdate} = props;
    const originalFieldIds = Object.keys(originalViews);
    const answersSettled = answers.status === 'done' && regeneratingFields.length === 0 && creating == null;
    const canApply = answersSettled && !readOnly && Object.keys(getAnswers(applicableFields)).length > 0;

    const footer = (
        <Spacer h gap="8" justifyContent="end" noWrap>
            <Button
                text={gettext('Cancel')}
                style="hollow"
                disabled={creating != null}
                onClick={cancel}
                data-test-id="ai-actions-fields-cancel"
            />
            {action.user_actions.includes('apply') && (
                <Button
                    text={gettext('Apply')}
                    type="primary"
                    disabled={!canApply}
                    onClick={apply}
                    data-test-id="ai-actions-fields-apply"
                />
            )}
            {action.user_actions.includes('create_article') && (
                <Button
                    text={gettext('Create article')}
                    type="primary"
                    style="hollow"
                    disabled={!answersSettled}
                    isLoading={creating === 'create_article'}
                    onClick={createArticle}
                    data-test-id="ai-actions-fields-create-article"
                />
            )}
            {action.user_actions.includes('create_update') && canCreateUpdate && (
                <Button
                    text={gettext('Create update')}
                    type="primary"
                    style="hollow"
                    disabled={!answersSettled}
                    isLoading={creating === 'create_update'}
                    onClick={createUpdate}
                    data-test-id="ai-actions-fields-create-update"
                />
            )}
        </Spacer>
    );

    // `authoring-section` greys the labels until hover, as in authoring; the AI column keeps them dark.
    // The theme class sets the editors' border colour.
    const originalColumn = (
        <div className="authoring-section sd-editor--theme-default" style={columnStyle}>
            <SubNav color="light">
                <ButtonGroup align="start" padded>
                    <Text color="light" noMargin>{gettext('Original')}</Text>
                </ButtonGroup>
            </SubNav>
            <div className="p-2" style={columnBodyStyle}>
                <Spacer v gap="16" alignItems="stretch" noWrap>
                    {originalFieldIds.map((fieldId) => (
                        <AIField
                            key={fieldId}
                            fieldId={fieldId}
                            label={originalViews[fieldId].field.name}
                            view={originalViews[fieldId]}
                            editorId={`ai-actions-original-${fieldId}`}
                            data-test-id="ai-actions-field-original"
                        />
                    ))}
                </Spacer>
            </div>
        </div>
    );

    const answerColumn = (
        <div className="sd-editor--theme-default" style={columnStyle}>
            <SubNav color="light">
                <ButtonGroup align="start" padded>
                    <Text color="light" noMargin>{gettext('AI version')}</Text>
                </ButtonGroup>
            </SubNav>
            <div className="p-2" style={columnBodyStyle}>
                {answers.status === 'error' ? (
                    <Spacer v gap="8" alignItems="center" noWrap data-test-id="ai-actions-fields-error">
                        <Heading type="h6" align="center">{answers.message}</Heading>
                        <Button
                            text={gettext('Retry')}
                            style="hollow"
                            onClick={requestAllAnswers}
                            data-test-id="ai-actions-fields-retry"
                        />
                    </Spacer>
                ) : (
                    <Spacer v gap="16" alignItems="stretch" noWrap>
                        {originalFieldIds.map((fieldId) => (
                            <AIFieldAnswer
                                key={fieldId}
                                fieldId={fieldId}
                                label={originalViews[fieldId].field.name}
                                answer={answers.status === 'done' ? answers.fields[fieldId] ?? null : null}
                                view={answers.status === 'done' && !regeneratingFields.includes(fieldId)
                                    ? answers.views[fieldId] ?? null
                                    : null
                                }
                                canRegenerate={
                                    answers.status === 'done'
                                    && !regeneratingFields.includes(fieldId)
                                    && creating == null
                                }
                                showCopy={action.user_actions.includes('copy')}
                                notApplicable={!applicableFields.includes(fieldId)}
                                onRegenerate={regenerateField}
                                onCopy={props.onCopy}
                            />
                        ))}
                    </Spacer>
                )}
            </div>
        </div>
    );

    return (
        <Modal
            visible
            size="x-large"
            position="center"
            contentPadding="none"
            headerTemplate={action.name}
            footerTemplate={footer}
            onHide={cancel}
            data-test-id="ai-actions-fields-modal"
        >
            <ResizablePanels
                direction="horizontal"
                primarySize={{default: 50, min: 25}}
                secondarySize={{default: 50, min: 25}}
            >
                {originalColumn}
                {answerColumn}
            </ResizablePanels>
        </Modal>
    );
}
