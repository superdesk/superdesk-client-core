import React from 'react';
import {gettext} from 'core/utils';
import {IconV2} from 'superdesk-ui-framework/react';

interface IProps {
    label: string;
    onClose(): void;
}

class Label extends React.PureComponent<IProps> {
    render() {
        const {label} = this.props;

        return (
            <li>
                <div className="dropdown__menu-label">
                    {label}

                    {
                        label === 'Actions'
                            ? (
                                <button
                                    className="dropdown__menu-close"
                                    onClick={this.props.onClose}
                                    aria-label={gettext('Close')}
                                    data-test-id="close"
                                >
                                    <IconV2 name="x" />
                                </button>
                            )
                            : null
                    }
                </div>
            </li>
        );
    }
}

export default Label;
