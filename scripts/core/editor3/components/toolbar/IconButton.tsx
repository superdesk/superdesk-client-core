import React from 'react';
import {IEditorComponentProps} from 'superdesk-api';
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

    // nullable since not present in angularjs based authoring
    uiTheme?: IEditorComponentProps<unknown, unknown, unknown>['uiTheme'];
}

export const IconButton: React.FunctionComponent<IProps> = ({onClick, iconName, tooltip, uiTheme}) => (
    <div
        data-flow={'down'}
        data-sd-tooltip={tooltip}
        aria-label={tooltip}
        className="Editor3-styleButton"
        style={uiTheme == null ? undefined : {color: uiTheme.textColor}}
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
