import * as React from 'react';
import {CheckGroup, Checkbox, FormGroupItem, FormGroupV2} from 'superdesk-ui-framework/react';
import {ICommonFieldConfig} from 'superdesk-api';
import {gettext} from 'core/utils';

interface IProps<T> {
    config?: T;
    onChange(config: T): void;
}

/**
 * One row of a `FormLayout`.
 */
export class CommonFieldConfiguration<T extends ICommonFieldConfig> extends React.PureComponent<IProps<T>> {
    render() {
        const config: T = this.props.config ?? {} as T;

        return (
            <FormGroupV2>
                <FormGroupItem>
                    <CheckGroup>
                        <Checkbox
                            label={{text: gettext('Required')}}
                            checked={config.required ?? false}
                            onChange={(val) => {
                                this.props.onChange({...config, required: val});
                            }}
                        />
                        <Checkbox
                            label={{text: gettext('Read-only')}}
                            checked={config?.readOnly ?? false}
                            onChange={(val) => {
                                this.props.onChange({...config, readOnly: val});
                            }}
                        />
                    </CheckGroup>
                </FormGroupItem>
            </FormGroupV2>
        );
    }
}
