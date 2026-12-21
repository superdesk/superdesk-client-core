import React from 'react';
import {IconButton, Spacer, Text} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import type {IAIFieldAnswer, IAIFieldView} from '../interfaces';
import {AIField} from './field';

interface IProps {
    fieldId: string;
    label: string;
    answer: IAIFieldAnswer | null;

    /** Null while loading */
    view: IAIFieldView | null;
    canRegenerate: boolean;
    showCopy: boolean;

    /** Apply leaves the field out */
    notApplicable: boolean;

    onRegenerate(fieldId: string): void;
    onCopy(fieldId: string, text: string): void;
}

export const AIFieldAnswer = React.memo(function AIFieldAnswer(props: IProps) {
    const {fieldId, label, answer, view, canRegenerate, showCopy, notApplicable} = props;

    const regenerate = () => {
        props.onRegenerate(fieldId);
    };

    const copy = () => {
        if (answer != null) {
            props.onCopy(fieldId, answer.text);
        }
    };

    const actions = (
        <Spacer h gap="4" noGrow noWrap>
            <span data-test-id="ai-actions-field-refresh">
                <IconButton
                    icon="refresh"
                    size="small"
                    ariaValue={gettext('Run again')}
                    disabled={!canRegenerate}
                    onClick={regenerate}
                />
            </span>
            {showCopy && (
                <span data-test-id="ai-actions-field-copy">
                    <IconButton
                        icon="copy"
                        size="small"
                        ariaValue={gettext('Copy')}
                        disabled={answer == null}
                        onClick={copy}
                    />
                </span>
            )}
        </Spacer>
    );

    const overLimit = view != null && answer?.over_limit === true;
    const notes = overLimit || notApplicable ? (
        <Spacer v gap="4" noWrap>
            {overLimit && (
                <Text size="small" color="light">
                    {gettext('Longer than the character limit of this field.')}
                </Text>
            )}

            {notApplicable && (
                <Text size="small" color="light">
                    {gettext('The field is not in this content profile, so it is not applied.')}
                </Text>
            )}
        </Spacer>
    ) : null;

    return (
        <AIField
            fieldId={fieldId}
            label={label}
            view={view}
            editorId={`ai-actions-answer-${fieldId}`}
            actions={actions}
            notes={notes}
            data-test-id="ai-actions-field-answer"
        />
    );
});
