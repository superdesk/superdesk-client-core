import React from 'react';
import {FormLayout} from 'superdesk-ui-framework/react';
import {IVocabulary} from 'superdesk-api';
import {getField} from 'apps/fields';
import {CommonFieldConfiguration} from 'apps/authoring-react/fields/common-field-configuration';

export class CustomFieldConfigs extends React.PureComponent<{vocabulary: IVocabulary, onChange(config): void}> {
    render() {
        const field = getField(this.props.vocabulary.custom_field_type);

        if (field == null || field.configComponent == null) {
            return null;
        } else {
            const ConfigComponent = field.configComponent;

            // A field's own config lays out its own rows, so it isn't wrapped in a row here.
            // Most render nothing, and an empty row would still take up space.
            return (
                <FormLayout>
                    <CommonFieldConfiguration
                        config={this.props.vocabulary.custom_field_config ?? null}
                        onChange={this.props.onChange}
                    />

                    <ConfigComponent
                        config={this.props.vocabulary.custom_field_config ?? null}
                        onChange={this.props.onChange}
                    />
                </FormLayout>
            );
        }
    }
}
