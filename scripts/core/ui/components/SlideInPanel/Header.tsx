import React from 'react';
import PropTypes from 'prop-types';

/**
 * @ngdoc react
 * @name Header
 * @description Header of a slide-in panel
 */
export const Header: React.StatelessComponent<any> = ({title, tools, children, onClose}) => (
    <div className="sd-slide-in-panel__header">
        <div className="sliding-toolbar">
            <div className="sliding-toolbar__right">
                {tools}
            </div>
        </div>
        <h3 className="sd-slide-in-panel__heading">{title}</h3>
        {children}
    </div>
);

Header.propTypes = {
    title: PropTypes.string,
    tools: PropTypes.array,
    onClose: PropTypes.func,
    children: PropTypes.node,
};

Header.defaultProps = {tools: []};
