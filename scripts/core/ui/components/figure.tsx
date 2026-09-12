import React from 'react';
import PropTypes from 'prop-types';
import {IFigureComponentProps} from 'superdesk-api';
import {IconV2} from 'superdesk-ui-framework/react';

export const Figure: React.StatelessComponent<IFigureComponentProps> = (props) => {
    const editable = props.onRemove != null;

    return (
        <div className={editable ? 'sd-media-carousel__content' : ''}>
            <figure className="item-association item-association--preview" style={{margin: 0, height: 'inherit'}}>
                {editable && (
                    <button className="item-association__remove-item" onClick={() => props.onRemove()}>
                        <IconV2 name="x" />
                    </button>
                )}
                <div className="item-association__image-container">
                    <div className="item-association__image-overlay" />
                    {props.children}
                </div>
            </figure>
            <div className={editable ? 'sd-media-carousel__media-caption' : ''}>{props.caption}</div>
        </div>
    );
};

Figure.propTypes = {
    caption: PropTypes.string,
    onRemove: PropTypes.func,
    children: PropTypes.node,
};
