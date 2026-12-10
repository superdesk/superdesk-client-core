import React from 'react';
import classNames from 'classnames';
import {IAuthoringWidgetLayoutProps} from 'superdesk-api';

/**
 * Uses markup/styles from angular-based authoring and is intended to be rendered there.
 */
export class WidgetLayoutComponent extends React.PureComponent<IAuthoringWidgetLayoutProps> {
    render() {
        const {header, body, empty, footer, bodyFill} = this.props;

        return (
            <React.Fragment>
                {header && <React.Fragment>{header}</React.Fragment>}

                <div
                    className={classNames('widget-content sd-padding-all--2', {
                        'd-flex flex-col': empty != null || bodyFill === true,
                    })}
                >
                    {
                        empty != null
                            // replaces the body and grows into the height, so the empty state centres in it
                            ? <div className="d-flex flex-col flex-grow">{empty}</div>
                            : bodyFill === true
                                ? <div className="d-flex flex-col flex-grow">{body}</div>
                                : body
                    }

                    {footer && (<div className="widget-content__footer">{footer}</div>)}
                </div>
            </React.Fragment>
        );
    }
}
