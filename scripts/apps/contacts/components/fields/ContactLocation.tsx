import React from 'react';
import PropTypes from 'prop-types';
import {ItemContainer} from 'apps/contacts/components';
import {some, isEmpty} from 'lodash';
import {IconV2} from 'superdesk-ui-framework/react';

/**
 * ContactLocation - to display address/location of a contact item
 */
export const ContactLocation: React.StatelessComponent<any> = ({item}) => {
    const ADDRESS_FIELDS = ['contact_address', 'locality', 'city', 'contact_state', 'postcode', 'country'];

    const canShow = some(ADDRESS_FIELDS, (field) => !isEmpty(item[field]));

    return (
        <div key="contact-location" className="container link">
            {canShow && <IconV2 name="map-pin" />}
            {
                canShow &&
                (<ItemContainer item={item} field="location" />)
            }
        </div>
    );
};

ContactLocation.propTypes = {
    item: PropTypes.object,
};
