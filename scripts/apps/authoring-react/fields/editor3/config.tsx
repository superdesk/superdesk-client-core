import * as React from 'react';
import {
    CheckGroup,
    Checkbox,
    FormGroupItem,
    FormGroupV2,
    FormLayout,
    Input,
    Option,
    Select,
    TreeSelect,
} from 'superdesk-ui-framework/react';
import {IConfigComponentProps, IEditor3Config, RICH_FORMATTING_OPTION} from 'superdesk-api';
import {gettext} from 'core/utils';
import {sdApi} from 'api';
import {getEditor3RichTextFormattingOptions} from 'apps/workspace/content/components/get-content-profiles-form-config';

export class Config extends React.PureComponent<IConfigComponentProps<IEditor3Config>> {
    render() {
        const config = this.props.config ?? {};
        const formattingOptions: Array<{id: RICH_FORMATTING_OPTION; label: string}> =
            Object.entries(getEditor3RichTextFormattingOptions())
                .map(([id, label]) => ({id: id as RICH_FORMATTING_OPTION, label}));

        return (
            <FormLayout>
                <FormGroupV2>
                    <FormGroupItem>
                        <TreeSelect
                            kind="synchronous"
                            allowMultiple
                            fullWidth
                            label={gettext('Formatting options')}
                            getId={(option) => option.id}
                            getLabel={(option) => option.label}
                            getOptions={() => formattingOptions.map((option) => ({value: option}))}
                            value={(config.editorFormat ?? []).map((id) => (
                                // An option that's no longer offered keeps its id as a label, so it isn't lost.
                                formattingOptions.find((option) => option.id === id) ?? {id, label: id}
                            ))}
                            onChange={(selected) => {
                                this.props.onChange({
                                    ...config,
                                    editorFormat: selected.map(({id}) => id),
                                });
                            }}
                            data-test-id="formatting-options"
                        />
                    </FormGroupItem>
                </FormGroupV2>

                <FormGroupV2>
                    <FormGroupItem>
                        <Input
                            type="number"
                            label={gettext('Minimum length')}
                            value={config.minLength}
                            onChange={(minLength) => {
                                // An empty input arrives as 0; no value means no limit.
                                this.props.onChange({...config, minLength: minLength > 0 ? minLength : undefined});
                            }}
                        />
                    </FormGroupItem>

                    <FormGroupItem>
                        <Input
                            type="number"
                            label={gettext('Maximum length')}
                            value={config.maxLength}
                            onChange={(maxLength) => {
                                // An empty input arrives as 0; no value means no limit.
                                this.props.onChange({...config, maxLength: maxLength > 0 ? maxLength : undefined});
                            }}
                        />
                    </FormGroupItem>
                </FormGroupV2>

                <FormGroupV2>
                    <FormGroupItem>
                        <CheckGroup>
                            <Checkbox
                                label={{text: gettext('Single line')}}
                                checked={config?.singleLine ?? false}
                                onChange={(val) => {
                                    this.props.onChange({...config, singleLine: val});
                                }}
                            />
                            <Checkbox
                                label={{text: gettext('Clean pasted HTML')}}
                                checked={config?.cleanPastedHtml ?? false}
                                onChange={(val) => {
                                    this.props.onChange({...config, cleanPastedHtml: val});
                                }}
                            />
                        </CheckGroup>
                    </FormGroupItem>
                </FormGroupV2>

                <FormGroupV2>
                    <FormGroupItem>
                        <Input
                            type="text"
                            label={gettext('Disallowed characters')}
                            value={config.disallowedCharacters?.join('') ?? ''}
                            onChange={(value) => {
                                this.props.onChange({...config, disallowedCharacters: value.split('')});
                            }}
                        />
                    </FormGroupItem>
                </FormGroupV2>

                <FormGroupV2>
                    <FormGroupItem>
                        <Input
                            type="text"
                            label={gettext('Field ID to prefill from')}
                            info={gettext(
                                'This field will initialize with the value of specified field'
                                + ' when toggled from "off" to "on". Only plain-text gets copied.'
                                + ' Formatting options or links are not preserved.',
                            )}
                            value={config.copyFromFieldOnToggle ?? ''}
                            onChange={(copyFromFieldOnToggle) => {
                                this.props.onChange({...config, copyFromFieldOnToggle});
                            }}
                        />
                    </FormGroupItem>
                </FormGroupV2>

                <FormGroupV2>
                    <FormGroupItem>
                        <Select
                            label={gettext('Select a vocabulary for predefined snippets')}
                            onChange={(val) => {
                                this.props.onChange({
                                    ...config,
                                    vocabularyId: val === '' ? undefined : val,
                                });
                            }}
                        >
                            <Option />
                            {
                                sdApi.vocabularies.getAll().toArray().map((item) => (
                                    <Option key={item._id} value={item._id}>{item.display_name}</Option>
                                ))
                            }
                        </Select>
                    </FormGroupItem>
                </FormGroupV2>
            </FormLayout>
        );
    }
}
