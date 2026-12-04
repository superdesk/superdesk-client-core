import React from 'react';

import {IExtensionActivationResult, IArticleActionBulk, IArticle} from 'superdesk-api';
import {flatMap} from 'lodash';
import {extensions} from 'appConfig';
import {Icon, IconButton, OverflowStack} from 'superdesk-ui-framework/react';
import {DropdownTree} from 'core/ui/components/dropdown-tree';
import {sortByDisplayPriority} from 'core/helpers/sortByDisplayPriority';

export interface IArticleActionBulkExtended extends IArticleActionBulk {
    // this is possible for all extensions since they don't depend on external state
    // most of core actions are relying on service state which would be destroyed if we closed the bar too early
    // when `canAutocloseMultiActionBar` set to false, core actions close it themselves when they are done
    canAutocloseMultiActionBar: boolean;
}

interface IProps {
    articles: Array<IArticle>;
    getCoreActions(articles: Array<IArticle>): Array<IArticleActionBulkExtended>;
    hideMultiActionBar(): void;
}

interface IState {
    actions?: Array<IArticleActionBulkExtended>;
}

/**
 * One slot in the toolbar. Actions that declare a group share a single slot and open a dropdown;
 * everything else gets a slot of its own.
 */
type IToolbarEntry =
    | {type: 'action'; action: IArticleActionBulkExtended}
    | {type: 'group'; label: string; icon: string; actions: Array<IArticleActionBulkExtended>};

/**
 * Actions carry a full icon-font class name (`icon-trash`) — that is the shape `IArticleActionBulk`
 * has always had, and extensions supply it too — while the framework's icon components take the
 * bare name and resolve it against the sprite.
 */
function getIconName(icon: string): string {
    return icon.startsWith('icon-') ? icon.slice('icon-'.length) : icon;
}

function getToolbarEntries(actions: Array<IArticleActionBulkExtended>): Array<IToolbarEntry> {
    const entries: Array<IToolbarEntry> = [];
    const entriesByGroupLabel = new Map<string, IToolbarEntry & {type: 'group'}>();

    // Decided per action rather than per bucket: an action without a usable group label is
    // its own slot, whatever the other actions around it declare.
    for (const action of actions) {
        const group = action.group;

        if (group?.label == null) {
            entries.push({type: 'action', action});

            continue;
        }

        const existing = entriesByGroupLabel.get(group.label);

        if (existing == null) {
            const entry: IToolbarEntry & {type: 'group'} = {
                type: 'group',
                label: group.label,
                icon: group.icon,
                actions: [action],
            };

            entriesByGroupLabel.set(group.label, entry);
            entries.push(entry);
        } else {
            existing.actions.push(action);
        }
    }

    return entries;
}

function getActionsBulkFromExtensions(articles): Promise<Array<IArticleActionBulkExtended>> {
    const getActionsBulk
    : Array<IExtensionActivationResult['contributions']['entities']['article']['getActionsBulk']>
    = flatMap(
        Object.values(extensions).map(({activationResult}) => activationResult),
        (activationResult) =>
            activationResult.contributions != null
            && activationResult.contributions.entities != null
            && activationResult.contributions.entities.article != null
            && activationResult.contributions.entities.article.getActionsBulk != null
                ? activationResult.contributions.entities.article.getActionsBulk
                : [],
    );

    return Promise.all(
        getActionsBulk.map((getPromise) => getPromise(articles)),
    ).then((res) => flatMap(res).map((action) => ({...action, canAutocloseMultiActionBar: true})));
}

export class MultiActionBarReact extends React.Component<IProps, IState> {
    constructor(props: IProps) {
        super(props);

        this.state = {};

        this.onTrigger = this.onTrigger.bind(this);
        this.renderMenuItem = this.renderMenuItem.bind(this);
    }
    private onTrigger(action: IArticleActionBulkExtended) {
        if (action.canAutocloseMultiActionBar) {
            this.props.hideMultiActionBar();
        }

        action.onTrigger();
    }
    /**
     * A row in a dropdown or in the overflow popover — icon and label, unlike the icon-only
     * buttons in the toolbar itself.
     */
    private renderMenuItem(action: IArticleActionBulkExtended, key: string, closeMenu: () => void) {
        return (
            <button
                key={key}
                className="overflow-stack__menu-item"
                aria-label={action.label}
                data-test-id={action.label}
                onClick={() => {
                    closeMenu();
                    this.onTrigger(action);
                }}
            >
                <Icon name={getIconName(action.icon)} ariaHidden={true} />
                <span>{action.label}</span>
            </button>
        );
    }
    componentDidMount() {
        getActionsBulkFromExtensions(this.props.articles).then((actionsBulkFromExtensions) => {
            this.setState({
                actions: sortByDisplayPriority(
                    this.props.getCoreActions(this.props.articles).concat(actionsBulkFromExtensions),
                ),
            });
        });
    }
    componentDidUpdate(prevProps) {
        // update when more items are selected / deselected
        if (prevProps !== this.props) {
            getActionsBulkFromExtensions(this.props.articles).then((actionsBulkFromExtensions) => {
                this.setState({
                    actions: sortByDisplayPriority(
                        this.props.getCoreActions(this.props.articles).concat(actionsBulkFromExtensions),
                    ),
                });
            });
        }
    }
    render() {
        const {actions} = this.state;

        if (actions == null) {
            return null;
        }

        return (
            <OverflowStack
                type="data"
                items={getToolbarEntries(actions)}
                overflow={{type: 'auto'}}
                indicatorStyle="dots"
                indicatorIcon="dots-vertical"
                showOnlyHiddenInPopover={true}
                gap="loose"
                align="end"
                data-test-id="multi-actions"
                renderVisibleItem={(entry: IToolbarEntry) => {
                    if (entry.type === 'action') {
                        return (
                            <IconButton
                                icon={getIconName(entry.action.icon)}
                                ariaValue={entry.action.label}
                                data-test-id={entry.action.label}
                                onClick={() => {
                                    this.onTrigger(entry.action);
                                }}
                            />
                        );
                    }

                    return (
                        <DropdownTree
                            getToggleElement={(isOpen, onClick) => (
                                <IconButton
                                    icon={getIconName(entry.icon)}
                                    ariaValue={entry.label}
                                    data-test-id="dropdown-toggle"
                                    onClick={onClick}
                                />
                            )}
                            groups={[{render: () => null, items: entry.actions}]}
                            renderItem={(key, item, closeDropdown) => this.renderMenuItem(item, key, closeDropdown)}
                        />
                    );
                }}
                /**
                 * Groups flatten in the popover — it is already a menu, so nesting a second one
                 * inside it would only add a click.
                 */
                renderHiddenItem={(entry: IToolbarEntry, index: number, closePopup: () => void) =>
                    entry.type === 'action'
                        ? this.renderMenuItem(entry.action, `${index}`, closePopup)
                        : entry.actions.map(
                            (action, i) => this.renderMenuItem(action, `${index}-${i}`, closePopup),
                        )
                }
            />
        );
    }
}
