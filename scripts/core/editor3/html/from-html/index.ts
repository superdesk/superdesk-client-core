import {List, OrderedSet, fromJS} from 'immutable';
import {omitBy} from 'lodash';
import docsSoap from 'docs-soap';

import {
    ContentBlock,
    CharacterMetadata,
    Entity,
    ContentState,
    convertFromHTML,
    convertToRaw,
    Modifier,
    SelectionState,
} from 'draft-js';
import type {IArticle, RICH_FORMATTING_OPTION} from 'superdesk-api';
import {CustomEditor3Entity} from 'core/editor3/constants';
import {customEditorTagStyleMap, CUSTOM_EDITOR_TAG_ATTR} from '../../components/customStyleMap';
import {BLOCK_MARKUP_SELECTOR, IReadBlock, READ_BLOCK_PREFIX, readBlocks} from './block-readers';

interface IStyleRange {
    styleName: string;
    start: number;
    end: number;
}

interface ITextRange {
    start: number;
    end: number;
}

// Private Use Unicode characters used as markers during HTML→ContentState conversion.
// These survive DraftJS's convertFromHTML as plain text, letting us track inline style ranges.
const TAG_OPEN = '\uE000'; // precedes style name
const TAG_SEP = '\uE001'; // separates style name from content
const TAG_CLOSE = '\uE002'; // follows content
const TAG_REGEX = new RegExp(`${TAG_OPEN}([^${TAG_SEP}]+)${TAG_SEP}([^${TAG_OPEN}]*)${TAG_CLOSE}`, 'g');

const EMBED_COMMENTS = /(<!-- EMBED START.*?-->)([\s\S]*?)<!-- EMBED END.*?-->/g;
const MEDIA_EMBED_START = /^<!-- EMBED START (?:Image|Video|Audio) {id: "([^"]+)"} -->$/;
const END_OF_HTML_MARKER = 'editor3-end-of-html';
const BODY_MEDIA_KEY_PREFIX = 'editor_';

/**
 * Matches a single CSS property on a pasted <span>. Holds the camelCase property
 * name and a set of accepted values (raw CSS string + browser-computed variants).
 * Multiple accepted values account for browser differences: Firefox preserves CSS
 * variables in clipboard HTML while Chrome resolves them to computed values.
 */
export interface ICssPropertyMatcher {
    property: string;
    acceptedValues: Set<string>;
}

/**
 * Identifies a custom editor tag style by its complete CSS fingerprint.
 * During paste, a <span>'s inline styles are checked against ALL properties
 * in the fingerprint -- every property must match for positive identification.
 * This prevents false matches from shared properties like `display: inline-block`.
 */
export interface IStyleFingerprint {
    styleName: string;
    properties: Array<ICssPropertyMatcher>;
}

export interface IHtmlReadOptions {
    /**
     * Atomic blocks in editor3's own markup are only read when these options allow them, the rest is read
     * as plain HTML. All are read when not set.
     */
    allowedFormattingOptions?: Array<RICH_FORMATTING_OPTION>;
}

let cachedFingerprints: Array<IStyleFingerprint> | null = null;

/**
 * Builds a fingerprint for each custom editor tag style from customEditorTagStyleMap.
 * Each fingerprint contains all CSS properties of that style, with both the raw value
 * and the browser-computed value (to handle CSS variable resolution differences).
 */
function getStyleFingerprints(): Array<IStyleFingerprint> {
    if (cachedFingerprints != null) {
        return cachedFingerprints;
    }

    const probe = document.createElement('span');

    document.body.appendChild(probe);

    cachedFingerprints = Object.entries(customEditorTagStyleMap).map(
        ([styleName, cssProps]) => ({
            styleName,
            properties: Object.entries(cssProps).map(([propName, rawValue]) => {
                const acceptedValues = new Set<string>();

                acceptedValues.add((rawValue as string).toLowerCase());

                probe.style[propName] = rawValue;
                const computed = getComputedStyle(probe)[propName]?.toLowerCase().trim();

                if (computed) {
                    acceptedValues.add(computed);
                }

                probe.style[propName] = '';

                return {property: propName, acceptedValues};
            }),
        }),
    );

    document.body.removeChild(probe);

    return cachedFingerprints;
}

