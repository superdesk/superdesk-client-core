import React from 'react';
import {VideoComponent} from 'core/ui/components/video';
import {IArticle} from 'superdesk-api';
import {VideoThumbnailEditor} from 'apps/authoring/authoring/components/video-thumbnail-editor';
import {Button} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import {editMetadata} from '../edit-metadata';

interface IProps {
    item: IArticle;
    onChange(item: IArticle): void;
    title: JSX.Element;
    removeButton: JSX.Element;
    metadata: JSX.Element;
    paginationBar: JSX.Element;
    titleInput: JSX.Element;
    descriptionInput: JSX.Element;
    readOnly: boolean;
    canRemoveItems: boolean;
    prepareForExternalEditing: (item: IArticle) => IArticle;
}

export class MediaCarouselVideo extends React.PureComponent<IProps> {
    render() {
        const {
            item,
            title,
            removeButton,
            metadata,
            paginationBar,
            titleInput,
            descriptionInput,
            canRemoveItems,
        } = this.props;

        return (
            <div>
                <div className="field--media--carousel">
                    <div className="field--media--carousel-body">
                        <div className="d-flex items-center justify-between gap-2">
                            {title}
                            {canRemoveItems ? removeButton : null}
                        </div>

                        <div>
                            <VideoComponent item={item} width="100%" />
                        </div>

                        <div className="d-flex flex-col gap-2">
                            {metadata}
                            {paginationBar}
                        </div>
                    </div>
                </div>

                <div className="field--media--details">
                    {titleInput}
                    {descriptionInput}

                    <div className="d-flex items-center justify-between gap-2">
                        <VideoThumbnailEditor
                            item={item}
                            onChange={(item) => {
                                this.props.onChange(item);
                            }}
                            readOnly={this.props.readOnly}
                        />

                        <Button
                            text={gettext('Edit metadata')}
                            style="hollow"
                            size="small"
                            disabled={this.props.readOnly}
                            onClick={() => {
                                editMetadata(this.props.prepareForExternalEditing(this.props.item), 'view')
                                    .then((item) => {
                                        this.props.onChange(item);
                                    });
                            }}
                        />
                    </div>
                </div>
            </div>
        );
    }
}
