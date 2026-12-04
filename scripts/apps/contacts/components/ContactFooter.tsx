import React from 'react';
import {SocialInfo} from 'apps/contacts/components/fields';
import {gettext} from 'core/utils';
import {IContact} from 'superdesk-api';
import {DateTime} from 'core/ui/components/DateTime';

interface IProps {
    item: IContact;
}
/**
 * Contact footer - renders footer for contact card used in grid view
 */
export const ContactFooter: React.FunctionComponent<IProps> = ({item}) => {
    return (
        <div className="sd-grid-item__footer">
            <div className="sd-grid-item__footer-block sd-grid-item__footer-block--left">
                <span className="sd-grid-item__text-label">{gettext('Updated:')}</span>
                <DateTime dateTime={item._updated} />
            </div>
            <div className="sd-grid-item__footer-block sd-grid-item__footer-block--right">
                <SocialInfo item={item} />
            </div>
        </div>
    );
};
