import React from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import {values} from 'lodash';
import {Icon as FrameworkIcon} from 'superdesk-ui-framework/react';

import {ICON_COLORS} from './constants';

/**
 * @ngdoc react
 * @name Icon
 * @description Generic icon component taking an icon-font class name such as `icon-time`; it renders
 * from the SVG sprite wherever the sprite has an equivalent.
 */
const Icon: React.StatelessComponent<any> = ({icon, doubleSize, big, className, color}) => {
    return (
        <FrameworkIcon
            name={icon}
            scale={doubleSize ? '2x' : undefined}
            className={classNames({'double-size-icn': big}, color, className)}
            ariaHidden
        />
    );
};

Icon.propTypes = {
    icon: PropTypes.string,
    big: PropTypes.bool,
    doubleSize: PropTypes.bool,
    className: PropTypes.string,
    color: PropTypes.oneOf(values(ICON_COLORS)),
};

Icon.defaultProps = {
    big: false,
    doubleSize: false,
};

export default Icon;
