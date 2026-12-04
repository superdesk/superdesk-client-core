import React from 'react';
import {TextArea} from 'superdesk-ui-framework/react';

interface IProps {
    value?: {};

    /** Read by screen readers only; the items table's column header is the visible label. */
    label: string;
    disabled?: boolean;
    onChange(value: {}): void;
}

interface IState {
    value: string;
}

/**
 * Edits an object as JSON. The value is passed on only while the text parses.
 */
export default class ObjectEditor extends React.Component<IProps, IState> {
    constructor(props: IProps) {
        super(props);

        this.state = {value: angular.toJson(props.value || {}, 2)};
        this.onChange = this.onChange.bind(this);
    }

    onChange(value: string) {
        this.setState({value});

        try {
            this.props.onChange(angular.fromJson(value));
        } catch (err) {
            // pass
        }
    }

    render() {
        return (
            <TextArea
                label={this.props.label}
                labelHidden
                autoHeight
                value={this.state.value}
                disabled={this.props.disabled}
                onChange={this.onChange}
            />
        );
    }
}
