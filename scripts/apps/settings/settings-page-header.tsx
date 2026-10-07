import React from 'react';

export class SettingsPageHeader extends React.PureComponent {
    render() {
        return (
            <div className="subnav subnav--boxed subnav--faded mt-0 mb-1 px-1-5">
                <span className="subnav__element-grow" />
                {this.props.children}
            </div>
        );
    }
}
