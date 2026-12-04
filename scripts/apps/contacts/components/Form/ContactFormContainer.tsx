import React from 'react';
import {get, set, isEqual, cloneDeep, extend, each, omit, isNil, isObject} from 'lodash';

import {gettext} from 'core/utils';
import {StretchBar} from 'core/ui/components/SubNav';

import {getContactType} from '../../helpers';
import {FB_URL, IG_URL} from '../../constants';
import {IContactError, validateContact} from '../../validation';
import {ProfileDetail} from './ProfileDetail';
import {IContactsService} from '../../Contacts';
import {IContact, IContactPhoneNumber} from 'superdesk-api';
import {ContactTypeIcon} from '../ContactTypeIcon';

interface IProps {
    svc: {
        contacts: IContactsService;
        notify: any;
        privileges: any;
        metadata: any;
    };
    contact: IContact;
    onSave(result: IContact): void;
    onCancel(): void;
    onDirty(): void;
    onValidation(valid: boolean): void;
    triggerSave: boolean;
    hideActionBar?: boolean;
    formClass?: string;
}

interface IState {
    currentContact: IContact;
    originalContact: IContact;
    dirty: boolean;

    // Fields the user has left; their errors show from then on.
    touched: {[field: string]: boolean};

    // Set by a save that was stopped by errors; every error shows from then on.
    saveAttempted: boolean;
}

// Where to put focus for an error that has no input of its own.
const ERROR_FOCUS_SELECTORS: {[field: string]: string} = {
    contact_methods: '[name="contact_email[0]"]',
    contact_email: '[name="contact_email[0]"]',
};

export class ContactFormContainer extends React.PureComponent<IProps, IState> {
    static propTypes: any;
    static defaultProps: any;

    form: React.RefObject<HTMLFormElement>;

    constructor(props) {
        super(props);

        // Initialize
        this.state = {
            currentContact: props.contact || {},
            originalContact: props.contact || {},
            dirty: false,
            touched: {},
            saveAttempted: false,
        };

        this.form = React.createRef();

        this.save = this.save.bind(this);
        this.onChange = this.onChange.bind(this);
        this.onChangeFields = this.onChangeFields.bind(this);
        this.validateForm = this.validateForm.bind(this);
        this.onFieldBlur = this.onFieldBlur.bind(this);
        this.focusError = this.focusError.bind(this);
    }

    getErrors(): Array<IContactError> {
        const {metadata, contacts} = this.props.svc;

        return validateContact(this.state.currentContact, metadata.values.contact_type, contacts.twitterPattern);
    }

    validateForm() {
        const valid = this.getErrors().length < 1;

        if (this.state.dirty && this.props.onDirty) {
            this.props.onDirty();
        }

        if (this.props.onValidation) {
            this.props.onValidation(valid);
        }
    }

    onFieldBlur(field: string) {
        // Any email row counts for the list-wide email error too.
        const touched = field.startsWith('contact_email[')
            ? {[field]: true, contact_email: true}
            : {[field]: true};

        this.setState((state) => ({touched: {...state.touched, ...touched}}));
    }

    focusError(field: string) {
        const selector = ERROR_FOCUS_SELECTORS[field] ?? `[name="${field}"]`;
        const element = this.form.current?.querySelector<HTMLElement>(selector);

        if (element == null) {
            return;
        }

        const reveal = () => {
            element.scrollIntoView({block: 'center'});
            element.focus({preventScroll: true});
        };

        // A field in a collapsed section can't take focus; open the section, then wait for it to expand.
        const section = element.closest<HTMLElement>('.toggle-box.hidden');

        if (section == null) {
            reveal();
            return;
        }

        const durations = getComputedStyle(section).transitionDuration.split(',');

        if (durations.every((duration) => parseFloat(duration) === 0)) {
            section.querySelector<HTMLElement>('.toggle-box__header')?.click();
            reveal();
            return;
        }

        const onExpanded = (event: TransitionEvent) => {
            if (event.target === section && event.propertyName === 'grid-template-rows') {
                section.removeEventListener('transitionend', onExpanded);
                reveal();
            }
        };

        section.addEventListener('transitionend', onExpanded);
        section.querySelector<HTMLElement>('.toggle-box__header')?.click();
    }

    componentWillReceiveProps(nextProps) {
        if (!this.props.triggerSave && nextProps.triggerSave) {
            this.save();
        }
    }

