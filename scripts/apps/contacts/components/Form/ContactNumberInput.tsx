import React from 'react';
import {Input} from './';
import {gettext} from 'core/utils';
import {Checkbox, Dropdown, IconV2, Option, Select} from 'superdesk-ui-framework/react';
import {IContactPhoneNumber} from 'superdesk-api';

// Both are stored as separate arrays on the contact; the form edits them as one list.
export type TPhoneField = 'contact_phone' | 'mobile';

export type TPhoneUsages = {[key in TPhoneField]: Array<{qcode: string}>};

const CONFIDENTIAL = 'Confidential';

function getPhoneTypes(): Array<{type: TPhoneField, icon: string, label: string}> {
    return [
        {type: 'contact_phone', icon: 'phone', label: gettext('Phone')},
        {type: 'mobile', icon: 'smartphone', label: gettext('Mobile')},
    ];
}

export function getPhoneColumns(): Array<string> {
    return [gettext('Type'), gettext('Number'), gettext('Usage'), gettext('Public')];
}

interface IProps {
    value: IContactPhoneNumber;
    type: TPhoneField;
    usages: TPhoneUsages;
    readOnly: boolean;
    onChange(value: IContactPhoneNumber, type: TPhoneField): void;
}

/**
 * One row of the phone list: Type, Number, Usage and Public. Labels are hidden;
 * the array's header shows them once.
 */
export class ContactNumberInput extends React.PureComponent<IProps> {
    constructor(props: IProps) {
        super(props);

        this.onTypeChange = this.onTypeChange.bind(this);
        this.onUsageChange = this.onUsageChange.bind(this);
    }

    onTypeChange(type: TPhoneField) {
        const {value, usages} = this.props;

        // Usage vocabularies differ per type; drop a usage the new type doesn't have.
        const usage = usages[type].some((x) => x.qcode === value.usage) ? value.usage : '';

        this.props.onChange({...value, usage}, type);
    }

    onUsageChange(usage: string) {
        const {value, type} = this.props;

        // A confidential number is never public.
        this.props.onChange(
            usage === CONFIDENTIAL ? {...value, usage, public: false} : {...value, usage},
            type,
        );
    }

    render() {
        const {value, type, usages, readOnly, onChange} = this.props;
        const [typeLabel, numberLabel, usageLabel, publicLabel] = getPhoneColumns();
        const phoneTypes = getPhoneTypes();
        const current = phoneTypes.find((option) => option.type === type);

        return (
            <>
                {/* Icon-only, so the column keeps one width in every language; the menu names the types. */}
                <Dropdown
                    items={phoneTypes.map((option) => ({
                        label: (
                            <span className="contact-phone-type__option">
                                <IconV2 name={option.icon} size="small" />
                                {option.label}
                            </span>
                        ),
                        active: option.type === type,
                        onSelect: () => this.onTypeChange(option.type),
                    }))}
                >
                    <button
                        type="button"
                        className="contact-phone-type"
                        aria-label={`${typeLabel}: ${current.label}`}
                        disabled={readOnly}
                    >
                        <IconV2 name={current.icon} size="small" />
                        <IconV2 name="chevron-down" size="small" className="contact-phone-type__caret" />
                    </button>
                </Dropdown>

                <Input
                    label={numberLabel}
                    labelHidden
                    value={value.number ?? ''}
                    onChange={(_field, val) => onChange({...value, number: val}, type)}
                    type="tel"
                    readOnly={readOnly}
                />

                <Select
                    label={usageLabel}
                    labelHidden
                    value={value.usage ?? ''}
                    readonly={readOnly}
                    onChange={this.onUsageChange}
                >
                    <Option value="" />
                    {usages[type].map((x) => (
                        <Option key={x.qcode} value={x.qcode}>{x.qcode}</Option>
                    ))}
                </Select>

                <div className="contact-rows__check">
                    <Checkbox
                        label={{text: publicLabel, hidden: true}}
                        checked={value.public ?? true}
                        // a confidential number can't be public, so the option doesn't apply
                        disabled={value.usage === CONFIDENTIAL}
                        readOnly={readOnly}
                        onChange={(val) => onChange({...value, public: val}, type)}
                    />
                </div>
            </>
        );
    }
}
