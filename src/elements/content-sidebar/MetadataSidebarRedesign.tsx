/**
 * @file Redesigned Metadata sidebar component
 * @author Box
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import flow from 'lodash/flow';
import { FormattedMessage, useIntl } from 'react-intl';
import { RouteComponentProps } from 'react-router-dom';
import { InlineError, LoadingIndicator } from '@box/blueprint-web';
import {
    AutofillContextProvider,
    FilterInstancesDropdown,
    MetadataEmptyState,
    MetadataInstanceList,
    type FormValues,
    type JSONPatchOperations,
    type MetadataTemplate,
    type MetadataTemplateInstance,
} from '@box/metadata-editor';
import {
    type MetadataTemplateApiResponse,
    type MetadataTemplateCreateBody,
    type MetadataTemplatePatchItem,
} from '@box/metadata-template-editor';
import { TreeQueryInput } from '@box/combobox-with-api';
import type {
    FetchAvatarUrls,
    FetchUsers,
} from '@box/metadata-editor/lib/components/metadata-editor-fields/components/metadata-user-field/types.js';

import type { GetPreviewForMetadataReturnType } from './types/BoxAISidebarTypes';
import API from '../../api';
import SidebarContent from './SidebarContent';
import { withAPIContext } from '../common/api-context';
import { withErrorBoundary } from '../common/error-boundary';
import { withLogger } from '../common/logger';
import { useFeatureEnabled } from '../common/feature-checking';
import { withRouterIfEnabled } from '../common/routing';
import { type InternalSidebarNavigationHandler } from '../common/types/SidebarNavigation';
import { resolveScopeOrNamespace } from '../../api/metadataNamespaceUtils';
import {
    ORIGIN_METADATA_SIDEBAR_REDESIGN,
    SIDEBAR_VIEW_METADATA,
    ERROR_CODE_FETCH_METADATA_TEMPLATES,
    ERROR_CODE_METADATA_STRUCTURED_TEXT_REP,
    METADATA_SCOPE_MODE_SCOPED,
} from '../../constants';
import { EVENT_JS_READY } from '../common/logger/constants';
import { mark } from '../../utils/performance';
import useSidebarMetadataFetcher, { STATUS } from './hooks/useSidebarMetadataFetcher';

import { type WithLoggerProps } from '../../common/types/logging';
import { type MetadataApiVersion } from '../../common/types/api';

import messages from '../common/messages';
import './MetadataSidebarRedesign.scss';
import MetadataInstanceEditor from './MetadataInstanceEditor';
import MetadataTemplateDropdown from './MetadataTemplateDropdown';
import { convertTemplateToTemplateInstance } from './utils/convertTemplateToTemplateInstance';
import { isExtensionSupportedForMetadataSuggestions } from './utils/isExtensionSupportedForMetadataSuggestions';
import {
    deriveMetadataTemplateKey,
    isSameMetadataTemplate,
    type MetadataTemplateIdentity,
} from './utils/metadataTemplateIdentity';
import {
    createTaxonomyItemsService,
    metadataTaxonomiesListFetcher,
    metadataTaxonomyByKeyFetcher,
    metadataTaxonomyFetcher,
    metadataTaxonomyNodeAncestorsFetcher,
    type TaxonomyFieldConfig,
} from './fetchers/metadataTaxonomyFetcher';
import { useMetadataSidebarFilteredTemplates } from './hooks/useMetadataSidebarFilteredTemplates';
import useMetadataFieldSelection from './hooks/useMetadataFieldSelection';
import useMetadataSidebarUnsavedChangesGuard from './hooks/useMetadataSidebarUnsavedChangesGuard';
import useMetadataTemplateEditor from './hooks/useMetadataTemplateEditor';
import useCanCreateTemplateAtRoot from './hooks/useCanCreateTemplateAtRoot';
import useMetadataTemplateItemsService from './hooks/useMetadataTemplateItemsService';
import { type MetadataTemplateLocator } from './hooks/useMetadataTemplateEventService';
import useMetadataNamespaceContext, { type MetadataScopeMode } from './hooks/useMetadataNamespaceContext';

const MARK_NAME_JS_READY = `${ORIGIN_METADATA_SIDEBAR_REDESIGN}_${EVENT_JS_READY}`;
// Shared default - a new array on every render would retrigger the filtered templates effect endlessly
const EMPTY_FILTERED_TEMPLATE_IDS: string[] = [];

mark(MARK_NAME_JS_READY);

export interface ExternalProps {
    isFeatureEnabled: boolean;
    getStructuredTextRep?: (fileId: string, accessToken: string) => Promise<string>;
    /** Custom user/group search fetcher (e.g. a session-authenticated contacts endpoint). */
    fetchUsers?: FetchUsers;
    /** Custom avatar URL resolver. */
    fetchAvatarUrls?: FetchAvatarUrls;
    /**
     * Host-provided migration mode (`SCOPED` | `MIGRATION` | `FINAL`).
     * When omitted (and opt-in is on), the sidebar stays in SCOPED.
     */
    metadataNamespaceMode?: MetadataScopeMode | null;
    /**
     * Host-provided Box API version sent in the `box-version` header on metadata-api calls.
     * When omitted, no `box-version` header is sent.
     */
    metadataApiVersion?: MetadataApiVersion;
    /**
     * Host-provided enterprise id (numeric, numeric string, or `enterprise_<id>` FQN).
     * Required for MIGRATION/FINAL template management. Hosts own this value.
     */
    enterpriseId?: string | number;
}

