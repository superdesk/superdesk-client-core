import {gettext} from 'core/utils';
import React from 'react';
import {IconV2} from 'superdesk-ui-framework/react';

export const UploadComplete = () => {
    return (
        <div className="file-uploaded">
            <IconV2 name="circle-check-big" size="medium" className="sd-file-upload__icon" />
            <p>{gettext('Your upload was successful')}</p>
        </div>
    );
};
