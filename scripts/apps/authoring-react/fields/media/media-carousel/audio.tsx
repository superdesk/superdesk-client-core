import React from 'react';
import {IArticle} from 'superdesk-api';
import {Button} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import {editMetadata} from '../edit-metadata';
import {filterObject} from 'core/helpers/utils';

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

export class MediaCarouselAudio extends React.PureComponent<IProps> {
    render() {
        const {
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
                    <div className="field--media--carousel-body gap-4">
                        <div className="d-flex items-center justify-between gap-2">
                            {title}
                            {canRemoveItems ? removeButton : null}
                        </div>

                        <div className="d-flex justify-center">
                            <audio controls>
                                {
                                    Object.values(
                                        filterObject(this.props.item.renditions, (value) => value != null),
                                    )
                                        .map(({href}) => (
                                            <source key={href} src={href} />
                                        ))
                                }
                            </audio>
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

                    <div className="d-flex justify-end">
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