interface PropsWithoutContext extends ExternalProps {
    elementId: string;
    fileExtension?: string;
    fileId: string;
    filteredTemplateIds?: string[];
    getPreview: () => GetPreviewForMetadataReturnType;
    hasSidebarInitialized?: boolean;
}

export interface ErrorContextProps {
    onError: (error: Error, code: string, contextInfo?: Record<string, unknown>) => void;
}

export interface SuccessContextProps {
    onSuccess: (code: string, showNotification: boolean) => void;
}

export interface MetadataSidebarRedesignProps
    extends PropsWithoutContext,
        ErrorContextProps,
        SuccessContextProps,
        WithLoggerProps,
        Partial<RouteComponentProps> {
    api: API;
    createSessionRequest?: (
        payload: Record<string, unknown>,
        fileId: string,
    ) => Promise<{ metadata: { is_large_file: boolean } }>;
    internalSidebarNavigationHandler?: InternalSidebarNavigationHandler;
    onEditingStateChange?: (isEditing: boolean) => void;
    registerOpenWarningModalCallback?: (handleWarningModalOpen: (isOpen: boolean) => void) => void;
    onWarningModalDiscard?: () => void;
    onWarningModalClose?: () => void;
    routerDisabled?: boolean;
    trackEvent?: (eventName: string, data?: Record<string, unknown>) => void;
}

