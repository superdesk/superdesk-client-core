import React from 'react';
import {IconButton} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import {IArticle} from 'superdesk-api';
import {ImageCrops} from './image-crops';
import {sdApi} from 'api';
import {cloneDeep} from 'lodash';
import {editMetadata} from '../edit-metadata';

interface IProps {
    item: IArticle;
    onChange(item: IArticle): void;
    title: JSX.Element;
    removeButton: JSX.Element;
    metadata: JSX.Element;
    paginationBar: JSX.Element;
    descriptionInput: JSX.Element;
    titleInput: JSX.Element;
    showCrops?: boolean;
    readOnly: boolean;
    canRemoveItems: boolean;
    prepareForExternalEditing: (item: IArticle) => IArticle;
}

export class MediaCarouselImage extends React.PureComponent<IProps> {
    constructor(props: IProps) {
        super(props);

        this.edit = this.edit.bind(this);
    }

    edit(mode: 'view' | 'image-edit' | 'crop') {
        editMetadata(this.props.prepareForExternalEditing(this.props.item), mode)
            .then((res) => {
                this.props.onChange(cloneDeep(res));
            });
    }

    render() {
        const {
            item,
            title,
            removeButton,
            metadata,
            paginationBar,
            titleInput,
            descriptionInput,
            readOnly,
            canRemoveItems,
        } = this.props;

        const renditions = item.renditions ?? {};

        const cropSizes =
            sdApi.vocabularies.getAll()
                .get('crop_sizes')
                .items
                .filter((cropSize) => renditions[cropSize.name] != null);

        const showCrops = this.props.showCrops === true && cropSizes.length > 0;

        return (
            <div>
                <div className="field--media--carousel">
                    <img
                        src={item.renditions.viewImage.href}
                        className="field--media--carousel-image"
                        data-test-id="media-carousel-image"
                    />

                    <div className="field--media--carousel-overlay">
                        <div className="d-flex items-center justify-between gap-2">
                            {title}

                            {canRemoveItems ? removeButton : null}
                        </div>

                        {
                            !readOnly && (
                                <div className="d-flex justify-center gap-1">
                                    <IconButton
                                        ariaValue={gettext('Edit metadata')}
                                        icon="pencil"
                                        style="outlineWhite"
                                        size="x-large"
                                        onClick={() => {
                                            this.edit('view');
                                        }}
                                    />

                                    <IconButton
                                        ariaValue={gettext('Edit image')}
                                        icon="switches"
                                        style="outlineWhite"
                                        size="x-large"
                                        onClick={() => {
                                            this.edit('image-edit');
                                        }}
                                    />

                                    <IconButton
                                        ariaValue={gettext('Edit crops')}
                                        icon="crop"
                                        style="outlineWhite"
                                        size="x-large"
                                        onClick={() => {
                                            this.edit('crop');
                                        }}
                                    />
                                </div>
                            )
                        }

                        <div className="d-flex flex-col gap-2">
                            {metadata}
                            {paginationBar}
                        </div>
                    </div>
                </div>

                {
                    (descriptionInput != null || titleInput != null || showCrops === true) && (
                        <div className="field--media--details">
                            {titleInput}
                            {descriptionInput}

                            {
                                showCrops === true && (
                                    <ImageCrops
                                        renditions={renditions}
                                        cropSizes={cropSizes}
                                        wrapper={({children}) => (
                                            <div data-test-id="image-crops">
                                                {children}
                                            </div>
                                        )}
                                    />
                                )
                            }
                        </div>
                    )
                }
            </div>
        );
    }
}
