/* eslint-disable react/no-multi-comp */
import React from 'react';
import classNames from 'classnames';
import {IAuthoringFieldV2, IEditorComponentContainerProps, IPropsAuthoringFieldTemplate} from 'superdesk-api';
import {Switch} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import {Spacer, SpacerBlock} from 'core/ui/components/Spacer';

export const RequiredIndicatorForContent = () => (
    <span
        style={{
            fontSize: 'var(--text-size-base)',
            fontStyle: 'italic',
        }}
    >
        {gettext('Required')}
    </span>
);

export interface IGetFieldContainerOptions {
    useHeaderLayout: boolean,
    canBeToggled: boolean,
    field: IAuthoringFieldV2,
    toggledOn: boolean,
    toggleField: (fieldId: string) => void,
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
            const {miniToolbar, labelActions} = this.props;

            return (
                <div className="authoring-section__field">
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                        }}
                    >
                        <Spacer h gap="8" noGrow noWrap>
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
                                <RequiredIndicatorForContent />
                            )}

                            {labelActions}
                        </Spacer>

                        {
                            miniToolbar != null && (
                                <div>{miniToolbar}</div>
                            )
                        }
                    </div>

                    <SpacerBlock v gap="4" />

                    {canBeToggled && (
                        <div className="authoring-field-toggle" data-test-id="field-toggle">{toggle}</div>
                    )}

                    {
                        validationError != null && (
                            <div className="input-field-error">{validationError}</div>
                        )
                    }

                    {(!canBeToggled || toggledOn) && (
                        <SpacerBlock v gap="8" />
                    )}

                    {this.props.children}
                </div>
            );
        }
    }

    const Container = useHeaderLayout ? HeaderLayout : ContentLayout;

    return Container;
}
