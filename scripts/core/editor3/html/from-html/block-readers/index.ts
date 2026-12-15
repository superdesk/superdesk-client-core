import {RICH_FORMATTING_OPTION} from 'superdesk-api';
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
 * Matches every element a block reader reads.
 */
export const BLOCK_MARKUP_SELECTOR = blockReaders.map(({selector}) => selector).join(',');

const MEDIA_EMBED_START = /^ EMBED START (Image|Video|Audio) {id: "[^"]+"} $/;

/**
 * Media in a block that holds its own content is keyed apart from the host's, so its keys must not be
 * looked up in the host's associations. Without the key that media is read as an embed.
 */
function removeMediaKeys(element: HTMLElement): void {
    const comments = document.createTreeWalker(element, NodeFilter.SHOW_COMMENT);

    while (comments.nextNode()) {
        const comment = comments.currentNode as Comment;
        const mediaType = comment.data.match(MEDIA_EMBED_START)?.[1];

        if (mediaType != null) {
            comment.data = ` EMBED START ${mediaType} `;
        }
    }
}

/**
 * Replaces each element editor3's HTML writer wraps an atomic block in with a
 * `<figure>BLOCK_READ_<n></figure>` placeholder, and returns the blocks read, n being the index.
 * Outer elements are read first, so whatever an embedded article's body holds stays in that article.
 * Unclosed elements and those a reader can't rebuild are left in place, to be read as plain HTML.
 * When `allowedFormattingOptions` is set, only the blocks they allow are read.
 */
export function readBlocks(
    root: HTMLElement,
    context: IBlockReaderContext,
    unclosedElements: Array<Element>,
    allowedFormattingOptions?: Array<RICH_FORMATTING_OPTION>,
): Array<IReadBlock> {
    const readers = allowedFormattingOptions == null
        ? blockReaders
        : blockReaders.filter(({formattingOption}) => allowedFormattingOptions.includes(formattingOption));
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
        const block = unclosedElements.includes(element) ? null : reader.read(element, context);

        if (block == null) {
            // An unclosed block also holds the host content after it, whose media can't be told apart from its
            // own. A host picture read as an embed is a lesser loss than the host's picture shown in its place.
            if (reader.holdsOwnContent) {
                removeMediaKeys(element);
            }

            return;
        }

        const placeholder = document.createElement('figure');

        placeholder.textContent = READ_BLOCK_PREFIX + blocks.length;
        blocks.push(block);
        element.replaceWith(placeholder);
    });

    return blocks;
}