    save() {
        const {svc} = this.props;
        const {notify, contacts} = svc;

        // Nothing is sent while there are errors; the summary at the top of the form lists them.
        if (this.getErrors().length > 0) {
            this.setState({saveAttempted: true}, () => {
                const summary = this.form.current?.querySelector<HTMLElement>('.contact-save-errors');

                summary?.scrollIntoView({block: 'start'});
                summary?.focus();
            });

            return Promise.resolve();
        }

        const origContact = this.state.originalContact;

        notify.info(gettext('Saving...'));

        let diff: any = {};

        function isNonEmptyStringArray(x: any): x is Array<string> {
            return x instanceof Array && x.every((val) => typeof val === 'string') && x.length > 0;
        }

        each(this.state.currentContact, (value: IContact[keyof IContact], key: keyof IContact) => {
            let sanitizedValue = cloneDeep(value);

            if (typeof sanitizedValue === 'string') {
                sanitizedValue = sanitizedValue.trim();

                if (origContact[key] === undefined && sanitizedValue.length === 0) {
                    return;
                }
            } else if ((key === 'contact_phone' || key === 'mobile') && Array.isArray(sanitizedValue)) {
                // Rows left without a number are dropped rather than reported.
                sanitizedValue = (sanitizedValue as Array<IContactPhoneNumber>)
                    .filter((row) => (row?.number ?? '').trim().length > 0);

                if (origContact[key] === undefined && sanitizedValue.length === 0) {
                    return;
                }
            } else if (isNonEmptyStringArray(sanitizedValue)) {
                sanitizedValue = sanitizedValue
                    .map((arrayValue: string) => arrayValue.trim())
                    .filter((arrayValue: string) => arrayValue.length > 0);

                if (origContact[key] === undefined && sanitizedValue.length === 0) {
                    return;
                }
            }

            if (!isEqual(origContact[key], sanitizedValue)) {
                extend(diff, {[key]: sanitizedValue});
            }
        });

        if (diff.facebook) {
            diff.facebook = FB_URL + this.state.currentContact.facebook;
        }

        if (diff.instagram) {
            diff.instagram = IG_URL + this.state.currentContact.instagram;
        }

        if (diff?.contact_state != null && !isObject(diff?.contact_state)) {
            diff.contact_state = {name: diff.contact_state};
        }

        // clean diff
        diff = omit(diff, 'type');

        return contacts.save(origContact, diff)
            .then((result: IContact) => {
                notify.pop();
                notify.success(gettext('contact saved.'));

                this.setState({
                    originalContact: result,
                    currentContact: result,
                    dirty: false,
                    touched: {},
                    saveAttempted: false,
                }, () => {
                    if (this.props.onSave) {
                        this.props.onSave(result);
                    }
                });
            }, (response) => {
                notify.pop();

                let errorMessage = gettext('There was an error when saving the contact.');

                if (response.data && response.data._issues) {
                    if (!isNil(response.data._issues['validator exception'])) {
                        errorMessage = gettext('Error: ' + response.data._issues['validator exception']);
                    }
                }

                notify.error(errorMessage);
            });
    }

    onChange(field: string, value: any) {
        const diff = cloneDeep(this.state.currentContact);

        set(diff, field, value);

        this.setState({
            currentContact: diff,
            dirty: !isEqual(this.state.originalContact, diff),
        }, this.validateForm);
    }

    onChangeFields(changes: Partial<IContact>) {
        const diff = {...cloneDeep(this.state.currentContact), ...cloneDeep(changes)};

        this.setState({
            currentContact: diff,
            dirty: !isEqual(this.state.originalContact, diff),
        }, this.validateForm);
    }

    render() {
        const {svc, contact, onCancel, hideActionBar = false, formClass} = this.props;
        const {dirty = false, touched, saveAttempted} = this.state;
        const {privileges} = svc;

        const allErrors = this.getErrors();
        const shownErrors = saveAttempted ? allErrors : allErrors.filter(({field}) => touched[field]);
        const errors = shownErrors.reduce<{[field: string]: string}>(
            (result, {field, message}) => ({...result, [field]: message}),
            {},
        );

        const readOnly = !get(privileges, 'privileges.contacts', false);
        const currentContact: IContact = this.state.currentContact || null;
        const contactType: string = getContactType(currentContact) || 'person';

        return (
            <div id={contact._id} key={contact._id} className="contact-form">
                <form
                    name="contactForm"
                    ref={this.form}
                    className={formClass}
                    onSubmit={(e) => e.preventDefault()}
                >
                    {!hideActionBar && (
                        <div className="side-panel__header side-panel__header--border-b px-2">
                            <div className="side-panel__header-wrapper">
                                <div className="side-panel__header-inner">
                                    <ContactTypeIcon contact={currentContact} className="text-color-muted" />
                                </div>
                                <div className="button-group button-group--end button-group--comfort" role="group">
                                    <button type="button" className="btn" onClick={onCancel}>
                                        {gettext('Cancel')}
                                    </button>
                                    {!readOnly && (
                                        <button
                                            type="button"
                                            className="btn btn--primary"
                                            onClick={this.save}
                                            disabled={!dirty}
                                        >{gettext('Save')}</button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                    <div className="profile-info">
                        <ProfileDetail
                            contact={currentContact}
                            svc={svc}
                            onChange={this.onChange}
                            onChangeFields={this.onChangeFields}
                            readOnly={readOnly}
                            errors={errors}
                            saveErrors={saveAttempted ? allErrors : []}
                            onFieldBlur={this.onFieldBlur}
                            onSelectError={this.focusError}
                            contactType={contactType}
                        />
                    </div>
                </form>
            </div>
        );
    }
}

