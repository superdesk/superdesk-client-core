import React from 'react';
import {TypeIcon} from '../index';
import {IPropsItemListInfo} from '../ListItemInfo';

class TypeComponent extends React.Component<IPropsItemListInfo> {
    render() {
        const item = this.props.item;

        if (item.type == null) {
            return null;
        }

        return <TypeIcon type={item.type} highlight={item.highlight} contentProfileId={item.profile} />;
    }
}

export const type = TypeComponent;
