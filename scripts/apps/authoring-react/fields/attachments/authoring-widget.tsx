import React from 'react';
import {noop} from 'lodash';
import {
    IAttachment,
    IAttachmentsValueOperational,
    IRestApiResponse,
    IArticleSideWidgetComponentType,
} from 'superdesk-api';
import {CC} from 'core/ui/configurable-ui-components';
import {
    editAttachmentInModal,
    uploadAttachments,
} from 'apps/authoring/attachments/AttachmentsWidgetComponent';
import {AttachmentsList} from 'apps/authoring/attachments/AttachmentsList';
import {Button, DropZone, EmptyState} from 'superdesk-ui-framework/react';
import {appConfig} from 'appConfig';
import {gettext, gettextPlural} from 'core/utils';
import {isUploadValid} from 'apps/authoring/attachments/AttachmentsWidget';
import {WithLiveResources} from 'core/with-resources';
import {dispatchCustomEvent} from 'core/get-superdesk-api-implementation';
import {AuthoringWidgetLayout} from 'apps/dashboard/widget-layout';
import {AuthoringWidgetHeading} from 'apps/dashboard/widget-heading';
import {ATTACHMENTS_WIDGET_ID, getWidgetLabel} from '.';
import {attachments as attachmentsAdapter} from '../../field-adapters/attachments';
import {getLoadedAttachments} from './get-loaded-attachments';

/**
 * ID is hardcoded.
 * To handle this case, it would be better to have an option in the UI to allow
 * custom field to work as a widget. In this case, it wouldn't have to have an ID at all,
 * and would instead receive a value and `onChange` function.
 */
const fieldId = 'attachments';

/**
 * The widget is available whether or not the content profile has the attachments field. Without the field,
 * `fieldsData` has no entry for it and is not serialized on save, so the value is kept on the article instead.
 */
function profileHasAttachmentsField(props: IArticleSideWidgetComponentType): boolean {
    return props.fieldsData?.has(fieldId) === true;
}

export function getWidgetAttachments(props: IArticleSideWidgetComponentType): IAttachmentsValueOperational {
    if (profileHasAttachmentsField(props)) {
        return (props.fieldsData.get(fieldId) ?? []) as IAttachmentsValueOperational;
    } else {
        return attachmentsAdapter.retrieveStoredValue(
            props.article,
            props.authoringStorage,
            {},
        ) as IAttachmentsValueOperational;
    }
}

export function setWidgetAttachments(props: IArticleSideWidgetComponentType, val: IAttachmentsValueOperational) {
    if (profileHasAttachmentsField(props)) {
        props.onFieldsDataChange(props.fieldsData.set(fieldId, val));
    } else {
        props.onItemChange(attachmentsAdapter.storeValue(val, props.article, {}, false));
    }
}

export class AuthoringAttachmentsWidget extends React.PureComponent<IArticleSideWidgetComponentType> {
    constructor(props: IArticleSideWidgetComponentType) {
        super(props);

        this.getAttachments = this.getAttachments.bind(this);
        this.setAttachments = this.setAttachments.bind(this);
        this.addAttachments = this.addAttachments.bind(this);
        this.removeAttachment = this.removeAttachment.bind(this);
        this.handleAttachmentUpdated = this.handleAttachmentUpdated.bind(this);
    }

    private getAttachments(): IAttachmentsValueOperational {
        return getWidgetAttachments(this.props);
    }

    private setAttachments(val: IAttachmentsValueOperational) {
        setWidgetAttachments(this.props, val);
    }

    private addAttachments(val: Array<IAttachment>) {
        const attachments = this.getAttachments();

        this.setAttachments(attachments.concat(val.map(({_id}) => ({id: _id}))));
    }

    private removeAttachment(val: IAttachment) {
        const attachments = this.getAttachments();

        this.setAttachments(attachments.filter(({id}) => id !== val._id));
    }

    private removeMissingAttachments(missingIds: Array<IAttachment['_id']>) {
        this.setAttachments(this.getAttachments().filter(({id}) => !missingIds.includes(id)));
    }

    private handleAttachmentUpdated(val: IAttachment) {
        dispatchCustomEvent('attachmentUpdated', val);
    }

    private upload(files: Array<File>, attachmentsCount: number): void {
        uploadAttachments(
            files,
            (filesToCheck) => isUploadValid(filesToCheck, this.props.readOnly, attachmentsCount),
            this.addAttachments,
        );
    }

    private renderDropZone(fill: boolean, attachmentsCount: number): JSX.Element {
        const upload = (files: Array<File>) => this.upload(files, attachmentsCount);

        return (
            <DropZone
                icon
                iconSmall={!fill}
                heading={fill ? gettext('Attach files') : undefined}
                text={gettext('Drag files here or click to browse')}
                canDrop={(event) => event.dataTransfer?.types.includes('Files') === true}
                onDrop={(event) => {
                    upload(Array.from(event.dataTransfer?.files ?? []));
                }}
                onFileSelect={upload}
                multiple
                className={fill ? 'flex-grow' : undefined}
                data-test-id="attach-files"
            />
        );
    }

