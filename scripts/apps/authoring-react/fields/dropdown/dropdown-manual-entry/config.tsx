import * as React from 'react';
import {
    Alert,
    Button,
    CheckGroup,
    Checkbox,
    FormGroupItem,
    FormGroupV2,
    FormLabel,
    IconButton,
    Input,
    RadioButtonGroup,
} from 'superdesk-ui-framework/react';
import {IConfigComponentProps, IDropdownOption, IDropdownConfigManualSource} from 'superdesk-api';
import {gettext} from 'core/utils';
import {isNumeric} from 'core/helpers/typescript-helpers';
import {arrayMove} from '@sourcefabric/common';

const newItemTemplate: IDropdownOption = {
    id: null,
    label: '',
};

type IDropdownConfig = IDropdownConfigManualSource;

/**
 * Rows of the dropdown config's `FormLayout`.
 */
export class ConfigManualEntry extends React.PureComponent<IConfigComponentProps<IDropdownConfig>> {
    constructor(props) {
        super(props);

        this.state = {
            previewValue: null,
        };

        this.getConfig = this.getConfig.bind(this);
        this.validate = this.validate.bind(this);
    }

    getConfig(): IDropdownConfig {
        const config: IDropdownConfig = this.props.config ?? {
            source: 'manual-entry',
            type: 'text',
            options: [
                newItemTemplate,
            ],
            multiple: false,
            roundCorners: false,
            readOnly: false,
            required: false,
        };

        return config;
    }

    /**
     * Returns `null` if validation passes. If not, error message is returned.
     */
    validate(): string {
        const config: IDropdownConfig = this.getConfig();
        const ids = new Set();

        for (const option of config.options) {
            if (option.id == null) {
                return gettext('Identifiers have to be specified for all items.');
            } else if (ids.has(option.id)) {
                return gettext('Duplicate ID: {{x}}', {x: option.id});
            } else {
                ids.add(option.id);
            }
        }

        return null;
    }

    render() {
        const valueTypeText: IDropdownConfig['type'] = 'text';
        const valueTypeNumber: IDropdownConfig['type'] = 'number';

        const config: IDropdownConfig = this.getConfig();

        const someItemsHaveColorsSelected = config.options.some(
            (item) => item.color != null,
        );

        const error = this.validate();

        return (
            <React.Fragment>
                <FormGroupV2>
                    <FormGroupItem composite>
                        <FormLabel text={gettext('Value type')} />

                        <RadioButtonGroup
                            options={[
                                {label: gettext('Text'), value: valueTypeText},
                                {label: gettext('Number'), value: valueTypeNumber},
                            ]}
                            value={config.type}
                            onChange={(val: IDropdownConfig['type']) => {
                                this.props.onChange({
                                    ...config,
                                    type: val,
                                    options: val === 'number' ?
                                        config.options.map((_option) => ({
                                            ..._option,
                                            id: isNumeric(_option.id.toString())
                                                ? parseFloat(_option.id.toString())
                                                : null,
                                        }))
                                        : config.options,
                                });
                            }}
                        />
                    </FormGroupItem>
                </FormGroupV2>

                {/* The framework's row-label markup; FormGroupV2's rowLabel only takes a single row. */}
                <div className="form-group__wrapper">
                    <label className="form-group__label">{gettext('Options:')}</label>

                    {
                        config.options.map((option, i) => {
                            const numericId = typeof option.id === 'number' ? option.id : undefined;
                            const colorLabel = gettext('{{field}} (optional)', {field: gettext('color')});

                            const setOption = (patch: Partial<IDropdownOption>) => {
                                this.props.onChange({
                                    ...config,
                                    options: config.options.map(
                                        (_opt, _i) => i === _i ? {..._opt, ...patch} : _opt,
                                    ),
                                });
                            };

                            return (
                                <FormGroupV2 key={i}>
                                    <FormGroupItem>
                                        {
                                            config.type === 'number' ? (
                                                <Input
                                                    type="number"
                                                    label={gettext('ID')}
                                                    value={numericId}
                                                    onChange={(id) => setOption({id})}
                                                />
                                            ) : (
                                                <Input
                                                    type="text"
                                                    label={gettext('ID')}
                                                    value={option.id?.toString() ?? ''}
                                                    onChange={(id) => setOption({id})}
                                                />
                                            )
                                        }
                                    </FormGroupItem>

                                    <FormGroupItem>
                                        <Input
                                            type="text"
                                            label={gettext('label')}
                                            value={option.label}
                                            onChange={(label) => setOption({label})}
                                        />
                                    </FormGroupItem>

                                    <FormGroupItem autoWidth>
                                        <input
                                            type="color"
                                            aria-label={colorLabel}
                                            value={option.color ?? '#ffffff'}
                                            onChange={(event) => setOption({color: event.target.value})}
                                        />
                                    </FormGroupItem>

                                    <FormGroupItem autoWidth>
                                        <div className="d-flex">
                                            <IconButton
                                                ariaValue={gettext('Remove')}
                                                icon="remove-sign"
                                                onClick={() => {
                                                    this.props.onChange({
                                                        ...config,
                                                        options: config.options.filter(
                                                            (_opt, _i) => i !== _i,
                                                        ),
                                                    });
                                                }}
                                            />

                                            <IconButton
                                                ariaValue={gettext('Move up')}
                                                icon="chevron-up-thin"
                                                disabled={i === 0}
                                                onClick={() => {
                                                    this.props.onChange({
                                                        ...config,
                                                        options: arrayMove(config.options, i, i - 1),
                                                    });
                                                }}
                                            />

                                            <IconButton
                                                ariaValue={gettext('Move down')}
                                                icon="chevron-down-thin"
                                                disabled={i === config.options.length - 1}
                                                onClick={() => {
                                                    this.props.onChange({
                                                        ...config,
                                                        options: arrayMove(config.options, i, i + 1),
                                                    });
                                                }}
                                            />
                                        </div>
                                    </FormGroupItem>
                                </FormGroupV2>
                            );
                        })
                    }
                </div>

                {
                    error != null && (
                        <FormGroupV2>
                            <FormGroupItem composite>
                                <Alert type="alert" size="small">{error}</Alert>
                            </FormGroupItem>
                        </FormGroupV2>
                    )
                }

                <FormGroupV2>
                    <FormGroupItem autoWidth composite>
                        <Button
                            text={gettext('Add')}
                            onClick={() => {
                                this.props.onChange({
                                    ...config,
                                    options: config.options.concat(newItemTemplate),
                                });
                            }}
                        />
                    </FormGroupItem>
                </FormGroupV2>

                {
                    someItemsHaveColorsSelected && (
                        <FormGroupV2>
                            <FormGroupItem>
                                <CheckGroup>
                                    <Checkbox
                                        label={{text: gettext('Round corners for dropdown items')}}
                                        checked={config.roundCorners}
                                        onChange={(val: IDropdownConfig['roundCorners']) => {
                                            this.props.onChange({
                                                ...config,
                                                roundCorners: val,
                                            });
                                        }}
                                    />
                                </CheckGroup>
                            </FormGroupItem>
                        </FormGroupV2>
                    )
                }
            </React.Fragment>
        );
    }
}
