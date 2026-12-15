import {CustomEditor3Entity} from 'core/editor3/constants';
import {IBlockReader} from './types';

const MEDIA_EMBED_START = /^ EMBED START (Image|Video|Audio) {id: "[^"]+"} $/;

export const articleEmbedReader: IBlockReader = {
    selector: 'div[data-association-key]',
    formattingOption: 'embed articles',
    read: (element, {associations}) => {
        const item = associations[element.getAttribute('data-association-key')];

        return item == null ? null : {entityType: CustomEditor3Entity.ARTICLE_EMBED, entityData: {item}};
    },

    // The ids of the media in an embedded article's body are its own, so they must not be looked up in
    // the host's associations. Without the id that media is read as an embed.
    onUnresolved: (element) => {
        const comments = document.createTreeWalker(element, NodeFilter.SHOW_COMMENT);

        while (comments.nextNode()) {
            const comment = comments.currentNode as Comment;
            const mediaType = comment.data.match(MEDIA_EMBED_START)?.[1];

            if (mediaType != null) {
                comment.data = ` EMBED START ${mediaType} `;
            }
        }
    },
};