    render() {
        const {readOnly} = this.props;
        const ids = this.getAttachments().map(({id}) => id);
        const heading = (
            <AuthoringWidgetHeading
                widgetId={ATTACHMENTS_WIDGET_ID}
                widgetName={getWidgetLabel()}
                editMode={false}
            />
        );

        // an extension's own attachments component lays itself out, as before
        if (CC.AuthoringAttachmentsWidget != null) {
            const AttachmentsEditor = CC.AuthoringAttachmentsWidget;

            return (
                <AuthoringWidgetLayout
                    bodyClassName="authoring-widget__body"
                    header={heading}
                    body={(
                        <WithLiveResources resources={[{resource: 'attachments', ids: ids}]}>
                            {([res]: Array<IRestApiResponse<IAttachment>>) => {
                                const attachments = getLoadedAttachments(res);

                                return (
                                    <AttachmentsEditor
                                        attachments={attachments}
                                        addAttachments={this.addAttachments}
                                        removeAttachment={this.removeAttachment}
                                        onAttachmentUpdated={this.handleAttachmentUpdated}
                                        readOnly={readOnly}
                                        isWidget={true}
                                        isUploadValid={(files) => isUploadValid(files, readOnly, attachments.length)}
                                    />
                                );
                            }}
                        </WithLiveResources>
                    )}
                />
            );
        }

        const limitReached = ids.length >= appConfig.attachments_max_files;
        const canUpload = !readOnly && !limitReached;

        if (ids.length < 1) {
            // nothing attached yet: the whole content area is the drop target
            return (
                <AuthoringWidgetLayout
                    bodyClassName="authoring-widget__body"
                    header={heading}
                    body={<React.Fragment />}
                    empty={canUpload ? (
                        <div className="attachments-pane d-flex flex-col flex-grow" data-test-id="attachments-pane">
                            <AttachmentsList
                                attachments={[]}
                                readOnly={readOnly}
                                editAttachment={noop}
                                removeAttachment={noop}
                            />
                            {this.renderDropZone(true, 0)}
                        </div>
                    ) : (
                        <div className="attachments-pane d-flex flex-col flex-grow" data-test-id="attachments-pane">
                            <EmptyState title={gettext('No attachments yet')} illustration="3" />
                        </div>
                    )}
                />
            );
        }

        return (
            <AuthoringWidgetLayout
                bodyClassName="authoring-widget__body"
                header={heading}
                bodyFill
                body={(
                    // the whole body takes drops, not just the footer; it only shows while a file is dragged over
                    <DropZone
                        appearance="plain"
                        canDrop={(event) => event.dataTransfer?.types.includes('Files') === true}
                        onDrop={(event) => {
                            this.upload(Array.from(event.dataTransfer?.files ?? []), ids.length);
                        }}
                        disabled={!canUpload}
                        className="attachments-drop-target flex-grow"
                    >
                        <div className="attachments-pane" data-test-id="attachments-pane">
                            <WithLiveResources resources={[{resource: 'attachments', ids: ids}]}>
                                {([res]: Array<IRestApiResponse<IAttachment>>) => {
                                    const attachments = getLoadedAttachments(res);
                                    const loadedIds = attachments.map(({_id}) => _id);
                                    const missingIds = ids.filter((id) => !loadedIds.includes(id));

                                    return (
                                        <React.Fragment>
                                            <AttachmentsList
                                                attachments={attachments}
                                                readOnly={readOnly}
                                                editAttachment={(attachment) => {
                                                    editAttachmentInModal(attachment, this.handleAttachmentUpdated);
                                                }}
                                                removeAttachment={this.removeAttachment}
                                            />

                                            {
                                                missingIds.length > 0 && (
                                                    <div
                                                        className="d-flex flex-col items-center gap-2 mt-2"
                                                        data-test-id="missing-attachments"
                                                    >
                                                        <p className="text-sm text-color-muted text-center">
                                                            {gettextPlural(
                                                                missingIds.length,
                                                                '1 attached file no longer exists.',
                                                                '{{count}} attached files no longer exist.',
                                                                {count: missingIds.length},
                                                            )}
                                                        </p>

                                                        {
                                                            !readOnly && (
                                                                <Button
                                                                    text={gettextPlural(
                                                                        missingIds.length,
                                                                        'Remove missing file',
                                                                        'Remove missing files',
                                                                    )}
                                                                    size="small"
                                                                    style="hollow"
                                                                    onClick={() => {
                                                                        this.removeMissingAttachments(missingIds);
                                                                    }}
                                                                />
                                                            )
                                                        }
                                                    </div>
                                                )
                                            }
                                        </React.Fragment>
                                    );
                                }}
                            </WithLiveResources>

                            {
                                !readOnly && limitReached && (
                                    <p className="text-sm text-color-muted text-center mt-2">
                                        {gettextPlural(
                                            appConfig.attachments_max_files,
                                            'File limit reached. Only 1 file can be attached.',
                                            'File limit reached. Only {{count}} files can be attached.',
                                            {count: appConfig.attachments_max_files},
                                        )}
                                    </p>
                                )
                            }
                        </div>
                    </DropZone>
                )}

                // once files are attached, more can be added from the footer
                footer={canUpload ? this.renderDropZone(false, ids.length) : undefined}
            />
        );
    }
}
