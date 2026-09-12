import React from 'react';
import PropTypes from 'prop-types';
import {ItemContainer} from 'apps/contacts/components';
import {IconV2} from 'superdesk-ui-framework/react';

export const Email: React.StatelessComponent<any> = ({item}) => (
    <div key={`email-container-${item._id}`} className="container">
        {item.contact_email && <IconV2 key="email-icon" name="mail" />}
        <ItemContainer key="email" field="contact_email" item={item} />
    </div>
);

Email.propTypes = {
    item: PropTypes.object,
};
