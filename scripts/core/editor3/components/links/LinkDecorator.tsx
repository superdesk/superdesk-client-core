import * as React from 'react';
import PropTypes from 'prop-types';

import {attachmentsApi} from 'apps/authoring/attachments/attachmentsService';
import {addEventListener, removeEventListener} from 'core/get-superdesk-api-implementation';
import {IAttachment} from 'superdesk-api';
import {appConfig} from 'appConfig';

/**
 * @name LinkStrategy
 * @param {Object} contentBlock The content block being scanned
 * @param {Function} callback The callback to call upon finding a range to decorate
 * @param {Object} contentState The content state
 * @description The function that defines the strategy for identifying ranges to decorate.
 */
function LinkStrategy(contentBlock, callback, contentState) {
    contentBlock.findEntityRanges(
        (character) => {
            const entityKey = character.getEntity();

            return entityKey !== null && contentState.getEntity(entityKey).getType() === 'LINK';
        },
        callback,
    );
}

/**
 * @name LinkComponent
 * @param {Object} props
 * @description The link decorator.
 */
class LinkComponent extends React.Component<any, any> {
    static propTypes: any;
    static defaultProps: any;

    link: any;

    constructor(props) {
        super(props);
        this.state = {title: ''};
        this.getLinksAndAttachments(props);
        this.onAttachmentUpdated = this.onAttachmentUpdated.bind(this);
    }

    componentDidMount() {
        addEventListener('attachmentUpdated', this.onAttachmentUpdated);
    }

    componentWillUnmount() {
        removeEventListener('attachmentUpdated', this.onAttachmentUpdated);
    }

    onAttachmentUpdated(attachment: IAttachment) {
        this.setState({title: attachment.title});
    }

    componentWillReceiveProps(nextProps) {
        this.getLinksAndAttachments(nextProps);
    }

    getLinksAndAttachments(props) {
        const entity = props.contentState.getEntity(props.entityKey);

        this.link = entity.getData().link;

        if (!this.link && entity.getData() && entity.getData().url) {
            this.link = {href: entity.getData().url};
        }

        if (this.link.attachment) {
            attachmentsApi.byId(this.link.attachment)
                .then((attachment) => {
                    this.setState({title: attachment.title});
                });
        }
    }

    render() {
        if (this.link.attachment) {
            return (
                <a
                    data-attachment={this.link.attachment}
                    title={this.state.title}
                    style={{borderBlockEnd: '2px dotted var(--color-interactive-translucent-strong)'}}
                >
                    {this.props.children}
                </a>
            );
        }

        return appConfig.linksBlankTarget
            ? (
                <a
                    target="_blank"
                    rel="noopener noreferrer"
                    href={this.link.href}
                    title={this.link.href}
                >
                    {this.props.children}
                </a>
            )
            : (<a href={this.link.href} title={this.link.href}>{this.props.children}</a>);
    }
}

LinkComponent.propTypes = {
    contentState: PropTypes.object.isRequired,
    entityKey: PropTypes.string.isRequired,
    children: PropTypes.array.isRequired,
};

export const LinkDecorator = {
    strategy: LinkStrategy,
    component: LinkComponent,
};
