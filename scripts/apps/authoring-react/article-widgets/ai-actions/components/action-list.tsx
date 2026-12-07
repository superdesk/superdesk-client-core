import React from 'react';
import {Heading, IllustrationButton, Spacer, SvgIconIllustration} from 'superdesk-ui-framework/react';
import {getActionTypeFilterLabel, getActionTypeIllustration} from 'apps/ai-studio/helpers/labels';
import type {IAIActionGroup, IAvailableAIAction} from '../interfaces';

interface IProps {
    groups: Array<IAIActionGroup>;
    onOpen(action: IAvailableAIAction): void;
}

export class AIActionList extends React.PureComponent<IProps> {
    render() {
        return (
            <Spacer v gap="16" noWrap>
                {this.props.groups.map(({actionType, actions}) => (
                    <div key={actionType} data-test-id="ai-actions-group" data-test-value={actionType}>
                        <Spacer v gap="8" noWrap>
                            <Heading type="h6">{getActionTypeFilterLabel(actionType)}</Heading>
                            <div
                                className="
                                    sd-grid-list
                                    sd-grid-list--xx-small
                                    sd-grid-list--gap-s
                                    sd-grid-list--no-margin
                                "
                            >
                                {actions.map((action) => (
                                    // `display: contents` keeps the button the grid item
                                    <div
                                        key={action._id}
                                        style={{display: 'contents'}}
                                        data-test-id="ai-actions-action"
                                        data-test-value={action.name}
                                    >
                                        <IllustrationButton
                                            text={action.name}
                                            onClick={() => this.props.onOpen(action)}
                                        >
                                            <SvgIconIllustration
                                                illustration={getActionTypeIllustration(actionType)}
                                            />
                                        </IllustrationButton>
                                    </div>
                                ))}
                            </div>
                        </Spacer>
                    </div>
                ))}
            </Spacer>
        );
    }
}
