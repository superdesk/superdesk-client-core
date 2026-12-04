/* eslint-disable react/no-multi-comp */

import React from 'react';
import {IArticle, ISortOption, IRestApiResponse, ISuperdeskQuery, IAndOperator, IOrOperator} from 'superdesk-api';
import {toElasticQuery} from './query-formatting';
import {ArticlesListByQuery} from './ArticlesListByQuery';
import {Set, Map} from 'immutable';
import {gettext, gettextPlural, getItemTypes} from './utils';
import {getArticleSortOptions, generateTrackByIdentifier} from 'apps/search/services/SearchService';
import {SearchBar} from './ui/components';
import {SortBar} from './ui/components/SortBar';
import {Badge} from './ui/components/Badge';
import {MultiSelectHoc} from './MultiSelectHoc';
import {IArticleActionBulkExtended, MultiActionBarReact} from 'apps/monitoring/MultiActionBarReact';
import {getMultiActions} from 'apps/search/controllers/get-multi-actions';
import {Button} from 'superdesk-ui-framework';
import {ButtonGroup} from 'superdesk-ui-framework';
import {SubNav} from 'superdesk-ui-framework';
import {Checkbox, CheckboxButton, OverflowStack} from 'superdesk-ui-framework/react';
import ng from 'core/services/ng';
import {getBulkActions} from 'apps/search/controllers/get-bulk-actions';
import {httpRequestJsonLocal} from './helpers/network';
import {MultiSelect} from './ArticlesListV2MultiSelect';
import {ARTICLE_RELATED_RESOURCE_NAMES} from './constants';

type IFilterValue = string | number;

interface IProps {
    heading: string;
    query: ISuperdeskQuery;
    onItemClick(item: IArticle): void;
    onItemDoubleClick(item: IArticle): void;
    getExtraButtons?(): Array<{label: string; onClick: () => void; testId?: string}>;
}

interface IState {
    activeFilters: Map<string, Set<IFilterValue>>;
    fullTextSearch: string;
    sortOption: ISortOption;
}

function getQueryWithFilters(
    originalQuery: ISuperdeskQuery,
    filters: IState['activeFilters'],
    fullTextSearch: string,
    sortOption: ISortOption,
): ISuperdeskQuery {
    const patch: Partial<ISuperdeskQuery> = {
        sort: [{[sortOption.field]: sortOption.direction === 'ascending' ? 'asc' : 'desc'}],
    };

    if ((fullTextSearch?.length ?? 0) > 0) {
        patch.fullTextSearch = fullTextSearch;
    }

    if (filters.size > 0) {
        var filtersQuery: IAndOperator = {$and: []};

        filters.forEach((value, key) => {
            if (value.size > 1) {
                const orQuery: IOrOperator = {$or: []};

                value.forEach((val) => {
                    orQuery.$or.push({[key]: {$eq: val}});
                });

                filtersQuery.$and.push(orQuery);
            } else {
                filtersQuery.$and.push({[key]: {$eq: value.first()}});
            }
        });

        patch['filter'] = {
            $and: [
                originalQuery.filter,
                filtersQuery.$and.length > 1 ? filtersQuery : filtersQuery.$and[0],
            ],
        };
    }

    return {
        ...originalQuery,
        ...patch,
    };
}

interface IPropsLiveCheckbox {
    label: string;
    isSelected(): boolean;
    onToggle(): void;
    subscribe(onFiltersChanged: () => void): () => void;
}

/**
 * A checkbox that reads whether it is ticked at the moment it draws, rather than being told once.
 *
 * The overflow popover is drawn outside the toolbar, and in this view the toolbar is thrown away
 * and rebuilt whenever the query changes - which is what picking a filter does. The rebuilt
 * toolbar has no connection to the popover already on screen, so nothing refreshes it and the
 * ticks freeze at whatever they were when it opened. Subscribing to the filters instead keeps
 * every row right, including the ones another row changes: `all` clears the rest.
 */
class LiveCheckbox extends React.Component<IPropsLiveCheckbox> {
    private unsubscribe: (() => void) | null = null;

    componentDidMount() {
        this.unsubscribe = this.props.subscribe(() => {
            this.forceUpdate();
        });
    }

    componentWillUnmount() {
        this.unsubscribe?.();
    }

    render() {
        return (
            <Checkbox
                checked={this.props.isSelected()}
                label={{text: this.props.label}}
                onChange={this.props.onToggle}
            />
        );
    }
}

export class ArticlesListByQueryWithFilters extends React.PureComponent<IProps, IState> {
    // an array rather than a Set: the `Set` in scope here is immutable.js's
    private filterSubscribers: Array<() => void> = [];

    constructor(props: IProps) {
        super(props);

        this.state = {
            activeFilters: Map(),
            fullTextSearch: '',
            sortOption: {field: 'versioncreated', direction: 'descending'},

        };

        this.setFilter = this.setFilter.bind(this);
        this.hasFilter = this.hasFilter.bind(this);
        this.toggleFilter = this.toggleFilter.bind(this);
        this.subscribeToFilters = this.subscribeToFilters.bind(this);
    }

