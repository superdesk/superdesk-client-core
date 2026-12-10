import * as React from 'react';
import {showModal} from '@sourcefabric/common';
import {IAttachment} from 'superdesk-api';
import {attachmentsApi} from './attachmentsService';
import {gettext} from 'core/utils';
import {attachmentIcon, filesize} from 'core/ui/ui';
import {notify} from 'core/notify/notify';
import {
    Button,
    ButtonGroup,
    FormGroupItem,
    FormGroupV2,
    FormLayout,
    IconButton,
    IconV2,
    Input,
    Modal,
    Switch,
} from 'superdesk-ui-framework/react';
import {noop} from 'lodash';

interface IProps {
    files: Array<File>;
    closeModal(): void;
    onUploaded(attachments: Array<IAttachment>): void;
}

interface IUploadItem {
    // stable across removals; two picked files can share a name
    id: number;
    file: File;
    meta: {
        title: string;
        description: string;
        internal: boolean;
    };
    progress: number;
}

interface IState {
    saving: boolean;
    items: Array<IUploadItem>;
}

function isComplete(item: IUploadItem): boolean {
    return item.meta.title.trim().length > 0 && item.meta.description.trim().length > 0;
}

export class UploadAttachmentsModal extends React.PureComponent<IProps, IState> {
    constructor(props: IProps) {
        super(props);

        this.state = {
            saving: false,
            items: this.props.files.map((file, index) => ({
                id: index,
                file: file,
                meta: {
                    title: '',
                    description: '',
                    internal: false,
                },
                progress: 0,
            })),
        };

        this.save = this.save.bind(this);
    }

    updateItem(id: number, update: (item: IUploadItem) => IUploadItem) {
        this.setState((prevState) => ({
            items: prevState.items.map((item) => item.id === id ? update(item) : item),
        }));
    }

    updateItemMeta<K extends keyof IUploadItem['meta']>(id: number, field: K, value: IUploadItem['meta'][K]) {
        this.updateItem(id, (item) => ({...item, meta: {...item.meta, [field]: value}}));
    }

    uploadFile(item: IUploadItem): Promise<IAttachment> {
        return attachmentsApi.upload(
            {
                title: item.meta.title,
                description: item.meta.description,
                internal: item.meta.internal,
            } as IAttachment,
            item.file,
            (progress) => {
                if (progress.lengthComputable) {
                    const percent = (progress.loaded / progress.total) * 100;

                    this.updateItem(item.id, (_item) => ({..._item, progress: percent}));
                }
            },
        );
    }

    save() {
        this.setState({saving: true});

        Promise.all(this.state.items.map((item) => this.uploadFile(item)))
            .then((attachments) => {
                this.props.onUploaded(attachments);
                this.props.closeModal();
            })
            .catch(() => {
                notify.error(gettext('The files could not be uploaded. Please try again.'));
                this.setState((prevState) => ({
                    saving: false,
                    items: prevState.items.map((item) => ({...item, progress: 0})),
                }));
            });
    }

    removeItem(id: number) {
        const items = this.state.items.filter((item) => item.id !== id);

        if (items.length === 0) {
            this.props.closeModal();
        } else {
            this.setState({items});
        }
    }

    render() {
        const {saving, items} = this.state;
        const canUpload = !saving && items.length > 0 && items.every(isComplete);

        return (
            <Modal
                visible
                size="x-large"
                position="center"
                onHide={saving ? noop : this.props.closeModal}
                headerTemplate={gettext('Attach files')}
                data-test-id="attach-files-modal"
                footerTemplate={(
                    <div className="d-flex items-center justify-between gap-2 flex-grow">
                        <span className="sd-text--muted">{gettext('* fields are required')}</span>
                        <ButtonGroup align="end">
                            <Button
                                text={gettext('Cancel')}
                                type="default"
                                onClick={this.props.closeModal}
                                disabled={saving}
                                data-test-id="cancel"
                            />
                            <Button
                                text={gettext('Upload')}
                                type="primary"
                                onClick={this.save}
                                disabled={!canUpload}
                                isLoading={saving}
                                data-test-id="upload"
                            />
                        </ButtonGroup>
                    </div>
                )}
            >
                <ul className="upload-attachments">
                    {items.map((item) => (
                        <li
                            key={item.id}
                            className="upload-attachments__card"
                            data-test-id="upload-attachment"
                            data-test-value={item.file.name}
                        >
                            <div className="upload-attachments__media" data-test-id="file-preview">
                                <IconV2 name={attachmentIcon(item.file.type)} size="large" />
                                <span
                                    className="upload-attachments__filename"
                                    title={item.file.name}
                                    data-test-id="filename"
                                >
                                    {item.file.name}
                                </span>
                                <span className="upload-attachments__filesize" data-test-id="filesize">
                                    {filesize(item.file.size)}
                                </span>
                                <span className="upload-attachments__remove" data-test-id="remove-file">
                                    <IconButton
                                        iconV2="circle-x"
                                        ariaValue={gettext('Remove {{name}}', {name: item.file.name})}
                                        disabled={saving}
                                        onClick={() => this.removeItem(item.id)}
                                    />
                                </span>
                                {item.progress > 0 && (
                                    <div
                                        className="upload-attachments__progress"
                                        role="progressbar"
                                        aria-valuemin={0}
                                        aria-valuemax={100}
                                        aria-valuenow={Math.round(item.progress)}
                                    >
                                        <div
                                            className="upload-attachments__progress-bar"
                                            style={{width: `${item.progress}%`}}
                                        />
                                    </div>
                                )}
                            </div>
                            <div className="upload-attachments__body">
                                <FormLayout spaces="compact">
                                    <FormGroupV2>
                                        <FormGroupItem>
                                            <Input
                                                type="text"
                                                label={gettext('Title')}
                                                required={true}
                                                value={item.meta.title}
                                                onChange={(value) => {
                                                    this.updateItemMeta(item.id, 'title', value);
                                                }}
                                                disabled={saving}
                                                data-test-id="title"
                                            />
                                        </FormGroupItem>
                                    </FormGroupV2>
                                    <FormGroupV2>
                                        <FormGroupItem>
                                            <Input
                                                type="text"
                                                label={gettext('Description')}
                                                required={true}
                                                value={item.meta.description}
                                                onChange={(value) => {
                                                    this.updateItemMeta(item.id, 'description', value);
                                                }}
                                                disabled={saving}
                                                data-test-id="description"
                                            />
                                        </FormGroupItem>
                                    </FormGroupV2>
                                    <FormGroupV2>
                                        <FormGroupItem>
                                            <Switch
                                                label={{content: gettext('Internal')}}
                                                value={item.meta.internal}
                                                onChange={(value) => {
                                                    this.updateItemMeta(item.id, 'internal', value);
                                                }}
                                                disabled={saving}
                                            />
                                        </FormGroupItem>
                                    </FormGroupV2>
                                </FormLayout>
                            </div>
                        </li>
                    ))}
                </ul>
            </Modal>
        );
    }
}

export function showUploadAttachmentsModal(props: Omit<IProps, 'closeModal'>) {
    showModal(({closeModal}) => (
        <UploadAttachmentsModal
            closeModal={closeModal}
            {...props}
        />
    ));
}
