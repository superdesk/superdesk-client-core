import React from 'react';
import {ISortOption} from 'superdesk-api';
import {DropdownTree} from '../dropdown-tree';
import {gettext} from 'core/utils';
import {IconV2} from 'superdesk-ui-framework/react';

export interface ISortFields {
    label: string;
    field: string;
}

interface IProps {
    sortOptions: Array<ISortFields>;
    selected: ISortOption;

    itemsCount?: number;
    onSortOptionChange(nextSortOption: ISortOption): void;
}

export class SortBar extends React.Component<IProps, any> {
    render() {
        const currentSortOption = this.props.sortOptions.find(
            (option) => option.field === this.props.selected.field,
        );

        return (
            <div style={{display: 'flex', alignItems: 'center'}} data-test-id="sortbar">
                <DropdownTree
                    getToggleElement={(isOpen, onClick) => (
                        <button
                            onClick={onClick}
                            className="dropdown__toggle"
                            data-test-id="sortbar--selected"
                        >
                            {currentSortOption.label}
                            <span className="dropdown__caret" />
                        </button>
                    )}
                    groups={[{render: () => null, items: this.props.sortOptions}]}
                    renderItem={(key, item, closeDropdown) => (
                        <button
                            key={key}
                            className="sd-dropdown-item"
                            onClick={() => {
                                closeDropdown();
                                this.props.onSortOptionChange({
                                    field: item.field,
                                    direction: 'ascending',
                                });
                            }}
                            data-test-id="sortbar--option"
                        >
                            {item.label}
                        </button>
                    )}
                    wrapperStyles={{paddingBlockStart: 10, paddingBlockEnd: 10}}
                />
                {
                    this.props.selected.direction === 'ascending'
                        ? (
                            <button
                                onClick={() => this.props.onSortOptionChange({
                                    ...this.props.selected, direction: 'descending',
                                })}
                                className="icn-btn direction"
                                title={gettext('Ascending')}
                                data-test-id="sortbar--sort-ascending"
                            >
                                <IconV2 name="arrow-down-narrow-wide" />
                            </button>
                        )
                        : (
                            <button
                                onClick={() => this.props.onSortOptionChange({
                                    ...this.props.selected, direction: 'ascending',
                                })}
                                className="icn-btn direction"
                                title={gettext('Descending')}
                                data-test-id="sortbar--sort-descending"
                            >
                                <IconV2 name="arrow-down-wide-narrow" />
                            </button>
                        )
                }
            </div>
        );
    }
}
