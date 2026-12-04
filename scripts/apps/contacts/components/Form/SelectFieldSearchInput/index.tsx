import React from 'react';
import PropTypes from 'prop-types';
import {DebounceInput} from 'react-debounce-input';
import {InputWrapper} from 'superdesk-ui-framework/react';
import {SelectFieldPopup} from './SelectFieldPopup';
import {isEmpty} from 'lodash';
import {gettext} from 'core/utils';

// The field renders twice on the contacts page — in the filter panel and in the editor — so the
// label/input pairing needs an id that is unique per instance.
let instanceCount = 0;

export class SelectFieldSearchInput extends React.Component<any, any> {
    static propTypes: any;
    static defaultProps: any;

    private htmlId = `select-field-search-${instanceCount++}`;

    constructor(props) {
        super(props);

        this.state = {
            filteredDataList: this.props.dataList,
            searchText: '',
            openFilterList: false,
            search: false,
        };

        this.openPopup = this.openPopup.bind(this);
        this.closePopup = this.closePopup.bind(this);
        this.filterDataList = this.filterDataList.bind(this);
        this.onItemChange = this.onItemChange.bind(this);
    }

    openPopup() {
        this.setState({openFilterList: true});
    }

    closePopup() {
        this.setState({openFilterList: false});
    }

    filterDataList(event) {
        const {dataList, onChange, querySearch, onQuerySearch} = this.props;

        const value = event.target.value;

        const filterTextNoCase = value ? value.toLowerCase() : '';

        if (querySearch) {
            onQuerySearch(filterTextNoCase);
            this.setState({
                searchText: value,
                openFilterList: !isEmpty(value),
            }, onChange(this.props.field, value));
        } else {
            if (!value) {
                this.setState({
                    filteredDataList: dataList,
                    searchText: '',
                    openFilterList: false,
                }, onChange(this.props.field, value));
                return;
            }

            const newDataList = dataList.filter((fieldItem) => (
                fieldItem.toLowerCase().substr(0, value.length) === filterTextNoCase ||
                    fieldItem.toLowerCase().indexOf(filterTextNoCase) >= 0
            ));

            this.setState({
                filteredDataList: newDataList,
                searchText: value,
                openFilterList: true,
            }, onChange(this.props.field, value));
        }
    }

    onItemChange(inputItem) {
        this.props.onChange(this.props.field, inputItem);
        this.setState({
            openFilterList: false,
            searchText: inputItem,
        });
    }

    render() {
        const {value, dataList, label, readOnly, querySearch, initValue} = this.props;
        const listData = querySearch ? dataList : this.state.filteredDataList;
        const inputValue = initValue ? value : this.state.searchText || value || '';

        return (
            <InputWrapper label={label} htmlId={this.htmlId}>
                {!readOnly && (
                    <React.Fragment>
                        <DebounceInput
                            id={this.htmlId}
                            aria-describedby={this.htmlId + 'label'}
                            value={inputValue}
                            className="sd-input__input"
                            minLength={1}
                            debounceTimeout={500}
                            onChange={this.filterDataList}
                            placeholder={gettext('Search')}
                        />

                        {/* Popup finds its anchor by class name within its own parent node, so it
                            has to stay a sibling of the input inside .sd-input__input-container. */}
                        {this.state.openFilterList && (
                            <SelectFieldPopup
                                onClose={this.closePopup}
                                target="sd-input__input"
                                dataList={listData}
                                onChange={this.onItemChange}
                            />
                        )}
                    </React.Fragment>
                )}
            </InputWrapper>
        );
    }
}

SelectFieldSearchInput.propTypes = {
    field: PropTypes.string,
    label: PropTypes.string,
    value: PropTypes.string,
    onChange: PropTypes.func,
    dataList: PropTypes.array,
    readOnly: PropTypes.bool,
    querySearch: PropTypes.bool,
    onQuerySearch: PropTypes.func,
    initValue: PropTypes.bool,
};

SelectFieldSearchInput.defaultProps = {
    querySearch: false,
};
