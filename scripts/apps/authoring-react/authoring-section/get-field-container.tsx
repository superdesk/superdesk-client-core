/* eslint-disable react/no-multi-comp */
import React from 'react';
import classNames from 'classnames';
import {IAuthoringFieldV2, IEditorComponentContainerProps, IPropsAuthoringFieldTemplate} from 'superdesk-api';
import {Switch} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';

export interface IGetFieldContainerOptions {
    useHeaderLayout: boolean,
    canBeToggled: boolean,
    field: IAuthoringFieldV2,
    toggledOn: boolean,
    toggleField: (fieldId: string) => void,
    readOnly: boolean,
    validationError?: string,
    fieldTemplate: React.ComponentType<IPropsAuthoringFieldTemplate> | null;
}

export function getFieldContainer(options: IGetFieldContainerOptions) {
    const {
        useHeaderLayout,
        canBeToggled,
        field,
        toggledOn,
        toggleField,
        readOnly,
        validationError,
    } = options;

    const FieldTemplate = options.fieldTemplate;

    if (FieldTemplate != null) {
        class Component extends React.PureComponent<IEditorComponentContainerProps> {
            render() {
                return (
                    <FieldTemplate
                        field={field}
                        input={this.props.children}
                        validationError={validationError}
                        miniToolbar={this.props.miniToolbar}
                        labelActions={this.props.labelActions}
                    />
                );
            }
        }

        return Component;
    }

    const toggle = canBeToggled && (
        <Switch
            label={{content: gettext('Toggle field')}}
            value={toggledOn}
            readOnly={readOnly}
            onChange={() => {
                toggleField(field.id);
            }}
        />
    );


    class HeaderLayout extends React.PureComponent<IEditorComponentContainerProps> {
        render() {
            const {miniToolbar, labelActions} = this.props;
            const hint = validationError ?? field.helperText;

            return (
                <div className="authoring-header-field">
                    <span
                        data-test-id="authoring-field-label"
                        className={classNames(
                            'form-label',
                            {
                                'form-label--required': field.fieldConfig.required,
                                'form-label--invalid': validationError != null,
                            },
                        )}
                    >
                        {field.name}
                        {labelActions}
                    </span>

                    {canBeToggled && (
                        <div className="authoring-field-toggle" data-test-id="field-toggle">{toggle}</div>
                    )}

                    {/*
                        `sd-input-style` is what angular puts on a header field's holder
                        (`getTemplateForHeader` in core/editor3/directive.tsx), and the only thing
                        that makes an editor3 field look like a boxed input: it cuts
                        `.Editor3-root`'s border down to the bottom one, so focus reads as an
                        underline rather than a frame.
                    */}
                    <div
                        className="authoring-header__input-holder sd-input-style"
                        data-test-id="authoring-field-input"
                    >
                        {this.props.children}
                    </div>

                    {(hint != null || miniToolbar != null) && (
                        <div className="d-flex justify-end items-start gap-1 mt-0-5">
                            {hint != null && (
                                <span
                                    className={classNames(
                                        'flex-1',
                                        validationError != null
                                            ? 'input-field-error'
                                            : 'authoring-header-field__hint',
                                    )}
                                >
                                    {hint}
                                </span>
                            )}

                            {miniToolbar}
                        </div>
                    )}
                </div>
            );
        }
    }

    class ContentLayout extends React.PureComponent<IEditorComponentContainerProps> {
        render() {
            const {miniToolbar, labelActions, children} = this.props;

            // Rendered as a fragment: header and content sit directly in `.authoring-field`, which
            // spaces them. A field that is toggled off renders this without children, header only.
            return (
                <>
                    <div className="authoring-field__header">
                        <div
                            className={classNames(
                                'authoring-field__label-row',
                                {'authoring-field__label-row--with-toolbar': miniToolbar != null},
                            )}
                        >
                            <span
                                data-test-id="authoring-field-label"
                                className={classNames(
                                    'field-label--base',
                                    {'field-label--base--invalid': validationError != null},
                                )}
                            >
                                {field.name}
                            </span>

                            {field.fieldConfig.required && (
                                <span className="authoring-field__required">{gettext('Required')}</span>
                            )}

                            {labelActions}
                            {miniToolbar}
                        </div>

                        {canBeToggled && (
                            <div className="authoring-field-toggle" data-test-id="field-toggle">{toggle}</div>
                        )}

                        {validationError != null && (
                            <div className="input-field-error">{validationError}</div>
                        )}
                    </div>

                    {children != null && (
                        <div className="authoring-field__content">{children}</div>
                    )}
                </>
            );
        }
    }

    const Container = useHeaderLayout ? HeaderLayout : ContentLayout;

    return Container;
}
