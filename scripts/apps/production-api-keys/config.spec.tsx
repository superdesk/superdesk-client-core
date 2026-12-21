import React from 'react';
import {mount} from 'enzyme';
import {noop} from 'lodash';
import {GenericListPageItemViewEdit} from 'core/ui/components/ListPage/generic-list-page-item-view-edit';
import {getInitialValues} from 'core/ui/components/generic-form/get-initial-values';
import {SelectMultipleValues} from 'core/ui/components/generic-form/input-types/select-multiple-values';
import {notify} from 'core/notify/notify';
import {getProductionApiKeysFormConfig} from './config';
import type {IProductionApiKeyConfig} from './utils';

function mountForm(item: Partial<IProductionApiKeyConfig>, onSave: jasmine.Spy) {
    return mount(
        <GenericListPageItemViewEdit<IProductionApiKeyConfig>
            operation={item._id == null ? 'creation' : 'editing'}
            editMode
            hiddenFields={['scope']}
            getFormConfig={getProductionApiKeysFormConfig}
            item={item}
            onEditModeChange={noop}
            onClose={noop}
            onSave={onSave}
            labelForSaveButton="Save"
        />,
    );
}

describe('API client registration', () => {
    it('sets the MCP scope when the client type changes and submits the callback URL', async () => {
        const onSave = jasmine.createSpy('onSave').and.returnValue(Promise.resolve());
        const wrapper = mountForm(getInitialValues(getProductionApiKeysFormConfig()), onSave);

        await new Promise((resolve) => setTimeout(resolve));
        wrapper.update();
        wrapper.find('select').simulate('change', {target: {value: 'mcp'}});
        expect(wrapper.text()).toContain('must not be enabled in production');
        wrapper.find('input[data-test-id="gform-input--name"]').simulate('change', {
            target: {value: 'MCP server'},
        });
        wrapper.find('input[data-test-id="gform-input--redirect_uri"]').simulate('change', {
            target: {value: 'https://mcp.example/callback'},
        });

        await (wrapper.instance() as GenericListPageItemViewEdit<IProductionApiKeyConfig>).handleSave();
        expect(onSave).toHaveBeenCalledWith(jasmine.objectContaining({
            name: 'MCP server',
            client_type: 'mcp',
            scope: ['superdesk:read'],
            redirect_uri: 'https://mcp.example/callback',
        }));
        wrapper.unmount();
    });

    it('allows the administrator to choose additional MCP scopes', async () => {
        const onSave = jasmine.createSpy('onSave').and.returnValue(Promise.resolve());
        const wrapper = mountForm({
            _id: 'client',
            name: 'MCP server',
            client_type: 'mcp',
            scope: ['superdesk:read'],
            redirect_uri: 'https://mcp.example/callback',
        }, onSave);

        wrapper.find(SelectMultipleValues).prop('onChange')(['superdesk:read', 'superdesk:write', 'superdesk:publish']);
        await (wrapper.instance() as GenericListPageItemViewEdit<IProductionApiKeyConfig>).handleSave();
        expect(onSave).toHaveBeenCalledWith(jasmine.objectContaining({
            scope: ['superdesk:read', 'superdesk:write', 'superdesk:publish'],
        }));
        wrapper.unmount();
    });

    it('clears the MCP scope when switching back to a production API client', async () => {
        const onSave = jasmine.createSpy('onSave').and.returnValue(Promise.resolve());
        const wrapper = mountForm(getInitialValues(getProductionApiKeysFormConfig()), onSave);

        await new Promise((resolve) => setTimeout(resolve));
        wrapper.update();
        wrapper.find('select').simulate('change', {target: {value: 'mcp'}});
        wrapper.find('select').simulate('change', {target: {value: 'service'}});

        const instance = wrapper.instance() as GenericListPageItemViewEdit<IProductionApiKeyConfig>;

        expect(instance.state.nextItem.scope).toEqual([]);
        expect(wrapper.find('input[data-test-id="gform-input--redirect_uri"]').exists()).toBe(false);
        wrapper.unmount();
    });

    it('keeps an existing MCP client type fixed and retains its scope when editing', async () => {
        const onSave = jasmine.createSpy('onSave').and.returnValue(Promise.resolve());
        const wrapper = mountForm({
            _id: 'client',
            name: 'MCP server',
            client_type: 'mcp',
            scope: ['superdesk:read'],
            redirect_uri: 'https://mcp.example/callback',
        }, onSave);

        await new Promise((resolve) => setTimeout(resolve));
        wrapper.update();
        expect(wrapper.find('select').prop('disabled')).toBe(true);
        wrapper.find('input[data-test-id="gform-input--redirect_uri"]').simulate('change', {
            target: {value: 'https://mcp.example/new-callback'},
        });

        await (wrapper.instance() as GenericListPageItemViewEdit<IProductionApiKeyConfig>).handleSave();
        expect(onSave).toHaveBeenCalledWith(jasmine.objectContaining({
            client_type: 'mcp',
            scope: ['superdesk:read'],
            redirect_uri: 'https://mcp.example/new-callback',
        }));
        wrapper.unmount();
    });

    it('can edit a legacy production API client without a client type', async () => {
        const onSave = jasmine.createSpy('onSave').and.returnValue(Promise.resolve());
        const wrapper = mountForm({
            _id: 'client',
            name: 'Production client',
            scope: ['ARCHIVE_READ'],
        }, onSave);

        wrapper.find('input[data-test-id="gform-input--name"]').simulate('change', {
            target: {value: 'Updated client'},
        });
        await (wrapper.instance() as GenericListPageItemViewEdit<IProductionApiKeyConfig>).handleSave();
        expect(onSave).toHaveBeenCalledWith(jasmine.objectContaining({
            name: 'Updated client',
            scope: ['ARCHIVE_READ'],
        }));
        wrapper.unmount();
    });

    it('shows model-level errors returned by the server', async () => {
        const error = 'Value error, Redirect URI must use HTTPS';
        const onSave = jasmine.createSpy('onSave').and.returnValue(Promise.reject({
            _status: 'ERR',
            _issues: {'': {value_error: error}},
        }));
        const notifyError = spyOn(notify, 'error');
        const wrapper = mountForm({
            _id: 'client',
            name: 'MCP server',
            client_type: 'mcp',
            scope: ['superdesk:read'],
            redirect_uri: 'http://example.com/callback',
        }, onSave);

        await (wrapper.instance() as GenericListPageItemViewEdit<IProductionApiKeyConfig>).handleSave();
        expect(notifyError).toHaveBeenCalledWith(error);
        wrapper.unmount();
    });
});
