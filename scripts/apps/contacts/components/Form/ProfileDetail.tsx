import React from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import {get, isEmpty, findKey, orderBy, map} from 'lodash';

import {gettext} from 'core/utils';

import {InputArray, MultiTextInput, Input, SelectInput,
    ContactPhoneNumbers, SelectFieldSearchInput} from './index';
import {getContactTypeObject, getMinRequiredFieldLabel} from '../../../contacts/helpers';
import {IContactsService} from '../../Contacts';
import {IContactType, IContact} from 'superdesk-api';
import {IContactError} from '../../validation';
import {ContactSaveErrors} from './ContactSaveErrors';
import {Checkbox, FormGroupItem, FormGroupV2, FormLayout, InputWrapper, Spacer, Switch, ToggleBox}
    from 'superdesk-ui-framework/react';

interface IProps {
    svc: {
        metadata: {
            values: {
                regions: Array<any>;
                countries: Array<any>;
                contact_type: Array<IContactType>;
                contact_job_titles: Array<any>;
                contact_phone_usage: Array<any>;
                contact_mobile_usage: Array<any>;
            }
        };
        contacts: IContactsService;
        privileges: any;
    };
    contact: IContact;
    contactType: string;
    onChange(field: string, value: any, e?: any): void;
    onChangeFields(changes: Partial<IContact>): void;
    readOnly: boolean;

    // Errors to show now, by field; the container decides which are due.
    errors: {[field: string]: string};

    // Every error, once a save has been stopped by them; empty otherwise.
    saveErrors: Array<IContactError>;
    onFieldBlur(field: string): void;
    onSelectError(field: string): void;
}

interface IState {
    jobTitles?: any;
    stateNames?: any;
    countries?: any;
    phoneUsages?: any;
    mobileUsages?: any;
    displayOtherStateField?: any;
    organisations?: any;
    orgValue?: any;
    contactTypes?: Array<IContactType>;
    contactType?: IContactType;
}

export class ProfileDetail extends React.PureComponent<IProps, IState> {
    static propTypes: any;
    static defaultProps: any;

    constructor(props: IProps) {
        super(props);
        const {svc, contact} = props;
        const {metadata} = svc;

        let stateNames = [], countries = [], contactTypes = [];

        if (metadata.values.regions) {
            stateNames = orderBy(metadata.values.regions, 'name', 'asc');
        }

        if (metadata.values.countries) {
            countries = orderBy(metadata.values.countries, 'name', 'asc');
        }

        if (metadata.values.contact_type) {
            contactTypes = orderBy(metadata.values.contact_type, 'name', 'asc');
        }

        this.state = {
            jobTitles: orderBy(metadata.values.contact_job_titles, 'name', 'asc') || [],
            stateNames: stateNames,
            countries: countries,
            phoneUsages: metadata.values.contact_phone_usage || [],
            mobileUsages: metadata.values.contact_mobile_usage || [],
            displayOtherStateField: this.shouldDisplayOtherState(props) || false,
            organisations: [],
            orgValue: (contact && contact.organisation) ? contact.organisation : '',
            contactTypes: contactTypes,
            contactType: null,
        };

        this.changeOtherStateField = this.changeOtherStateField.bind(this);
        this.getSearchResult = this.getSearchResult.bind(this);
        this.handleOrgChange = this.handleOrgChange.bind(this);
        this.onContactTypeChanged = this.onContactTypeChanged.bind(this);
    }

    componentDidMount(): void {
        if (this.props.contact && this.props.contact.contact_type) {
            this.setState({
                contactType: getContactTypeObject(
                    this.state.contactTypes,
                    this.props.contact.contact_type,
                ),
            });
        }
    }

    changeOtherStateField(checked: boolean) {
        this.setState({displayOtherStateField: checked});
    }

    shouldDisplayOtherState(props) {
        const {svc, contact} = props;
        const {metadata} = svc;

        return !isEmpty(contact.contact_state) &&
            !findKey(metadata.values.regions, (m) => m.qcode === contact.contact_state);
    }

