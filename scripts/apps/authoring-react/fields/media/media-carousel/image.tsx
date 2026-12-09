import React from 'react';
import {IconButton} from 'superdesk-ui-framework/react';
import {Spacer} from 'core/ui/components/Spacer';
import {gettext} from 'core/utils';
import {IArticle} from 'superdesk-api';
import {ImageCrops} from './image-crops';
import {mediaDetailsPadding} from '../constants';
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
                    <div style={{display: 'flex', width: '100%', justifyContent: 'center'}}>
                        <img
                            src={item.renditions.viewImage.href}
                            className="field--media--carousel-image"
                            data-test-id="media-carousel-image"
                        />
                    </div>

                    <div className="field--media--carousel-overlay">
                        <Spacer v gap="8" justifyContent="space-between" noWrap style={{height: '100%'}}>
                            <Spacer h gap="16" justifyContent="space-between" noWrap>
                                {title}

                                {canRemoveItems ? removeButton : null}
                            </Spacer>

                            {
                                !readOnly && (
                                    <div style={{display: 'flex', width: '100%', justifyContent: 'center'}}>
                                        <Spacer h gap="8" noGrow>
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
                                        </Spacer>
                                    </div>
                                )
                            }

                            <Spacer v gap="16" noWrap>
                                {metadata}
                                {paginationBar}
                            </Spacer>
                        </Spacer>
                    </div>
                </div>

                {
                    (descriptionInput != null || titleInput != null || showCrops === true) && (
                        <div style={{padding: mediaDetailsPadding}}>
                            <Spacer v gap="16" noWrap>
                                {
                                    titleInput != null && (
                                        <div style={{width: '100%'}}>{titleInput}</div>
                                    )
                                }

                                {
                                    descriptionInput != null && (
                                        <div style={{width: '100%'}}>{descriptionInput}</div>
                                    )
                                }

                                {
                                    showCrops === true && (
                                        <ImageCrops
                                            renditions={renditions}
                                            cropSizes={cropSizes}
                                            wrapper={({children}) => (
                                                <div style={{width: '100%'}} data-test-id="image-crops">
                                                    {children}
                                                </div>
                                            )}
                                        />
                                    )
                                }
                            </Spacer>
                        </div>
                    )
                }
            </div>
        );
    }
}
