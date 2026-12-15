import React from 'react';
import classNames from 'classnames';
import {IInputType} from '../interfaces/input-types';
import {Checkbox} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';

export class CheckboxInput extends React.Component<IInputType<boolean>> {
    render() {
        if (this.props.previewOutput) {
            return <div>{this.props.value ? gettext('Yes') : gettext('No')}</div>;
        }

        return (
            <div
                style={{
                    padding: 0,
                }}
                className={
                    classNames(
                        'form__row',
                        {
                            'form__row--invalid': this.props.issues.length > 0,
                            'form__row--required': this.props.formField.required === true,
                        },
                    )
                }
            >
                <Checkbox
                    checked={this.props.value === true}
                    label={{text: this.props.formField.label}}
                    onChange={(value) => {
                        this.props.onChange(value);
                    }}
                    readOnly={this.props.disabled}
                />
                {
                    this.props.issues.map((str, i) => (
                        <div key={i} className="sd-line-input__message">{str}</div>
                    ))
                }
            </div>
        );
    }
}