/**
 * Parses a block's text containing TAG markers into clean text + style ranges.
 * Ranges are returned in clean-text coordinates.
 * Marker positions are returned in original-text coordinates, sorted end-to-start
 * so they can be safely deleted without shifting earlier indices.
 */
export function extractCustomTagRanges(text: string): {
    styles: Array<IStyleRange>;
    markerRanges: Array<ITextRange>;
} {
    const styles: Array<IStyleRange> = [];
    const markerRanges: Array<ITextRange> = [];

    let cleanOffset = 0;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    TAG_REGEX.lastIndex = 0;

    while ((match = TAG_REGEX.exec(text)) !== null) {
        const before = text.slice(lastIndex, match.index);

        cleanOffset += before.length;

        const styleName = match[1];
        const content = match[2];
        const start = cleanOffset;

        cleanOffset += content.length;
        styles.push({styleName, start, end: cleanOffset});

        const openEnd = match.index + 1 + styleName.length + 1; // TAG_OPEN + name + TAG_SEP
        const closeStart = match.index + match[0].length - 1;

        markerRanges.push({start: match.index, end: openEnd});
        markerRanges.push({start: closeStart, end: closeStart + 1});

        lastIndex = match.index + match[0].length;
    }

    markerRanges.sort((a, b) => b.start - a.start);

    return {styles, markerRanges};
}

/**
 * @ngdoc class
 * @name HTMLParser
 * @description HTMLParser is a class that takes HTML and returns a ContentState. At
 * its simplest form, it uses `convertFromHTML` from draft-js to do this operation.
 *
 * To make it compatible with Editor3, it additionally processes Editor3 atomic blocks,
 * such as tables, images and embeds. To process these blocks, which `convertFromHTML`
 * doesn't do, it simply extracts the nodes from the HTML before processing it, and saves
 * them in a separate structure, replacing the nodes with <figure> tags that contain text
 * indicating in which structure and at which position the information was saved.
 *
 * Afterwards, it traverses the returned blocks, looking for atomic blocks. When an atomic
 * block is found, it reads its text, and if it indicates one of the saved structures along
 * with an ID, it creates the needed block.
 *
 * This "small hack" allows us to use a reliable HTML convertor provided by DraftJS, as
 * well as accommodate Editor3 custom atomic blocks.
 */
class HTMLParser {
    iframes: any;
    scripts: any;
    figures: any;
    tables: any;
    media: any;
    blocksRead: Array<IReadBlock>;
    associations: any;
    tree: any;
    private styleFingerprints: Array<IStyleFingerprint>;
    private options: IHtmlReadOptions;

    constructor(html, associations = {}, styleFingerprints?: Array<IStyleFingerprint>, options: IHtmlReadOptions = {}) {
        this.iframes = {};
        this.scripts = {};
        this.figures = {};
        this.tables = {};
        this.media = {};
        this.blocksRead = [];
        this.associations = associations;
        this.styleFingerprints = styleFingerprints ?? getStyleFingerprints();
        this.options = options;

        this.tree = $('<div></div>');

        this.createTree(html);
    }

    /**
     * Finds spans styled with custom editor tag CSS (from browser clipboard)
     * and normalises them to the custom-editor-tag-id attribute format.
     *
     * Matches a span only when ALL CSS properties in a fingerprint match,
     * so shared properties (e.g. `display: inline-block`) cannot cause
     * one tag to be misidentified as another.
     */
    private normalizeCssTagSpans() {
        if (this.styleFingerprints.length === 0) {
            return;
        }

        this.tree.find('span[style]').each((_, node) => {
            const el = node as HTMLElement;

            for (const {styleName, properties} of this.styleFingerprints) {
                const allMatch = properties.every(({property, acceptedValues}) => {
                    const actual = el.style[property]?.toLowerCase().trim();

                    return actual && acceptedValues.has(actual);
                });

                if (allMatch) {
                    el.setAttribute(CUSTOM_EDITOR_TAG_ATTR, styleName);
                    el.removeAttribute('style');
                    break;
                }
            }
        });
    }

