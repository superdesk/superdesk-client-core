import {CustomEditor3Entity} from 'core/editor3/constants';
import {MULTI_LINE_QUOTE_CLASS} from 'core/editor3/components/multi-line-quote/MultiLineQuote';
import {IEditor3TableData} from 'core/editor3/helpers/table';
import {IBlockReader} from './types';

export const multiLineQuoteReader: IBlockReader = {
    // A getter, because the component module imports this one back (through the store)
    get selector() {
        return `div.${MULTI_LINE_QUOTE_CLASS}`;
    },
    formattingOption: 'multi-line quote',
    read: (element, {readCell}) => {
        const html = element.innerHTML.trim();
        const cell = readCell(html);

        if (cell == null) {
            return null;
        }

        const data: IEditor3TableData = {
            cells: html === '' ? [[]] : [[cell]],
            numRows: 1,
            numCols: 1,
            withHeader: false,
        };

        return {entityType: CustomEditor3Entity.MULTI_LINE_QUOTE, entityData: {data}};
    },
};
