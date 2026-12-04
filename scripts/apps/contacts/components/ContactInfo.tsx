import React from 'react';
import {ItemContainer, ContactTypeIcon} from 'apps/contacts/components';
import {ContactName, Notes, JobTitle} from 'apps/contacts/components/fields';
import {isEmpty, findKey} from 'lodash';
import {gettext} from 'core/utils';
import {IContact} from 'superdesk-api';
import {getContactType} from '../helpers';
import {IconV2, SimpleList, SimpleListItem, Container, Text} from 'superdesk-ui-framework/react';

interface IProps {
    item: IContact;
    showIfContactIsInactive?: string;
    hideHeader?: boolean;
}

/**
 * Media Contact Info - renders contact's information
 */
export const ContactInfo: React.FunctionComponent<IProps> = ({
    item,
    showIfContactIsInactive,
    hideHeader,
}) => {
    const contactJobTitle = item.job_title ? <JobTitle item={item} /> : null;
    const isOrganisation = getContactType(item) === 'organisation';
    const contactOrg = item.first_name && item.organisation ?
        <span>{item.organisation}</span> : null;

    return (
        <div className="sd-grid-item__content" x-ms-format-detection="none">
            {
                hideHeader !== true && (
                    <Container gap="large" className="items-start mt-0-5 mb-1">
                        <div
                            style={{
                                borderRadius: '50%',
                                display: 'flex',
                                justifyContent: 'center',
                                alignItems: 'center',
                                flexShrink: 0,
                            }}
                        >
                            <ContactTypeIcon contact={item} size="large" className="text-color-muted" />
                        </div>
                        <div className="d-flex flex-col gap-0-5">
                            <hgroup className="d-flex flex-col gap-0-5">
                                <h3 className="text-md font-semibold line-height-xs" key="contact-name">
                                    <ContactName item={item} />
                                </h3>
                                {contactJobTitle && (
                                    <p className="text-sm text-color-muted line-height-xs m-0" key="contact-job-title">
                                        <span title={item.job_title}>{contactJobTitle}</span>
                                    </p>
                                )}
                                {isOrganisation && (
                                    <span className="text-color-muted line-height-xs m-0">
                                        {gettext('Organisation')}
                                    </span>
                                )}
                            </hgroup>
                            <div className="d-contents" key="contact-org">
                                <span className="text-color-muted line-height-xs">{contactOrg}</span>
                                {!item.is_active && showIfContactIsInactive && (
                                    <span
                                        title="inactive"
                                        className="label label--draft label--hollow pull-right"
                                    >
                                        {gettext('Inactive')}
                                    </span>
                                )}
                            </div>
                        </div>
                    </Container>
                )
            }

            <SimpleList border>
                <SimpleListItem gap="medium">
                    <IconV2 name="mail" size="small" />
                    {!isEmpty(item.contact_email) && (<ItemContainer item={item} field="contact_email" />)}
                </SimpleListItem>

                <SimpleListItem gap="medium">
                    <IconV2 name="phone" size="small" />
                    {!isEmpty(item.contact_phone) && findKey(item.contact_phone, 'number') &&
                        (<ItemContainer item={item} field="contact_phone" />)
                    }
                </SimpleListItem>

                <SimpleListItem gap="medium">
                    <IconV2 name="globe" size="small" />
                    {item.website && (<ItemContainer item={item} field="website" />)}
                </SimpleListItem>

                <SimpleListItem gap="medium">
                    <IconV2 name="smartphone" size="small" />
                    {!isEmpty(item.mobile) && findKey(item.mobile, 'number') &&
                        (<ItemContainer item={item} field="mobile" />)
                    }
                </SimpleListItem>

                <SimpleListItem gap="medium">
                    <IconV2 name="map-pin" size="small" />
                    {item && (<ItemContainer item={item} field="location" />)}
                </SimpleListItem>

                <SimpleListItem gap="medium">
                    <IconV2 name="info" size="small" />
                    {item.notes && (<Notes item={item} />)}
                </SimpleListItem>
            </SimpleList>
        </div>
    );
};
