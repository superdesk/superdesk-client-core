import React, {Fragment} from 'react';
import {IArticleSideWidget, IArticleSideWidgetComponentType} from 'superdesk-api';
import {gettext} from 'core/utils';
import {AuthoringWidgetHeading} from 'apps/dashboard/widget-heading';
import {AuthoringWidgetLayout} from 'apps/dashboard/widget-layout';
import {
    CopyableTextBox,
    Input,
    Label,
    Option,
    Select,
    SimpleList,
    SimpleListItem,
    Switch,
} from 'superdesk-ui-framework/react';
import {MetadataItem} from './metadata-item';
import {dataApi} from 'core/helpers/CrudManager';
import {ILanguage} from 'superdesk-interfaces/Language';
import {DateTime} from 'core/ui/components/DateTime';
import {vocabularies} from 'api/vocabularies';
import Datetime from 'core/datetime/datetime';
import {sdApi} from 'api';
import {StatusInfo} from 'apps/search/components/fields/state';
import {AnnotationsPreview} from './AnnotationsPreview';
import {appConfig} from 'appConfig';

/** Rows a site hides with `infoRemovedFields`, whatever the field's value. Same check as Angular's widget. */
function isRemovedField(fieldId: string): boolean {
    return appConfig.infoRemovedFields?.hasOwnProperty(fieldId) === true;
}

// Can't call `gettext` in the top level
const getLabel = () => gettext('Metadata');
const METADATA_WIDGET_ID = 'metadata';

interface IState {
    languages: Array<ILanguage>;
}

class MetadataWidget extends React.PureComponent<IArticleSideWidgetComponentType, IState> {
    constructor(props: IArticleSideWidgetComponentType) {
        super(props);

        this.state = {
            languages: [],
        };
    }

    componentDidMount(): void {
        dataApi.query<ILanguage>(
            'languages',
            1,
            {field: 'language', direction: 'ascending'},
            {},
        ).then(({_items}) => {
            this.setState({
                languages: _items,
            });
        });
    }

