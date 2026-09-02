import * as React from 'react';
import {gettext} from 'core/utils';
import {Button, Spacer, Tag, Text} from 'superdesk-ui-framework/react';
import {IActiveFilters} from '../controllers/types';
import {getTagsConfig, getTagsWithValues} from './utils';

interface IProps {
    activeFilters?: IActiveFilters;
    removeFilter: (id: string | null, fieldId?: string) => void;
}

export class ActiveFilterTags extends React.PureComponent<IProps> {
    render() {
        const {activeFilters} = this.props;

        const filteredActiveTags = getTagsWithValues(activeFilters);
        const hasValues = Object.keys(filteredActiveTags).length != 0;

        if (!hasValues) {
            return null;
        }

        const filterIds = Object.keys(filteredActiveTags);
        const filtersConfig = getTagsConfig(filterIds);

        return (
            <div
                data-test-id="active-filter-tags"
                className="active-filter-bar"
            >
                <div className="d-flex flex-row flex-grow items-center gap-1 overflow-y-auto">
                    <span className="text-sm text-subdued font-medium">{gettext('Filters')}:</span>
                    <div className="d-flex flex-row items-center gap-0-5">
                        {Object.entries(filteredActiveTags)
                            .map(([fieldId, values], i) => {
                                const isLastInGroup = i === Object.keys(filteredActiveTags).length - 1;

                                return (
                                    <div className="d-flex flex-row items-center gap-0-5" key={fieldId}>
                                        <div className="d-flex flex-row items-center gap-1">
                                            {values.map((tagId, index) => {
                                                const isLastTagInGroup = index === values.length - 1;
                                                const filterConfig = filtersConfig[fieldId];
                                                const tagLabel = filterConfig.label.toLowerCase();
                                                const optionLabel = filterConfig.options
                                                    .find((x) => x.id === tagId).label;

                                                return (
                                                    <div className="d-flex flex-row items-center gap-1" key={tagId}>
                                                        <Tag
                                                            text={`${tagLabel}: ${optionLabel}`}
                                                            onClick={() => {
                                                                this.props.removeFilter(tagId, fieldId);
                                                            }}
                                                            shape="round"
                                                        />
                                                        {!isLastTagInGroup && (
                                                            <Text
                                                                style="italic"
                                                                align="center"
                                                                size="x-small"
                                                                color="light"
                                                                noMargin
                                                            >
                                                                {
                                                                    filterConfig.operator === 'OR'
                                                                        ? gettext('OR')
                                                                        : gettext('AND')
                                                                }
                                                            </Text>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                        {!isLastInGroup && (
                                            <Text
                                                style="italic"
                                                align="center"
                                                size="x-small"
                                                color="light" 
                                                noMargin
                                            >
                                                {gettext('AND')}
                                            </Text>
                                        )}
                                    </div>
                                );
                            })}
                    </div>
                </div>
                <Button
                    onClick={() => {
                        this.props.removeFilter(null);
                    }}
                    text={gettext('Clear filters')}
                    size="small"
                    style="hollow"
                    data-test-id="remove-all-filters"
                />
            </div>
        );
    }
}