    /**
     * Rows in the overflow popover outlive the toolbar that opened them, so they listen here
     * rather than waiting to be re-rendered with new props.
     */
    subscribeToFilters(onFiltersChanged: () => void): () => void {
        this.filterSubscribers.push(onFiltersChanged);

        return () => {
            this.filterSubscribers = this.filterSubscribers.filter((fn) => fn !== onFiltersChanged);
        };
    }

    componentDidUpdate(prevProps: IProps, prevState: IState) {
        if (prevState.activeFilters !== this.state.activeFilters) {
            this.filterSubscribers.forEach((onFiltersChanged) => {
                onFiltersChanged();
            });
        }
    }
    setFilter(key: string, value: IFilterValue) {
        const {activeFilters} = this.state;

        this.setState({
            activeFilters: activeFilters.set(key, (activeFilters.get(key) ?? Set()).add(value)),
        });
    }
    removeFilter(key: string, value?: IFilterValue) {
        const {activeFilters} = this.state;

        const filter = activeFilters.get(key);

        if (filter == null) {
            return;
        }

        if (
            value == null
            || filter.size === 1 // don't leave a key without filters
        ) {
            this.setState({
                activeFilters: activeFilters.remove(key),
            });
        } else {
            this.setState({
                activeFilters: value == null
                    ? activeFilters.remove(key)
                    : activeFilters.set(key, filter.remove(value)),
            });
        }
    }
    toggleFilter(key: string, value: IFilterValue) {
        if (this.hasFilter(key, value)) {
            this.removeFilter(key, value);
        } else {
            this.setFilter(key, value);
        }
    }
    hasFilter(key: string, value?: IFilterValue) {
        const values = this.state.activeFilters.get(key);

        if (value == null) {
            return values != null;
        } else {
            return values?.has(value) ?? false;
        }
    }
    render() {
        const padding = 20;
        const extraButtons = this.props.getExtraButtons?.() ?? null;

        const query: ISuperdeskQuery = getQueryWithFilters(
            this.props.query,
            this.state.activeFilters,
            this.state.fullTextSearch,
            this.state.sortOption,
        );

        /**
         * When multi-select is started, filter/sort bar disappears and multi-select toolbar appears.
         * Height is hardcoded in order for the position of all items to remain the same.
         */
        const toolbar2Height = 50;

        const getTypeFilteringComponent = () => {
            interface IFileTypeOption {
                label: string;

                /**
                 * `all` is a reset rather than a type of its own, so it has no icon and shows
                 * its label in the bar where the others show an icon.
                 */
                icon: string | null;
                selected: boolean;

                /**
                 * The same answer as `selected`, asked again at draw time. Rows in the popover
                 * outlive the props they were built with - see `LiveCheckbox`.
                 */
                isSelected: () => boolean;
                onSelect: () => void;
            }

            const options: Array<IFileTypeOption> =
            getItemTypes().map((itemType) => {
                const isSelected = () => itemType.type !== 'all' ?
                    this.hasFilter('type', itemType.type) :
                    this.hasFilter('type') === false;

                return {
                    label: itemType.label,
                    icon: itemType.type !== 'all' ? itemType.type : null,
                    selected: isSelected(),
                    isSelected,
                    onSelect: () => {
                        itemType.type !== 'all' ?
                            this.toggleFilter('type', itemType.type) :
                            this.removeFilter('type');
                    },
                };
            });

            return (
                <OverflowStack
                    type="data"
                    items={options}
                    overflow={{type: 'auto'}}
                    showOnlyHiddenInPopover={true}
                    gap="loose"
                    data-test-id="filetype-filters"
                    renderVisibleItem={(option: IFileTypeOption) => (
                        <CheckboxButton
                            checked={option.selected}
                            toolTipFlow="down"
                            label={option.icon == null
                                ? {text: option.label}
                                : {text: option.label, icon: option.icon, hidden: true}
                            }
                            onChange={option.onSelect}
                        />
                    )}
                    /**
                     * Every option keeps toggling filters from inside the popover, so it stays
                     * open — `closePopup` goes unused on purpose.
                     */
                    renderHiddenItem={(option: IFileTypeOption) => (
                        <LiveCheckbox
                            label={option.label}
                            isSelected={option.isSelected}
                            onToggle={option.onSelect}
                            subscribe={this.subscribeToFilters}
                        />
                    )}
                />
            );
        };

        const sortFilterToolbar = (
            <SubNav boxed={true} color="faded" className="my-0 px-1-5">
                {getTypeFilteringComponent()}

                <SortBar
                    sortOptions={getArticleSortOptions()}
                    selected={this.state.sortOption}
                    onSortOptionChange={(sortOption) => {
                        this.setState({sortOption});
                    }}
                />
            </SubNav>
        );

        return (
            <MultiSelectHoc
                resourceNames={ARTICLE_RELATED_RESOURCE_NAMES}
                getId={(item: IArticle) => generateTrackByIdentifier(item)}
                shouldUnselect={(ids) => {
                    // Use the same query except only for selected items.
                    const queryForSpecificItems: ISuperdeskQuery = {
                        ...query,
                        page: 1,
                        max_results: 200,
                        filter: {
                            $and: [
                                query.filter,
                                {'_id': {$in: ids.toJS()}},
                            ],
                        },
                    };

                    return httpRequestJsonLocal<IRestApiResponse<Pick<IArticle, '_id' | 'state' | '_current_version'>>>(
                        {
                            method: 'GET',
                            path: '/search',
                            urlParams: {
                                aggregations: 0,
                                es_highlight: 1,
                                projections: JSON.stringify(['_id', 'state', '_current_version']),
                                ...toElasticQuery(queryForSpecificItems),
                            },
                        },
                    ).then((res) => {
                        var stillMatchQuery = Set(res._items.map((item) => generateTrackByIdentifier(item)));

                        return ids.filter((id) => stillMatchQuery.has(id) !== true).toSet();
                    });
                }}
            >
                {(multiSelectOptions) => {
                    const getMultiSelectToolbar = (articles: Array<IArticle>) => {
                        const getSelectedItems = () => articles;
                        const unselectAll = () => multiSelectOptions.unselectAll();

                        const multiActions = getMultiActions(
                            getSelectedItems,
                            unselectAll,
                        );

                        const actions: Array<IArticleActionBulkExtended> = getBulkActions(
                            articles,
                            multiActions,
                            getSelectedItems,
                            unselectAll,
                            () => {
                                ng.get('$rootScope').$apply();
                            },
                        );

                        return (
                            // Mounted inside a subnav like every other sliding toolbar, so it
                            // overlays that bar and takes its box rather than imitating one.
                            <SubNav boxed={true} color="default" className="my-0">
                                <div className="sliding-toolbar">
                                    <Button
                                        text={gettext('Cancel')}
                                        onClick={() => {
                                            multiSelectOptions.unselectAll();
                                        }}
                                    />
                                    <h4 className="sliding-toolbar__info-text">
                                        {gettextPlural(
                                            articles.length,
                                            '1 item selected',
                                            '{{number}} items selected',
                                            {number: articles.length},
                                        )}
                                    </h4>
                                    <div className="sliding-toolbar__right">
                                        <MultiActionBarReact
                                            articles={multiSelectOptions.selected.toArray()}
                                            getCoreActions={() => actions}
                                            hideMultiActionBar={() => multiSelectOptions.unselectAll()}
                                        />
                                    </div>
                                </div>
                            </SubNav>
                        );
                    };

                    const header = (itemsCount: number): JSX.Element => {
                        return (
                            <div data-test-id="articles-list--toolbar">
                                <SubNav boxed={true} color="default" className="my-0">
                                    <div className="d-flex items-center me-2">
                                        <h3
                                            className="subnav__page-title sd-flex-no-grow pe-1"
                                            data-test-id="articles-list--heading"
                                        >
                                            {this.props.heading}
                                        </h3>
                                        <Badge type="default">{itemsCount}</Badge>
                                    </div>

                                    <SearchBar
                                        allowCollapsed={false}
                                        extendOnOpen={false}
                                        onSearch={(fullTextSearch) => {
                                            this.setState({fullTextSearch});
                                        }}
                                        initialValue={this.state.fullTextSearch}
                                    />
                                    {
                                        extraButtons == null ? null : (
                                            <ButtonGroup padded={true} align="end">
                                                {
                                                    extraButtons.map(({label, onClick, testId}) => (
                                                        <Button
                                                            key={label}
                                                            text={label}
                                                            type="primary"
                                                            onClick={onClick}
                                                            data-test-id={testId}
                                                        />
                                                    ))
                                                }
                                            </ButtonGroup>
                                        )
                                    }
                                </SubNav>

                                {(() => {
                                    const articles = multiSelectOptions.selected.toArray();

                                    if (articles.length > 0) {
                                        return getMultiSelectToolbar(articles);
                                    } else {
                                        return sortFilterToolbar;
                                    }
                                })()}
                            </div>
                        );
                    };

                    return (
                        <ArticlesListByQuery
                            query={query}
                            onItemClick={this.props.onItemClick}
                            onItemDoubleClick={this.props.onItemDoubleClick}
                            header={header}
                            padding={`${3 / 4 * padding}px ${padding}px`}
                            getMultiSelect={(items) => ({
                                kind: 'new',
                                options: multiSelectOptions,
                                items,
                                MultiSelectComponent: MultiSelect,
                            })}
                        />
                    );
                }}
            </MultiSelectHoc>
        );
    }
}
