/* eslint-disable react/no-multi-comp */
/* eslint-disable brace-style */

import React from 'react';
import {get, noop, set} from 'lodash';
import ReactPaginate from 'react-paginate';
import {ListItem, ListItemColumn} from 'core/components/ListItem';
import {PageContainer, PageContainerItem} from 'core/components/PageLayout';
import {GenericListPageItemViewEdit} from './generic-list-page-item-view-edit';
import {
    SidePanelHeader,
    SidePanel,
    SidePanelHeading,
    SidePanelTools,
    SidePanelContent,
    SidePanelContentBlock,
    SidePanelFooter,
} from 'core/components/SidePanel';
import {SearchBar} from 'core/ui/components';
import {Button} from 'core/ui/components/Nav';
import {SortBar, ISortFields} from 'core/ui/components/SortBar';
import {TagLabel} from 'core/ui/components/TagLabel';
import {getFormGroupForFiltering} from 'core/ui/components/generic-form/get-form-group-for-filtering';
import {getFormFieldsRecursive, getFormFieldPreviewComponent} from 'core/ui/components/generic-form/form-field';
import {FormViewEdit} from 'core/ui/components/generic-form/from-group';
import {getInitialValues} from '../generic-form/get-initial-values';
import {generateFilterForServer} from '../generic-form/generate-filter-for-server';
import {getFormFieldsFlat} from '../generic-form/get-form-fields-flat';
import {
    IPropsGenericForm,
    IGenericListPageComponent,
    ICrudManager,
    IFormGroup,
    IBaseRestApiResponse,
    ISortOption,
    IGenericListPageHost,
} from 'superdesk-api';
import {gettext} from 'core/utils';
import ng from 'core/services/ng';
import {OnlyWithChildren} from '../only-with-children';
import {connectCrudManagerHttp} from 'core/helpers/crud-manager-http';
import {Button as UiFrameworkButton, ButtonGroup, Modal} from 'superdesk-ui-framework/react';
import {Header} from 'core/ui/components/List/Header';
import {showModal} from '@sourcefabric/common';
import {showConfirmationPrompt} from 'core/ui/show-confirmation-prompt';
import {showUnsavedChangesModal} from './show-unsaved-changes-modal';

interface IState<T extends object> {
    previewItem: T | null;
    editItem: T | null;
    originalEditItem: T | null;
    newItem: Partial<T> | null;
    filtersOpen: boolean;
    filterValues: Partial<T>;
    loading: boolean;
    refetchDataScheduled: boolean;
}

export interface IPropsConnected<T> {
    crudManager?: ICrudManager<T>;
}

class DefaultItemsContainerComponent extends React.PureComponent {
    render() {
        return (
            <div
                data-test-id="list-page--items"
                className="sd-list-item-group sd-list-item-group--space-between-items"
            >
                {this.props.children}
            </div>
        );
    }
}

const subNavWrapper: React.ComponentType = (props) => (
    <div style={{display: 'flex', flexDirection: 'column', width: '100%'}}>
        <div className="subnav">
            <div
                style={{
                    display: 'flex',
                    width: '100%',
                    height: '100%',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                }}
            >
                {props.children}
            </div>
        </div>
    </div>
);

