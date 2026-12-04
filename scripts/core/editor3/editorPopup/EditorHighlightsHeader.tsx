import React from 'react';
import {Icon, IconV2} from 'superdesk-ui-framework/react';

interface IProps {
    availableActions: Array<any>;
    children: any;
}

interface IState {
    actionsDropdownOpen: boolean;
}

export class EditorHighlightsHeader extends React.Component<IProps, IState> {
    constructor(props) {
        super(props);
        this.state = {
            actionsDropdownOpen: false,
        };
    }
    toggleActionsDropdown() {
        this.setState({
            actionsDropdownOpen: !this.state.actionsDropdownOpen,
        });
    }
    render() {
        const {availableActions} = this.props;

        const actionsDropdownStyles: any = this.state.actionsDropdownOpen !== true ? {} : {
            display: 'block',
            position: 'absolute',
            width: 'auto',
            padding: '1rem 0',
            marginBlockEnd: 12, // so the last item doesn't look like it's shaddow is cut off
        };

        return (
            <div className="editor-popup__header">

                <div className="editor-popup__header-text">
                    {this.props.children}
                </div>

                {
                    availableActions.length < 1 ? null : (
                        <div className="editor-popup__header-tools">
                            <div className="dropdown dropdown--align-right">
                                <button
                                    className="icn-btn dropdown__toggle"
                                    onClick={() => this.toggleActionsDropdown()}
                                    data-test-id="highlight-actions-toggle"
                                >
                                    <IconV2 name="ellipsis-vertical" />
                                </button>

                                <ul
                                    className="dropdown__menu"
                                    style={actionsDropdownStyles}
                                    data-test-id="highlight-actions-menu"
                                >
                                    {
                                        availableActions.map((action, i) => (
                                            <li key={i}>
                                                <button
                                                    onClick={() => {
                                                        this.toggleActionsDropdown();
                                                        action.onClick();
                                                    }}
                                                >
                                                    <Icon name={action.icon} ariaHidden />{action.text}
                                                </button>
                                            </li>
                                        ))
                                    }
                                </ul>
                            </div>
                        </div>
                    )
                }
            </div>
        );
    }
}
