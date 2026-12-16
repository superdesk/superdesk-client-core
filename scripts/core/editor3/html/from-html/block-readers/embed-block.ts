import {CustomEditor3Entity} from 'core/editor3/constants';
import {IBlockReader} from './types';

export const embedBlockReader: IBlockReader = {
    selector: 'div.embed-block',
    formattingOption: 'embed',
    holdsOwnContent: false,
    read: (element) => {
        const content = element.cloneNode(true) as HTMLElement;
        const descriptionElement = content.lastElementChild;
        const description = descriptionElement?.matches('p.embed-block__description')
            ? descriptionElement.textContent
            : null;

        if (description != null) {
            descriptionElement.remove();
        }

        // Pasting removes media, which can leave nothing to embed
        if (content.innerHTML.trim() === '') {
            return null;
        }

        return {
            entityType: CustomEditor3Entity.EMBED,
            entityData: description == null
                ? {data: {html: content.innerHTML}}
                : {data: {html: content.innerHTML}, description},
        };
    },
};