export class GenericListPageComponent<T extends object, P>
    extends React.Component<IPropsGenericForm<T, P> & IPropsConnected<T>, IState<T>>
    implements IGenericListPageComponent<T>
{
    searchBarRef: SearchBar | null;
    editFormRef: GenericListPageItemViewEdit<T> | null;
    newItemFormRef: GenericListPageItemViewEdit<T> | null;
    $rootScope: any;
    _mounted: boolean;

    constructor(props: IPropsGenericForm<T, P> & IPropsConnected<T>) {
        super(props);

        // preview and edit mode can enabled at the same time, but only one pane will be displayed at once
        // if you start editing from preview mode, you shall return to preview after saving/cancelling the edit
        // if you start editing when preview mode for that item is closed, you shall not see preview after
        // saving/cancelling the edit either.

        this.state = {
            previewItem: null,
            editItem: null,
            originalEditItem: null,
            newItem: null,
            filtersOpen: false,
            filterValues: props.defaultFilters ? props.defaultFilters : {},
            loading: true,
            refetchDataScheduled: false,
        };

        this.openPreview = this.openPreview.bind(this);
        this.startEditing = this.startEditing.bind(this);
        this.closePreview = this.closePreview.bind(this);
        this.setFiltersVisibility = this.setFiltersVisibility.bind(this);
        this.handleFilterFieldChange = this.handleFilterFieldChange.bind(this);
        this.openNewItemForm = this.openNewItemForm.bind(this);
        this.closeNewItemForm = this.closeNewItemForm.bind(this);
        this.deleteItem = this.deleteItem.bind(this);
        this.getActiveFilters = this.getActiveFilters.bind(this);
        this.removeFilter = this.removeFilter.bind(this);
        this.getItemsCount = this.getItemsCount.bind(this);
        this.itemIsBeingCreated = this.itemIsBeingCreated.bind(this);
        this.itemIsBeingEdited = this.itemIsBeingEdited.bind(this);
        this.clearFilters = this.clearFilters.bind(this);

        this.refetchDataUsingCurrentFilters = this.refetchDataUsingCurrentFilters.bind(this);
        this.filter = this.filter.bind(this);

        this.$rootScope = ng.get('$rootScope');
    }

    openPreview(id: string) {
        if (this.state.editItem != null && this.hasUnsavedChanges()) {
            this.handleUnsavedChangesModal(() => {
                const newPreviewItem = this.props.crudManager._items.find(
                    (value) => this.props.getId(value) === id,
                );

                if (newPreviewItem != null) {
                    this.setState({
                        previewItem: newPreviewItem,
                        editItem: null,
                        originalEditItem: null,
                    });
                }
            });
        } else if (this.state.newItem != null) {
            showUnsavedChangesModal({
                onDiscard: () => {
                    const newPreviewItem = this.props.crudManager._items.find(
                        (value) => this.props.getId(value) === id,
                    );

                    if (newPreviewItem != null) {
                        this.setState({
                            previewItem: newPreviewItem,
                            newItem: null,
                        });
                    }
                },
                onSave: () => {
                    if (this.newItemFormRef != null && typeof this.newItemFormRef.handleSave === 'function') {
                        return this.newItemFormRef.handleSave().then(() => {
                            const newPreviewItem = this.props.crudManager._items.find(
                                (value) => this.props.getId(value) === id,
                            );

                            if (newPreviewItem != null) {
                                this.setState({
                                    previewItem: newPreviewItem,
                                    newItem: null,
                                });
                            }
                        });
                    }
                },
            });
        } else if (this.props.crudManager._items.find((value) => this.props.getId(value) === id) != null) {
            const newPreviewItem = this.props.crudManager._items.find((value) => this.props.getId(value) === id);
            // set previewItem only if item with id is available in the props.items._items

            this.setState({
                previewItem: newPreviewItem,
                editItem: null,
                originalEditItem: null,
            });
        }
    }

    getActiveFilters() {
        return this.state.filterValues;
    }

    removeFilter(fieldName: string) {
        if (this.props.fieldForSearch != null && this.props.fieldForSearch.field === fieldName) {
            this.searchBarRef.resetSearchValue();
        }

        this.setState((prevState) => ({
            ...prevState,
            filterValues: Object.keys(prevState.filterValues).reduce((acc, key) => {
                if (key !== fieldName) {
                    acc[key] = prevState.filterValues[key];
                }

                return acc;
            }, {}),
        }), () => {
            this.props.crudManager.removeFilter(fieldName);
        });
    }

    getItemsCount() {
        return this.props.crudManager?._items?.length ?? 0;
    }

    deleteItem(item: T) {
        const itemId = this.props.getId(item);
        const isPreviewedItem = this.state.previewItem != null
            && this.props.getId(this.state.previewItem) === itemId;
        const isEditedItem = this.state.editItem != null
            && this.props.getId(this.state.editItem) === itemId;

        const doDelete = () => {
            if (isPreviewedItem || isEditedItem) {
                this.setState({
                    previewItem: null,
                    editItem: null,
                    originalEditItem: null,
                }, () => this.props.crudManager.delete(item));
            } else {
                this.props.crudManager.delete(item);
            }
        };

        showConfirmationPrompt({
            title: gettext('Delete item?'),
            message: gettext('This item will be permanently deleted.'),
            primaryActionText: gettext('Delete'),
        }).then((confirmed) => {
            if (confirmed) {
                doDelete();
            }
        });
    }

    handleUnsavedChangesModal(onDiscard: () => void, onSave?: () => void) {
        showUnsavedChangesModal({
            onDiscard,
            onSave: onSave ?? (() => {
                return this.editFormRef?.handleSave?.();
            }),
        });
    }

    startEditing(id: string) {
        const isDifferentItem = this.state.editItem != null && this.props.getId(this.state.editItem) !== id;

        if (isDifferentItem && this.hasUnsavedChanges()) {
            this.handleUnsavedChangesModal(() => {
                const editItem = this.props.crudManager._items.find((item) => this.props.getId(item) === id);

                this.setState({
                    previewItem: null,
                    editItem: editItem,
                    originalEditItem: editItem,
                });
            });
        } else if (this.state.newItem != null) {
            showUnsavedChangesModal({
                onDiscard: () => {
                    const editItem = this.props.crudManager._items.find((item) => this.props.getId(item) === id);

                    this.setState({
                        newItem: null,
                        previewItem: null,
                        editItem: editItem,
                        originalEditItem: editItem,
                    });
                },
                onSave: () => {
                    return this.newItemFormRef?.handleSave?.().then?.(() => {
                        const editItem = this.props.crudManager._items.find(
                            (item) => this.props.getId(item) === id,
                        );

                        this.setState({
                            newItem: null,
                            previewItem: null,
                            editItem: editItem,
                            originalEditItem: editItem,
                        });
                    });
                },
            });
        } else {
            const previewItem = (() => {
                if (this.state.previewItem != null && this.props.getId(this.state.previewItem) === id) {
                    return this.state.previewItem;
                }

                return null;
            })();

            const editItem = this.props.crudManager._items.find((item) => this.props.getId(item) === id);

            this.setState({
                // reset preview if item in preview mode is different from that editing is being initiated for
                previewItem: previewItem,
                editItem: editItem,
                originalEditItem: editItem,
                newItem: null,
            });
        }
    }

    closePreview() {
        this.setState({
            previewItem: null,
        });
    }

    handleFilterFieldChange(field, nextValue, callback = noop) {
        this.setState((prevState) => {
            if (nextValue == null) {
                return {
                    filterValues: Object.keys(prevState.filterValues)
                        .filter((k) => k !== field)
                        .reduce((accumulator, nextKey) => {
                            accumulator[nextKey] = prevState.filterValues[nextKey];

                            return accumulator;
                        }, {}),
                };
            } else {
                return {
                    filterValues: {
                        ...prevState.filterValues,
                        [field]: nextValue,
                    },
                };
            }
        }, callback);
    }

    validateFilters(filterValues) {
        return Object.keys(filterValues).reduce((accumulator, key) => {
            const value = filterValues[key];

            if (typeof value === 'string') {
                let trimmedValue = value.trim();

                if (trimmedValue.length > 0) {
                    accumulator[key] = trimmedValue;
                }

                return accumulator;
            } else {
                if (value !== undefined) {
                    accumulator[key] = value;
                }

                return accumulator;
            }
        }, {});
    }

    filter() {
        if (this.state.editItem != null && this.hasUnsavedChanges()) {
            showModal(({closeModal}) => (
                <Modal
                    visible
                    size="small"
                    position="top"
                    onHide={closeModal}
                    headerTemplate={gettext('Warning')}
                    footerTemplate={(
                        <UiFrameworkButton
                            type="primary"
                            text={gettext('OK')}
                            onClick={closeModal}
                        />
                    )}
                >
                    {gettext('The item with unsaved changes must be closed before you can filter.')}
                </Modal>
            ));
        } else {
            this.refetchDataUsingCurrentFilters();
        }
    }

    refetchDataUsingCurrentFilters() {
        const {filterValues} = this.state;
        const filtersValidated = this.validateFilters(filterValues);

        this.props.crudManager.read(
            1,
            this.props.crudManager.activeSortOption,
            filtersValidated,
        );
    }

    clearFilters() {
        this.setState({
            filterValues: {},
        }, () => {
            this.refetchDataUsingCurrentFilters();
        });
    }

    closeNewItemForm() {
        this.setState({newItem: null});
    }

    setFiltersVisibility(nextValue: boolean) {
        this.setState({filtersOpen: nextValue});
    }

    openNewItemForm(initialValues?: {[key: string]: any}) {
        if (this.state.editItem != null && this.hasUnsavedChanges()) {
            this.handleUnsavedChangesModal(() => {
                this.setState({
                    newItem: {
                        ...getInitialValues(this.props.getFormConfig()),
                        ...this.props.getNewItemTemplate == null ? {} : this.props.getNewItemTemplate(this),
                        ...(initialValues ?? {}),
                    },
                    editItem: null,
                    originalEditItem: null,
                    previewItem: null,
                });
            });
        } else if (this.state.newItem != null) {
            showUnsavedChangesModal({
                onDiscard: () => {
                    this.setState({
                        newItem: {
                            ...getInitialValues(this.props.getFormConfig()),
                            ...this.props.getNewItemTemplate == null ? {} : this.props.getNewItemTemplate(this),
                            ...(initialValues ?? {}),
                        },
                        editItem: null,
                        originalEditItem: null,
                        previewItem: null,
                    });
                },
                onSave: () => {
                    return this.newItemFormRef?.handleSave?.().then?.(() => {
                        this.setState((_, props) => ({
                            newItem: {
                                ...getInitialValues(props.getFormConfig()),
                                ...props.getNewItemTemplate == null
                                    ? {} : props.getNewItemTemplate(this),
                                ...(initialValues ?? {}),
                            },
                            editItem: null,
                            originalEditItem: null,
                            previewItem: null,
                        }));
                    });
                },
            });
        } else {
            this.setState((_, props) => ({
                newItem: {
                    ...getInitialValues(props.getFormConfig()),
                    ...props.getNewItemTemplate == null ? {} : this.props.getNewItemTemplate(this),
                    ...(initialValues ?? {}),
                },
                editItem: null,
                originalEditItem: null,
                previewItem: null,
            }));
        }
    }

    componentDidMount() {
        if (this.props.hostRef != null) {
            this.props.hostRef.current = this.host;
        }

        const filters = this.props.defaultFilters ? this.validateFilters(this.props.defaultFilters) : {};

        this.props.crudManager.read(1, this.props.defaultSortOption, filters);

        if (this.props.refreshOnEvents != null) {
            this.props.refreshOnEvents.forEach((eventName) => {
                this.$rootScope.$on(eventName, () => {
                    // will update the list using selected filtering / sort options
                    this.refetchDataUsingCurrentFilters();
                });
            });
        }
    }

    itemIsBeingEdited() {
        return this.state.editItem != null;
    }

    itemIsBeingCreated() {
        return this.state.newItem != null;
    }

    hasUnsavedChanges() {
        if (this.state.editItem == null) {
            return false;
        }

        if (this.editFormRef != null && this.editFormRef.isFormDirty != null) {
            return this.editFormRef.isFormDirty();
        }

        return false;
    }

    hasUnsavedChangesInNewItem() {
        if (this.state.newItem == null) {
            return false;
        }

        return this.newItemFormRef?.isFormDirty?.() || false;
    }

    host: IGenericListPageHost = {
        hasUnsavedChanges: () => this.hasUnsavedChanges() || this.hasUnsavedChangesInNewItem(),
        openNewItemForm: () => this.openNewItemForm(),
    };

    componentWillUnmount() {
        if (this.props.hostRef?.current === this.host) {
            this.props.hostRef.current = null;
        }
    }

    componentDidUpdate() {
        if (this.state.refetchDataScheduled) {
            this.refetchDataUsingCurrentFilters();
        }
    }

    render() {
        const {additionalProps} = this.props;

        if (this.props.crudManager._items == null) {
            // loading
            return null;
        }

        const {activeFilters} = this.props.crudManager;
        const totalResults = this.props.crudManager._meta.total;
        const pageSize = this.props.crudManager._meta.max_results;
        const pageCount = Math.ceil(totalResults / pageSize);

        const {getFormConfig, ItemComponent} = this.props;
        const ItemsContainerComponent = this.props.ItemsContainerComponent ?? DefaultItemsContainerComponent;

        const formConfigForFilters = getFormGroupForFiltering(this.props.getFormConfig());
        const fieldsList = getFormFieldsRecursive(getFormConfig().form);

        const sortOptions: Array<ISortFields> = [
            ...fieldsList.map(({label, field}) => ({label, field})),
            ...(this.props.additionalSortOptions ?? []),
        ];

        const page: IGenericListPageComponent<T> = {
            openPreview: this.openPreview,
            startEditing: this.startEditing,
            closePreview: this.closePreview,
            setFiltersVisibility: this.setFiltersVisibility,
            handleFilterFieldChange: this.handleFilterFieldChange,
            openNewItemForm: this.openNewItemForm,
            closeNewItemForm: this.closeNewItemForm,
            deleteItem: this.deleteItem,
            getActiveFilters: this.getActiveFilters,
            removeFilter: this.removeFilter,
            getItemsCount: this.getItemsCount,
            itemIsBeingEdited: this.itemIsBeingEdited,
            itemIsBeingCreated: this.itemIsBeingCreated,
        };

        const labelForSaveButton = this.props.labelForItemSaveButton ?? gettext('Save');

        const getContents = () => {
            if (this.props.crudManager._items.length === 0) {
                if (Object.keys(activeFilters).length > 0) {
                    return (
                        <ListItem noHover>
                            <ListItemColumn>
                                {gettext('There are no items matching the search.')}
                            </ListItemColumn>
                        </ListItem>
                    );
                } else {
                    return (
                        <ListItem noHover>
                            <ListItemColumn>
                                {this.props.getNoItemsPlaceholder?.(page) ?? gettext('There are no items yet.')}
                            </ListItemColumn>
                        </ListItem>
                    );
                }
            } else {
                const groupBy = this.props.groupBy;

                if ((groupBy ?? []).length > 0) {
                    return (
                        <div>
                            {groupBy.map((group, groupIndex) => {
                                const groupItems = this.props.crudManager._items.filter(group.condition);
                                const hasItems = groupItems.length > 0;

                                return (
                                    <React.Fragment key={groupIndex}>
                                        <Header title={group.label} />
                                        {hasItems ? (
                                            <ItemsContainerComponent page={page} additionalProps={additionalProps}>
                                                {groupItems.map((item, i) => {
                                                    const itemId = this.props.getId(item);
                                                    const isInEditMode = this.state.editItem != null
                                                        && this.props.getId(this.state.editItem) === itemId;
                                                    const isInPreviewMode = this.state.previewItem != null
                                                        && this.props.getId(this.state.previewItem) === itemId;

                                                    return (
                                                        <ItemComponent
                                                            key={itemId}
                                                            item={item}
                                                            page={page}
                                                            inEditMode={isInEditMode}
                                                            inPreviewMode={isInPreviewMode}
                                                            index={i}
                                                            getId={this.props.getId}
                                                            additionalProps={additionalProps}
                                                        />
                                                    );
                                                })}
                                            </ItemsContainerComponent>
                                        ) : group.emptyState != null ? (
                                            <ListItem noHover>
                                                <ListItemColumn>
                                                    {group.emptyState}
                                                </ListItemColumn>
                                            </ListItem>
                                        ) : null}
                                    </React.Fragment>
                                );
                            })}
                        </div>
                    );
                }

                return (
                    <ItemsContainerComponent page={page} additionalProps={additionalProps}>
                        {this.props.crudManager._items.map((item, i) => {
                            const itemId = this.props.getId(item);
                            const isInEditMode = this.state.editItem != null
                                && this.props.getId(this.state.editItem) === itemId;
                            const isInPreviewMode = this.state.previewItem != null
                                && this.props.getId(this.state.previewItem) === itemId;

                            return (
                                <ItemComponent
                                    index={i}
                                    key={itemId}
                                    item={item}
                                    page={page}
                                    inEditMode={isInEditMode}
                                    inPreviewMode={isInPreviewMode}
                                    getId={this.props.getId}
                                    additionalProps={additionalProps}
                                />
                            );
                        })}
                    </ItemsContainerComponent>
                );
            }
        };

        const showPagination = this.props.crudManager._meta.total > this.props.crudManager._items.length;

        return (
            <div
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    width: '100%',
                    height: '100%',
                }}
                data-test-id="generic-list-page"
            >
                <OnlyWithChildren wrapper={subNavWrapper}>
                    {this.props.disallowFiltering ? null : (
                        <div>
                            <Button
                                icon="icon-filter-large"
                                onClick={() => this.setFiltersVisibility(!this.state.filtersOpen)}
                                active={this.state.filtersOpen}
                                darker={true}
                                data-test-id="toggle-filters"
                            />
                        </div>
                    )}

                    {
                        this.props.fieldForSearch == null ? null : (
                            <div style={{flexGrow: 1}}>
                                <SearchBar
                                    ref={(instance) => {
                                        this.searchBarRef = instance;
                                    }}
                                    value=""
                                    allowCollapsed={false}
                                    onSearch={(value) => {
                                        this.handleFilterFieldChange(
                                            this.props.fieldForSearch.field,
                                            value,
                                            this.filter,
                                        );
                                    }}
                                />
                            </div>
                        )
                    }

                    <OnlyWithChildren
                        style={{
                            display: 'flex',
                            marginInlineStart: 'auto',
                            gap: '10px',
                            paddingInline: 20,
                        }}
                    >
                        {(this.props.hideItemsCount !== true && this.props.crudManager._meta.total != null) && (
                            <span style={{display: 'flex', alignItems: 'center'}}>
                                <span>{gettext('Total:')}</span>
                                &nbsp;
                                <span><span className="badge">{this.props.crudManager._meta.total}</span></span>
                            </span>
                        )}

                        {this.props.disallowSorting !== true && (
                            <SortBar
                                sortOptions={sortOptions}
                                selected={this.props.crudManager.activeSortOption}
                                itemsCount={this.props.crudManager._meta.total}
                                onSortOptionChange={this.props.crudManager.sort}
                            />
                        )}
                    </OnlyWithChildren>

                    {this.props.disallowCreatingNewItem === true ? null : (
                        <div>
                            <Button
                                onClick={() => {
                                    this.openNewItemForm();
                                }}
                                className="sd-create-btn dropdown-toggle"
                                icon="icon-plus-large"
                                data-test-id="list-page--add-item"
                            >
                                <span className="circle" />
                            </Button>
                        </div>
                    )}
                </OnlyWithChildren>

                <PageContainer>
                    {
                        this.state.filtersOpen ? (
                            <PageContainerItem data-test-id="list-page--filters-form">
                                <SidePanel side="left" width={320}>
                                    <SidePanelHeader>
                                        <SidePanelHeading>{gettext('Refine search')}</SidePanelHeading>
                                        <SidePanelTools>
                                            <button
                                                className="icn-btn"
                                                onClick={() => this.setFiltersVisibility(false)}
                                            >
                                                <i className="icon-close-small" />
                                            </button>
                                        </SidePanelTools>
                                    </SidePanelHeader>
                                    <SidePanelContent>
                                        <SidePanelContentBlock>
                                            <form
                                                onSubmit={(event) => {
                                                    event.preventDefault();
                                                    this.filter();
                                                }}
                                            >
                                                <FormViewEdit
                                                    item={this.state.filterValues}
                                                    formConfig={getFormGroupForFiltering(
                                                        this.props.getFormConfig(this.state.filterValues),
                                                    )}
                                                    editMode={true}
                                                    issues={{}}
                                                    handleFieldChange={this.handleFilterFieldChange}
                                                />
                                            </form>
                                        </SidePanelContentBlock>
                                    </SidePanelContent>
                                    <SidePanelFooter>
                                        <ButtonGroup align="end">
                                            <UiFrameworkButton
                                                onClick={() => {
                                                    this.clearFilters();
                                                }}
                                                disabled={Object.keys(this.state.filterValues ?? {}).length === 0}
                                                text={gettext('Clear Filters')}
                                                data-test-id="filters-clear"
                                            />
                                            <UiFrameworkButton
                                                onClick={() => {
                                                    this.filter();
                                                }}
                                                disabled={Object.keys(this.state.filterValues ?? {}).length === 0}
                                                text={gettext('Filter')}
                                                type="primary"
                                                data-test-id="filters-submit"
                                            />
                                        </ButtonGroup>
                                    </SidePanelFooter>
                                </SidePanel>
                            </PageContainerItem>
                        ) : null
                    }
                    <PageContainerItem shrink>
                        <div style={{margin: this.props.contentMargin ?? 20}}>
                            {
                                showPagination && (
                                    <div style={{textAlign: 'center', marginBlockStart: -20}}>
                                        <ReactPaginate
                                            previousLabel={gettext('prev')}
                                            nextLabel={gettext('next')}
                                            pageCount={pageCount}
                                            marginPagesDisplayed={2}
                                            pageRangeDisplayed={5}
                                            onPageChange={({selected}) => {
                                                if (this.props.crudManager._meta.page !== (selected + 1)) {
                                                    this.props.crudManager.goToPage(selected + 1);
                                                }
                                            }}
                                            initialPage={this.props.crudManager._meta.page - 1}
                                            containerClassName={'bs-pagination'}
                                            activeClassName="active"
                                        />
                                    </div>
                                )
                            }
                            {
                                Object.keys(activeFilters).length < 1 ? null : (
                                    <div
                                        className="subnav"
                                        style={{
                                            background: 'transparent',
                                            boxShadow: 'none',
                                            marginBlockStart: -20,
                                            display: 'flex',
                                            flexDirection: 'row',
                                            gap: 'var(--space--0-5)',
                                        }}
                                        data-test-id="list-page--filters-active"
                                    >
                                        {
                                            Object.keys(activeFilters).map((field_id, i) => {
                                                const currentField = getFormFieldsFlat(formConfigForFilters).find(
                                                    ({field}) => field === field_id,
                                                );

                                                const filterValuePreview = getFormFieldPreviewComponent(
                                                    this.props.crudManager.activeFilters,
                                                    currentField,
                                                );

                                                return (
                                                    <TagLabel
                                                        key={i}
                                                        onRemove={() => {
                                                            this.removeFilter(field_id);
                                                        }}
                                                    >
                                                        {currentField.label}:&nbsp;
                                                        <strong>{filterValuePreview}</strong>
                                                    </TagLabel>
                                                );
                                            })
                                        }
                                    </div>
                                )
                            }
                            {getContents()}
                        </div>
                    </PageContainerItem>

                    {this.state.newItem != null ? (
                        <PageContainerItem data-test-id="list-page--new-item">
                            <GenericListPageItemViewEdit
                                ref={(ref) => {
                                    this.newItemFormRef = ref;
                                }}
                                key="new-item"
                                operation="creation"
                                item={this.state.newItem}
                                getFormConfig={getFormConfig}
                                editMode={true}
                                hiddenFields={this.props.hiddenFields ?? []}
                                onEditModeChange={() => {
                                    this.newItemFormRef = null;
                                    this.setState((prevState) => ({
                                        ...prevState,
                                        newItem: null,
                                    }));
                                }}
                                beforeClose={this.props.beforeClose}
                                onSave={(item: T) => {
                                    return this.props.crudManager.create(item).then((res) => {
                                        // Close new item form and set preview with server response
                                        this.setState({
                                            newItem: null,
                                            previewItem: res,
                                        }, () => {
                                            this.refetchDataUsingCurrentFilters();
                                        });
                                    });
                                }}
                                onClose={this.closeNewItemForm}
                                onCancel={this.closeNewItemForm}
                                labelForSaveButton={labelForSaveButton}
                            />
                        </PageContainerItem>
                    ) : this.state.editItem != null ? (
                        <PageContainerItem data-test-id="list-page--view-edit">
                            <GenericListPageItemViewEdit
                                ref={(ref) => {
                                    this.editFormRef = ref;
                                }}
                                key={'edit' + this.props.getId(this.state.editItem)}
                                operation="editing"
                                editMode={true}
                                hiddenFields={this.props.hiddenFields ?? []}
                                onEditModeChange={(nextValue) => {
                                    if (nextValue === false) {
                                        this.editFormRef = null;
                                        this.setState((prevState) => ({
                                            ...prevState,
                                            editItem: null,
                                            originalEditItem: null,
                                        }));
                                    }
                                }}
                                item={this.state.editItem}
                                getFormConfig={getFormConfig}
                                beforeClose={this.props.beforeClose}
                                onSave={(nextItem) =>
                                    this.props.crudManager.update(this.state.editItem, nextItem)
                                        .then((updatedItem) => {
                                            this.setState((prevState) => ({
                                                ...prevState,
                                                editItem: updatedItem,
                                                originalEditItem: updatedItem,
                                                previewItem: updatedItem,
                                            }));
                                        })
                                }
                                onClose={this.closePreview}
                                labelForSaveButton={labelForSaveButton}
                            />
                        </PageContainerItem>
                    ) : this.state.previewItem != null && (
                        <PageContainerItem data-test-id="list-page--view-edit">
                            <GenericListPageItemViewEdit
                                key={'preview' + this.props.getId(this.state.previewItem)}
                                operation="editing"
                                editMode={false}
                                hiddenFields={this.props.hiddenFields ?? []}
                                onEditModeChange={(nextValue) => {
                                    if (nextValue === true) {
                                        this.setState((prevState) => ({
                                            ...prevState,
                                            previewItem: null,
                                            editItem: prevState.previewItem,
                                            originalEditItem: prevState.previewItem,
                                        }));
                                    } else {
                                        this.setState((prevState) => ({
                                            ...prevState,
                                            editItem: null,
                                            originalEditItem: null,
                                            previewItem: prevState.editItem,
                                        }));
                                    }
                                }}
                                item={this.state.previewItem}
                                getFormConfig={getFormConfig}
                                beforeClose={this.props.beforeClose}
                                onSave={() => {
                                    throw new Error('Can\'t edit in preview mode!');
                                }}
                                onClose={this.closePreview}
                                labelForSaveButton={labelForSaveButton}
                            />
                        </PageContainerItem>
                    )}
                </PageContainer>
            </div>
        );
    }
}

