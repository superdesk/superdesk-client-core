import React from 'react';
import {IDropZoneComponentProps} from 'superdesk-api';
import {DropZone as FrameworkDropZone} from 'superdesk-ui-framework/react';

/**
 * `superdeskApi.components.DropZone`, kept for extensions and superdesk-planning.
 * New code should use the framework `DropZone` directly.
 */
export class DropZone extends React.PureComponent<React.PropsWithChildren<IDropZoneComponentProps>> {
    render() {
        const {label, children, ...props} = this.props;

        // Callers pass the prompt either as `label` or as plain-text children.
        const textChildren = typeof children === 'string';

        return (
            <FrameworkDropZone
                {...props}
                text={textChildren ? children : label}
            >
                {textChildren ? null : children}
            </FrameworkDropZone>
        );
    }
}
