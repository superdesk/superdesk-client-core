import {CustomEditor3Entity} from 'core/editor3/constants';
import {IBlockReader} from './types';

export const embedBlockReader: IBlockReader = {
    selector: 'div.embed-block',
    formattingOption: 'embed',
    read: (element) => {
        const content = element.cloneNode(true) as HTMLElement;
        const descriptionElement = content.lastElementChild;

        if (descriptionElement?.matches('p.embed-block__description')) {
            descriptionElement.remove();

            return {
                entityType: CustomEditor3Entity.EMBED,
                entityData: {data: {html: content.innerHTML}, description: descriptionElement.textContent},
            };
        }

        return {entityType: CustomEditor3Entity.EMBED, entityData: {data: {html: content.innerHTML}}};
    },
};
