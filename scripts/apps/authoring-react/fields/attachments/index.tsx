import {
    ICustomFieldType,
    IAttachmentsUserPreferences,
    IAttachmentsValueOperational,
    IAttachmentsValueStorage,
    IAttachmentsConfig,
} from 'superdesk-api';
import {gettext} from 'core/utils';
import {Editor} from './editor';
import {Preview} from './preview';
import {Difference} from './difference';
import {AuthoringAttachmentsWidget} from './authoring-widget';

type IAttachmentsField = ICustomFieldType<
    IAttachmentsValueOperational,
    IAttachmentsValueStorage,
    IAttachmentsConfig,
    IAttachmentsUserPreferences
>;

export function getWidgetLabel(): string {
    return gettext('Attachments');
}

export const ATTACHMENTS_FIELD_ID = 'attachments';
export const ATTACHMENTS_WIDGET_ID = 'attachments';

export function getAttachmentsField(): IAttachmentsField {
    const field: IAttachmentsField = {
        id: ATTACHMENTS_FIELD_ID,

        /**
         * Not generic due to:
         * - having a hardcoded fieldId in a side-widget
         *
         * Could be made generic by getting rid of side-widget
         * or changing side-widget to support multiple fields.
         */
        generic: false,

        label: gettext('Attachments (authoring-react)'),
        editorComponent: Editor,
        previewComponent: Preview,

        hasValue: (valueOperational) => valueOperational != null && valueOperational.length > 0,
        getEmptyValue: () => [],

        differenceComponent: Difference,
        configComponent: () => null,

        contributions: {
            authoringSideWidgets: [
                {
                    _id: ATTACHMENTS_WIDGET_ID,
                    label: getWidgetLabel(),
                    component: AuthoringAttachmentsWidget,
                    order: 8,
                    icon: 'attachment',

                    refreshBadgeWhileEditing: true,

                    // as in angular authoring: the count, or no badge when there are none
                    getBadge: (item, fieldsData) => {
                        const attachments = fieldsData?.has(ATTACHMENTS_FIELD_ID) === true
                            ? (fieldsData.get(ATTACHMENTS_FIELD_ID) as Array<unknown> | null)
                            : item.attachments;
                        const count = attachments?.length ?? 0;

                        return Promise.resolve(count > 0 ? count.toString() : null);
                    },
                },
            ],
        },
    };

    return field;
}
