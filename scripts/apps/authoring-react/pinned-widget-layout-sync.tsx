import React from 'react';
import {
    measurePinnedWidgetWidth,
    setPinnedWidgetWidth,
} from 'apps/authoring/widgets/pinned-widget-layout';

interface IProps {
    getContainer(): HTMLElement | null;
}

/**
 * Rendered while a widget is pinned. Mounting covers both pinning and opening authoring with a
 * widget already pinned, and unmounting covers unpinning and closing authoring.
 */
export class PinnedWidgetLayoutSync extends React.PureComponent<IProps> {
    private reported = false;
    private timeoutId: number | null = null;

    componentDidMount() {
        // the container ref is attached after this component mounts
        this.timeoutId = window.setTimeout(() => {
            this.timeoutId = null;

            const container = this.props.getContainer();

            // authoring in a modal, like multi-edit, has no monitoring list to narrow
            if (container?.closest('#authoring-container') == null) {
                return;
            }

            this.reported = true;
            setPinnedWidgetWidth(
                measurePinnedWidgetWidth(container.querySelector('.sd-editor-grid__sidetabs-content-pinned')),
            );
        });
    }

    componentWillUnmount() {
        if (this.timeoutId != null) {
            window.clearTimeout(this.timeoutId);
        }

        if (this.reported) {
            setPinnedWidgetWidth(null);
        }
    }

    render() {
        return null;
    }
}
