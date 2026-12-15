import React from 'react';
import {Map} from 'immutable';
import {noop} from 'lodash';
import {Loader, Spacer, SpacerBlock} from 'superdesk-ui-framework/react';
import type {IAIFieldView} from '../interfaces';
import {AIFieldInput} from './field-input';

interface IProps {
    fieldId: string;
    label: string;

    /** Null while loading */
    view: IAIFieldView | null;

    /** Unique on the page, editors act on events addressed to their id */
    editorId: string;

    /** At the end of the label's row */
    actions?: React.ReactNode;

    /** Under the editor */
    notes?: React.ReactNode;

    'data-test-id': string;
}

const noFieldsData = Map<string, unknown>();
const noPreferences = {};
const getNoVocabularyItems = () => [];

/** A read-only field, spaced as authoring's `ContentLayout` spaces fields */
export function AIField(props: IProps) {
    const {fieldId, label, view, editorId, actions, notes} = props;
    const Editor = view?.editor;

    return (
        <div
            className={`authoring-section__field authoring-field--${fieldId}`}
            data-test-id="ai-actions-field"
            data-test-value={fieldId}
        >
            <div data-test-id={props['data-test-id']}>
                <Spacer
                    h
                    gap="8"
                    justifyContent="space-between"
                    alignItems="center"
                    noWrap

                    // as tall as the small icon buttons, so labels line up with or without actions
                    style={{minHeight: 24}}
                >
                    <span className="field-label--base">{label}</span>
                    {actions}
                </Spacer>

                <SpacerBlock v gap="4" />
                <SpacerBlock v gap="8" />

                {Editor == null ? <Loader width="100%" height="48px" /> : (
                    <div data-test-id={`${props['data-test-id']}-text`}>
                        <Editor
                            editorId={editorId}
                            fieldId={fieldId}
                            container={AIFieldInput}
                            value={view.value}
                            config={view.field.fieldConfig}
                            language={view.language}
                            uiTheme={view.uiTheme}
                            readOnly
                            fieldsData={noFieldsData}
                            item={undefined}
                            editorPreferences={noPreferences}
                            onChange={noop}
                            onEditorPreferencesChange={noop}
                            reinitialize={noop}
                            computeLatestEntity={noop}
                            getVocabularyItems={getNoVocabularyItems}
                        />
                    </div>
                )}

                {notes != null && (
                    <>
                        <SpacerBlock v gap="8" />
                        {notes}
                    </>
                )}
            </div>
        </div>
    );
}
