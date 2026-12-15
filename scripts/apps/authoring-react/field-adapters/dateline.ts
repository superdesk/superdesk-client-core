import {
    IArticle,
    IAuthoringFieldV2,
    IDatelineFieldConfig,
    IFieldAdapter,
} from 'superdesk-api';
import {gettext} from 'core/utils';

export const dateline: IFieldAdapter<IArticle> = {
    getFieldV2: (fieldEditor) => {
        const fieldConfig: IDatelineFieldConfig = {
            hideDate: fieldEditor?.hideDate,
        };

        const fieldV2: IAuthoringFieldV2 = {
            id: 'dateline',
            name: gettext('Dateline'),
            fieldType: 'dateline',
            fieldConfig,
        };

        return fieldV2;
    },

    retrieveStoredValue: (item: IArticle) => item.dateline,

    storeValue: (value, article) => ({
        ...article,
        dateline: value,
    }),
};
