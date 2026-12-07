import React from 'react';
import {IPropsIconBig} from 'superdesk-api';
import {Icon} from 'superdesk-ui-framework/react';

export class IconBig extends React.PureComponent<IPropsIconBig> {
    render() {
        return (
            <Icon name={this.props.name} size="big" className="icon-big--inherit-color" />
        );
    }
}