    /**
     * Replaces <span custom-editor-tag-id="X">content</span> with PUA marker
     * text nodes so the style information survives convertFromHTML.
     */
    private markCustomTagSpans() {
        this.tree.find(`[${CUSTOM_EDITOR_TAG_ATTR}]`).each((_, node) => {
            const $node = $(node);
            const styleName = $node.attr(CUSTOM_EDITOR_TAG_ATTR);

            $node.prepend(document.createTextNode(TAG_OPEN + styleName + TAG_SEP));
            $node.append(document.createTextNode(TAG_CLOSE));
            $node.contents().unwrap();
        });
    }

    /**
     * Post-processes the ContentState to remove PUA markers and apply the
     * corresponding inline styles to the covered character ranges.
     */
    private applyCustomTagStyles(initialState: ContentState): ContentState {
        let contentState = initialState;

        for (const block of contentState.getBlocksAsArray()) {
            const text = block.getText();

            if (!text.includes(TAG_OPEN)) {
                continue;
            }

            const blockKey = block.getKey();
            const {styles, markerRanges} = extractCustomTagRanges(text);

            for (const {start, end} of markerRanges) {
                const sel = new SelectionState({
                    anchorKey: blockKey,
                    anchorOffset: start,
                    focusKey: blockKey,
                    focusOffset: end,
                    isBackward: false,
                    hasFocus: false,
                });

                contentState = Modifier.removeRange(contentState, sel, 'forward');
            }

            for (const {styleName, start, end} of styles) {
                const sel = new SelectionState({
                    anchorKey: blockKey,
                    anchorOffset: start,
                    focusKey: blockKey,
                    focusOffset: end,
                    isBackward: false,
                    hasFocus: false,
                });

                contentState = Modifier.applyInlineStyle(contentState, sel, styleName);
            }
        }

        return contentState;
    }

    /**
     * @name HTMLParser#createTree
     * @description Takes the given HTML, extracts the atomic blocks, and creates
     * the tree to be parsed by the DraftJS's convertor.
     */
    createTree(html: string) {
        // A comment that comes first is parsed outside the body and dropped, as when an image starts the body
        const source = /^\s*<!--/.test(html) ? `<body>${html}` : html;

        this.tree.html(docsSoap.default(source)); // Needed for Google docs
        this.pruneNodes(this.findUnclosedBlocks(source));
    }

    /**
     * Returns the block elements whose end tag is missing from the HTML, as when embed code leaves a `<div>`
     * open. Such an element takes in what follows it. A comment added at the end of the HTML lands in the
     * innermost element left open, so the elements around it are the unclosed ones.
     * The tree is built again from the HTML with that comment, which is then removed.
     */
    private findUnclosedBlocks(source: string): Array<Element> {
        if (this.tree.find(BLOCK_MARKUP_SELECTOR).length === 0) {
            return [];
        }

        this.tree.html(docsSoap.default(`${source}<!--${END_OF_HTML_MARKER}-->`));

        let marker: Node = this.tree[0];

        while (marker.lastChild != null) {
            marker = marker.lastChild;
        }

        // It is not the last node when the HTML ends in raw text, like an unclosed <script>, or after </body>
        if (marker.nodeType !== Node.COMMENT_NODE || (marker as Comment).data !== END_OF_HTML_MARKER) {
            this.tree.html(docsSoap.default(source));

            return [];
        }

        const unclosed = $(marker).parents(BLOCK_MARKUP_SELECTOR).toArray();

        (marker as Comment).remove();

        return unclosed;
    }

    private addFigure(html: string): number {
        const index = Object.keys(this.figures).length;

        this.figures[index] = html;

        return index;
    }

