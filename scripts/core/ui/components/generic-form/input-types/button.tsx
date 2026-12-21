import React from 'react';
import {Button} from 'superdesk-ui-framework/react';
import {IInputType} from '../interfaces/input-types';

/** `component_parameters` of a `GenericFormFieldType.button` field. */
export interface IButtonFieldParameters {
    text: string;

    /** Called with the form values on every render. Enabled when left out. */
    isEnabled?: (formValues: {readonly [key: string]: any}) => boolean;
}

export class ButtonInput extends React.PureComponent<IInputType<number | undefined>> {
    constructor(props: IInputType<number | undefined>) {
        super(props);

        this.handleClick = this.handleClick.bind(this);
    }

    handleClick() {
        this.props.onChange((this.props.value ?? 0) + 1);
    }

    render() {
        if (this.props.previewOutput) {
            return null;
        }

        const {text, isEnabled} = this.props.formField.component_parameters as IButtonFieldParameters;

        return (
            <div>
                <Button
                    text={text}
                    type="default"
                    onClick={this.handleClick}
                    disabled={this.props.disabled || isEnabled?.(this.props.formValues) === false}
                    data-test-id={`gform-button--${this.props.formField.field}`}
                />
            </div>
        );
    }
}
