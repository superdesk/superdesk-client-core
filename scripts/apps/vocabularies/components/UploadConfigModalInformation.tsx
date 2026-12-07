import React from 'react';
import {IconV2} from 'superdesk-ui-framework/react';

export const UploadConfigModalInformation = ({label}) => {
    return (
        <div className="sd-alert sd-alert--hollow sd-alert--primary sd-alert--margin-normal">
            <IconV2 name="info" size="large" className="icon--blue sd-alert__icon" />
            <span>{label}</span>
        </div>
    );
};
