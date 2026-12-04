import React from 'react';
import PropTypes from 'prop-types';
import {IconV2} from 'superdesk-ui-framework/react';

/**
 * @ngdoc React
 * @module superdesk.apps.search
 * @name QueueError
 * @param {Object} item published item having error state
 * @description Creates an icon for the published items that have been failed to enqueue.
 */
export class QueueError extends React.Component<any, any> {
    static propTypes: any;
    static defaultProps: any;

    render() {
        if (this.props.item.queue_state && this.props.item.queue_state === 'error') {
            return (
                <span className="queue-error" title={this.props.item.error_message}>
                    <IconV2 name="triangle-alert" />
                </span>
            );
        }

        return null;
    }
}

QueueError.propTypes = {
    item: PropTypes.object.isRequired,
};
