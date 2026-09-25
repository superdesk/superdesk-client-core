import React from 'react';
import {gettext} from 'core/utils';
import {IContact, IContactPhoneNumber} from 'superdesk-api';
import {InputArray} from './InputArray';
import {ContactNumberInput, getPhoneColumns, TPhoneField, TPhoneUsages} from './ContactNumberInput';

interface IRow {
    type: TPhoneField;
    value: IContactPhoneNumber;
}

interface IProps {
    contact: IContact;
    usages: TPhoneUsages;
    readOnly: boolean;
    onChange(changes: Partial<Pick<IContact, TPhoneField>>): void;
}

interface IState {
    // The type of each row in display order. Rows of one type keep their stored order, so the
    // n-th 'mobile' here is contact.mobile[n].
    types: Array<TPhoneField>;

    // Type of the blank row shown while the contact has no numbers.
    placeholderType: TPhoneField;
}

const EMPTY_NUMBER: IContactPhoneNumber = {number: '', usage: '', public: true};

function countOf(types: Array<TPhoneField>, type: TPhoneField): number {
    return types.filter((t) => t === type).length;
}

/**
 * Phone and mobile numbers edited as one list, each row carrying its type.
 * They are still saved to `contact_phone` and `mobile` separately.
 */
export class ContactPhoneNumbers extends React.PureComponent<IProps, IState> {
    constructor(props: IProps) {
        super(props);

        this.state = {
            types: [],
            placeholderType: 'contact_phone',
        };

        this.add = this.add.bind(this);
        this.remove = this.remove.bind(this);
    }

    private getArray(type: TPhoneField): Array<IContactPhoneNumber> {
        return this.props.contact[type] ?? [];
    }

    // Keeps the user's row order while it still matches the contact; falls back to phones,
    // then mobiles, when the contact changed underneath (a save, or another contact loaded).
    private getTypes(): Array<TPhoneField> {
        const {types} = this.state;
        const phones = this.getArray('contact_phone').length;
        const mobiles = this.getArray('mobile').length;

        if (countOf(types, 'contact_phone') === phones && countOf(types, 'mobile') === mobiles) {
            return types;
        }

        return [
            ...Array<TPhoneField>(phones).fill('contact_phone'),
            ...Array<TPhoneField>(mobiles).fill('mobile'),
        ];
    }

    private getRows(types: Array<TPhoneField>): Array<IRow> {
        const seen = {contact_phone: 0, mobile: 0};

        return types.map((type) => ({type, value: this.getArray(type)[seen[type]++]}));
    }

    // Position of display row `index` within its type's array.
    private indexInType(types: Array<TPhoneField>, index: number, type: TPhoneField): number {
        return countOf(types.slice(0, index), type);
    }

    private changeRow(index: number, value: IContactPhoneNumber, type: TPhoneField) {
        const types = this.getTypes();

        if (types.length < 1) {
            const untouched = !value.number && !value.usage && value.public !== false;

            this.setState({placeholderType: type});

            if (!untouched) {
                this.setState({types: [type]});
                this.props.onChange({[type]: [value]});
            }

            return;
        }

        const oldType = types[index];
        const oldArray = [...this.getArray(oldType)];

        oldArray.splice(this.indexInType(types, index, oldType), 1);

        const nextTypes = [...types];

        nextTypes[index] = type;

        const newArray = type === oldType ? oldArray : [...this.getArray(type)];

        newArray.splice(this.indexInType(nextTypes, index, type), 0, value);

        this.setState({types: nextTypes});
        this.props.onChange({[oldType]: oldArray, [type]: newArray});
    }

    private add() {
        const types = this.getTypes();

        this.setState({types: [...types, 'contact_phone']});
        this.props.onChange({contact_phone: [...this.getArray('contact_phone'), {...EMPTY_NUMBER}]});
    }

    private remove(index: number) {
        const types = this.getTypes();
        const type = types[index];
        const array = [...this.getArray(type)];

        array.splice(this.indexInType(types, index, type), 1);

        this.setState({types: types.filter((_t, i) => i !== index)});
        this.props.onChange({[type]: array});
    }

    render() {
        const {usages, readOnly} = this.props;
        const types = this.getTypes();

        return (
            <InputArray<IRow>
                value={this.getRows(types)}
                defaultValue={{type: this.state.placeholderType, value: EMPTY_NUMBER}}
                isEmpty={(row) => !(row.value.number ?? '').trim()}
                columns={getPhoneColumns()}
                variant="number"
                addButtonText={gettext('Add new number')}
                readOnly={readOnly}
                onAdd={this.add}
                onRemove={this.remove}
                renderRow={(row, index) => (
                    <ContactNumberInput
                        value={row.value}
                        type={row.type}
                        usages={usages}
                        readOnly={readOnly}
                        onChange={(value, type) => this.changeRow(index, value, type)}
                    />
                )}
            />
        );
    }
}