    private addMedia(media: any): number {
        const index = Object.keys(this.media).length;

        this.media[index] = media;

        return index;
    }

    manageEmbeds(html: string): string {
        return html.replace(EMBED_COMMENTS, (embed: string, startTag: string, content: string) => {
            // Body media is keyed `editor_<n>` in associations
            const associationId = startTag.match(MEDIA_EMBED_START)?.[1];

            if (associationId != null) {
                const media = this.associations[associationId];

                // An ID missing from associations leaves the embed to pruneNodes, which adds its media as embeds
                return media == null ? embed : `<figure>BLOCK_MEDIA_${this.addMedia({media})}</figure>`;
            }

            const wrapper = document.createElement('div');

            wrapper.innerHTML = content;

            const el = wrapper.firstElementChild;
            const index = this.addFigure(
                el?.tagName === 'FIGURE' && wrapper.childElementCount === 1
                    ? el.innerHTML // drop <figure> wrapper
                    : wrapper.innerHTML,
            );

            return `<figure>BLOCK_FIGURE_${index}</figure>`;
        });
    }

    /**
     * @name HTMLParser#pruneNodes
     * @description Replaces the nodes that need to be converted to atomic blocks
     * with <figure> tags containing text indicating the type of block that is needed
     * there, along with an ID. The ID links to a structure that stores information
     * about the HTML that was extracted.
     */
    pruneNodes(unclosedBlocks: Array<Element>) {
        // Before the embed comments are read, so an embedded article's body keeps its own media
        this.blocksRead = readBlocks(
            this.tree[0],
            {
                associations: this.associations,
                readCell: (html) => {
                    // Cells number their media keys apart from the body, so they don't share its associations
                    const cell = convertToRaw(getContentStateFromHtml(html, {}, this.styleFingerprints, this.options));

                    return cell.blocks.some(({type}) => type === 'atomic') ? null : cell;
                },
            },
            unclosedBlocks,
            this.options.allowedFormattingOptions,
        );

        this.cleanUpDraftTables();

        this.tree.html(this.manageEmbeds(this.tree.html()));

        this.tree.find('iframe').each((i, node) => {
            this.iframes[i] = node.outerHTML;
            $(node).replaceWith(`<figure>BLOCK_IFRAME_${i}</figure>`);
        });

        this.tree.find('script').each((i, node) => {
            this.scripts[i] = node.outerHTML;
            $(node).replaceWith(`<figure>BLOCK_SCRIPT_${i}</figure>`);
        });

        this.tree.find('figure').each((i, node) => {
            if (node.innerText.startsWith('BLOCK_')) {
                // already handled
                return;
            }

            // assume embed
            $(node).replaceWith(`<figure>BLOCK_FIGURE_${this.addFigure($(node).html())}></figure>`);
        });

        this.tree.find('table').each((i, node) => {
            this.tables[i] = $(node).html();
            $(node).replaceWith(`<figure>BLOCK_TABLE_${i}</figure>`);
        });

        this.tree.find('.media-block').each((i, node) => {
            $(node).replaceWith(`<figure>BLOCK_MEDIA_${this.addMedia($(node)[0].outerHTML)}</figure>`);
        });

        // import external media as embeds
        this.tree.find('img, audio, video').each((i, node) => {
            $(node).replaceWith(`<figure>BLOCK_FIGURE_${this.addFigure(node.outerHTML)}</figure>`);
        });
    }

    /**
     * @name HTMLParser#contentState
     * @description Returns the full content state corresponding to the HTML that
     * initialized the instance.
     */
    contentState(): ContentState {
        const processBlock = this.processBlock.bind(this);

        if (this.tree.html().trim() === '') {
            return ContentState.createFromText('');
        }

        this.normalizeCssTagSpans();
        this.markCustomTagSpans();

        const conversionResult = convertFromHTML(this.tree.html());

        let contentState = ContentState.createFromBlockArray(
            conversionResult.contentBlocks,
            conversionResult.entityMap,
        );

        contentState = this.processLinks(contentState);
        contentState = this.applyCustomTagStyles(contentState);

        return ContentState.createFromBlockArray(
            contentState.getBlocksAsArray().map(processBlock),
            contentState.getEntityMap(),
        );
    }