    getSearchResult(field, text) {
        const {svc} = this.props;
        const {contacts} = svc;

        if (text) {
            contacts.queryField(field, text).then((items) => {
                switch (field) {
                    case 'organisation':
                        // Only the suggestions: the query is lowercased, and writing it back would
                        // overwrite what was typed.
                        this.setState({
                            organisations: map(items._items, field),
                        });
                }
            });
        }
    }

    handleOrgChange(field, value) {
        this.setState({
            orgValue: value,
        });
        this.props.onChange(field, value);
    }

    componentWillReceiveProps(nextProps: IProps) {
        if (nextProps.contact !== this.props.contact) {
            const displayOtherState = this.shouldDisplayOtherState(nextProps);
            const newState: IState = {
                displayOtherStateField: displayOtherState,
                orgValue: get(nextProps.contact, 'organisation', ''),
            };

            if (nextProps.contact.contact_type !== this.props.contact.contact_type) {
                newState.contactType = getContactTypeObject(
                    this.state.contactTypes,
                    nextProps.contact.contact_type,
                );
            }

            this.setState(newState);
        }
    }

    onContactTypeChanged(field: string, value: IContactType) {
        this.props.onChange(
            'contact_type',
            (value && value.qcode) ? value.qcode : null,
        );
    }

    render() {
        const {contact, onChange, onChangeFields, readOnly, errors, saveErrors, onFieldBlur, contactType} = this.props;
        const emails = get(contact, 'contact_email', []);

        const contactLabel = contactType === 'person' ? gettext('Role') : gettext('Point of contact');
        const isAssignable = this.state.contactType && this.state.contactType.assignable;

        return (
            <div className="details-info">
                <FormLayout spaces="standard" preserveSpaces={true} marginBottom="none" className="mb-3">

                    {saveErrors.length > 0 && (
                        <ContactSaveErrors errors={saveErrors} onSelect={this.props.onSelectError} />
                    )}

                    {!readOnly && (
                        <div className="sd-alert sd-alert--hollow sd-alert--primary sd-alert--small mb-0">
                            <span className="sd-alert__content">
                                {gettext('Please specify \'first name, last name\' or \'organisation\' or both.')}
                            </span>
                        </div>
                    )}

                    <FormGroupV2 className="mb-1-5" data-test-id="form-row-contact-type">
                        {get(this.state, 'contactTypes.length', 0) > 0 && (
                            <FormGroupItem>
                                <SelectInput
                                    field="contactType"
                                    label={gettext('Contact Type')}
                                    value={this.state.contactType || {}}
                                    onChange={this.onContactTypeChanged}
                                    options={get(this.state, 'contactTypes', [])}
                                    labelField="name"
                                    keyField="qcode"
                                    clearable={true}
                                    readOnly={readOnly}
                                />
                            </FormGroupItem>
                        )}
                        <FormGroupItem autoWidth>
                            <Switch
                                label={{content: gettext('Public')}}
                                value={get(contact, 'public', false)}
                                onChange={(val) => onChange('public', val)}
                                disabled={readOnly}
                            />
                        </FormGroupItem>
                        <FormGroupItem autoWidth>
                            <Switch
                                label={{content: gettext('Active')}}
                                value={get(contact, 'is_active', false)}
                                onChange={(val) => onChange('is_active', val)}
                                disabled={readOnly}
                            />
                        </FormGroupItem>
                    </FormGroupV2>

                    <FormGroupV2 data-test-id="form-row-honorific">
                        <FormGroupItem>
                            <Input
                                field="honorific"
                                value={get(contact, 'honorific', '')}
                                onChange={onChange}
                                type="text"
                                readOnly={readOnly}
                                autoFocus={true}
                                label={gettext('honorific')}
                                hint={gettext('e.g. professor, commissioner')}
                            />
                        </FormGroupItem>
                    </FormGroupV2>

                    <FormGroupV2 data-test-id="form-row-first-name">
                        <FormGroupItem>
                            <Input
                                field="first_name"
                                value={get(contact, 'first_name', '')}
                                onChange={onChange}
                                onBlur={() => onFieldBlur('first_name')}
                                type="text"
                                readOnly={readOnly}
                                required={contactType === 'person'}
                                label={gettext('first name')}
                                invalid={errors.first_name != null}
                                message={errors.first_name}
                            />
                        </FormGroupItem>
                    </FormGroupV2>

                    <FormGroupV2 data-test-id="form-row-last-name">
                        <FormGroupItem>
                            <Input
                                field="last_name"
                                value={get(contact, 'last_name', '')}
                                onChange={onChange}
                                onBlur={() => onFieldBlur('last_name')}
                                type="text"
                                readOnly={readOnly}
                                label={gettext('last name')}
                                invalid={errors.last_name != null}
                                message={errors.last_name}
                                required={contactType === 'person'}
                            />
                        </FormGroupItem>
                    </FormGroupV2>

                    {contactType === 'organisation' && (
                        <FormGroupV2 data-test-id="form-row-organisation">
                            <FormGroupItem>
                                <Input
                                    field="organisation"
                                    value={get(contact, 'organisation', '')}
                                    onChange={onChange}
                                    onBlur={() => onFieldBlur('organisation')}
                                    type="text"
                                    readOnly={readOnly}
                                    label={gettext('organisation')}
                                    invalid={errors.organisation != null}
                                    message={errors.organisation}
                                    required={contactType === 'organisation'}
                                />
                            </FormGroupItem>
                        </FormGroupV2>
                    )}

                    {contactType === 'person' && (
                        <FormGroupV2 data-test-id="form-row-organisation">
                            <FormGroupItem>
                                <SelectFieldSearchInput
                                    field="organisation"
                                    label={gettext('Organisation')}
                                    value={this.state.orgValue}
                                    initValue
                                    onChange={this.handleOrgChange}
                                    querySearch={true}
                                    onQuerySearch={((text) => this.getSearchResult('organisation', text))}
                                    dataList={this.state.organisations}
                                    readOnly={readOnly}
                                />
                            </FormGroupItem>
                        </FormGroupV2>
                    )}

                    <FormGroupV2 data-test-id="form-row-job-title">
                        <FormGroupItem>
                            <Input
                                field="job_title"
                                onChange={onChange}
                                value={get(contact, 'job_title', '')}
                                type="text"
                                readOnly={readOnly}
                                label={contactLabel}
                            />
                        </FormGroupItem>
                    </FormGroupV2>

                </FormLayout>

                <ToggleBox variant="simple" title={gettext('Contact methods')} initiallyOpen circledChevron largeTitle>
                    <FormLayout spaces="standard" preserveSpaces={true} marginBottom="spaces">
                        {!readOnly && (
                            <div
                                className={classNames('sd-alert sd-alert--hollow sd-alert--small mb-1-5', {
                                    'sd-alert--primary': errors.contact_methods == null,
                                    'sd-alert--alert': errors.contact_methods != null,
                                })}
                            >
                                <span className="sd-alert__content">
                                    {gettext('At least one contact method is required.')}
                                </span>
                            </div>
                        )}

                        <FormGroupV2 data-test-id="form-row-emails">
                            <FormGroupItem composite>
                                <InputArray<string>
                                    value={emails}
                                    defaultValue=""
                                    isEmpty={(email) => !email.trim()}
                                    columns={[gettext('Email')]}
                                    variant="email"
                                    addButtonText={gettext('Add new email')}
                                    readOnly={readOnly}
                                    message={get(errors, 'contact_email')}
                                    onAdd={() => onChange('contact_email', [...emails, ''])}
                                    onRemove={(index) => onChange(
                                        'contact_email',
                                        emails.filter((_email, i) => i !== index),
                                    )}
                                    renderRow={(email, index) => (
                                        <MultiTextInput
                                            field={`contact_email[${index}]`}
                                            value={email}
                                            label={gettext('Email')}
                                            type="email"
                                            readOnly={readOnly}
                                            error={errors[`contact_email[${index}]`]}
                                            onChange={onChange}
                                            onBlur={() => onFieldBlur(`contact_email[${index}]`)}
                                        />
                                    )}
                                />
                            </FormGroupItem>
                        </FormGroupV2>

                        <FormGroupV2 rowLabel={gettext('Phone')} data-test-id="form-row-contact-phone">
                            <FormGroupItem composite>
                                <ContactPhoneNumbers
                                    contact={contact}
                                    usages={{
                                        contact_phone: get(this.state, 'phoneUsages', []),
                                        mobile: get(this.state, 'mobileUsages', []),
                                    }}
                                    readOnly={readOnly}
                                    onChange={onChangeFields}
                                />
                            </FormGroupItem>
                        </FormGroupV2>

                        <FormGroupV2 data-test-id="form-row-twitter">
                            <FormGroupItem>
                                <Input
                                    field="twitter"
                                    value={get(contact, 'twitter', '')}
                                    onChange={onChange}
                                    onBlur={() => onFieldBlur('twitter')}
                                    type="text"
                                    readOnly={readOnly}
                                    placeholder="@username"
                                    label={getMinRequiredFieldLabel('twitter')}
                                    hint={gettext('e.g. @cityofsydney')}
                                    invalid={errors.twitter != null}
                                    message={errors.twitter}
                                />
                            </FormGroupItem>
                        </FormGroupV2>

                        <FormGroupV2 data-test-id="form-row-facebook">
                            <FormGroupItem>
                                <Input
                                    field="facebook"
                                    value={get(contact, 'facebook', '')}
                                    onChange={onChange}
                                    type="text"
                                    readOnly={readOnly}
                                    placeholder={gettext('username')}
                                    label={getMinRequiredFieldLabel('facebook')}
                                    hint={gettext('e.g. cityofsydney from https://www.facebook.com/cityofsydney')}
                                />
                            </FormGroupItem>
                        </FormGroupV2>

                        <FormGroupV2 data-test-id="form-row-instagram">
                            <FormGroupItem>
                                <Input
                                    field="instagram"
                                    value={get(contact, 'instagram', '')}
                                    onChange={onChange}
                                    type="text"
                                    readOnly={readOnly}
                                    placeholder={gettext('username')}
                                    label={getMinRequiredFieldLabel('instagram')}
                                    hint={gettext('e.g. cityofsydney from https://www.instagram.com/cityofsydney')}
                                />
                            </FormGroupItem>
                        </FormGroupV2>

                    </FormLayout>
                </ToggleBox>

                <ToggleBox variant="simple" title={gettext('More')} circledChevron largeTitle scrollInView>
                    <FormLayout spaces="standard" preserveSpaces={true} marginBottom="spaces">

                        <FormGroupV2 data-test-id="form-row-fax">
                            <FormGroupItem>
                                <Input
                                    field="fax"
                                    value={get(contact, 'fax', '')}
                                    onChange={onChange}
                                    type="text"
                                    readOnly={readOnly}
                                    label={gettext('fax')}
                                />
                            </FormGroupItem>
                        </FormGroupV2>

                        <FormGroupV2 data-test-id="form-row-website">
                            <FormGroupItem>
                                <Input
                                    field="website"
                                    value={get(contact, 'website', '')}
                                    onChange={onChange}
                                    type="text"
                                    readOnly={readOnly}
                                    label={gettext('website')}
                                    hint={gettext('e.g. http://www.website.com')}
                                />
                            </FormGroupItem>
                        </FormGroupV2>

                        <FormGroupV2 data-test-id="form-row-address-1">
                            <FormGroupItem>
                                <Input
                                    field="contact_address[0]"
                                    value={get(contact, 'contact_address[0]', '')}
                                    onChange={onChange}
                                    type="text"
                                    readOnly={readOnly}
                                    placeholder={gettext('Address line 1')}
                                    label={gettext('Street Address')}
                                    hint={gettext('Street Address, PO Box, Company Name')}
                                />
                            </FormGroupItem>
                        </FormGroupV2>
                        <FormGroupV2 data-test-id="form-row-address-2">
                            <FormGroupItem>
                                <Input
                                    field="contact_address[1]"
                                    value={get(contact, 'contact_address[1]', '')}
                                    onChange={onChange}
                                    type="text"
                                    readOnly={readOnly}
                                    placeholder={gettext('Address line 2')}
                                    hint={gettext('Building, Suite, Unit, Apartment, Floor, etc.')}
                                />
                            </FormGroupItem>
                        </FormGroupV2>

                        <FormGroupV2 data-test-id="form-row-locality">
                            <FormGroupItem>
                                <Input
                                    field="locality"
                                    value={get(contact, 'locality', '')}
                                    onChange={onChange}
                                    type="text"
                                    readOnly={readOnly}
                                    label={gettext('locality')}
                                    hint={gettext('e.g. Rhodes, CBD')}
                                />
                            </FormGroupItem>
                            <FormGroupItem>
                                <Input
                                    field="postcode"
                                    value={get(contact, 'postcode', '')}
                                    onChange={onChange}
                                    type="text"
                                    readOnly={readOnly}
                                    label={gettext('postcode')}
                                />
                            </FormGroupItem>
                        </FormGroupV2>

                        <FormGroupV2 data-test-id="form-row-city">
                            <FormGroupItem>
                                <Input
                                    field="city"
                                    value={get(contact, 'city', '')}
                                    onChange={onChange}
                                    type="text"
                                    readOnly={readOnly}
                                    label={gettext('city')}
                                />
                            </FormGroupItem>
                        </FormGroupV2>

                        <FormGroupV2 data-test-id="form-row-state">
                            <FormGroupItem>
                                {!this.state.displayOtherStateField && (
                                    <SelectInput
                                        field="contact_state"
                                        label={gettext('State/Province or Region')}
                                        value={get(contact, 'contact_state', {})}
                                        onChange={onChange}
                                        options={get(this.state, 'stateNames', [])}
                                        labelField="name"
                                        keyField="qcode"
                                        clearable={true}
                                    />
                                )
                                }

                                {this.state.displayOtherStateField && (
                                    <Input
                                        field="contact_state"
                                        value={contact?.contact_state?.name || contact.contact_state}
                                        onChange={onChange}
                                        type="text"
                                        placeholder={gettext('State/Province or Region')}
                                        readOnly={readOnly}
                                        label={gettext('State/Province or Region')}
                                    />
                                )}
                            </FormGroupItem>
                            <FormGroupItem autoWidth className="mt-1">
                                <Checkbox
                                    label={{text: gettext('other')}}
                                    checked={get(this.state, 'displayOtherStateField', false)}
                                    onChange={this.changeOtherStateField}
                                    disabled={readOnly}
                                />
                            </FormGroupItem>
                        </FormGroupV2>

                        <FormGroupV2 data-test-id="form-row-country">
                            <FormGroupItem>
                                <SelectInput
                                    label={gettext('Country')}
                                    field="country"
                                    value={get(contact, 'country', {})}
                                    onChange={onChange}
                                    type="text"
                                    readOnly={readOnly}
                                    options={get(this.state, 'countries')}
                                    keyField="qcode"
                                    labelField="name"
                                    clearable
                                />
                            </FormGroupItem>
                        </FormGroupV2>

                        <FormGroupV2 data-test-id="form-row-notes">
                            <FormGroupItem>
                                <InputWrapper label={gettext('notes')} htmlId="contact-notes" disabled={readOnly}>
                                    <textarea
                                        className="sd-input__input"
                                        id="contact-notes"
                                        aria-describedby="contact-noteslabel"
                                        name="notes"
                                        value={get(contact, 'notes', '')}
                                        onChange={(e) => onChange('notes', e.target.value)}
                                        readOnly={readOnly}
                                    />
                                </InputWrapper>
                            </FormGroupItem>
                        </FormGroupV2>

                    </FormLayout>
                </ToggleBox>
            </div>
        );
    }
}

ProfileDetail.propTypes = {
    svc: PropTypes.object.isRequired,
    contact: PropTypes.object.isRequired,
    contactType: PropTypes.string,
    onChange: PropTypes.func,
    onChangeFields: PropTypes.func,
    readOnly: PropTypes.bool,
    errors: PropTypes.object,
    saveErrors: PropTypes.array,
    onFieldBlur: PropTypes.func,
    onSelectError: PropTypes.func,
};
