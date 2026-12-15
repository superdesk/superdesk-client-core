import {CustomEditor3Entity} from 'core/editor3/constants';
import {IBlockReader} from './types';

export const articleEmbedReader: IBlockReader = {
    selector: 'div[data-association-key]',
    formattingOption: 'embed articles',
    holdsOwnContent: true,
    read: (element, {associations}) => {
        const item = associations[element.getAttribute('data-association-key')];

        return item == null ? null : {entityType: CustomEditor3Entity.ARTICLE_EMBED, entityData: {item}};
    },
};
