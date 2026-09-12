import React from 'react';
import classNames from 'classnames';
import {IWidgetIntegrationComponentProps} from './widgets';
import {gettext} from 'core/utils';
import {IconV2} from 'superdesk-ui-framework/react';

/**
 * Uses markup/styles from angular-based authoring and is intended to be rendered there.
 */
export class WidgetHeaderComponent extends React.PureComponent<IWidgetIntegrationComponentProps> {
    render() {
        const {pinWidget, pinned} = this.props;

        return (
            <div className="widget-header">
                <div className="widget-title widget-heading--title">
                    <span>{this.props.widgetName}</span>
                    <span>
                        <button
                            className="sd-widget-pin icn-btn"
                            disabled={pinned}
                            onClick={() => {
                                pinWidget();
                            }}
                            aria-label={gettext('Pin/Unpin')}
                        >
                            <IconV2 name="pin" />
                        </button>
                    </span>
                </div>

                {
                    this.props.editMode && (
                        <div className="widget__sliding-toolbar widget-heading--children">
                            <div className="sliding-toolbar__right">
                                {this.props.children}
                            </div>
                        </div>
                    )
                }
            </div>
        );
    }
}
