import React from 'react';
import {
    Button,
    ButtonGroup,
    Container,
    ContentDivider,
    Heading,
    IconButton,
    Loader,
    Spacer,
    Text,
} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import type {IAvailableAIAction, IRunState} from '../interfaces';

interface IProps {
    action: IAvailableAIAction;
    run: IRunState;
    outputFieldLabel: string;
    canApply: boolean;

    /** The action's output field is not in the article's content profile */
    outputFieldMissing: boolean;

    onApply(index: number): void;
    onCopy(text: string, index: number): void;
    onRetry(): void;
}

export class AIActionResult extends React.PureComponent<IProps> {
    render() {
        const {action, run, outputFieldLabel, canApply, outputFieldMissing} = this.props;

        if (run.status === 'loading') {
            return <Loader overlay />;
        }

        if (run.status === 'error') {
            return (
                <Spacer v gap="8" alignItems="center" noWrap>
                    <Heading type="h6" align="center">{run.message}</Heading>
                    <Button text={gettext('Retry')} style="hollow" onClick={this.props.onRetry} />
                </Spacer>
            );
        }

        const showApply = action.user_actions.includes('apply');
        const showCopy = action.user_actions.includes('copy');

        return (
            <Spacer v gap="0" noWrap>
                {outputFieldMissing && (
                    <Text size="small" color="light">
                        {gettext(
                            'The {{field}} field is not in this content profile, so answers can only be copied.',
                            {field: outputFieldLabel},
                        )}
                    </Text>
                )}

                {run.result.suggestions.map((suggestion, index) => (
                    <div key={index} data-test-id="ai-actions-suggestion">
                        <Container gap="small" direction="column">
                            <Text size="small" weight="medium">
                                <span data-test-id="ai-actions-suggestion-text">{suggestion.text}</span>
                            </Text>

                            {suggestion.over_limit && (
                                <Text size="small" color="light">
                                    {gettext('Longer than the character limit of this action.')}
                                </Text>
                            )}

                            <ButtonGroup>
                                {showApply && (
                                    <Button
                                        size="small"
                                        style="hollow"
                                        text={run.appliedIndex === index ? gettext('Applied') : gettext('Apply')}
                                        disabled={!canApply}
                                        onClick={() => this.props.onApply(index)}
                                        data-test-id="ai-actions-apply"
                                    />
                                )}
                                {showCopy && (
                                    <IconButton
                                        icon="copy"
                                        ariaValue={gettext('Copy')}
                                        onClick={() => this.props.onCopy(suggestion.text, index)}
                                    />
                                )}
                            </ButtonGroup>
                        </Container>

                        <ContentDivider type="dashed" margin="small" />
                    </div>
                ))}
            </Spacer>
        );
    }
}
