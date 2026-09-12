import React from 'react';
import {IArticle} from 'superdesk-api';
import {DropZone} from 'core/ui/components';
import ng from 'core/services/ng';
import {gettext} from 'core/utils';
import {getViewImage} from 'core/helpers/item';
import {IconV2} from 'superdesk-ui-framework/react';

interface IProps {
    item: IArticle;
    onChange: (item: IArticle, timeout?: number) => void;
    readOnly?: boolean;
}

const RENDITION_MAPPING = {
    'original': 'thumbnail',
    'viewImage': 'viewImage',
};

export class VideoThumbnailEditor extends React.Component<IProps> {
    handleFiles(files: Array<File>) {
        this.uploadFile(files[0]);
    }

    uploadFile(file: File) {
        const urls = ng.get('urls');
        const upload = ng.get('upload');

        urls.resource('upload')
            .then((uploadURL) =>
                upload.start({
                    method: 'POST',
                    url: uploadURL,
                    data: {media: file},
                }),
            )
            .then(
                (response) => {
                    const {item, onChange} = this.props;
                    const currentRenditions: IArticle['renditions'] = Object.assign(item.renditions ?? {});
                    const renditionsPatch: IArticle['renditions'] = {};

                    Object.keys(RENDITION_MAPPING).forEach((renditionId) => {
                        const rendition = response.data.renditions[renditionId];

                        if (rendition != null) {
                            renditionsPatch[RENDITION_MAPPING[renditionId]] = rendition;
                        }
                    });

                    if (Object.keys(renditionsPatch).length > 0) {
                        onChange({
                            ...item,
                            renditions: {
                                ...currentRenditions,
                                ...renditionsPatch,
                            },
                        }, 10);
                    }
                },
            );
    }

    removeThumbnail() {
        const {item, onChange} = this.props;
        const currentRenditions: IArticle['renditions'] = item.renditions ?? {};
        const renditionsPatch: IArticle['renditions'] = {};

        Object.values(RENDITION_MAPPING).forEach((renditionId) => {
            if (currentRenditions[renditionId] != null) {
                renditionsPatch[renditionId] = null;
            }
        });

        if (Object.keys(renditionsPatch).length > 0) {
            onChange({
                ...item,
                renditions: {
                    ...currentRenditions,
                    ...renditionsPatch,
                },
            }, 10);
        }
    }

    render() {
        const {item} = this.props;
        const thumbnail = getViewImage(item);
        const showFigure = thumbnail != null && thumbnail.mimetype.startsWith('image');
        const readOnly = this.props.readOnly ?? false;

        const content = showFigure
            ? (
                <figure className="item-association item-association--preview" style={{height: 'auto'}}>
                    {
                        !readOnly && (
                            <a
                                className="item-association__remove-item"
                                onClick={(event) => {
                                    event.stopPropagation();
                                    this.removeThumbnail();
                                }}
                            >
                                <IconV2 name="x" />
                            </a>
                        )
                    }

                    <img src={thumbnail.href} title={gettext('Click to replace thumbnail')} />

                    <figcaption
                        style={{
                            border: '1px solid rgba(150, 150, 150, 0.15)',
                            padding: '8px',
                            minHeight: '1.8rem',
                        }}
                    >
                        {gettext('Thumbnail')}
                    </figcaption>
                </figure>
            )
            : (
                <span>{gettext('Select thumbnail')}</span>
            );

        if (readOnly) {
            return (
                <div>
                    {content}
                </div>
            );
        } else {
            return (
                <DropZone
                    label=""
                    className={showFigure ? '' : 'btn btn--hollow btn--small'}
                    fileAccept="image/*"
                    onFileSelect={(files) => this.handleFiles(files)}
                    canDrop={(event) => {
                        return event.dataTransfer.items.length > 0
                            && event.dataTransfer.items[0].type.startsWith('image/');
                    }}
                    onDrop={(event) => {
                        event.preventDefault();
                        this.handleFiles(Array.from(event.dataTransfer.files));
                    }}
                >
                    {content}
                </DropZone>
            );
        }
    }
}
