/* eslint-disable react/no-multi-comp */

import * as React from 'react';

import {AttachmentsList} from './AttachmentsList';
import {AttachmentsEditorModal} from './AttachmentsEditorModal';

import {showModal} from '@sourcefabric/common';

import {gettext} from 'core/utils';
import {IAttachment, IAttachmentsWidgetProps} from 'superdesk-api';
import {appConfig} from 'appConfig';

import {attachmentsApi} from './attachmentsService';
import {showUploadAttachmentsModal} from './UploadAttachmentsModal';
import {DropZone, IconV2} from 'superdesk-ui-framework/react';

/**
 * Opens the upload dialog for files picked or dropped, if they may be attached. Shared with the
 * authoring-react widget, which lays out the list and the drop zone itself.
 */
export function uploadAttachments(
    files: Array<File>,
    isUploadValid: IAttachmentsWidgetProps['isUploadValid'],
    addAttachments: IAttachmentsWidgetProps['addAttachments'],
): void {
    if (isUploadValid(files) === true) {
        showUploadAttachmentsModal({
            files: files,
            onUploaded: (attachments: Array<IAttachment>) => {
                addAttachments(attachments);
            },
        });
    }
}

export function editAttachmentInModal(
    attachment: IAttachment,
    onAttachmentUpdated: IAttachmentsWidgetProps['onAttachmentUpdated'],
): void {
    showModal(({closeModal}) => (
        <AttachmentsEditorModal
            closeEdit={closeModal}
            attachment={attachment}
            saveAttachment={(original, updates) => {
                attachmentsApi.save(original, updates)
                    .then((updated) => {
                        onAttachmentUpdated(updated);
                        closeModal();
                    });
            }}
        />
    ));
}

export class AttachmentsWidgetComponent extends React.PureComponent<IAttachmentsWidgetProps> {
    fileInputNode: React.RefObject<HTMLInputElement>;

    constructor(props: IAttachmentsWidgetProps) {
        super(props);

        this.fileInputNode = React.createRef<HTMLInputElement>();

        this.showFileUploadModal = this.showFileUploadModal.bind(this);
        this.onAddFiles = this.onAddFiles.bind(this);
        this.onDragFiles = this.onDragFiles.bind(this);
        this.onDropFiles = this.onDropFiles.bind(this);
        this.editAttachment = this.editAttachment.bind(this);
    }

    showFileUploadModal() {
        if (this.fileInputNode.current != null) {
            this.fileInputNode.current.click();
        }
    }

    onAddFiles(event: React.ChangeEvent<HTMLInputElement>) {
        event.preventDefault();
        this.showUploadModal(Array.from(event.target.files ?? []));
        event.target.value = null; // reset to allow selecting same file again
    }

    onDragFiles(event: React.DragEvent<HTMLDivElement>) {
        // Prevents Browser default action, such as open in new tab
        event.preventDefault();
    }

    onDropFiles(event: React.DragEvent<HTMLDivElement>) {
        event.preventDefault();
        this.showUploadModal(Array.from(event.dataTransfer.files));
    }

    showUploadModal(files: Array<File>) {
        uploadAttachments(files, this.props.isUploadValid, this.props.addAttachments);
    }

    editAttachment(attachment: IAttachment) {
        editAttachmentInModal(attachment, this.props.onAttachmentUpdated);
    }

    render() {
        const showUpload = this.props.attachments.length < appConfig.attachments_max_files && !this.props.readOnly;

        return (
            <div
                className="attachments-pane"
                onDragOver={this.onDragFiles}
                onDrop={this.onDropFiles}
                data-test-id="attachments-pane"
            >
                <AttachmentsList
                    attachments={this.props.attachments}
                    readOnly={this.props.readOnly}
                    editAttachment={this.editAttachment}
                    removeAttachment={this.props.removeAttachment}
                />

                {!(showUpload && this.props.isWidget === true) ? null : (
                    // angular's widget pins this wrapper to the bottom of the pane
                    <div className="attach-indicator">
                        <DropZone
                            icon
                            iconSmall
                            text={gettext('Drag files here or click to browse')}
                            canDrop={(event) => event.dataTransfer?.types.includes('Files') === true}
                            onDrop={(event) => {
                                this.showUploadModal(Array.from(event.dataTransfer?.files ?? []));
                            }}
                            onFileSelect={(files) => {
                                this.showUploadModal(files);
                            }}
                            multiple
                            data-test-id="attach-files"
                        />
                    </div>
                )}

                {!(showUpload && this.props.isWidget === false) ? null : (
                    <button
                        className="item-association"
                        disabled={this.props.readOnly}
                        onClick={this.showFileUploadModal}
                        data-test-id="attach-files"
                    >
                        <div className="subtext">
                            <IconV2 name="paperclip" size="medium" className="opacity-50" />
                            <span className="text-center">
                                {gettext('Drag one or more files here to upload them, or just click here.')}
                            </span>
                        </div>
                    </button>
                )}

                <input
                    type="file"
                    ref={this.fileInputNode}
                    onChange={this.onAddFiles}
                    multiple={true}
                    style={{visibility: 'hidden'}}
                />
            </div>
        );
    }
}
