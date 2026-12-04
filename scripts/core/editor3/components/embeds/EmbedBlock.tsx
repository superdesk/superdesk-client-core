import React from 'react';
import Textarea from 'react-textarea-autosize';
import {QumuWidget, isQumuWidget} from './QumuWidget';
import * as actions from '../../actions';
import ng from 'core/services/ng';
import {loadIframelyEmbedJs} from './loadIframely';
import {debounce, noop} from 'lodash';
import {gettext} from 'core/utils';
import {processEmbedCode} from '../../actions';
import {ContentBlock, ContentState} from 'draft-js';
import {connect} from 'react-redux';
import {IEditorStore} from 'core/editor3/store';
import {IconV2} from 'superdesk-ui-framework/react';

// debounce to avoid multiple widget load calls on initial load
// when it gets executed for every embed block
const loadIframely = debounce(loadIframelyEmbedJs, 100);

interface IOwnProps {
    contentState: ContentState;
    block: ContentBlock;
}

interface IReduxStateProps {
    readOnly: boolean;
}

interface IDispatchProps {
    dispatch(action): void;
}

type IProps = IOwnProps & IReduxStateProps & IDispatchProps;

/**
 * @ngdoc React
 * @module superdesk.core.editor3
 * @param {Object} block Information about the block where this component renders.
 * @description This component renders an embed block within the editor, using oEmbed data
 * retrieved from iframe.ly
 */
export class EmbedBlockComponent extends React.Component<IProps> {
    static propTypes: any;
    static defaultProps: any;

    constructor(props) {
        super(props);

        this.onClickDelete = this.onClickDelete.bind(this);
        this.editEmbedHtml = this.editEmbedHtml.bind(this);
        this.onChangeDescription = this.onChangeDescription.bind(this);
    }

    getEntityKey() {
        const {block} = this.props;

        return block.getEntityAt(0);
    }

    getBlockKey() {
        const {block} = this.props;

        return block.getKey();
    }

    onChangeDescription(event) {
        const entityKey = this.getEntityKey();
        const blockKey = this.getBlockKey();

        this.props.dispatch(actions.mergeEntityDataByKey(
            blockKey,
            entityKey,
            {
                description: event.target.value,
            },
        ));
    }

    editEmbedHtml() {
        const embed = this.data();
        const entityKey = this.getEntityKey();
        const blockKey = this.getBlockKey();
        const modal = ng.get('modal');

        modal.prompt(gettext('Edit embed'), embed.data.html)
            .then((html) => {
                this.props.dispatch(actions.mergeEntityDataByKey(
                    blockKey,
                    entityKey,
                    {
                        data: {...embed.data, html: processEmbedCode(html)},
                    },
                ));
            });
    }

    data() {
        const {contentState} = this.props;
        const entityKey = this.getEntityKey();
        const entity = contentState.getEntity(entityKey);

        return entity.getData();
    }

    shouldComponentUpdate(nextProps) {
        const {contentState} = nextProps;
        const entityKey = this.getEntityKey();
        const entity = contentState.getEntity(entityKey);
        const {data} = entity.getData();
        const oldData = this.data();

        return data.html !== oldData.html;
    }

    onClickDelete() {
        const {block} = this.props;

        this.props.dispatch(actions.removeBlock(block.getKey()));
    }

    componentDidMount() {
        const embed = this.data();

        if (embed.data.html.includes('iframe.ly')) {
            loadIframely();
        }
    }

    render() {
        const embed = this.data();
        const html = embed.data.html;
        const isQumu = isQumuWidget(html);
        const {readOnly} = this.props;

        const setLocked = () => {
            this.props.dispatch(actions.setLocked(true));
        };

        return (
            <div className="embed-block" data-test-id="embed-block">
                {
                    readOnly ? null : (
                        <a
                            className="icn-btn embed-block__remove"
                            data-test-id="embed-block-remove"
                            onMouseDown={this.onClickDelete}
                        >
                            <IconV2 name="x" />
                        </a>
                    )
                }
                {
                    readOnly ? null : (
                        <a
                            className="icn-btn embed-block__edit"
                            data-test-id="embed-block-edit"
                            onMouseDown={this.editEmbedHtml}
                        >
                            <IconV2 name="pencil" />
                        </a>
                    )
                }

                {
                    isQumu
                        ? <QumuWidget html={html} />
                        : (
                            <div className="embed-block__wrapper">
                                <iframe
                                    srcDoc={html}
                                    style={{border: 0}}
                                    onLoad={(event) => {
                                        const iframe = event.currentTarget;

                                        // set the height of the iframe to the content height
                                        iframe.height = iframe.contentWindow.document.body.scrollHeight + 'px';
                                    }}
                                />
                            </div>
                        )
                }

                <Textarea
                    placeholder={gettext('Description')}
                    onFocus={setLocked}
                    onClick={setLocked}
                    className="image-block__description"
                    value={embed.description || ''}
                    onChange={this.onChangeDescription}
                    disabled={readOnly}
                />
            </div>
        );
    }
}

const mapStateToProps = (state: IEditorStore): IReduxStateProps => ({
    readOnly: state.readOnly,
});

export const EmbedBlock: React.ComponentType<IOwnProps> = connect<IReduxStateProps, IOwnProps, IDispatchProps>(
    mapStateToProps,
)(EmbedBlockComponent);
