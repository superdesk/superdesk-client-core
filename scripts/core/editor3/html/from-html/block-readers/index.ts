import {IBlockReader, IBlockReaderContext, IReadBlock} from './types';
import {articleEmbedReader} from './article-embed';
import {embedBlockReader} from './embed-block';
import {multiLineQuoteReader} from './multi-line-quote';
import {customBlockReader} from './custom-block';

export type {IBlockReaderContext, IReadBlock} from './types';

export const READ_BLOCK_PREFIX = 'BLOCK_READ_';

const blockReaders: Array<IBlockReader> = [
    articleEmbedReader,
    embedBlockReader,
    multiLineQuoteReader,
    customBlockReader,
];

/**
 * Replaces each element editor3's HTML writer wraps an atomic block in with a
 * `<figure>BLOCK_READ_<n></figure>` placeholder, and returns the blocks read, n being the index.
 * Outer elements are read first, so whatever an embedded article's body holds stays in that article.
 * When `formattingOptions` is set, only the blocks they allow are read.
 */
export function readBlocks(
    root: HTMLElement,
    context: IBlockReaderContext,
    formattingOptions?: Array<string>,
): Array<IReadBlock> {
    const readers = formattingOptions == null
        ? blockReaders
        : blockReaders.filter(({formattingOption}) => formattingOptions.includes(formattingOption));
    const blocks: Array<IReadBlock> = [];

    if (readers.length === 0) {
        return blocks;
    }

    root.querySelectorAll<HTMLElement>(readers.map(({selector}) => selector).join(',')).forEach((element) => {
        const isInsideReadBlock = !root.contains(element);

        // Writer output never sits in a table or figure, which the existing path reads whole. That includes
        // Draft's own editor markup, which pastes from another window carry, as its atomic blocks are figures.
        const isNotWriterOutput = element.closest('table, figure') != null;

        if (isInsideReadBlock || isNotWriterOutput) {
            return;
        }

        const reader = readers.find(({selector}) => element.matches(selector));
        const block = reader.read(element, context);

        if (block == null) {
            reader.onUnresolved?.(element);
            return;
        }

        const placeholder = document.createElement('figure');

        placeholder.textContent = READ_BLOCK_PREFIX + blocks.length;
        blocks.push(block);
        element.replaceWith(placeholder);
    });

    return blocks;
}
