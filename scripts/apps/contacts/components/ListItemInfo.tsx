import React from 'react';
import PropTypes from 'prop-types';
import {renderArea} from 'apps/contacts/helpers';

export const ListItemInfo: React.StatelessComponent<any> = (props) => {
    const itemProps = angular.extend({svc: props.svc, scope: props.scope}, props);
    const elemProps = {className: 'sd-list-item__row'};

    if (props.scope.singleLine) {
        return renderArea('singleLine', itemProps, elemProps);
    }

    return (
        <>
            {renderArea('firstLine', itemProps, elemProps)}
            {renderArea('secondLine', itemProps, elemProps)}
        </>
    );
};

ListItemInfo.propTypes = {
    svc: PropTypes.object.isRequired,
    scope: PropTypes.any.isRequired,
};
