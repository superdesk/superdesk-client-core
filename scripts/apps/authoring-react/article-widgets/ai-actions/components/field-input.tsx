import React from 'react';
import type {IEditorComponentContainerProps} from 'superdesk-api';

/** Renders only the editor: `AIField` draws the label and the actions */
export class AIFieldInput extends React.PureComponent<IEditorComponentContainerProps> {
    render() {
        return this.props.children;
    }
}
