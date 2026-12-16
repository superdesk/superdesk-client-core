import {GenericFormFieldType} from 'core/ui/components/generic-form/interfaces/form';
import {gettext} from 'core/utils';
import type {IFormField, IFormGroup} from 'superdesk-api';
import type {IProductionApiKeyConfig} from './utils';

export function getProductionApiKeysFormConfig(
    item?: Partial<IProductionApiKeyConfig>,
): IFormGroup<IProductionApiKeyConfig> {
    const isMcp = item?.client_type === 'mcp';
    const clientTypeField: IFormField<IProductionApiKeyConfig> = item?._id != null && item.client_type == null
        ? {
            field: 'legacy_client_type_info',
            type: GenericFormFieldType.alert,
            component_parameters: {style: 'info'},
            value: gettext('Production API client'),
        }
        : {
            label: gettext('Client type'),
            type: GenericFormFieldType.select,
            field: 'client_type',
            required: true,
            defaultValue: 'service',
            component_parameters: {
                disabled: item?._id != null,
                options: [
                    {id: 'service', label: gettext('Production API')},
                    {id: 'mcp', label: gettext('MCP server')},
                ],
            },
            onChange: (value, changeField) => {
                changeField('scope', value === 'mcp' ? ['superdesk:read'] : []);
            },
        };

    return {
        direction: 'vertical',
        type: 'inline',
        form: [
            {
                label: gettext('Name'),
                type: GenericFormFieldType.plainText,
                field: 'name',
                required: true,
            },
            clientTypeField,
            ...(isMcp ? [{
                label: gettext('Redirect URI'),
                type: GenericFormFieldType.plainText,
                field: 'redirect_uri',
                required: true,
                component_parameters: {
                    info: gettext('The MCP server callback URL. HTTPS is required except for loopback addresses.'),
                },
            } as const, {
                label: gettext('Scopes'),
                type: GenericFormFieldType.selectMultiple,
                field: 'scope',
                required: true,
                component_parameters: {
                    items: [
                        {id: 'superdesk:read', label: gettext('Read')},
                        {id: 'superdesk:write', label: gettext('Write')},
                        {id: 'superdesk:publish', label: gettext('Publish and withdraw')},
                    ],
                    dataTestId: 'gform-input--scope',
                },
            } as const, {
                field: 'mcp_scope_info',
                type: GenericFormFieldType.alert,
                component_parameters: {style: 'warning'},
                value: gettext(
                    'MCP delegated access is experimental and must not be enabled in production. '
                    + 'Only explicitly supported API operations are available; user permissions also apply.',
                ),
            } as const] : [{
                label: gettext('Scopes'),
                type: GenericFormFieldType.selectMultiple,
                field: 'scope',
                required: true,
                component_parameters: {
                    items: [
                        {id: 'ARCHIVE_READ', label: gettext('Archive')},
                        {id: 'DESKS_READ', label: gettext('Desks')},
                        {id: 'USERS_READ', label: gettext('Users')},
                        {id: 'CONTACTS_READ', label: gettext('Contacts')},
                        {id: 'PLANNING_READ', label: gettext('Planning')},
                        {id: 'EVENTS_READ', label: gettext('Events')},
                        {id: 'ASSIGNMENTS_READ', label: gettext('Assignments')},
                        {id: 'CONTENT_LISTS_READ', label: gettext('Content lists')},
                    ],
                    dataTestId: 'gform-input--scope',
                },
            } as const]),
            {
                field: 'custom_alert',
                type: GenericFormFieldType.alert,
                component_parameters: {
                    style: 'warning',
                },
                value: gettext(
                    'Your Client ID and Client Secret will be generated when you save. '
                    + 'Make sure to copy the Client Secret immediately. '
                    + 'It will only be shown once and it cannot be retrieved later.',
                ),
            },
            {
                direction: 'vertical',
                type: {
                    label: gettext('Credentials'),
                    openByDefault: true,
                },
                form: [
                    {
                        label: gettext('Client ID'),
                        type: GenericFormFieldType.readonlyCopyableText,
                        field: '_id',
                    },
                    {
                        label: gettext('Client Secret'),
                        type: GenericFormFieldType.readonlyCopyableText,
                        field: 'password',
                        component_parameters: {
                            defaultAfterCreation: '* * * * * * * *',
                            infoText: gettext('Copy this now, you won\'t be able to access it again.'),
                        },
                    },
                ],
            },
        ],
    };
}