export const getGenericHttpEntityListPageComponent = <T extends IBaseRestApiResponse, P>(
    resource: string,
    formConfig: IFormGroup<T>,

    // If field path for a sorting option is nested,
    // an index in elastic has to be created beforehand for sorting to work
    defaultSortOption?: ISortOption,
    additionalProps?: P,
) => {
    const Component = connectCrudManagerHttp<IPropsGenericForm<T, P>, T>(
        GenericListPageComponent,
        'crudManager',
        resource,
        defaultSortOption,
        (filters: IFormGroup<T>) => {
            const formConfigForFilters = getFormGroupForFiltering(formConfig);
            const fieldTypesLookup = getFormFieldsFlat(formConfigForFilters)
                .reduce((accumulator, item) => ({...accumulator, ...{[item.field]: item.type}}), {});

            let filtersFormatted = {};

            for (let fieldName in filters) {
                set(
                    filtersFormatted,
                    fieldName,
                    generateFilterForServer(
                        get(fieldTypesLookup, fieldName),
                        get(filters, fieldName),
                    ),
                );
            }

            return filtersFormatted;
        },
    );

    return class WithAdditionalSortOptions extends React.PureComponent<IPropsGenericForm<T, P>> {
        render() {
            return (
                <Component
                    {...(additionalProps ?? {})}
                    {...this.props}
                    additionalSortOptions={[
                        ...(this.props.additionalSortOptions ?? []),
                        ...[
                            {
                                label: gettext('Last updated'),
                                field: '_updated',
                            },
                            {
                                label: gettext('First created'),
                                field: '_created',
                            },
                        ],
                    ]}
                />
            );
        }
    };
};
