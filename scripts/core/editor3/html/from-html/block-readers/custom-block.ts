import {sdApi} from 'api';
import {CustomEditor3Entity} from 'core/editor3/constants';
import {IEditor3CustomBlockData} from 'core/editor3/helpers/table';
import {IBlockReader} from './types';

export const customBlockReader: IBlockReader = {
    selector: 'div[data-custom-block-type]',
    formattingOption: 'custom blocks',
    holdsOwnContent: true,
    read: (element, {readCell}) => {
        const vocabulary = sdApi.vocabularies.getAll().get(element.getAttribute('data-custom-block-type'));
        const cell = vocabulary == null ? null : readCell(element.innerHTML.trim());

        if (cell == null) {
            return null;
        }

        const data: IEditor3CustomBlockData = {
            cells: [[cell]],
            numRows: 1,
            numCols: 1,
            withHeader: false,
            vocabularyId: vocabulary._id,
            label: vocabulary.display_name,
        };

        return {entityType: CustomEditor3Entity.CUSTOM_BLOCK, entityData: {data}};
    },
};
