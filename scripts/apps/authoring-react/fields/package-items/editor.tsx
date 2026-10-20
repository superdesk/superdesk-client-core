/* eslint-disable react/no-multi-comp */
import React from 'react';
import {DropZone, IconButton, SortableList, ISortableHandleProps} from 'superdesk-ui-framework/react';
import {
    IArticle,
    IEditorComponentProps,
    IPackageItemsConfig,
    IPackageItemsUserPreferences,
    IPackageItemsValueOperational,
} from 'superdesk-api';
import {Spacer} from 'core/ui/components/Spacer';
import {gettext} from 'core/utils';
import {ArticleItemConcise} from 'core/ui/components/article-item-concise';
import {openArticle} from 'core/get-superdesk-api-implementation';
import {DragHandle} from 'core/ui/components/drag-handle';
import {arrayMove} from '@sourcefabric/common';
import {WithArticles} from 'core/with-articles';
import {getDroppedItem} from 'utils/dragging';

type IProps = IEditorComponentProps<IPackageItemsValueOperational, IPackageItemsConfig, IPackageItemsUserPreferences>;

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
                <Spacer h gap="8" noWrap alignItems="center">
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
            linkedItems.filter(({guid}) => guid !== idToRemove),
        );
    }

    render() {
        const Container = this.props.container;
        const packageItems = (this.props.value ?? []);
        const packageItemIds = packageItems.map(({guid}) => guid);
        const {readOnly} = this.props;
        const ItemTemplate = this.itemTemplate;

        return (
            <Container>
                <DropZone
                    appearance={packageItemIds.length > 0 ? 'plain' : 'panel'}
                    text={gettext('Drop items here')}
                    canDrop={() => !readOnly}
                    onDrop={(event) => {
                        const item = getDroppedItem(event);

                        if (item != null) {
                            this.props.onChange(packageItems.concat(
                                {
                                    guid: item.guid,
                                    type: item.type,
                                    headline: item.headline,
                                    residRef: item.guid,
                                    location: 'archive',
                                    slugline: item.slugline,
                                    renditions: {},
                                    itemClass: item.type ? 'icls:' + item.type : '',
                                },
                            ));
                        }
                    }}
                >
                    {
                        packageItemIds.length > 0 && (
                            <WithArticles ids={packageItemIds}>
                                {
                                    (items) => (
                                        <SortableList
                                            items={items}
                                            getId={(item) => item._id}
                                            disabled={readOnly}
                                            onReorder={(_items, {from, to}) => {
                                                this.props.onChange(arrayMove(packageItems, from, to));
                                            }}
                                            renderItem={(item, {itemProps, handleProps}) => (
                                                <div {...itemProps}>
                                                    <ItemTemplate item={item} handleProps={handleProps} />
                                                </div>
                                            )}
                                        />
                                    )
                                }
                            </WithArticles>
                        )
                    }
                </DropZone>
            </Container>
        );
    }
}
