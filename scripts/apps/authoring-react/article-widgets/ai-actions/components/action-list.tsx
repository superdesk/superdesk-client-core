import React from 'react';
import {Heading, IllustrationButton, Spacer, SvgIconIllustration} from 'superdesk-ui-framework/react';
import {getActionTypeFilterLabel, getActionTypeIllustration} from 'apps/ai-studio/helpers/labels';
import type {IAIActionGroup, IAvailableAIAction} from '../interfaces';
import './action-list.scss';

interface IProps {
    groups: Array<IAIActionGroup>;
    onOpen(action: IAvailableAIAction): void;
}

export class AIActionList extends React.PureComponent<IProps> {
    render() {
        return (
            <Spacer v gap="16" alignItems="stretch" noWrap>
                {this.props.groups.map(({actionType, actions}) => (
                    <div key={actionType} data-test-id="ai-actions-group" data-test-value={actionType}>
                        <Spacer v gap="8" alignItems="stretch" noWrap>
                            <Heading type="h6">{getActionTypeFilterLabel(actionType)}</Heading>
                            <div
                                className="
                                    ai-actions-list
                                    sd-grid-list
                                    sd-grid-list--xx-small
                                    sd-grid-list--gap-s
                                    sd-grid-list--no-margin
                                "

                                // equal rows, so cards match in height across rows
                                style={{gridAutoRows: '1fr'}}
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
