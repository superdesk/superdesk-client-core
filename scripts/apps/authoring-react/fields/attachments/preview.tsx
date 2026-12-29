import React from 'react';
import {noop} from 'lodash';
import {
    IAttachment,
    IPreviewComponentProps,
    IRestApiResponse,
    IAttachmentsValueOperational,
    IAttachmentsConfig,
} from 'superdesk-api';
import {CC} from 'core/ui/configurable-ui-components';
import {AttachmentsWidgetComponent} from 'apps/authoring/attachments/AttachmentsWidgetComponent';
import {WithLiveResources} from 'core/with-resources';
import {getLoadedAttachments} from './get-loaded-attachments';

type IProps = IPreviewComponentProps<IAttachmentsValueOperational, IAttachmentsConfig>;

export class Preview extends React.PureComponent<IProps> {
    render() {
        if (this.props.value == null || this.props.value.length < 1) {
            return null;
        }

        const ids = (this.props.value ?? []).map(({id}) => id);

        const AttachmentsEditor = CC.AuthoringAttachmentsWidget != null ?
            CC.AuthoringAttachmentsWidget :
            AttachmentsWidgetComponent;

        return (
            <WithLiveResources resources={[{resource: 'attachments', ids: ids}]}>
                {([res]: Array<IRestApiResponse<IAttachment>>) => {
                    const attachments = getLoadedAttachments(res);

                    return (
                        <AttachmentsEditor
                            attachments={attachments}
                            addAttachments={noop}
                            removeAttachment={noop}
                            onAttachmentUpdated={noop}
                            readOnly={true}
                            isWidget={false}
                            isUploadValid={() => false}
                        />
                    );
                }}
            </WithLiveResources>
        );
    }
}