function MetadataSidebarRedesign({
    api,
    elementId,
    fileExtension,
    fileId,
    fetchAvatarUrls,
    fetchUsers,
    filteredTemplateIds = EMPTY_FILTERED_TEMPLATE_IDS,
    getPreview,
    history,
    internalSidebarNavigationHandler,
    onError,
    onSuccess,
    isFeatureEnabled,
    createSessionRequest,
    getStructuredTextRep,
    metadataNamespaceMode: hostMetadataNamespaceMode,
    metadataApiVersion,
    enterpriseId: hostEnterpriseId,
    onEditingStateChange,
    registerOpenWarningModalCallback,
    onWarningModalDiscard,
    onWarningModalClose,
    routerDisabled,
    trackEvent,
}: MetadataSidebarRedesignProps) {
    const { formatMessage } = useIntl();
    const isBoxAiSuggestionsEnabled: boolean = useFeatureEnabled('metadata.aiSuggestions.enabled');
    const isBetaLanguageEnabled: boolean = useFeatureEnabled('metadata.betaLanguage.enabled');
    const isMetadataMultiLevelTaxonomyFieldEnabled: boolean = useFeatureEnabled('metadata.multilevelTaxonomy.enabled');
    const isMetadataTaxonomyPickerEnabled: boolean = useFeatureEnabled('metadata.taxonomyPicker.enabled');
    const isMetadataUserFieldEnabled: boolean = useFeatureEnabled('metadata.userField.enabled');
    const isAdvancedExtractAgentEnabled: boolean = useFeatureEnabled('metadata.extractAdvancedAgents.enabled');
    const isDeleteConfirmationModalCheckboxEnabled: boolean = useFeatureEnabled(
        'metadata.deleteConfirmationModalCheckbox.enabled',
    );

    const isConfidenceScoreReviewEnabled: boolean = useFeatureEnabled('metadata.confidenceScore.enabled');
    const isBoundingBoxEnabled = useFeatureEnabled('metadata.boundingBox.enabled');
    const shouldFetchDetailedMetadata: boolean = useFeatureEnabled('metadata.fetchDetailedMetadata.enabled');
    const isConfidenceScoreApiEnabled: boolean = useFeatureEnabled('metadata.confidenceScoreApi.enabled');
    const isBoundingBoxApiEnabled: boolean = useFeatureEnabled('metadata.boundingBoxApi.enabled');

    const isBoundingBoxOrConfidenceScoreReviewEnabled = isBoundingBoxEnabled || isConfidenceScoreReviewEnabled;

    const {
        enterpriseId,
        isLoading: isNamespaceContextLoading,
        metadataNamespaceMode,
        isTemplateManagementEnabled,
    } = useMetadataNamespaceContext({
        ...(hostMetadataNamespaceMode !== undefined ? { metadataNamespaceMode: hostMetadataNamespaceMode } : {}),
        ...(hostEnterpriseId !== undefined ? { enterpriseId: hostEnterpriseId } : {}),
    });

    const {
        clearExtractError,
        extractSuggestions,
        file,
        handleCreateMetadataInstance,
        handleDeleteMetadataInstance,
        handleUpdateMetadataInstance,
        refetchMetadata,
        templates,
        extractErrorCode,
        errorMessage,
        status,
        templateInstances,
    } = useSidebarMetadataFetcher(
        api,
        fileId,
        onError,
        onSuccess,
        isFeatureEnabled,
        isConfidenceScoreReviewEnabled,
        isBoundingBoxEnabled,
        isConfidenceScoreApiEnabled,
        isBoundingBoxApiEnabled,
        {
            enterpriseFqn: enterpriseId,
            isLoading: isNamespaceContextLoading,
            metadataNamespaceMode,
            ...(metadataApiVersion ? { metadataApiVersion } : {}),
        },
        shouldFetchDetailedMetadata,
    );
    const isSessionInitiated = useRef(false);

    const [isLargeFile, setIsLargeFile] = useState<boolean>(false);

    const [editingTemplate, setEditingTemplate] = useState<MetadataTemplateInstance | null>(null);
    const [isUnsavedChangesModalOpen, setIsUnsavedChangesModalOpen] = useState<boolean>(false);
    const [isDeleteButtonDisabled, setIsDeleteButtonDisabled] = useState<boolean>(false);
    const [shouldShowOnlyReviewFields, setShouldShowOnlyReviewFields] = useState<boolean>(false);
    const { selectedMetadataFieldId, handleSelectMetadataField } = useMetadataFieldSelection(getPreview, trackEvent);
    const [appliedTemplateInstances, setAppliedTemplateInstances] =
        useState<Array<MetadataTemplateInstance | MetadataTemplate>>(templateInstances);
    const [pendingTemplateToEdit, setPendingTemplateToEdit] = useState<MetadataTemplateInstance | null>(null);

    // Template management — gated behind opt-in and non-SCOPED mode.
    const [isDropdownOpen, setIsDropdownOpen] = useState<boolean | undefined>(undefined);

    // API-backed ItemsService for MetadataTemplateBrowser — only active when template management is enabled.
    const itemsService = useMetadataTemplateItemsService(
        api,
        file,
        isTemplateManagementEnabled ? enterpriseId : undefined,
        templates ?? [],
        metadataApiVersion,
    );
    // The browser reads this only when it mounts, so the dropdown is keyed on
    // the resolved value and remounts once the root namespace grant arrives.
    const canCreateAtRoot = useCanCreateTemplateAtRoot(
        api,
        file,
        isTemplateManagementEnabled ? enterpriseId : undefined,
        metadataApiVersion,
    );

    const { handleUnsavedChangesModalOpen, pendingNavLocation, setPendingNavLocation, unblockRouterHistory } =
        useMetadataSidebarUnsavedChangesGuard({
            editingTemplate,
            fileId,
            history,
            isBoundingBoxOrConfidenceScoreReviewEnabled,
            onWarningModalClose,
            onEditingStateChange,
            setEditingTemplate,
            setIsUnsavedChangesModalOpen,
            setPendingTemplateToEdit,
            registerOpenWarningModalCallback,
        });

    const shouldFetchStructuredTextRep =
        isBoxAiSuggestionsEnabled &&
        fileExtension?.toLowerCase() === 'pdf' &&
        api.options?.token &&
        !!getStructuredTextRep;

    // Fetch structured text representation for Box AI
    useEffect(() => {
        if (shouldFetchStructuredTextRep) {
            api.options.token(fileId).then(({ read }) => {
                getStructuredTextRep(fileId, read)
                    .then()
                    .catch(error => {
                        onError(error, ERROR_CODE_METADATA_STRUCTURED_TEXT_REP);
                    });
            });
        }
    }, [
        api.options,
        fileExtension,
        fileId,
        getStructuredTextRep,
        isBoxAiSuggestionsEnabled,
        onError,
        shouldFetchStructuredTextRep,
    ]);

    useEffect(() => {
        // disable only pre-existing template instances from dropdown if not editing or editing pre-exiting one
        const isEditingTemplateAlreadyExisting =
            editingTemplate && templateInstances.some(t => isSameMetadataTemplate(t, editingTemplate));

        if (!editingTemplate || isEditingTemplateAlreadyExisting) {
            setAppliedTemplateInstances(templateInstances);
        } else {
            setAppliedTemplateInstances([...templateInstances, editingTemplate]);
        }
    }, [editingTemplate, templateInstances, templateInstances.length]);

    const handleTemplateSelect = (selectedTemplate: MetadataTemplate) => {
        clearExtractError();
        setIsDropdownOpen(false);

        if (editingTemplate) {
            setPendingTemplateToEdit(convertTemplateToTemplateInstance(file, selectedTemplate));
            setIsUnsavedChangesModalOpen(true);
        } else {
            setEditingTemplate(convertTemplateToTemplateInstance(file, selectedTemplate));
            setIsDeleteButtonDisabled(true);
        }
    };

    // Mode and API version are constructor options. Each getMetadataAPI() builds a new client.
    const metadataAPI = useCallback(
        () =>
            api.getMetadataAPI(
                false,
                metadataNamespaceMode || metadataApiVersion
                    ? {
                          ...(metadataNamespaceMode ? { metadataNamespaceMode } : {}),
                          ...(metadataApiVersion ? { metadataApiVersion } : {}),
                      }
                    : undefined,
            ),
        [api, metadataApiVersion, metadataNamespaceMode],
    );

    // The sidebar only loads templates at the enterprise root, so a template the browser
    // lists under a child namespace has no entry in `templates` to select. Fetch its
    // schema on demand instead of dropping the click.
    const fetchTemplateByLocator = useCallback(
        async ({ id, namespaceFqn, templateKey }: MetadataTemplateLocator): Promise<MetadataTemplate | null> => {
            const schema = (await metadataAPI().getTemplateSchemaForEditor(
                namespaceFqn,
                templateKey,
                file,
            )) as MetadataTemplateApiResponse | null;

            if (!schema) {
                return null;
            }

            // `scope` is left unset on purpose: instance URLs resolve `scope` ahead of
            // `namespace`, so carrying the enterprise root here would write the instance
            // to the wrong namespace.
            return {
                id,
                type: 'metadata_template',
                templateKey: schema.templateKey ?? templateKey,
                displayName: schema.displayName ?? templateKey,
                namespace: schema.namespace ?? namespaceFqn,
                hidden: schema.hidden ?? false,
                fields: schema.fields ?? [],
            } as unknown as MetadataTemplate;
        },
        [file, metadataAPI],
    );

    const handleTemplateSelectError = useCallback(
        (error: Error) => {
            onError(error, ERROR_CODE_FETCH_METADATA_TEMPLATES, { showNotification: true });
        },
        [onError],
    );

    const handleCreateTemplate = useCallback(
        async (body: MetadataTemplateCreateBody) => {
            // The editor has no key input and submits ''. Derive a key from the
            // display name when it contains ASCII letters or digits. Otherwise omit
            // the field so the API generates one — an empty string is rejected.
            const { templateKey: submittedKey, ...bodyWithoutTemplateKey } = body;
            let requestBody: MetadataTemplateCreateBody | Omit<MetadataTemplateCreateBody, 'templateKey'> = body;
            if (!submittedKey?.trim()) {
                const derivedKey = deriveMetadataTemplateKey(body.displayName);
                requestBody = derivedKey
                    ? { ...bodyWithoutTemplateKey, templateKey: derivedKey }
                    : bodyWithoutTemplateKey;
            }

            await new Promise<void>((resolve, reject) => {
                metadataAPI().createMetadataTemplate(
                    file,
                    requestBody,
                    () => {
                        refetchMetadata();
                        resolve();
                    },
                    (error: Error, code: string) => {
                        onError(error, code);
                        reject(error);
                    },
                );
            });
        },
        [file, metadataAPI, onError, refetchMetadata],
    );

    const fetchTaxonomyByKey = useCallback(
        ({ namespace, taxonomyKey }: { namespace: string; taxonomyKey: string }) =>
            metadataTaxonomyByKeyFetcher(api, fileId, namespace, taxonomyKey),
        [api, fileId],
    );

    // Taxonomies are not namespaced yet — one enterprise-scoped catalogue for the picker.
    const fetchTaxonomies = useMemo(() => {
        if (!enterpriseId) {
            return undefined;
        }

        return () => metadataTaxonomiesListFetcher(api, fileId, enterpriseId);
    }, [api, fileId, enterpriseId]);

    const handleEditTemplate = useCallback(
        (patchItems: MetadataTemplatePatchItem[], identifier: { namespaceFQN: string; templateKey: string }) =>
            new Promise<void>((resolve, reject) => {
                metadataAPI().updateMetadataTemplate(
                    file,
                    identifier.namespaceFQN,
                    identifier.templateKey,
                    patchItems,
                    () => {
                        refetchMetadata();
                        resolve();
                    },
                    (error: Error, code: string) => {
                        onError(error, code);
                        reject(error);
                    },
                );
            }),
        [file, metadataAPI, onError, refetchMetadata],
    );

    const {
        openCreate,
        openEdit,
        modal: templateEditorModal,
    } = useMetadataTemplateEditor({
        onCreate: handleCreateTemplate,
        onEdit: handleEditTemplate,
        fetchTaxonomyByKey,
        fetchTaxonomies,
    });

    // Opens the template editor in create mode — also dismisses the dropdown popover.
    const handleOpenCreateEditor = useCallback(
        (namespaceFqn: string) => {
            setIsDropdownOpen(false);
            openCreate(namespaceFqn);
        },
        [openCreate],
    );

    // Opens the template editor in edit mode — also dismisses the dropdown popover.
    const handleOpenEditEditor = useCallback(
        ({ namespaceFqn, templateKey }: { namespaceFqn: string; templateKey: string }) => {
            setIsDropdownOpen(false);
            openEdit({
                namespaceFqn,
                templateKey,
                fetchTemplate: () =>
                    metadataAPI().getTemplateSchemaForEditor(
                        namespaceFqn,
                        templateKey,
                        file,
                    ) as Promise<MetadataTemplateApiResponse>,
            });
        },
        [file, metadataAPI, openEdit],
    );

    const handleCancel = () => {
        clearExtractError();
        setEditingTemplate(null);
        setShouldShowOnlyReviewFields(false);
    };

    const handleDiscardUnsavedChanges = () => {
        if (pendingNavLocation && isBoundingBoxOrConfidenceScoreReviewEnabled) {
            unblockRouterHistory();
            setEditingTemplate(null);
            history.push(pendingNavLocation);
            setPendingNavLocation(null);
        } else if (pendingTemplateToEdit) {
            setEditingTemplate(pendingTemplateToEdit);
            setIsDeleteButtonDisabled(true);

            setPendingTemplateToEdit(null);
        } else {
            handleCancel();
        }

        setIsUnsavedChangesModalOpen(false);
        onWarningModalDiscard?.();
    };

    const handleDeleteInstance = async (metadataInstance: MetadataTemplateInstance) => {
        try {
            await handleDeleteMetadataInstance(metadataInstance);
        } catch {
            // ignore error, handled in useSidebarMetadataFetcher
        }
        clearExtractError();
        setEditingTemplate(null);
        setShouldShowOnlyReviewFields(false);
    };

    const isExistingMetadataInstance = (): boolean => {
        return (
            editingTemplate && !!templateInstances.find(templateInstance => templateInstance.id === editingTemplate.id)
        );
    };

    const handleSubmit = async (values: FormValues, operations: JSONPatchOperations) => {
        if (isExistingMetadataInstance()) {
            await handleUpdateMetadataInstance(values.metadata as MetadataTemplateInstance, operations, () =>
                setEditingTemplate(null),
            );
        } else {
            await handleCreateMetadataInstance(values.metadata as MetadataTemplateInstance, () =>
                setEditingTemplate(null),
            );
        }
    };

    const visibleTemplateInstances = templateInstances.filter(templateInstance => !templateInstance.hidden);

    const isSuccess = status === STATUS.SUCCESS;
    const isLoading = status === STATUS.LOADING;

    const isViewMode = !isLoading && file && templates && templateInstances && !editingTemplate;
    const showEmptyState = isViewMode && visibleTemplateInstances.length === 0;
    const showList = isViewMode && visibleTemplateInstances.length > 0;

    const areAiSuggestionsAvailable = isExtensionSupportedForMetadataSuggestions(file?.extension ?? '');

    const canEdit = !!file?.permissions?.can_upload;

    const metadataDropdown = canEdit && isSuccess && templates && (
        <MetadataTemplateDropdown
            key={canCreateAtRoot ? 'root-create' : 'root-view'}
            templates={templates}
            selectedTemplates={appliedTemplateInstances as MetadataTemplate[]}
            onSelect={handleTemplateSelect}
            fetchTemplate={fetchTemplateByLocator}
            onSelectError={handleTemplateSelectError}
            isMetadataTemplateManagementEnabled={isTemplateManagementEnabled}
            enterpriseId={isTemplateManagementEnabled ? enterpriseId : undefined}
            itemsService={isTemplateManagementEnabled ? itemsService : undefined}
            onCreateTemplate={isTemplateManagementEnabled ? handleOpenCreateEditor : undefined}
            onEditTemplate={isTemplateManagementEnabled ? handleOpenEditEditor : undefined}
            canCreateAtRoot={canCreateAtRoot}
            open={isDropdownOpen}
            onOpenChange={setIsDropdownOpen}
        />
    );

    const { handleSetFilteredTemplates, filteredTemplates, templateInstancesList } =
        useMetadataSidebarFilteredTemplates(history, filteredTemplateIds, templateInstances, {
            internalSidebarNavigationHandler,
            routerDisabled,
        });
    const filterDropdown =
        isSuccess && isViewMode && visibleTemplateInstances.length > 1 ? (
            <FilterInstancesDropdown
                appliedTemplates={visibleTemplateInstances as MetadataTemplate[]}
                selectedTemplates={filteredTemplates}
                setSelectedTemplates={handleSetFilteredTemplates}
            />
        ) : null;

    const errorMessageDisplay = status === STATUS.ERROR && errorMessage && (
        <InlineError className="bcs-MetadataSidebarRedesign-inline-error">
            <FormattedMessage {...errorMessage} />
        </InlineError>
    );

    // FINAL templates have a namespace and no scope. Taxonomy fetchers only
    // receive scope, so fill it from the template being edited.
    const resolveTaxonomyScope = useCallback(
        (scope: string) =>
            resolveScopeOrNamespace(
                metadataNamespaceMode ?? METADATA_SCOPE_MODE_SCOPED,
                scope,
                (editingTemplate as (MetadataTemplateInstance & MetadataTemplateIdentity) | null)?.namespace,
            ),
        [editingTemplate, metadataNamespaceMode],
    );

    const taxonomyOptionsFetcher = useCallback(
        (scope: string, templateKey: string, fieldKey: string, level: number, options: TreeQueryInput) =>
            metadataTaxonomyFetcher(api, fileId, resolveTaxonomyScope(scope), templateKey, fieldKey, level, options),
        [api, fileId, resolveTaxonomyScope],
    );

    const taxonomyNodeFetcher = useCallback(
        (scope: string, taxonomyKey: string, nodeID: string) =>
            metadataTaxonomyNodeAncestorsFetcher(api, fileId, resolveTaxonomyScope(scope), taxonomyKey, nodeID),
        [api, fileId, resolveTaxonomyScope],
    );

    const resolveTaxonomyFieldConfig = useCallback(
        (_templateKey: string, fieldKey: string): TaxonomyFieldConfig | undefined => {
            const field = editingTemplate?.fields?.find(f => f.key === fieldKey && f.type === 'taxonomy');
            if (!field) {
                return undefined;
            }
            return {
                levels: field.levels,
                selectableLevels: field.optionsRules?.selectableLevels,
            };
        },
        [editingTemplate],
    );

    const taxonomyItemsServiceCreator = useMemo(() => {
        const createService = createTaxonomyItemsService(api, fileId, resolveTaxonomyFieldConfig);
        return ({ scope, templateKey, fieldKey }: { scope: string; templateKey: string; fieldKey: string }) =>
            createService({ scope: resolveTaxonomyScope(scope), templateKey, fieldKey });
    }, [api, fileId, resolveTaxonomyFieldConfig, resolveTaxonomyScope]);

    const fetchSuggestions = useCallback(
        (templateKey: string, scope: string, agentId?: string) => {
            const editingNamespace = (editingTemplate as (MetadataTemplateInstance & MetadataTemplateIdentity) | null)
                ?.namespace;
            return extractSuggestions(templateKey, scope || editingNamespace || '', agentId);
        },
        [editingTemplate, extractSuggestions],
    );

    useEffect(() => {
        if (createSessionRequest && fileId && !isSessionInitiated.current) {
            isSessionInitiated.current = true;
            createSessionRequest({ items: [{ id: fileId }] }, fileId)
                .then(({ metadata = { is_large_file: false } }) => {
                    setIsLargeFile(metadata.is_large_file);
                })
                .catch(() => {
                    // Autofill session is best-effort; local/dev intelligence 404s must not fail the sidebar.
                });
        }
    }, [createSessionRequest, fileId]);
    return (
        <>
            {templateEditorModal}
            <SidebarContent
                actions={metadataDropdown}
                className={'bcs-MetadataSidebarRedesign'}
                elementId={elementId}
                sidebarView={SIDEBAR_VIEW_METADATA}
                title={formatMessage(messages.sidebarMetadataTitle)}
                subheader={filterDropdown}
            >
                <div className="bcs-MetadataSidebarRedesign-content">
                    {errorMessageDisplay}
                    {isLoading && <LoadingIndicator aria-label={formatMessage(messages.loading)} />}
                    {showEmptyState && (
                        <MetadataEmptyState
                            level={'file'}
                            isBoxAiSuggestionsFeatureEnabled={isBoxAiSuggestionsEnabled}
                        />
                    )}
                    <AutofillContextProvider
                        fetchSuggestions={fetchSuggestions}
                        isAiSuggestionsFeatureEnabled={isBoxAiSuggestionsEnabled}
                    >
                        {editingTemplate && (
                            <MetadataInstanceEditor
                                areAiSuggestionsAvailable={areAiSuggestionsAvailable}
                                createTaxonomyItemsService={
                                    isMetadataTaxonomyPickerEnabled ? taxonomyItemsServiceCreator : undefined
                                }
                                errorCode={extractErrorCode}
                                fetchAvatarUrls={fetchAvatarUrls}
                                fetchUsers={fetchUsers}
                                isBetaLanguageEnabled={isBetaLanguageEnabled}
                                isBoxAiSuggestionsEnabled={isBoxAiSuggestionsEnabled}
                                isDeleteButtonDisabled={isDeleteButtonDisabled}
                                isDeleteConfirmationModalCheckboxEnabled={isDeleteConfirmationModalCheckboxEnabled}
                                isLargeFile={isLargeFile}
                                isMetadataMultiLevelTaxonomyFieldEnabled={isMetadataMultiLevelTaxonomyFieldEnabled}
                                isMetadataTaxonomyPickerEnabled={isMetadataTaxonomyPickerEnabled}
                                isMetadataUserFieldEnabled={isMetadataUserFieldEnabled}
                                isUnsavedChangesModalOpen={isUnsavedChangesModalOpen}
                                onCancel={handleCancel}
                                onDelete={handleDeleteInstance}
                                onDiscardUnsavedChanges={handleDiscardUnsavedChanges}
                                onSubmit={handleSubmit}
                                onToggleReviewFilter={() => setShouldShowOnlyReviewFields(!shouldShowOnlyReviewFields)}
                                setIsUnsavedChangesModalOpen={handleUnsavedChangesModalOpen}
                                shouldShowOnlyReviewFields={shouldShowOnlyReviewFields}
                                taxonomyOptionsFetcher={taxonomyOptionsFetcher}
                                template={editingTemplate}
                                isAdvancedExtractAgentEnabled={isAdvancedExtractAgentEnabled}
                                isConfidenceScoreReviewEnabled={isConfidenceScoreReviewEnabled}
                                isBoundingBoxEnabled={isBoundingBoxEnabled}
                                onSelectMetadataField={handleSelectMetadataField}
                                selectedMetadataFieldId={selectedMetadataFieldId}
                                trackEvent={trackEvent}
                            />
                        )}
                        {showList && (
                            <MetadataInstanceList
                                areAiSuggestionsAvailable={areAiSuggestionsAvailable}
                                isAdvancedExtractAgentEnabled={isAdvancedExtractAgentEnabled}
                                isAiSuggestionsFeatureEnabled={isBoxAiSuggestionsEnabled}
                                isBetaLanguageEnabled={isBetaLanguageEnabled}
                                onEdit={(templateInstance, shouldEnableReviewFilter = false) => {
                                    setEditingTemplate(templateInstance);
                                    setIsDeleteButtonDisabled(false);
                                    setShouldShowOnlyReviewFields(shouldEnableReviewFilter);
                                }}
                                onSelectMetadataField={handleSelectMetadataField}
                                selectedMetadataFieldId={selectedMetadataFieldId}
                                templateInstances={templateInstancesList}
                                taxonomyNodeFetcher={taxonomyNodeFetcher}
                                isConfidenceScoreReviewEnabled={isConfidenceScoreReviewEnabled}
                                trackEvent={trackEvent}
                            />
                        )}
                    </AutofillContextProvider>
                </div>
            </SidebarContent>
        </>
    );
}

export { MetadataSidebarRedesign as MetadataSidebarRedesignComponent };
export default flow([
    withRouterIfEnabled,
    withLogger(ORIGIN_METADATA_SIDEBAR_REDESIGN),
    withErrorBoundary(ORIGIN_METADATA_SIDEBAR_REDESIGN),
    withAPIContext,
])(MetadataSidebarRedesign);