    render() {
        const {article} = this.props;
        const {
            flags,
            usageterms,
            pubstatus,
            expiry,
            urgency,
            priority,
            word_count,
            source,
            anpa_take_key,
            genre,
            dateline,
            slugline,
            byline,
            sign_off,
            guid,
            unique_name,
            type,
            language,
            copyrightholder,
            copyrightnotice,
            creditline,
            original_source,
            ingest_provider_sequence,
            ingest_provider,
            keywords,
            signal,
            anpa_category,
            place,
            ednote,
            _current_version,
            firstcreated,
            versioncreated,
            renditions,
            original_id,
            originalCreator,
            versioncreator,
            rewritten_by,
        } = article;
        const {onItemChange} = this.props;
        const allVocabularies = sdApi.vocabularies.getAll();
        const hasGenre = allVocabularies.map((v) => v.schema_field).includes('genre') === false;
        const hasPlace = allVocabularies.map((v) => v.schema_field).includes('place') === false;

        return (
            <AuthoringWidgetLayout
                bodyClassName="authoring-widget__body"
                header={(
                    <AuthoringWidgetHeading
                        widgetId={METADATA_WIDGET_ID}
                        widgetName={getLabel()}
                        editMode={false}
                    />
                )}
                body={(
                    <SimpleList border borderTop={false} paddingBottom={false}>
                        <SimpleListItem justify="space-between" data-test-id="not-for-publication">
                            <span className="simple-list__item-label">{gettext('Not For Publication')}</span>
                            <Switch
                                label={{content: ''}} // TODO: Implement accessibility
                                onChange={() => {
                                    onItemChange({
                                        ...article,
                                        flags: {
                                            ...flags,
                                            marked_for_not_publication: !flags.marked_for_not_publication,
                                        },
                                    });
                                }}
                                value={flags.marked_for_not_publication}
                            />
                        </SimpleListItem>

                        <SimpleListItem justify="space-between" data-test-id="legal">
                            <span className="simple-list__item-label">{gettext('Legal')}</span>
                            <Switch
                                label={{content: ''}} // TODO: Implement accessibility
                                onChange={() => {
                                    onItemChange({
                                        ...article,
                                        flags: {...flags, marked_for_legal: !flags.marked_for_legal},
                                    });
                                }}
                                value={flags.marked_for_legal}
                            />
                        </SimpleListItem>

                        {!isRemovedField('usageterms') && (
                            <SimpleListItem stacked>
                                <Input
                                    label={gettext('Usage terms').toUpperCase()}
                                    inlineLabel
                                    type="text"
                                    value={usageterms ?? ''}
                                    onChange={(value) => {
                                        onItemChange({
                                            ...article,
                                            usageterms: value,
                                        });
                                    }}
                                />
                            </SimpleListItem>
                        )}

                        {!isRemovedField('language') && (
                            <SimpleListItem stacked>
                                <Select
                                    inlineLabel
                                    label={gettext('Language').toUpperCase()}
                                    value={language}
                                    onChange={(val) => {
                                        onItemChange({
                                            ...article,
                                            language: val,
                                        });
                                    }}
                                >
                                    {
                                        this.state.languages.map((lang) =>
                                            <Option value={lang.language} key={lang._id}>{lang.label}</Option>,
                                        )
                                    }
                                </Select>
                            </SimpleListItem>
                        )}

                        {(pubstatus?.length ?? 0) > 0 && (
                            <MetadataItem
                                label={gettext('Pubstatus')}
                                value={pubstatus}
                            />
                        )}

                        {(original_source?.length ?? 0) > 0 && (
                            <MetadataItem
                                label={gettext('Original source')}
                                value={original_source}
                            />
                        )}

                        {(copyrightholder?.length ?? 0) > 0 && (
                            <MetadataItem
                                label={gettext('Copyright')}
                                value={copyrightholder}
                            />
                        )}

                        {(copyrightnotice?.length ?? 0) > 0 && (
                            <MetadataItem
                                label={gettext('Copyright notice')}
                                value={copyrightnotice}
                            />
                        )}

                        {(creditline?.length ?? 0) > 0 && (
                            <MetadataItem
                                label={gettext('Credit')}
                                value={creditline}
                            />
                        )}

                        <MetadataItem
                            label={gettext('State')}
                            value={(
                                <span className="d-flex flex-wrap justify-end gap-0-5">
                                    <StatusInfo item={article} clickable={false} />
                                    {article.embargo && (
                                        <Label
                                            style="hollow"
                                            type="alert"
                                            text={gettext('embargo')}
                                        />
                                    )}
                                    {flags.marked_for_not_publication && (
                                        <Label
                                            text={gettext('Not For Publication')}
                                            style="hollow"
                                            type="alert"
                                        />
                                    )}
                                    {flags.marked_for_legal && (
                                        <Label
                                            text={gettext('Legal')}
                                            style="hollow"
                                            type="alert"
                                        />
                                    )}
                                    {flags.marked_for_sms && (
                                        <Label
                                            text={gettext('Sms')}
                                            style="hollow"
                                            type="alert"
                                        />
                                    )}
                                    {(rewritten_by?.length ?? 0) > 0 && (
                                        <Label
                                            text={gettext('Updated')}
                                            style="hollow"
                                            type="alert"
                                        />
                                    )}
                                </span>
                            )}
                        />

                        {ingest_provider != null && (
                            <MetadataItem
                                label={gettext('Ingest Provider')}
                                value={ingest_provider}
                            />
                        )}

                        {(ingest_provider_sequence?.length ?? 0) > 0 && (
                            <MetadataItem
                                label={gettext('Ingest sequence')}
                                value={ingest_provider_sequence}
                            />
                        )}

                        {expiry && (
                            <MetadataItem
                                label={gettext('Expiry')}
                                value={<DateTime dateTime={expiry} />}
                            />
                        )}

                        {(slugline?.length ?? 0) > 0 && <MetadataItem label={gettext('Slugline')} value={slugline} />}

                        {(urgency?.length ?? 0) > 0 && <MetadataItem label={gettext('Urgency')} value={urgency} />}

                        {priority && <MetadataItem label={gettext('Priority')} value={priority} />}

                        {word_count > 0 && <MetadataItem label={gettext('Word Count')} value={word_count} />}

                        {keywords && (
                            <MetadataItem
                                label={gettext('Keywords')}
                                value={sdApi.vocabularies.vocabularyItemsToString(keywords)}
                            />
                        )}

                        {(source?.length ?? 0) > 0 && <MetadataItem label={gettext('Source')} value={source} />}

                        <MetadataItem label={gettext('Take key')} value={anpa_take_key} />

                        {signal && (
                            <MetadataItem
                                label={gettext('Signal')}
                                value={(
                                    <span>
                                        {(signal.map(({name, qcode}) => (
                                            <Fragment key={name}>{name ?? qcode}</Fragment>
                                        )))}
                                    </span>
                                )}
                            />
                        )}

                        {anpa_category?.name != null && (
                            <MetadataItem
                                label={gettext('Category')}
                                value={sdApi.vocabularies.vocabularyItemsToString(anpa_category, 'name')}
                            />
                        )}

                        {allVocabularies.filter((cv) => article[cv.schema_field] != null).toArray()
                            .map((vocabulary) => (
                                <MetadataItem
                                    key={vocabulary._id}
                                    label={vocabulary.display_name}
                                    value={vocabularies.getVocabularyItemLabel(
                                        article[vocabulary.schema_field],
                                        article,
                                    )}
                                />
                            ))
                        }

                        {(genre?.length ?? 0) > 0 && hasGenre && (
                            <MetadataItem
                                label={gettext('Genre')}
                                value={sdApi.vocabularies.vocabularyItemsToString(genre, 'name')}
                            />
                        )}

                        {(place?.length ?? 0) > 0 && hasPlace && (
                            <MetadataItem
                                label={gettext('Place')}
                                value={sdApi.vocabularies.vocabularyItemsToString(place, 'name')}
                            />
                        )}

                        {(ednote?.length ?? 0) > 0 && <MetadataItem label={gettext('Editorial note')} value={ednote} />}

                        {(dateline?.text?.length ?? 0) > 0 && (
                            <MetadataItem label={gettext('Dateline')} value={dateline.text} />
                        )}

                        <MetadataItem label={gettext('Byline')} value={byline} />

                        <MetadataItem label={gettext('Sign-off')} value={sign_off} />

                        {_current_version && <MetadataItem label={gettext('Version')} value={_current_version} />}

                        {firstcreated && (
                            <MetadataItem
                                label={gettext('Created')}
                                value={(
                                    <DateTime
                                        dateTime={firstcreated}
                                    />
                                )}
                            />
                        )}

                        {versioncreated && (
                            <MetadataItem
                                label={gettext('Last updated')}
                                value={<DateTime dateTime={versioncreated} />}
                            />
                        )}

                        <MetadataItem label={gettext('Original Id')} value={original_id} />

                        {(originalCreator?.length ?? 0) > 0 && (
                            <MetadataItem
                                label={gettext('Original creator')}
                                value={originalCreator}
                            />
                        )}

                        {(versioncreator?.length ?? 0) > 0 && (
                            <MetadataItem
                                label={gettext('Version creator')}
                                value={versioncreator}
                            />
                        )}

                        <SimpleListItem stacked data-test-id="metadata-item" data-test-value="GUID">
                            <CopyableTextBox
                                label={gettext('Guid').toUpperCase()}
                                value={guid}
                                toastMessagePosition="bottom-right"
                            />
                        </SimpleListItem>

                        <SimpleListItem stacked>
                            <Input
                                label={gettext('Unique name').toUpperCase()}
                                inlineLabel
                                type="text"
                                value={unique_name}
                                onChange={(value) => {
                                    onItemChange({
                                        ...article,
                                        unique_name: value,
                                    });
                                }}
                            />
                        </SimpleListItem>

                        <MetadataItem label={gettext('Type')} value={type} />

                        {renditions?.original != null && (
                            <MetadataItem
                                label={gettext('Type')}
                                value={`${renditions.original.width} x ${renditions.original.height}`}
                            />
                        )}

                        {article.type === 'picture' && article.archive_description !== article.description_text && (
                            <SimpleListItem stacked>
                                <AnnotationsPreview article={article} />
                            </SimpleListItem>
                        )}
                    </SimpleList>
                )}
            />
        );
    }
}

export function getMetadataWidget() {
    const metadataWidget: IArticleSideWidget = {
        _id: METADATA_WIDGET_ID,
        label: getLabel(),
        order: 1,
        icon: 'info',
        component: MetadataWidget,
    };

    return metadataWidget;
}
