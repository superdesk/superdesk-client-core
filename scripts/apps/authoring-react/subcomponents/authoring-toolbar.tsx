/* eslint-disable react/no-multi-comp */
import React from 'react';
import classNames from 'classnames';
import {ITopBarWidget} from 'superdesk-api';
import {SubNav} from 'superdesk-ui-framework/react';

interface IGroupsProps<T> {
    entity: T;
    widgets?: Array<ITopBarWidget<T>>;
    className?: string;
}

const groups: Array<ITopBarWidget<unknown>['group']> = ['start', 'middle', 'end'];

/**
 * Lays widgets out in start, middle and end groups. It has no bar styling of its own: the bar
 * comes from the framework `SubNav` in the wrappers below, or from the host.
 */
export class ToolbarWidgetGroups<T> extends React.PureComponent<IGroupsProps<T>> {
    render() {
        const widgets = this.props.widgets ?? [];

        return (
            <div
                className={classNames('authoring-toolbar-1', this.props.className)}
                data-test-id="authoring-toolbar-1"
            >
                {
                    groups.map((group) => (
                        <div key={group}>
                            {
                                widgets
                                    .filter((widget) => widget.group === group)
                                    .sort((a, b) => a.priority - b.priority)
                                    .map((widget, i) => {
                                        const Component = widget.component;

                                        return (
                                            <Component
                                                key={i}
                                                entity={this.props.entity}
                                            />
                                        );
                                    })
                            }
                        </div>
                    ))
                }
            </div>
        );
    }
}

interface IProps<T> {
    entity: T;
    widgets: Array<ITopBarWidget<T>>;
}

/**
 * The framework `SubNav`'s own modifiers, passed straight through.
 */
type ISubNavProps = Pick<React.ComponentProps<typeof SubNav>, 'color' | 'boxed' | 'theme'>;

type IBarProps<T> = IProps<T> & ISubNavProps;

/**
 * The top bar of authoring-react. `AuthoringFrame`'s `.sd-editor-grid__editor-subnav` is only a
 * grid slot, so the bar itself is this `SubNav`. `subdued` matches angular's `.subnav--authoring`.
 */
export class AuthoringPrimaryToolbar<T> extends React.PureComponent<IBarProps<T>> {
    render() {
        const {entity, widgets, ...subNavProps} = this.props;

        return (
            <SubNav color="subdued" {...subNavProps} className="authoring-primary-toolbar">
                <ToolbarWidgetGroups
                    entity={entity}
                    widgets={widgets}
                />
            </SubNav>
        );
    }
}

/**
 * The row below the top bar, authoring-react's counterpart of angular's `.authoring-sticky`. It spans
 * the side tabs and is `base`, lighter than the top bar and the header below, so it stands apart.
 */
export class AuthoringSecondaryToolbar<T> extends React.PureComponent<IBarProps<T>> {
    render() {
        const {entity, widgets, ...subNavProps} = this.props;

        return (
            <SubNav
                color="base"
                {...subNavProps}
                className="authoring-secondary-toolbar pe-1"
                data-test-id="authoring-secondary-toolbar"
            >
                <ToolbarWidgetGroups
                    entity={entity}
                    widgets={widgets}
                />
            </SubNav>
        );
    }
}

/**
 * A row of item information inside a host that is not a bar: authoring-react's header, and the
 * created and modified info inside angular's `.authoring-sticky`. Deliberately not a `SubNav`.
 */
export class AuthoringHeaderInfo<T> extends React.PureComponent<IProps<T>> {
    render() {
        return (
            <ToolbarWidgetGroups
                entity={this.props.entity}
                widgets={this.props.widgets}
                className="authoring-toolbar--inline"
            />
        );
    }
}
