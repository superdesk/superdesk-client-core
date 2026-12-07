/* eslint-disable react/no-multi-comp */
import React from 'react';
import {DropZone, IconButton, SortableList, ISortableHandleProps} from 'superdesk-ui-framework/react';
import {
    IArticle,
    IEditorComponentProps,
    ILinkedItemsValueOperational,
    ILinkedItemsConfig,
    ILinkedItemsUserPreferences,
} from 'superdesk-api';
import {Spacer} from 'core/ui/components/Spacer';
import {gettext} from 'core/utils';
import {ArticleItemConcise} from 'core/ui/components/article-item-concise';
import {openArticle, applicationState} from 'core/get-superdesk-api-implementation';
import {DragHandle} from 'core/ui/components/drag-handle';
import {arrayMove} from '@sourcefabric/common';
import {WithArticles} from 'core/with-articles';
import {ContentCreateDropdown} from 'core/ui/components/content-create-dropdown/content-create-dropdown';
import {RelatedItemCreateNewButton} from 'apps/relations/directives/related-items-create-new-button';
import {sdApi} from 'api';
import {getDroppedItem} from 'utils/dragging';

type IProps = IEditorComponentProps<ILinkedItemsValueOperational, ILinkedItemsConfig, ILinkedItemsUserPreferences>;

// angular marks a locked related item the same way
const lockedItemStyle: React.CSSProperties = {borderInlineStart: '2px solid var(--sd-colour--locked-info)'};

interface IPropsItem {
    item: IArticle;
    handleProps: ISortableHandleProps;
}

function getItemTemplate(that: Editor) {
    return class SortableItemComponent extends React.PureComponent<IPropsItem> {
        render() {
            const {item, handleProps} = this.props;
            const {readOnly} = that.props;
            const {removeItem} = that;

            return (
                <Spacer
                    h
                    gap="8"
                    noWrap
                    alignItems="center"
                    style={sdApi.article.isLocked(item) ? lockedItemStyle : undefined}
                    data-test-id={sdApi.article.isLocked(item) ? 'linked-item-locked' : undefined}
                >
                    {
                        !readOnly && (
                            <div {...handleProps}>
                                <DragHandle />
                            </div>
                        )
                    }

                    <div style={{flexGrow: 1}}>
                        <ArticleItemConcise
                            article={item}
                            actionsMenu={[
                                {
                                    label: gettext('Edit'),
                                    onClick: () => {
                                        openArticle(item._id, 'edit');
                                    },
                                },
                                {
                                    label: gettext('Edit in new window'),
                                    onClick: () => {
                                        openArticle(item._id, 'edit-new-window');
                                    },
                                },
                            ]}
                        />
                    </div>

                    {
                        !readOnly && (
                            <div>
                                <IconButton
                                    icon="remove-sign"
                                    ariaValue={gettext('Remove')}
                                    onClick={() => {
                                        removeItem(item._id);
                                    }}
                                />
                            </div>
                        )
                    }
                </Spacer>
            );
        }
    };
}

export class Editor extends React.PureComponent<IProps> {
    private itemTemplate: ReturnType<typeof getItemTemplate>;

    constructor(props: IProps) {
        super(props);

        this.itemTemplate = getItemTemplate(this);
        this.removeItem = this.removeItem.bind(this);
    }

    removeItem(idToRemove: IArticle['_id']) {
        const linkedItems = this.props.value ?? [];

        this.props.onChange(
            linkedItems.filter(({id}) => id !== idToRemove),
        );
    }

    render() {
        const Container = this.props.container;
        const linkedItems = (this.props.value ?? []);
        const linkedItemIds = linkedItems.map(({id}) => id);
        const {readOnly} = this.props;
        const ItemTemplate = this.itemTemplate;

        const miniToolbar = readOnly
            ? undefined
            : (
                <ContentCreateDropdown
                    customButton={RelatedItemCreateNewButton}
                    onCreate={(articles) => {
                        this.props.onChange(linkedItems.concat(articles.map(({_id, type}) => ({id: _id, type}))));

                        const createdTextItem = articles.find(({type}) => type === 'text');

                        if (createdTextItem != null && applicationState.articleInEditMode != null) {
                            sdApi.localStorage.setItem(
                                `open-item-after-related-closed--${createdTextItem._id}`,
                                applicationState.articleInEditMode,
                            );
                        }
                    }}
                />
            );

        return (
            <Container miniToolbar={miniToolbar}>
                <DropZone
                    appearance={linkedItemIds.length > 0 ? 'plain' : 'panel'}
                    data-test-id={linkedItemIds.length > 0 ? 'drop-zone' : 'drop-zone-placeholder'}
                    text={gettext('Drop items here')}
                    canDrop={() => !readOnly}
                    onDrop={(event) => {
                        const item = getDroppedItem(event);

                        if (item != null) {
                            this.props.onChange(linkedItems.concat({id: item._id, type: item.type}));
                        }
                    }}
                >
                    {
                        linkedItemIds.length > 0 && (
                            <WithArticles ids={linkedItemIds}>
                                {(items) => (
                                    <SortableList
                                        items={items}
                                        getId={(item) => item._id}
                                        disabled={readOnly}
                                        onReorder={(_items, {from, to}) => {
                                            // indexes are of the items shown, without the ones that can't be found
                                            this.props.onChange(
                                                arrayMove(items, from, to).map(
                                                    ({_id}) => linkedItems.find(({id}) => id === _id),
                                                ),
                                            );
                                        }}
                                        renderItem={(item, {itemProps, handleProps}) => (
                                            <div {...itemProps}>
                                                <ItemTemplate item={item} handleProps={handleProps} />
                                            </div>
                                        )}
                                    />
                                )}
                            </WithArticles>
                        )
                    }
                </DropZone>
            </Container>
        );
    }
}
