import React from 'react';
import PropTypes from 'prop-types';
import {ItemContainer} from 'apps/contacts/components';
import {IconV2} from 'superdesk-ui-framework/react';

export const Mobile: React.StatelessComponent<any> = ({item}) => (
    <div key={`mobile-container-${item._id}`} className="container grow">
        {item.mobile && <IconV2 name="smartphone" />}
        <ItemContainer field="mobile" item={item} />
    </div>
);

Mobile.propTypes = {
    item: PropTypes.object,
};
