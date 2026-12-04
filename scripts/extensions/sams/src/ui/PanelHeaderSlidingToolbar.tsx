import * as React from 'react';

interface IProps {
    right?: boolean;
}

export class PanelHeaderSlidingToolbar extends React.PureComponent<IProps> {
    render() {
        return (
            <div className="sliding-toolbar">
                {this.props.right === true ? (
                    <div className="sliding-toolbar__right">
                        {this.props.children}
                    </div>
                ) : this.props.children}
            </div>
        );
    }
}
