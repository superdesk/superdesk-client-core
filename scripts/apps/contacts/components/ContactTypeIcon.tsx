import React from 'react';
import {gettext} from 'core/utils';
import {IContact} from 'superdesk-api';
import {IconV2, Tooltip} from 'superdesk-ui-framework/react';
import {getContactType} from '../helpers';

interface IProps {
    contact: IContact;
    size?: React.ComponentProps<typeof IconV2>['size'];
    tooltip?: boolean;
    className?: string;
}

/**
 * Person or organisation icon for a contact, optionally with a tooltip naming the type.
 */
export const ContactTypeIcon: React.FunctionComponent<IProps> = ({
    contact,
    size = 'medium',
    tooltip = true,
    className,
}) => {
    const isOrganisation = getContactType(contact) === 'organisation';
    const icon = (
        <IconV2 size={size} className={className} name={isOrganisation ? 'building-2' : 'user'} />
    );

    if (!tooltip) {
        return icon;
    }

    const typeLabel = isOrganisation ? gettext('Organisation Contact') : gettext('Person Contact');

    return (
        <Tooltip
            content={contact?.public ? typeLabel : typeLabel + ' ' + gettext('(Private)')}
            placement="right"
        >
            {icon}
        </Tooltip>
    );
};
