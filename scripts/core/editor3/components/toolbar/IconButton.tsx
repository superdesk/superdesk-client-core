import React from 'react';
import {Icon} from 'superdesk-ui-framework/react';

/**
 * @ngdoc React
 * @module superdesk.core.editor3
 * @name IconButton
 * @description IconButton displays a button with an icon on the toolbar.
 */

interface IProps {
    onClick(e: React.MouseEvent<HTMLElement, MouseEvent>): void;
    tooltip: string;
    iconName: string;
}

export const IconButton: React.FunctionComponent<IProps> = ({onClick, iconName, tooltip}) => (
    <div
        data-flow={'down'}
        data-sd-tooltip={tooltip}
        aria-label={tooltip}
        className="Editor3-styleButton"
        role="button"
    >
        <span
            role="button"
            onMouseDown={(e) => {
                e.preventDefault();
                onClick(e);
            }}
        >
            <Icon name={iconName} ariaHidden />
        </span>
    </div>
);
