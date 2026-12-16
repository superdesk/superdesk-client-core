import {RawDraftContentState} from 'draft-js';
import {RICH_FORMATTING_OPTION} from 'superdesk-api';
import {CustomEditor3Entity} from 'core/editor3/constants';

export interface IBlockReaderContext {
    associations: {[key: string]: any};

    /**
     * Reads the HTML the writer outputs for the single cell of a table-like block.
     * Returns null when it holds atomic blocks, which such a cell can't.
     */
    readCell(html: string): RawDraftContentState | null;
}

export interface IReadBlock {
    entityType: CustomEditor3Entity;
    entityData: object;
}

/**
 * Reads back one kind of atomic block from the markup `AtomicBlockParser` writes for it.
 */
export interface IBlockReader {
    /**
     * Matches the element the writer wraps the block in.
     */
    selector: string;

    /**
     * Pasting only reads the block into fields that allow this option.
     */
    formattingOption: RICH_FORMATTING_OPTION;

    /**
     * Whether the block holds editor3 content of its own, whose media keys start from `editor_0`
     * apart from the host's.
     */
    holdsOwnContent: boolean;

    /**
     * Returns null when the block can't be rebuilt. The element is then read as plain HTML.
     */
    read(element: HTMLElement, context: IBlockReaderContext): IReadBlock | null;
}
