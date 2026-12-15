import React from 'react';
import classNames from 'classnames';
import * as Layout from 'superdesk-ui-framework/react/components/Layouts';
import {IAuthoringWidgetLayoutProps} from 'superdesk-api';

/**
 * Uses layout components from ui-framework. Is only meant to be used in {@link AuthoringReact}
 */
export class AuthoringWidgetLayoutComponent extends React.PureComponent<IAuthoringWidgetLayoutProps> {
    render() {
        const {header, body, empty, footer, bodyFill, bodyPadding = 'medium'} = this.props;

        // Map bodyPadding values to PanelContentBlock padding values. Without a padding value
        // PanelContentBlock uses its default, `--space-2`.
        const paddingMap: Record<'none' | 'small' | 'medium', '0' | '1-5' | undefined> = {
            none: '0',
            small: '1-5',
            medium: undefined,
        };

        return (
            <Layout.Panel
                side="right"
                open={true}
                size="x-small"
                background={this.props.background ?? 'muted'}
                data-test-id="authoring-widget-panel"
            >
                {header && <React.Fragment>{header}</React.Fragment>}

                <Layout.PanelContent>
                    {
                        empty != null ? (
                            // replaces the body and fills the content area, so the empty state centres in it
                            <Layout.PanelContentBlock fill className={this.props.bodyClassName}>
                                {empty}
                            </Layout.PanelContentBlock>
                        ) : (
                            <Layout.PanelContentBlock
                                fill={bodyFill}
                                flex={bodyPadding === 'none'}
                                padding={paddingMap[bodyPadding]}
                                className={this.props.bodyClassName}
                            >
                                {body}
                            </Layout.PanelContentBlock>
                        )
                    }
                </Layout.PanelContent>

                {/*
                    `Layout.PanelFooter`'s markup, inlined because that component takes no class
                    name. The framework leaves the footer transparent, so a widget that paints its
                    own body needs a hook to stop the white panel showing through.
                    TODO: add a `className` prop to `PanelFooter` in superdesk-ui-framework, then
                    go back to using the component here.
                */}
                {footer && (
                    <div
                        className={classNames(
                            'side-panel__footer',
                            'side-panel__footer--button-box',
                            this.props.footerClassName,
                        )}
                    >
                        {footer}
                    </div>
                )}
            </Layout.Panel>
        );
    }
}