    /**
     * Convert link entity data to editor3 format
     */
    processLinks(initialState: ContentState): ContentState {
        let contentState = initialState;

        contentState.getBlocksAsArray().forEach((block) => {
            block.findEntityRanges((characterMetadata) => characterMetadata.getEntity() != null, (start, _end) => {
                const key = block.getEntityAt(start);

                if (key != null) {
                    const entity = contentState.getEntity(key);

                    if (entity['type'] === 'LINK') {
                        const _data = entity.getData();

                        contentState = contentState.replaceEntityData(key, {
                            link: {href: _data.href || _data.url, target: _data.target},
                        });
                    }
                }
            });
        });

        return contentState;
    }

    /**
     * @name HTMLParser#processBlock
     * @description Processes the given block. If it's an atomic block that has text
     * indicating the ID of a pruned node, it returns the new corresponding block.
     */
    processBlock(block: ContentBlock): ContentBlock {
        const isAtomic = block.getType() === 'atomic';
        const isTable = block.getText().startsWith('BLOCK_TABLE_');
        const isMedia = block.getText().startsWith('BLOCK_MEDIA_');
        const isFigure = block.getText().startsWith('BLOCK_FIGURE_');
        const isIframe = block.getText().startsWith('BLOCK_IFRAME_');
        const isScript = block.getText().startsWith('BLOCK_SCRIPT_');
        const isReadBlock = block.getText().startsWith(READ_BLOCK_PREFIX);

        if (isAtomic) {
            const blockRead = isReadBlock ? this.blocksRead[this.getBlockId(block)] : null;

            // Text in the HTML that only looks like a placeholder is kept
            if (blockRead != null) {
                return atomicBlock(block, blockRead.entityType, 'MUTABLE', blockRead.entityData);
            }

            if (isTable) {
                return this.createTableBlock(block);
            }

            if (isMedia) {
                return this.createMediaBlock(block);
            }

            if (isFigure) {
                return this.createFigureBlock(block);
            }

            if (isIframe) {
                return this.createEmbedBlock(block, this.iframes);
            }

            if (isScript) {
                return this.createEmbedBlock(block, this.scripts);
            }
        }

        return block;
    }

    /**
     * Create atomic block for embeds
     */
    createFigureBlock(block: ContentBlock): ContentBlock {
        const id = this.getBlockId(block);

        var htmlElement = document.createElement('div');

        htmlElement.innerHTML = this.figures[id];

        // capturing description from editor2
        const descriptionElement = htmlElement.querySelector('figcaption');
        const descriptionText = descriptionElement != null ? descriptionElement.innerText : '';

        if (descriptionElement != null) {
            descriptionElement.remove();
        }

        return atomicBlock(block, CustomEditor3Entity.EMBED, 'MUTABLE', {
            data: {html: htmlElement.innerHTML},
            description: descriptionText,
        });
    }

    /**
     * Create atomic block for embeds
     */
    createEmbedBlock(block: ContentBlock, items: Array<any>): ContentBlock {
        const id = this.getBlockId(block);

        var htmlElement = document.createElement('div');

        htmlElement.innerHTML = items[id];

        return atomicBlock(block, CustomEditor3Entity.EMBED, 'MUTABLE', {
            data: {html: htmlElement.innerHTML},
        });
    }

