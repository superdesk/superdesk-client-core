import * as React from 'react';
import {IConfigComponentProps, IDropdownConfigVocabulary} from 'superdesk-api';
import {gettext} from 'core/utils';
import {SelectFilterable} from 'core/ui/components/select-filterable';
import {sdApi} from 'api';
import {FormGroupItem, FormGroupV2, FormLabel} from 'superdesk-ui-framework/react';

type IDropdownConfig = IDropdownConfigVocabulary;

/**
 * One row of the dropdown config's `FormLayout`.
 */
export class ConfigFromVocabulary extends React.PureComponent<IConfigComponentProps<IDropdownConfig>> {
    constructor(props) {
        super(props);

        this.state = {
            previewValue: null,
        };
    }

    render() {
        const config: IDropdownConfig = this.props.config ?? {
            source: 'vocabulary',
            vocabularyId: null,
            multiple: false,
        };

        return (
            <FormGroupV2>
                <FormGroupItem composite>
                    <FormLabel text={gettext('Select a vocabulary')} />

                    <SelectFilterable
                        items={
                            sdApi.vocabularies.getAll().toArray()
                                .filter(
                                    (vocabulary) => !sdApi.vocabularies.isCustomFieldVocabulary(vocabulary),
                                )
                        }
                        value={sdApi.vocabularies.getAll().get(this.props.config.vocabularyId)}
                        onChange={(vocabulary) => {
                            this.props.onChange({
                                ...config,
                                vocabularyId: vocabulary._id,
                            });
                        }}
                        getLabel={(item) => item.display_name}
                    />
                </FormGroupItem>
            </FormGroupV2>
        );
    }
}
