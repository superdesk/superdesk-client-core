import React from 'react';
import {SimpleListItem} from 'superdesk-ui-framework/react';

interface IProps {
    label: string;
    value: string | number | JSX.Element;
}

/**
 * A row of the metadata widget's `SimpleList`, which draws the dotted line between rows.
 */
export class MetadataItem extends React.Component<IProps> {
    render(): React.ReactNode {
        const {label, value} = this.props;

        return (
            <SimpleListItem
                justify="space-between"
                data-test-id="metadata-item"
                data-test-value={label}
            >
                <span className="simple-list__item-label">{label}</span>
                <span className="simple-list__item-data">{value}</span>
            </SimpleListItem>
        );
    }
}
