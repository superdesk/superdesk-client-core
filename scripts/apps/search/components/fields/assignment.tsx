import React from 'react';
import {gettext} from 'core/utils';
import {IPropsItemListInfo} from '../ListItemInfo';
import {IconV2} from 'superdesk-ui-framework/react';

class AssignmentComponent extends React.Component<IPropsItemListInfo> {
    render() {
        const {item} = this.props;

        if (item.assignment_id == null) {
            return null;
        }

        return (
            <span
                key="assignment"
                className="assignment-icon"
                title={gettext('Coverage')}
            >
                <IconV2 name="calendar" />
            </span>
        );
    }
}

export const assignment = AssignmentComponent;
