/* eslint-disable react/no-multi-comp */
import * as React from 'react';
import classNames from 'classnames';

import {attachmentIcon, FilesizeFilter} from 'core/ui/ui';
import {IconV2} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import {IArticle, IAttachment} from 'superdesk-api';
import {WithAttachments} from 'apps/authoring/attachments/AttachmentsWrapper';

interface IAttachmentItemProps {
    attachment: IAttachment;
    selected: boolean;
    onClick: (attachment: IAttachment) => void;
}

export class AttachmentItem extends React.PureComponent<IAttachmentItemProps> {
    render() {
        const {attachment} = this.props;
        const filesize = FilesizeFilter()(attachment.media.length);

        const className = classNames('sd-list-item', {
            'sd-list-item--active': this.props.selected,
        });

        return (
            <div
                key={attachment._id}
                className={className}
                onClick={() => this.props.onClick(attachment)}
                data-test-id="link-attachment-item"
                data-test-value={attachment.title}
            >
                <div className="sd-list-item__column sd-list-item__column--no-border">
                    <IconV2 name={attachmentIcon(attachment.mimetype)} size="medium" />
                </div>
                <div className="sd-list-item__column sd-list-item__column--grow">
                    <div className="sd-list-item__row">
                        <h4>{attachment.title}</h4>
                    </div>
                    <div className="sd-list-item__row">
                        <h5>{attachment.filename} ({filesize})</h5>
                    </div>
                    <div className="sd-list-item__row description">
                        {attachment.description}
                    </div>
                </div>
            </div>
        );
    }
}

interface IProps {
    item: IArticle;
    selected: string;
    onClick: (attachment: IAttachment) => void;
}

export class AttachmentList extends React.PureComponent<IProps> {
    render() {
        return (
            <WithAttachments item={this.props.item}>
                {(allAttachments) => {
                    if (allAttachments.length === 0) {
                        return null; // wait for attachments
                    }

                    const publicAttachments = allAttachments.filter(({internal}) => !internal);

                    if (publicAttachments.length > 0) {
                        return (
                            <div>
                                {
                                    publicAttachments
                                        .map((attachment) => (
                                            <AttachmentItem
                                                key={`attachment-${attachment._id}`}
                                                attachment={attachment}
                                                selected={attachment._id === this.props.selected}
                                                onClick={this.props.onClick}
                                            />
                                        ))
                                }
                            </div>
                        );
                    } else {
                        return (
                            <p style={{padding: 20, margin: 0}}>
                                {gettext(
                                    'There are no public attachments yet. '
                                    + 'Upload some first using Attachments widget.',
                                )}
                            </p>
                        );
                    }
                }}
            </WithAttachments>
        );
    }
}
