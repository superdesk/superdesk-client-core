import * as React from 'react';
import classNames from 'classnames';
import {IAttachment} from 'superdesk-api';
import {gettext} from 'core/utils';
import {filesize, attachmentIcon} from 'core/ui/ui';
import {attachmentsApi} from './attachmentsService';
import {BoxedListItem, BoxedListContentRow, IconButton, IconV2, Label} from 'superdesk-ui-framework/react';

interface IProps {
    attachment: IAttachment;
    readOnly: boolean;

    editAttachment: (attachment: IAttachment) => void;
    removeAttachment: (attachment: IAttachment) => void;

    // for the difference view, which colours the cell behind the item
    noBackground?: boolean;
}

/**
 * The e2e page object addresses each part of a row by `data-test-id` plus the attachment title in
 * `data-test-value`. `IconButton` and `Label` take no `data-test-value`, so a span carries both.
 */
export class AttachmentsListItem extends React.PureComponent<IProps> {
    render() {
        const {attachment, readOnly, editAttachment, removeAttachment, noBackground} = this.props;

        return (
            <BoxedListItem
                density="comfortable"
                className={classNames({'attachments-list__item--plain': noBackground === true})}
                media={(
                    <span title={attachment.mimetype} className="d-flex">
                        <IconV2 name={attachmentIcon(attachment.mimetype)} size="medium" />
                    </span>
                )}
                actions={(
                    <React.Fragment>
                        <span data-test-id="attachment-download" data-test-value={attachment.title}>
                            <IconButton
                                iconV2="download"
                                ariaValue={gettext('Download')}
                                size="small"
                                onClick={() => attachmentsApi.download(attachment)}
                            />
                        </span>

                        {
                            readOnly === true ? null : (
                                <span data-test-id="attachment-edit" data-test-value={attachment.title}>
                                    <IconButton
                                        iconV2="pencil"
                                        ariaValue={gettext('Edit')}
                                        size="small"
                                        onClick={() => editAttachment(attachment)}
                                    />
                                </span>
                            )
                        }

                        {
                            readOnly === true ? null : (
                                <span data-test-id="attachment-remove" data-test-value={attachment.title}>
                                    <IconButton
                                        iconV2="trash-2"
                                        ariaValue={gettext('Remove')}
                                        size="small"
                                        onClick={() => removeAttachment(attachment)}
                                    />
                                </span>
                            )
                        }
                    </React.Fragment>
                )}
            >
                <BoxedListContentRow>
                    <span
                        className="font-medium text-ellipsis"
                        title={attachment.title}
                        data-test-id="attachment-title"
                        data-test-value={attachment.title}
                    >
                        {attachment.title}
                    </span>
                </BoxedListContentRow>

                <BoxedListContentRow>
                    <span
                        className="text-sm text-color-muted text-ellipsis"
                        title={attachment.filename}
                        data-test-id="attachment-filename"
                        data-test-value={attachment.title}
                    >
                        {attachment.filename} {`(${filesize(attachment.media.length)})`}
                    </span>
                </BoxedListContentRow>

                {
                    (attachment.description ?? '').length < 1 ? null : (
                        <BoxedListContentRow>
                            <span
                                className="text-sm"
                                data-test-id="attachment-description"
                                data-test-value={attachment.title}
                            >
                                {attachment.description}
                            </span>
                        </BoxedListContentRow>
                    )
                }

                {
                    attachment.internal === true && (
                        <BoxedListContentRow>
                            <span data-test-id="attachment-internal-label" data-test-value={attachment.title}>
                                <Label text={gettext('Internal')} type="warning" style="translucent" />
                            </span>
                        </BoxedListContentRow>
                    )
                }
            </BoxedListItem>
        );
    }
}
