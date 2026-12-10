import React from 'react';
import {ToggleBox} from 'superdesk-ui-framework/react';
import {IArticle, IVocabularyItem} from 'superdesk-api';
import {gettext} from 'core/utils';

interface IProps {
    renditions: IArticle['renditions'];
    cropSizes: Array<IVocabularyItem>;
    wrapper: React.ComponentType;
}

export class ImageCrops extends React.PureComponent<IProps> {
    render() {
        const {renditions, cropSizes} = this.props;

        const Wrapper = this.props.wrapper;

        return (
            <Wrapper>
                <ToggleBox variant="simple" title={gettext('Show/hide crops')} margin="none" circledChevron>
                    <div className="image-crops-container">
                        {
                            cropSizes
                                .map((cropSize, i) => (
                                    <div className="image-crop-card" key={i}>
                                        <div
                                            className="image-crop"
                                            data-test-id="image-crop"
                                            data-test-value={cropSize.name}
                                        >
                                            <img
                                                src={renditions[cropSize.name].href}
                                                className="image-crop--image"
                                            />
                                        </div>

                                        <div className="image-crop--label">{cropSize.name}</div>
                                    </div>
                                ))
                        }
                    </div>
                </ToggleBox>
            </Wrapper>
        );
    }
}