    /**
     * @name HTMLParser#createTableBlock
     * @param {ContentBlock} block
     * @description Takes an unprocessed atomic block (that is assumed to be a
     * soon-to-be table block) and processes it.
     * @returns {ContentBlock} The fully restored table block.
     */
    createTableBlock(block: ContentBlock): ContentBlock {
        const id = this.getBlockId(block);
        const tableHTML = this.tables[id];
        const tableNode = $('<table></table>');

        tableNode.html(tableHTML);

        const rows = tableNode.find('tr');
        const numRows = rows.length;
        const numCols = rows.first().find('th,td').length;
        const withHeader = tableNode.find('thead tr').length > 0;

        let cells = [];

        for (let i = 0; i < numRows; i++) {
            for (let j = 0; j < numCols; j++) {
                const row = $(rows[i]);
                const col = $(row.find('th,td')[j]);
                const {contentBlocks, entityMap} = convertFromHTML(col.html());
                const cellContentState = ContentState.createFromBlockArray(contentBlocks, entityMap);

                cells[i] = cells[i] || [];
                cells[i][j] = convertToRaw(cellContentState);
            }
        }

        return atomicBlock(block, CustomEditor3Entity.TABLE, 'MUTABLE', {
            // Only set when there is a header row, a missing flag means none
            data: withHeader ? {numRows, numCols, cells, withHeader} : {numRows, numCols, cells},
        });
    }

    /**
     * Get block id from block text
     */
    getBlockId(block: ContentBlock): number {
        return parseInt(block.getText()
            .split('_')
            .pop(),
        10);
    }

    /**
     * @name HTMLParser#createMediaBlock
     * @description Takes an unprocessed atomic block (that is assumed to be a
     * an media block) and processes it.
     */
    createMediaBlock(block: ContentBlock): ContentBlock {
        const id = this.getBlockId(block);
        const mediaJson = this.media[id];

        return atomicBlock(block, CustomEditor3Entity.MEDIA, 'MUTABLE', mediaJson);
    }

    /**
     * When copy&pasting between windows without editor instance around
     * we just get internal draft html with editors inside table which
     * is not feasible for parsing, so replace the inner editor markup
     * with the contents of the span inside.
     */
    cleanUpDraftTables() {
        const handleInnerEditor = (i, elem) => {
            const content = elem.querySelector('span[data-text="true"]').innerHTML;

            elem.innerHTML = content;
        };

        this.tree.find('.table-inside > table').each((i, table) => {
            $(table).find('th').each(handleInnerEditor);
            $(table).find('td').each(handleInnerEditor);
            $(table).closest('figure').replaceWith(table);
        });
    }
}

/**
 * The associations a field's HTML is read with. Media keys (`editor_<n>`) there belong to the body,
 * and other fields number their own media from 0 as well, so only the body gets them.
 */
export function getFieldAssociations(
    fieldId: string,
    associations: IArticle['associations'] | null | undefined,
): IArticle['associations'] {
    return fieldId === 'body_html'
        ? associations ?? {}
        : omitBy(associations ?? {}, (_value, key) => key.startsWith(BODY_MEDIA_KEY_PREFIX));
}

export function getContentStateFromHtml(
    html: string,
    associations: object = {},
    styleFingerprints?: Array<IStyleFingerprint>,
    options?: IHtmlReadOptions,
): ContentState {
    if (html.length < 1) {
        return ContentState.createFromText('');
    } else {
        return new HTMLParser(html, associations, styleFingerprints, options).contentState();
    }
}

/**
 * @name atomicBlock
 * @param {Object} block The block to copy
 * @param {string} entityType
 * @param {string} entityMutability Mutability type (MUTABLE, IMMUTABLE).
 * @param {Object} entityData
 * @description Returns the given block, having its text replaced by one space that
 * has the corresponding character metadata linked to the given entity.
 * @returns {Object} The new atomic block.
 */
function atomicBlock(block, entityType, entityMutability, entityData) {
    // TODO(gbbr): Will not work with DraftJS 0.11
    const entityKey = Entity.create(entityType, entityMutability, entityData);
    const text = ' ';
    const {type, key, depth} = block.toJS();
    const data = fromJS(block.toJS().data);

    const char = CharacterMetadata.create({
        style: OrderedSet([]),
        entity: entityKey,
    });

    const characterList = List([char]);

    return new ContentBlock({type, key, depth, data, text, characterList});
}
