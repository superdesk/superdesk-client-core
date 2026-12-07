import React from 'react';
import PropTypes from 'prop-types';
import {IconV2} from 'superdesk-ui-framework/react';

/**
 * Org Name - to display organisation name of user contact
 */
export const OrgName: React.StatelessComponent<any> = ({item}) => (
    <div key="org-name" className="container">
        {item.first_name && item.organisation && <IconV2 name="building-2" />}
        {
            item.first_name && item.organisation &&
                <span>{item.organisation}</span>
        }
    </div>
);

OrgName.propTypes = {
    item: PropTypes.object,
};
