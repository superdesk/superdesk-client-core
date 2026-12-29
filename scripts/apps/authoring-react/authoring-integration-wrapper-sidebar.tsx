import React from 'react';
import {debounce} from 'lodash';
import * as Nav from 'superdesk-ui-framework/react/components/Navigation';
import {IArticle, IArticleSideWidget, IExposedFromAuthoring} from 'superdesk-api';
import {ISideBarTab} from 'superdesk-ui-framework/react/components/Navigation/SideBarTabs';
import {gettext} from 'core/utils';
import {ISideWidget} from './authoring-integration-wrapper';
import {getSideWidgetLockState, getWidgetsFromExtensions, isSideWidgetLocked} from './side-widgets';

interface IProps {
    options: IExposedFromAuthoring<IArticle>;
    sideWidget: ISideWidget | null;
    readOnly: boolean;
    setSideWidget(sideWidget: ISideWidget | null): void;
}

interface IState {
    badges: {[widgetId: string]: string | null} | null;
}

export class AuthoringIntegrationWrapperSidebar extends React.PureComponent<IProps, IState> {
    private latestRequests: {[widgetId: string]: number} = {};
    private unmounted = false;

    // the item and its fields data change on every keystroke
    private updateLiveBadgesDebounced = debounce(
        () => this.updateBadges((widget) => widget.refreshBadgeWhileEditing === true),
        300,
    );

    constructor(props: IProps) {
        super(props);

        this.state = {
            badges: null,
        };
    }

    updateBadges(shouldUpdate: (widget: IArticleSideWidget) => boolean = () => true): void {
        const {item, fieldsData} = this.props.options;

        Promise.all(
            getWidgetsFromExtensions(item).filter(shouldUpdate).map((widget) => {
                const request = (this.latestRequests[widget._id] ?? 0) + 1;

                this.latestRequests[widget._id] = request;

                return (widget.getBadge?.(item, fieldsData) ?? Promise.resolve(null))
                    // one widget failing must not take the badges of the others with it
                    .catch((): null => null)
                    .then((badge) => ({badge, widgetId: widget._id, request}));
            }),
        ).then((results) => {
            if (this.unmounted) {
                return;
            }

            this.setState((state) => {
                const badges = {...state.badges};

                for (const {badge, widgetId, request} of results) {
                    // a slower, older request must not overwrite a newer answer
                    if (request === this.latestRequests[widgetId]) {
                        badges[widgetId] = badge;
                    }
                }

                return {badges};
            });
        });
    }

    componentDidMount(): void {
        this.updateBadges();
    }

    componentDidUpdate(prevProps: IProps): void {
        const prev = prevProps.options;
        const next = this.props.options;

        if (prev.item._etag !== next.item._etag) {
            this.updateBadges();
        } else if (prev.item !== next.item || prev.fieldsData !== next.fieldsData) {
            this.updateLiveBadgesDebounced();
        }
    }

    componentWillUnmount(): void {
        this.unmounted = true;
        this.updateLiveBadgesDebounced.cancel();
    }

    /**
     * Recomputed on every render rather than kept in state: the item is not locked yet on the
     * first one, so a widget that needs it editable would stay locked for the whole session.
     */
    getLockedWidgetIds(widgets: Array<IArticleSideWidget>): Array<string> {
        const lockState = getSideWidgetLockState(this.props.options.item, this.props.readOnly);

        return widgets
            .filter((widget) => isSideWidgetLocked(widget, lockState))
            .map((widget) => widget._id);
    }

    render() {
        if (this.state.badges == null) {
            return null;
        }

        const {sideWidget, setSideWidget} = this.props;

        // which widgets are allowed depends on the item, and switching the content profile
        // changes the answer, so the list can not be captured once
        const widgets = getWidgetsFromExtensions(this.props.options.item);
        const lockedWidgetIds = this.getLockedWidgetIds(widgets);
        const tabs: Array<ISideBarTab> = widgets.map((widget) => ({
            icon: widget.icon,
            size: 'big',
            tooltip: lockedWidgetIds.includes(widget._id)
                ? gettext('{{widget}} (not available while the item can not be edited)', {widget: widget.label})
                : widget.label,
            id: widget._id,
            badgeValue: this.state.badges[widget._id] ?? null,
            type: widget.buttonType,
            // a pinned widget has its own panel, and unpinning is done from that panel's header
            disabled: widget._id === sideWidget?.pinnedId,
        }));

        return (
            <Nav.SideBarTabs
                activeTab={sideWidget?.activeId}
                onActiveTabChange={(nextWidgetId) => {
                    if (nextWidgetId != null && lockedWidgetIds.includes(nextWidgetId)) {
                        return;
                    }

                    // active is closed, we set the pinned as active
                    if (nextWidgetId == null && sideWidget.pinnedId != null) {
                        setSideWidget({
                            activeId: sideWidget?.pinnedId,
                            pinnedId: sideWidget?.pinnedId,
                        });
                    } else {
                        setSideWidget({
                            activeId: nextWidgetId,
                            pinnedId: sideWidget?.pinnedId,
                        });
                    }
                }}

                items={tabs}
            />
        );
    }
}
