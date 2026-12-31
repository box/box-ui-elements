/**
 * @flow
 * @file Helper for the Box metadata related API
 * @author Box
 */

import type { TreeQueryInput } from '@box/combobox-with-api';
import cloneDeep from 'lodash/cloneDeep';
import lodashFilter from 'lodash/filter';
import flatMap from 'lodash/flatMap';
import getProp from 'lodash/get';
import isEmpty from 'lodash/isEmpty';
import keyBy from 'lodash/keyBy';
import lodashMap from 'lodash/map';
import uniq from 'lodash/uniq';
import uniqueId from 'lodash/uniqueId';
import { getBadItemError, getBadPermissionsError, isUserCorrectableError } from '../utils/error';
import { getTypedFileId, getTypedFolderId } from '../utils/file';
import {
    checkIsExtractedProcessFieldValue,
    extractDetailedFieldValue,
    formatMetadataFieldValue,
    handleOnAbort,
    mapDetailedFieldToConfidenceScore,
    mergeDetailedAndHydratedInstances,
    parseTargetLocation,
} from './utils';
import File from './File';
import {
    AI_ACCEPTED_PROCESS,
    AI_EXTRACTED_PROCESS,
    HEADER_BOX_VERSION,
    HEADER_CONTENT_TYPE,
    METADATA_SCOPE_MODE_SCOPED,
    METADATA_SCOPE_ENTERPRISE,
    METADATA_SCOPE_GLOBAL,
    METADATA_NAMESPACE_GLOBAL,
    METADATA_TEMPLATE_FETCH_LIMIT,
    METADATA_TEMPLATE_PROPERTIES,
    METADATA_TEMPLATE_CLASSIFICATION,
    METADATA_TEMPLATE_SKILLS,
    METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL,
    FIELD_METADATA_SKILLS,
    CACHE_PREFIX_METADATA,
    ERROR_CODE_UPDATE_SKILLS,
    ERROR_CODE_UPDATE_METADATA,
    ERROR_CODE_CREATE_METADATA,
    ERROR_CODE_DELETE_METADATA,
    ERROR_CODE_FETCH_METADATA,
    ERROR_CODE_FETCH_METADATA_TEMPLATES,
    ERROR_CODE_FETCH_SKILLS,
    ERROR_CODE_FETCH_METADATA_OPTIONS,
    ERROR_CODE_FETCH_METADATA_SUGGESTIONS,
    ERROR_CODE_EMPTY_METADATA_SUGGESTIONS,
    TYPE_FILE,
    ERROR_CODE_FETCH_METADATA_TAXONOMY_NODE,
    ERROR_CODE_FETCH_METADATA_TAXONOMY,
    ERROR_CODE_FETCH_METADATA_TAXONOMIES,
} from '../constants';

import type { ElementsErrorCallback, JSONPatchOperations, MetadataApiVersion } from '../common/types/api';
import type {
    MetadataTemplateSchemaResponse,
    MetadataTemplate,
    MetadataInstanceV2,
    MetadataEditor,
    MetadataFields,
    MetadataSuggestion,
    MetadataTemplateInstance,
    MetadataTemplateInstanceField,
} from '../common/types/metadata';
import type { BoxItem, StringMap } from '../common/types/core';
import type APICache from '../utils/Cache';
import MetadataNamespaces from './MetadataNamespaces';
import {
    canonicalMetadataHome,
    getEnterpriseNamespaceFromInstances as resolveEnterpriseNamespaceFromInstances,
    getEnterpriseRootFromScopeOrNamespace as resolveEnterpriseRoot,
    isTemplateExternallyOwned,
    resolveScopeOrNamespace,
} from './metadataNamespaceUtils';

/** Options for getMetadata — cache flags plus the viewer's enterprise FQN. */
type MetadataGetOptions = {
    enterpriseFqn?: string,
    fields?: Array<string>,
    forceFetch?: boolean,
    noPagination?: boolean,
    refreshCache?: boolean,
};

class Metadata extends File {
    /**
     * Namespace migration mode for URL helpers on this Metadata instance.
     * Set from constructor options and fixed for the life of the client.
     * Defaults to SCOPED. Callers pass the sidebar mode to `getMetadataAPI`.
     *
     * @property {string}
     */
    metadataNamespaceMode: string;

    /**
     * Optional Box API version sent in the `box-version` header on metadata-api calls.
     * Set from constructor options and fixed for the life of the client.
     * When unset, no `box-version` header is sent.
     *
     * @property {?MetadataApiVersion}
     */
    metadataApiVersion: ?MetadataApiVersion;

    namespacesAPI: ?MetadataNamespaces;

    /**
     * Taxonomy level requests for this client, keyed by file id and taxonomy
     * path. A settled promise is the stored result. The entry is removed when
     * the response has no levels array or the request fails, so a later call
     * can retry. Concurrent callers share the promise that is already running.
     */
    taxonomyLevelsRequests: { [string]: Promise<Array<Object>> };

    constructor(options: Object) {
        super(options);
        this.metadataNamespaceMode = this.options.metadataNamespaceMode || METADATA_SCOPE_MODE_SCOPED;
        this.metadataApiVersion = this.options.metadataApiVersion;
        this.taxonomyLevelsRequests = {};
    }

    /**
     * Merges `box-version` into request headers when `metadataApiVersion` is set.
     * Returns `baseHeaders` unchanged (or `undefined` when omitted) if unset.
     *
     * @param {StringMap} [baseHeaders] - existing request headers to preserve
     * @return {StringMap|void}
     */
    getMetadataApiHeaders(baseHeaders?: StringMap): StringMap | void {
        if (!this.metadataApiVersion) {
            return baseHeaders;
        }
        return {
            ...baseHeaders,
            [HEADER_BOX_VERSION]: this.metadataApiVersion,
        };
    }

    /**
     * Lazy collaborator for namespace-migration HTTP (list/create/update + mode).
     *
     * @return {MetadataNamespaces}
     */
    getNamespacesAPI(): MetadataNamespaces {
        if (!this.namespacesAPI) {
            this.namespacesAPI = new MetadataNamespaces(this);
        }
        return this.namespacesAPI;
    }

    /**
     * Creates a key for the metadata cache
     *
     * @param {string} id - Folder id
     * @return {string} key
     */
    getMetadataCacheKey(id: string): string {
        return `${CACHE_PREFIX_METADATA}${id}`;
    }

    /**
     * Creates a key for the metadata template instances cache (redesign payload)
     *
     * @param {string} id - File id
     * @return {string} key
     */
    getMetadataTemplateInstancesCacheKey(id: string): string {
        return `${this.getMetadataCacheKey(id)}_template_instances`;
    }

    /**
     * Creates a key for the skills cache
     *
     * @param {string} id - Folder id
     * @return {string} key
     */
    getSkillsCacheKey(id: string): string {
        return `${this.getMetadataCacheKey(id)}_skills`;
    }

    /**
     * Creates a key for the classification cache
     *
     * @param {string} id - Folder id
     * @return {string} key
     */
    getClassificationCacheKey(id: string): string {
        return `${this.getMetadataCacheKey(id)}_classification`;
    }

    /**
     * Creates a key for the metadata template schema cache
     *
     * @param {string} templateKey - template key
     * @param {string} [scope] - scope or namespace FQN (defaults to `enterprise`)
     * @return {string} key
     */
    getMetadataTemplateSchemaCacheKey(templateKey: string, scope?: string = METADATA_SCOPE_ENTERPRISE): string {
        return `${CACHE_PREFIX_METADATA}template_schema_${scope}_${templateKey}`;
    }

    /**
     * Resolves the URL path segment for a given scope/namespace, accounting for
     * the current namespace migration mode.
     *
     * - In FINAL mode, the legacy 'global' scope is replaced by 'box.metadata'.
     * - For namespace-only resources (scope absent), the namespace FQN is used
     *   directly as the path segment.
     * - All other scopes are passed through unchanged.
     *
     * @param {?string} scope - legacy scope value (e.g. 'global', 'enterprise_123456')
     * @param {?string} [namespace] - namespace FQN used as fallback when scope is absent
     * @return {string} resolved URL path segment
     */
    getScopeOrNamespace(scope: ?string, namespace?: ?string): string {
        return resolveScopeOrNamespace(this.metadataNamespaceMode, scope, namespace);
    }

    /**
     * Base URL used for metadata *instance* endpoints (file/folder
     * `/metadata/...`).
     *
     * Routes through the regional metadata host when `metadataApiHost` is
     * set and distinct from `apiHost`; otherwise returns the same value as
     * `getBaseApiUrl()`, so callers without `metadataApiHost` configured
     * resolve to the global API host.
     *
     * Template endpoints use `getMetadataTemplateBaseUrl()` instead and are
     * also routed through `metadataApiHost`. Options, taxonomy, suggestion, and
     * query endpoints intentionally use `getBaseApiUrl()` and are not affected
     * by `metadataApiHost`.
     *
     * @return {string} base url for metadata instance endpoints
     */
    getMetadataInstanceBaseUrl(): string {
        const { metadataApiHost, apiHost } = this;
        if (!metadataApiHost || metadataApiHost === apiHost) {
            return this.getBaseApiUrl();
        }
        return this.buildApiUrl(metadataApiHost);
    }

    /**
     * API URL for a file's metadata *instance* endpoints.
     *
     * Routes through the regional metadata host (`metadataApiHost`) when set
     * and distinct from `apiHost`; otherwise routes through `apiHost`.
     * Templates, taxonomies, suggestions, options, and queries are not
     * affected by this builder and continue to use `apiHost`.
     *
     * @param {string} id - a Box file id
     * @param {string} [scope] - metadata scope (e.g. enterprise_xxx)
     * @param {string} [template] - metadata template key
     * @return {string} URL for the file's metadata instance endpoint
     */
    getMetadataUrl(id: string, scope?: string, template?: string): string {
        const baseUrl = `${this.getMetadataInstanceBaseUrl()}/files/${id}/metadata`;
        if (scope && template) {
            return `${baseUrl}/${this.getScopeOrNamespace(scope)}/${template}`;
        }
        return baseUrl;
    }

    /**
     * API URL for a folder's metadata *instance* endpoints.
     *
     * Routes through the regional metadata host (`metadataApiHost`) when set
     * and distinct from `apiHost`; otherwise routes through `apiHost`.
     *
     * @param {string} id - a Box folder id
     * @param {string} [scope] - metadata scope
     * @param {string} [template] - metadata template key
     * @return {string} URL for the folder's metadata instance endpoint
     */
    getMetadataUrlForFolder(id: string, scope?: string, template?: string): string {
        const baseUrl = `${this.getMetadataInstanceBaseUrl()}/folders/${id}/metadata`;
        if (scope && template) {
            return `${baseUrl}/${this.getScopeOrNamespace(scope)}/${template}`;
        }
        return baseUrl;
    }

    /**
     * Base URL used for metadata template endpoints (`/metadata_templates/...`).
     *
     * Routes through the regional metadata host when `metadataApiHost` is
     * set and distinct from `apiHost`; otherwise returns the same value as
     * `getBaseApiUrl()`.
     *
     * Taxonomy endpoints intentionally use `getBaseApiUrl()` instead and are
     * not affected by `metadataApiHost`.
     *
     * @return {string} base url for metadata template endpoints
     */
    getMetadataTemplateBaseUrl(): string {
        const { metadataApiHost, apiHost } = this;
        if (!metadataApiHost || metadataApiHost === apiHost) {
            return this.getBaseApiUrl();
        }
        return this.buildApiUrl(metadataApiHost);
    }

    /**
     * API URL for metadata templates
     *
     * @return {string} base url for metadata templates
     */
    getMetadataTemplateUrl(): string {
        return `${this.getMetadataTemplateBaseUrl()}/metadata_templates`;
    }

    /**
     * API URL for metadata template for an instance
     *
     * @param {string} id - metadata instance id
     * @return {string} base url for files
     */
    getMetadataTemplateUrlForInstance(id: string): string {
        return `${this.getMetadataTemplateUrl()}?metadata_instance_id=${id}`;
    }

    /**
     * API URL for getting metadata template schema by template key.
     *
     * In SCOPED mode the path segment is the `enterprise` shorthand.
     * In MIGRATION/FINAL mode the API requires the full scope value (e.g.
     * `enterprise_123456`) or a namespace FQN, so callers should pass the
     * resolved scope/namespace when operating in those modes.
     *
     * @param {string} templateKey - metadata template key
     * @param {string} [scope] - scope or namespace FQN; defaults to the
     *   `enterprise` shorthand for backward compatibility with SCOPED mode
     * @return {string} API url for getting template schema by template key
     */
    getMetadataTemplateSchemaUrl(templateKey: string, scope?: string = METADATA_SCOPE_ENTERPRISE): string {
        return `${this.getMetadataTemplateUrl()}/${this.getScopeOrNamespace(scope)}/${templateKey}/schema`;
    }

    /**
     * API URL for metadata templates
     *
     * @param {string} scope - metadata scope or id
     * @return {string} base url for files
     */
    getMetadataTemplateUrlForScope(scope: string): string {
        return `${this.getMetadataTemplateUrl()}/${this.getScopeOrNamespace(scope)}`;
    }

    /** @see MetadataNamespaces.getMetadataNamespacesUrl */
    getMetadataNamespacesUrl(namespaceFqn: string): string {
        return this.getNamespacesAPI().getMetadataNamespacesUrl(namespaceFqn);
    }

    /** @see MetadataNamespaces.getNamespace */
    getNamespace(file: BoxItem, namespaceFqn: string): Promise<?Object> {
        return this.getNamespacesAPI().getNamespace(file, namespaceFqn);
    }

    /** @see MetadataNamespaces.listNamespaces */
    listNamespaces(
        file: BoxItem,
        namespaceFqn: string,
        params: { limit: number, marker?: string },
    ): Promise<{ entries: Array<Object>, next_marker?: string }> {
        return this.getNamespacesAPI().listNamespaces(file, namespaceFqn, params);
    }

    /** @see MetadataNamespaces.listTemplatesForNamespace */
    listTemplatesForNamespace(
        file: BoxItem,
        namespaceFqn: string,
        params: { limit: number, marker?: string },
    ): Promise<{ entries: Array<Object>, next_marker?: string }> {
        return this.getNamespacesAPI().listTemplatesForNamespace(file, namespaceFqn, params);
    }

    /** @see MetadataNamespaces.searchTemplates */
    searchTemplates(
        file: BoxItem,
        params: { query: string, limit: number, marker?: string },
    ): Promise<{ entries: Array<Object>, next_marker?: string }> {
        return this.getNamespacesAPI().searchTemplates(file, params);
    }

    /** @see MetadataNamespaces.createMetadataTemplate */
    createMetadataTemplate(
        file: BoxItem,
        body: Object,
        successCallback: Function,
        errorCallback: ElementsErrorCallback,
    ): Promise<void> {
        return this.getNamespacesAPI().createMetadataTemplate(file, body, successCallback, errorCallback);
    }

    /** @see MetadataNamespaces.updateMetadataTemplate */
    updateMetadataTemplate(
        file: BoxItem,
        namespaceFqn: string,
        templateKey: string,
        patchItems: Array<Object>,
        successCallback: Function,
        errorCallback: ElementsErrorCallback,
    ): Promise<void> {
        return this.getNamespacesAPI().updateMetadataTemplate(
            file,
            namespaceFqn,
            templateKey,
            patchItems,
            successCallback,
            errorCallback,
        );
    }

    /**
     * Fetches a template schema for the editor and attaches taxonomy `levels`.
     *
     * `getTemplates` hydrates levels for the enterprise-root list only. A
     * child-namespace template is loaded through this schema call, so the same
     * hydration has to happen here or the taxonomy picker receives no levels.
     *
     * @see MetadataNamespaces.getTemplateSchemaForEditor
     */
    async getTemplateSchemaForEditor(namespaceFqn: string, templateKey: string, file?: BoxItem): Promise<Object> {
        const schema = await this.getNamespacesAPI().getTemplateSchemaForEditor(namespaceFqn, templateKey, file);
        if (!file || !file.id) {
            return schema;
        }

        // Schema responses omit id/scope. Hydration only reads taxonomy fields.
        // The sidebar list keeps an empty-levels fallback. This editor path must
        // reject, or a failed levels request opens as a taxonomy with no levels.
        // $FlowFixMe
        const [hydrated] = await this.getTaxonomyLevelsForTemplates([schema], file.id, { throwOnError: true });
        return hydrated || schema;
    }

    /**
     * Returns the custom properties template
     *
     * @return {Object} template for custom properties
     */
    getCustomPropertiesTemplate(): MetadataTemplate {
        return {
            id: uniqueId('metadata_template_'),
            scope: METADATA_SCOPE_GLOBAL,
            namespace: METADATA_NAMESPACE_GLOBAL,
            templateKey: METADATA_TEMPLATE_PROPERTIES,
            hidden: false,
            fields: [],
        };
    }

    /**
     * Utility to create editors from metadata instances
     * and metadata templates.
     *
     * @param {Object} instance - metadata instance
     * @param {Object} template - metadata template
     * @param {boolean} canEdit - is instance editable
     * @return {Object} metadata editor
     */
    createEditor(instance: MetadataInstanceV2, template: MetadataTemplate, canEdit: boolean): MetadataEditor {
        const data: MetadataFields = {};
        Object.keys(instance).forEach(key => {
            if (!key.startsWith('$')) {
                // $FlowFixMe
                data[key] = instance[key];
            }
        });

        return {
            template,
            instance: {
                id: instance.$id,
                canEdit: instance.$canEdit && canEdit,
                data,
            },
        };
    }

    /**
     * API URL for taxonomies levels for templates
     *
     * @param {string} taxonomyPath - taxonomy path
     * @return {string} base url for files
     */
    getTaxonomyLevelsForTemplatesUrl(taxonomyPath: string): string {
        return `${this.getBaseApiUrl()}/${taxonomyPath}`;
    }

    /**
     * Returns taxonomy path for API calls and level mapping
     *
     * @param {string} namespace
     * @param {string} taxonomyKey
     * @returns {string}
     */
    getTaxonomyPath(namespace?: string, taxonomyKey?: string): string | null {
        if (!namespace || !taxonomyKey) {
            return null;
        }
        return `metadata_taxonomies/${namespace}/${taxonomyKey}`;
    }

    /**
     * Loads taxonomy levels for one path.
     *
     * Array responses are reused for this client, including a confirmed empty
     * list. Concurrent callers for the same file and taxonomy share one
     * request. Failures and responses without a levels array are not stored,
     * so a later attempt can retry. A failed request rejects; the caller
     * decides whether that rejection fails the sidebar.
     *
     * @param {string} taxonomyPath
     * @param {string} id - file id
     * @return {Promise<Array<Object>>}
     */
    fetchTaxonomyLevels(taxonomyPath: string, id: string): Promise<Array<Object>> {
        const cacheKey = `${id}:${taxonomyPath}`;
        if (!this.taxonomyLevelsRequests[cacheKey]) {
            this.taxonomyLevelsRequests[cacheKey] = this.xhr
                .get({
                    url: this.getTaxonomyLevelsForTemplatesUrl(taxonomyPath),
                    id: getTypedFileId(id),
                })
                .then(result => {
                    const levels = getProp(result, 'data.levels');
                    if (!Array.isArray(levels)) {
                        delete this.taxonomyLevelsRequests[cacheKey];
                        return [];
                    }
                    return levels;
                })
                .catch(error => {
                    delete this.taxonomyLevelsRequests[cacheKey];
                    throw error;
                });
        }
        return this.taxonomyLevelsRequests[cacheKey];
    }

    /**
     * Attaches taxonomy `levels` onto template fields that do not already have them.
     *
     * The sidebar list uses the default: a failed levels request becomes
     * `levels: []` so one missing taxonomy does not fail the whole sidebar.
     * The template editor passes `{ throwOnError: true }` so that failure
     * rejects the schema load instead.
     *
     * @param {Array<MetadataTemplate>} metadataTemplates
     * @param {string} id
     * @param {Object} [options]
     * @param {boolean} [options.throwOnError]
     * @returns {Array<MetadataTemplate>}
     */
    async getTaxonomyLevelsForTemplates(
        metadataTemplates: Array<MetadataTemplate>,
        id: string,
        options: { throwOnError?: boolean } = {},
    ): Promise<Array<MetadataTemplate>> {
        const templates = cloneDeep(metadataTemplates);

        const taxonomyFields = flatMap(templates, template =>
            lodashFilter(
                template.fields,
                field => field.type === 'taxonomy' && !field.levels && (field.taxonomyKey || field.taxonomy_key),
            ),
        );

        if (isEmpty(taxonomyFields)) {
            return templates;
        }

        const taxonomyPaths = uniq(
            taxonomyFields
                .map(field => this.getTaxonomyPath(field.namespace, field.taxonomyKey || field.taxonomy_key))
                .filter(Boolean),
        );

        const fetchPromises = taxonomyPaths.map(async taxonomyPath => {
            try {
                return {
                    path: taxonomyPath,
                    levels: await this.fetchTaxonomyLevels(taxonomyPath, id),
                };
            } catch (error) {
                // The sidebar list keeps the template. The editor opts into throwOnError
                // so a failed levels request is not shown as a taxonomy with no levels.
                if (options.throwOnError) {
                    throw error;
                }
                return { path: taxonomyPath, levels: [] };
            }
        });

        const fetchResults = await Promise.all(fetchPromises);

        const taxonomyInfo = keyBy(fetchResults, 'path');

        return lodashMap(templates, template => {
            if (!template.fields) return template;

            const updatedFields = lodashMap(template.fields, field => {
                if (field.type !== 'taxonomy' || field.levels) return field;

                const taxonomyPath = this.getTaxonomyPath(field.namespace, field.taxonomyKey || field.taxonomy_key);
                const levels = taxonomyInfo[taxonomyPath]?.levels || [];

                const taxonomyKey = field.taxonomyKey || field.taxonomy_key;

                delete field.taxonomy_key;

                return {
                    ...field,
                    levels: lodashMap(levels, ({ displayName, display_name, ...rest }) => ({
                        ...rest,
                        displayName: displayName || display_name,
                    })),
                    taxonomyKey,
                };
            });

            return {
                ...template,
                fields: updatedFields,
            };
        });
    }

    /**
     * Gets metadata templates for enterprise
     *
     * @param {string} id - file id
     * @param {string} scope - metadata scope
     * @param {string|void} [instanceId] - metadata instance id
     * @param {boolean} [isExternallyOwned] - whether the provided template instance is externally owned
     * @return {Object} array of metadata templates
     */
    async getTemplates(
        id: string,
        scope: string,
        instanceId?: string,
        isExternallyOwned: boolean = false,
    ): Promise<Array<MetadataTemplate>> {
        this.errorCode = ERROR_CODE_FETCH_METADATA_TEMPLATES;
        let templates = {};
        const url = instanceId
            ? this.getMetadataTemplateUrlForInstance(instanceId)
            : this.getMetadataTemplateUrlForScope(scope);
        const headers = this.getMetadataApiHeaders();
        try {
            templates = await this.xhr.get({
                url,
                id: getTypedFileId(id),
                params: {
                    limit: METADATA_TEMPLATE_FETCH_LIMIT, // internal hard limit is 500
                },
                ...(headers ? { headers } : {}),
            });
        } catch (e) {
            const { status } = e;
            if (isUserCorrectableError(status)) {
                throw e;
            }
        }

        templates = getProp(templates, 'data.entries', []);

        // If the templates are from different enterprise, don't hydrate the taxonomy fields with its levels
        const templatesToReturn = isExternallyOwned
            ? templates
            : await this.getTaxonomyLevelsForTemplates(templates, id);
        return templatesToReturn;
    }

    /**
     * Gets metadata template schema by template key.
     *
     * In MIGRATION/FINAL mode, pass the full scope (e.g. `enterprise_123456`)
     * or namespace FQN as `scope` so the correct URL path segment is used.
     * Omitting `scope` falls back to the `enterprise` shorthand (SCOPED mode).
     *
     * @param {string} templateKey - template key
     * @param {string} [scope] - scope or namespace FQN (defaults to `enterprise`)
     * @return {Promise} Promise object of metadata template
     */
    async getSchemaByTemplateKey(
        templateKey: string,
        scope?: string,
        fileId?: string,
    ): Promise<MetadataTemplateSchemaResponse> {
        const cache: APICache = this.getCache();
        const key = this.getMetadataTemplateSchemaCacheKey(templateKey, scope);

        if (cache.has(key)) {
            return cache.get(key);
        }

        const url = this.getMetadataTemplateSchemaUrl(templateKey, scope);
        const headers = this.getMetadataApiHeaders();
        const response = await this.xhr.get({
            url,
            ...(fileId ? { id: getTypedFileId(fileId) } : {}),
            ...(headers ? { headers } : {}),
        });

        cache.set(key, response);

        return response;
    }

    /**
     * Fetches both detailed and hydrated metadata views and merges them so that
     * the result is in detailed format but with hydrated taxonomy values.
     *
     * @param {string} baseUrl - metadata API base URL
     * @param {string} requestId - typed file id
     * @return {Array} merged metadata instances
     */
    async getDetailedInstancesWithHydratedTaxonomy(
        baseUrl: string,
        requestId: string,
    ): Promise<Array<MetadataInstanceV2>> {
        const headers = this.getMetadataApiHeaders();
        try {
            const [detailedResponse, hydratedResponse] = await Promise.all([
                this.xhr.get({ url: `${baseUrl}?view=detailed`, id: requestId, ...(headers ? { headers } : {}) }),
                this.xhr.get({ url: `${baseUrl}?view=hydrated`, id: requestId, ...(headers ? { headers } : {}) }),
            ]);
            const detailedEntries = getProp(detailedResponse, 'data.entries', []);
            const hydratedEntries = getProp(hydratedResponse, 'data.entries', []);
            return mergeDetailedAndHydratedInstances(detailedEntries, hydratedEntries);
        } catch (e) {
            const { status } = e;
            if (isUserCorrectableError(status)) {
                throw e;
            }
        }
        return [];
    }

    /**
     * Gets metadata instances for a Box file
     *
     * @param {string} id - file id
     * @param {boolean} isMetadataRedesign - feature flag
     * @param {boolean} isBoundingBoxOrConfidenceScoreReviewEnabled - whether to fetch detailed view
     * @param {boolean} shouldFetchDetailedMetadata - whether to fetch the detailed metadata view
     * @return {Object} array of metadata instances
     */
    async getInstances(
        id: string,
        isMetadataRedesign: boolean = false,
        isBoundingBoxOrConfidenceScoreReviewEnabled: boolean = false,
        shouldFetchDetailedMetadata: boolean = false,
    ): Promise<Array<MetadataInstanceV2>> {
        this.errorCode = ERROR_CODE_FETCH_METADATA;

        const baseUrl = this.getMetadataUrl(id);
        const requestId = getTypedFileId(id);

        if (isMetadataRedesign && (isBoundingBoxOrConfidenceScoreReviewEnabled || shouldFetchDetailedMetadata)) {
            return this.getDetailedInstancesWithHydratedTaxonomy(baseUrl, requestId);
        }

        const url = isMetadataRedesign ? `${baseUrl}?view=hydrated` : baseUrl;

        let instances = {};
        const headers = this.getMetadataApiHeaders();
        try {
            instances = await this.xhr.get({
                url,
                id: requestId,
                ...(headers ? { headers } : {}),
            });
        } catch (e) {
            const { status } = e;
            if (isUserCorrectableError(status)) {
                throw e;
            }
        }
        return getProp(instances, 'data.entries', []);
    }

    /**
     * Returns a list of templates that can be added by the user.
     * For collabed files, only custom properties is allowed.
     *
     * @return {Object} template for custom properties
     */
    getUserAddableTemplates(
        customPropertiesTemplate: MetadataTemplate,
        enterpriseTemplates: Array<MetadataTemplate>,
        hasMetadataFeature: boolean,
        isExternallyOwned?: boolean,
    ): Array<MetadataTemplate> {
        let userAddableTemplates: Array<MetadataTemplate> = [];
        if (hasMetadataFeature) {
            userAddableTemplates = isExternallyOwned
                ? [customPropertiesTemplate]
                : [customPropertiesTemplate].concat(enterpriseTemplates);
        }
        // Only templates that are not hidden and not classification
        return userAddableTemplates.filter(
            template => !template.hidden && template.templateKey !== METADATA_TEMPLATE_CLASSIFICATION,
        );
    }

    /**
     * Extracts classification for different representation in the UI.
     *
     * @param {string} id - Box file id
     * @param {Array} instances - metadata instances
     * @return {Array} metadata instances without classification
     */
    extractClassification(id: string, instances: Array<MetadataInstanceV2>): Array<MetadataInstanceV2> {
        const classification = instances.find(instance => instance.$template === METADATA_TEMPLATE_CLASSIFICATION);
        if (classification) {
            instances.splice(instances.indexOf(classification), 1);
            const cache: APICache = this.getCache();
            const key = this.getClassificationCacheKey(id);
            cache.set(key, classification);
        }
        return instances;
    }

    /** @see metadataNamespaceUtils.getEnterpriseRootFromScopeOrNamespace */
    getEnterpriseRootFromScopeOrNamespace(scope: ?string, namespace: ?string): string | null {
        return resolveEnterpriseRoot(scope, namespace);
    }

    /**
     * Finds template for a given metadata instance.
     *
     * @param {string} id - Box file id
     * @param {Object} instance - metadata instance
     * @param {Array} templates - metadata templates
     * @param {string} [viewerEnterpriseFqn] - viewer's enterprise root FQN
     * @return {Object|undefined} template for metadata instance
     */
    async getTemplateForInstance(
        id: string,
        instance: MetadataInstanceV2,
        templates: Array<MetadataTemplate>,
        viewerEnterpriseFqn?: string,
    ): Promise<?{ template: MetadataTemplate, isExternallyOwned: boolean }> {
        const instanceId = instance.$id;
        const templateKey = instance.$template;
        const scope = instance.$scope;
        const namespace = instance.$namespace;
        // `global` and `box.metadata` are one home. A scope-only global instance
        // must match a template listed from `box.metadata`, or the sidebar
        // fetches `/metadata_templates/global` again and FINAL rejects it.
        const instanceHome = canonicalMetadataHome(scope, namespace);

        const template =
            instanceHome != null
                ? templates.find(
                      t =>
                          t.templateKey === templateKey && canonicalMetadataHome(t.scope, t.namespace) === instanceHome,
                  )
                : undefined;

        if (!template && instanceId) {
            const instanceEnterpriseRoot = resolveEnterpriseRoot(scope, namespace);
            const hasEnterpriseScope = !!(
                scope &&
                (scope === METADATA_SCOPE_ENTERPRISE || scope.startsWith(`${METADATA_SCOPE_ENTERPRISE}_`))
            );

            // Fetch missing templates for enterprise FQNs and the scoped
            // shorthand `enterprise`. The shorthand is not an FQN, so it
            // must not go through getEnterpriseRoot for ownership matching.
            if (instanceEnterpriseRoot || hasEnterpriseScope) {
                const isExternallyOwned = instanceEnterpriseRoot
                    ? isTemplateExternallyOwned(instanceEnterpriseRoot, viewerEnterpriseFqn, hasEnterpriseScope)
                    : !viewerEnterpriseFqn;

                const fetchedTemplates = await this.getTemplates(
                    id,
                    this.getScopeOrNamespace(scope, namespace) || instanceEnterpriseRoot || '',
                    instanceId,
                    isExternallyOwned,
                );
                // The API always returns an array of at most one item
                const fetchedTemplate = fetchedTemplates[0];
                return fetchedTemplate ? { template: fetchedTemplate, isExternallyOwned } : null;
            }
        }
        return template ? { template, isExternallyOwned: false } : null;
    }

    /**
     * Creates and returns metadata editors.
     *
     * @param {string} id - Box file id
     * @param {Array} instances - metadata instances
     * @param {Object} customPropertiesTemplate - custom properties template
     * @param {Array} enterpriseTemplates - enterprise templates
     * @param {Array} globalTemplates - global templates
     * @param {boolean} canEdit - metadata editability
     * @return {Array} metadata editors
     */
    async getEditors(
        id: string,
        instances: Array<MetadataInstanceV2>,
        customPropertiesTemplate: MetadataTemplate,
        enterpriseTemplates: Array<MetadataTemplate>,
        globalTemplates: Array<MetadataTemplate>,
        canEdit: boolean,
        viewerEnterpriseFqn?: string,
    ): Promise<Array<MetadataEditor>> {
        // All usable templates for metadata instances
        const templates: Array<MetadataTemplate> = [customPropertiesTemplate].concat(
            enterpriseTemplates,
            globalTemplates,
        );

        // Create editors from each instance
        const editors: Array<MetadataEditor> = [];
        await Promise.all(
            instances.map(async instance => {
                const result = await this.getTemplateForInstance(id, instance, templates, viewerEnterpriseFqn);
                if (result && result.template) {
                    editors.push(this.createEditor(instance, result.template, canEdit));
                }
            }),
        );
        return editors;
    }

    /**
     * Utility to concat instance and template into one entity.
     *
     * @param {Object} instance - metadata instance
     * @param {Object} template - metadata template
     * @param {boolean} canEdit - can user edit item
     * @return {Object} metadata template instance
     */
    createTemplateInstance(
        instance: MetadataInstanceV2,
        template: MetadataTemplate,
        canEdit: boolean,
        isExternallyOwned: boolean = false,
        isBoundingBoxOrConfidenceScoreReviewEnabled: boolean = false,
    ): MetadataTemplateInstance {
        const fields: MetadataTemplateInstanceField[] = [];

        // templateKey is unique identifier for the template,
        // but its value is set to 'properties' if instance was created using Custom Metadata option instead of template
        const isInstanceFromTemplate = template.templateKey !== METADATA_TEMPLATE_PROPERTIES;
        if (isInstanceFromTemplate) {
            // Get Metadata Fields for Instances created from predefined template
            const templateFields = template.fields || [];
            templateFields.forEach(field => {
                const rawValue = instance[field.key];
                const value = formatMetadataFieldValue(field, extractDetailedFieldValue(rawValue));

                const fieldEntry: MetadataTemplateInstanceField = {
                    ...field,
                    value,
                };

                if (isBoundingBoxOrConfidenceScoreReviewEnabled) {
                    const confidenceScore = mapDetailedFieldToConfidenceScore(rawValue);
                    if (confidenceScore) {
                        fieldEntry.confidenceScore = confidenceScore;
                    }

                    const targetLocation = parseTargetLocation(rawValue);
                    if (targetLocation) {
                        fieldEntry.targetLocation = targetLocation;
                    }

                    if (checkIsExtractedProcessFieldValue(rawValue)) {
                        fieldEntry.isExtracted = true;
                    }
                }

                fields.push(fieldEntry);
            });
        } else {
            // Get Metadata Fields for Custom Instances
            Object.keys(instance).forEach(key => {
                if (!key.startsWith('$')) {
                    fields.push({
                        key,
                        type: 'string',
                        value: extractDetailedFieldValue(instance[key]),
                    });
                }
            });
        }

        const scope =
            template.scope === METADATA_SCOPE_GLOBAL
                ? this.getScopeOrNamespace(template.scope, template.namespace)
                : template.scope;

        return {
            isExternallyOwned,
            canEdit: instance.$canEdit && canEdit,
            displayName: template.displayName,
            hidden: template.hidden,
            id: template.id,
            fields,
            // FINAL rewrites a legacy `global` scope so the editor does not
            // request `/metadata_templates/global` for this instance.
            scope,
            namespace: template.namespace,
            templateKey: template.templateKey,
            type: instance.$type,
        };
    }

    /**
     * Creates and returns metadata entities.
     *
     * @param {string} id - Box file id
     * @param {Array} instances - metadata instances
     * @param {Object} customPropertiesTemplate - custom properties template
     * @param {Array} enterpriseTemplates - enterprise templates
     * @param {Array} globalTemplates - global templates
     * @param {boolean} canEdit
     * @return {Array} metadata editors
     */
    async getTemplateInstances(
        id: string,
        instances: Array<MetadataInstanceV2>,
        customPropertiesTemplate: MetadataTemplate,
        enterpriseTemplates: Array<MetadataTemplate>,
        globalTemplates: Array<MetadataTemplate>,
        canEdit: boolean,
        isBoundingBoxOrConfidenceScoreReviewEnabled: boolean = false,
        viewerEnterpriseFqn?: string,
    ): Promise<Array<MetadataTemplateInstance>> {
        // Get all usable templates for metadata instances
        const templates: Array<MetadataTemplate> = [customPropertiesTemplate].concat(
            enterpriseTemplates,
            globalTemplates,
        );

        // Create Metadata Template Instance from each instance
        const templateInstances: Array<MetadataTemplateInstance> = [];

        await Promise.all(
            instances.map(async instance => {
                const result = await this.getTemplateForInstance(id, instance, templates, viewerEnterpriseFqn);
                if (result && result.template) {
                    templateInstances.push(
                        this.createTemplateInstance(
                            instance,
                            result.template,
                            canEdit,
                            result.isExternallyOwned,
                            isBoundingBoxOrConfidenceScoreReviewEnabled,
                        ),
                    );
                }
            }),
        );

        return templateInstances;
    }

    /** @see metadataNamespaceUtils.getEnterpriseNamespaceFromInstances */
    getEnterpriseNamespaceFromInstances(instances: Array<MetadataInstanceV2>): string | null {
        return resolveEnterpriseNamespaceFromInstances(instances);
    }

    /**
     * SCOPED mode: fetch instances + global + enterprise templates in parallel.
     */
    async fetchTemplatesAndInstancesScoped(
        id: string,
        hasMetadataFeature: boolean,
        isMetadataRedesign: boolean,
        isBoundingBoxOrConfidenceScoreReviewEnabled: boolean,
        shouldFetchDetailedMetadata: boolean = false,
    ): Promise<{
        instances: Array<MetadataInstanceV2>,
        globalTemplates: Array<MetadataTemplate>,
        enterpriseTemplates: Array<MetadataTemplate>,
    }> {
        const [instances, globalTemplates, enterpriseTemplates] = await Promise.all([
            this.getInstances(
                id,
                isMetadataRedesign,
                isBoundingBoxOrConfidenceScoreReviewEnabled,
                shouldFetchDetailedMetadata,
            ),
            this.getTemplates(id, this.getScopeOrNamespace(METADATA_SCOPE_GLOBAL)),
            hasMetadataFeature ? this.getTemplates(id, METADATA_SCOPE_ENTERPRISE) : Promise.resolve([]),
        ]);
        return { instances, globalTemplates, enterpriseTemplates };
    }

    /**
     * MIGRATION/FINAL mode: `'enterprise'` shorthand is invalid. Prefer the
     * caller's enterprise root FQN; fall back to deriving it from instances.
     */
    async fetchTemplatesAndInstancesNamespaced(
        id: string,
        hasMetadataFeature: boolean,
        isMetadataRedesign: boolean,
        isBoundingBoxOrConfidenceScoreReviewEnabled: boolean,
        enterpriseFqn?: string,
        shouldFetchDetailedMetadata: boolean = false,
    ): Promise<{
        instances: Array<MetadataInstanceV2>,
        globalTemplates: Array<MetadataTemplate>,
        enterpriseTemplates: Array<MetadataTemplate>,
    }> {
        const [instances, globalTemplates] = await Promise.all([
            this.getInstances(
                id,
                isMetadataRedesign,
                isBoundingBoxOrConfidenceScoreReviewEnabled,
                shouldFetchDetailedMetadata,
            ),
            this.getTemplates(id, this.getScopeOrNamespace(METADATA_SCOPE_GLOBAL)),
        ]);
        const enterpriseNamespace = enterpriseFqn || resolveEnterpriseNamespaceFromInstances(instances);
        const enterpriseTemplates =
            hasMetadataFeature && enterpriseNamespace ? await this.getTemplates(id, enterpriseNamespace) : [];
        return { instances, globalTemplates, enterpriseTemplates };
    }

    /**
     * API for getting metadata editors
     *
     * @param {Object} file
     * @param {Function} successCallback - Success callback
     * @param {Function} errorCallback - Error callback
     * @param {boolean} hasMetadataFeature - metadata feature check
     * @param {Object} options - fetch options
     * @param {boolean} isMetadataRedesign - is Metadata Sidebar redesigned
     * @param {boolean} isBoundingBoxOrConfidenceScoreReviewEnabled - whether to include bounding box or confidence score details in the payload
     * @param {boolean} shouldFetchDetailedMetadata - whether to fetch the detailed metadata view
     * @return {Promise}
     */
    async getMetadata(
        file: BoxItem,
        successCallback: ({
            editors: Array<MetadataEditor>,
            templateInstances: Array<MetadataTemplateInstance>,
            templates: Array<MetadataTemplate>,
        }) => void,
        errorCallback: ElementsErrorCallback,
        hasMetadataFeature: boolean,
        options: MetadataGetOptions = {},
        isMetadataRedesign: boolean = false,
        isBoundingBoxOrConfidenceScoreReviewEnabled: boolean = false,
        shouldFetchDetailedMetadata: boolean = false,
    ): Promise<void> {
        const { id, permissions, is_externally_owned }: BoxItem = file;
        this.errorCode = ERROR_CODE_FETCH_METADATA;
        this.successCallback = successCallback;
        this.errorCallback = errorCallback;

        // Check for valid file object.
        // Need to eventually check for upload permission.
        if (!id || !permissions) {
            this.errorHandler(getBadItemError());
            return;
        }

        const cache: APICache = this.getCache();
        const key = isMetadataRedesign ? this.getMetadataTemplateInstancesCacheKey(id) : this.getMetadataCacheKey(id);

        const { metadataNamespaceMode } = this;

        // Clear the cache if needed
        if (options.forceFetch) {
            cache.unset(key);
        }

        // Return the cached value if it exists
        if (cache.has(key)) {
            this.successHandler(cache.get(key));
            if (!options.refreshCache) {
                return;
            }
        }

        try {
            const customPropertiesTemplate: MetadataTemplate = this.getCustomPropertiesTemplate();

            const { instances, globalTemplates, enterpriseTemplates } =
                metadataNamespaceMode !== METADATA_SCOPE_MODE_SCOPED
                    ? await this.fetchTemplatesAndInstancesNamespaced(
                          id,
                          hasMetadataFeature,
                          isMetadataRedesign,
                          isBoundingBoxOrConfidenceScoreReviewEnabled,
                          options.enterpriseFqn,
                          shouldFetchDetailedMetadata,
                      )
                    : await this.fetchTemplatesAndInstancesScoped(
                          id,
                          hasMetadataFeature,
                          isMetadataRedesign,
                          isBoundingBoxOrConfidenceScoreReviewEnabled,
                          shouldFetchDetailedMetadata,
                      );

            // Filter out classification
            const filteredInstances = this.extractClassification(id, instances);
            const viewerEnterpriseFqn = options.enterpriseFqn;

            const templateInstances = isMetadataRedesign
                ? await this.getTemplateInstances(
                      id,
                      filteredInstances,
                      customPropertiesTemplate,
                      enterpriseTemplates,
                      globalTemplates,
                      !!permissions.can_upload,
                      isBoundingBoxOrConfidenceScoreReviewEnabled,
                      viewerEnterpriseFqn,
                  )
                : [];
            const editors = !isMetadataRedesign
                ? await this.getEditors(
                      id,
                      filteredInstances,
                      customPropertiesTemplate,
                      enterpriseTemplates,
                      globalTemplates,
                      !!permissions.can_upload,
                      viewerEnterpriseFqn,
                  )
                : [];

            const metadata = {
                editors,
                templateInstances,
                templates: this.getUserAddableTemplates(
                    customPropertiesTemplate,
                    enterpriseTemplates,
                    hasMetadataFeature,
                    is_externally_owned,
                ),
            };

            if (!this.isDestroyed()) {
                cache.set(key, metadata);
                this.successHandler(metadata);
            }
        } catch (e) {
            this.errorHandler(e);
        }
    }

    /**
     * Gets skills for file
     *
     * @param {string} id - file id
     * @return {Object} array of metadata instances
     */
    async getSkills(
        file: BoxItem,
        successCallback: Function,
        errorCallback: ElementsErrorCallback,
        forceFetch: boolean = false,
    ): Promise<void> {
        this.errorCode = ERROR_CODE_FETCH_SKILLS;
        const { id }: BoxItem = file;
        if (!id) {
            errorCallback(getBadItemError(), this.errorCode);
            return;
        }

        const cache: APICache = this.getCache();
        const key = this.getSkillsCacheKey(id);
        this.successCallback = successCallback;
        this.errorCallback = errorCallback;

        // Clear the cache if needed
        if (forceFetch) {
            cache.unset(key);
        }

        // Return the Cache value if it exists
        if (cache.has(key)) {
            this.successHandler(cache.get(key));
            return;
        }

        // The file object may already have skills in it
        let skills = {
            data: getProp(file, FIELD_METADATA_SKILLS),
        };

        try {
            if (!skills.data) {
                const headers = this.getMetadataApiHeaders();
                skills = await this.xhr.get({
                    url: this.getMetadataUrl(
                        id,
                        this.getScopeOrNamespace(METADATA_SCOPE_GLOBAL),
                        METADATA_TEMPLATE_SKILLS,
                    ),
                    id: getTypedFileId(id),
                    ...(headers ? { headers } : {}),
                });
            }

            if (!this.isDestroyed()) {
                const cards = skills.data.cards || [];
                cache.set(key, cards);
                this.successHandler(cards);
            }
        } catch (e) {
            this.errorHandler(e);
        }
    }

    /**
     * API for patching skills on a file
     *
     * @param {BoxItem} file - File object for which we are changing the description
     * @param {string} field - Metadata field to patch
     * @param {Array} operations - Array of JSON patch operations
     * @param {Function} successCallback - Success callback
     * @param {Function} errorCallback - Error callback
     * @return {Promise}
     */
    async updateSkills(
        file: BoxItem,
        operations: JSONPatchOperations,
        successCallback: Function,
        errorCallback: ElementsErrorCallback,
    ): Promise<void> {
        this.errorCode = ERROR_CODE_UPDATE_SKILLS;
        const { id, permissions } = file;
        if (!id || !permissions) {
            errorCallback(getBadItemError(), this.errorCode);
            return;
        }

        if (!permissions.can_upload) {
            errorCallback(getBadPermissionsError(), this.errorCode);
            return;
        }

        this.successCallback = successCallback;
        this.errorCallback = errorCallback;

        try {
            const metadata = await this.xhr.put({
                url: this.getMetadataUrl(id, this.getScopeOrNamespace(METADATA_SCOPE_GLOBAL), METADATA_TEMPLATE_SKILLS),
                headers: this.getMetadataApiHeaders({
                    [HEADER_CONTENT_TYPE]: 'application/json-patch+json',
                }),
                id: getTypedFileId(id),
                data: operations,
            });
            if (!this.isDestroyed()) {
                const cards = metadata.data.cards || [];
                this.merge(this.getCacheKey(id), FIELD_METADATA_SKILLS, metadata.data);
                this.getCache().set(this.getSkillsCacheKey(id), cards);
                this.successHandler(cards);
            }
        } catch (e) {
            this.errorHandler(e);
        }
    }

    /**
     * API for patching metadata on item (file/folder)
     *
     * @param {BoxItem} item - File/Folder object for which we are changing the description
     * @param {Object} template - Metadata template
     * @param {Array} operations - Array of JSON patch operations
     * @param {Function} successCallback - Success callback
     * @param {Function} errorCallback - Error callback
     * @param {boolean} suppressCallbacks - Boolean to decide whether suppress callbacks or not
     * @return {Promise}
     */
    async updateMetadata(
        item: BoxItem,
        template: MetadataTemplate,
        operations: JSONPatchOperations,
        successCallback: Function,
        errorCallback: ElementsErrorCallback,
        suppressCallbacks?: boolean,
    ): Promise<void> {
        this.errorCode = ERROR_CODE_UPDATE_METADATA;
        if (!suppressCallbacks) {
            // Only set callbacks when we intend to invoke them for this call
            // so that callers performing bulk operations can suppress per-item callbacks
            this.successCallback = successCallback;
            this.errorCallback = errorCallback;
        }

        const { id, permissions, type } = item;
        if (!id || !permissions) {
            this.errorHandler(getBadItemError());
            return;
        }

        const canEdit = !!permissions.can_upload;

        if (!canEdit) {
            this.errorHandler(getBadPermissionsError());
            return;
        }

        try {
            const metadata = await this.xhr.put({
                url:
                    type === 'file'
                        ? this.getMetadataUrl(
                              id,
                              this.getScopeOrNamespace(template.scope, template.namespace),
                              template.templateKey,
                          )
                        : this.getMetadataUrlForFolder(
                              id,
                              this.getScopeOrNamespace(template.scope, template.namespace),
                              template.templateKey,
                          ),
                headers: this.getMetadataApiHeaders({
                    [HEADER_CONTENT_TYPE]: 'application/json-patch+json',
                }),
                id: type === 'file' ? getTypedFileId(id) : getTypedFolderId(id),
                data: operations,
            });
            if (!this.isDestroyed()) {
                const cache: APICache = this.getCache();
                const key = this.getMetadataCacheKey(id);
                const cachedMetadata = cache.get(key);
                const editor = this.createEditor(metadata.data, template, canEdit);
                cache.unset(this.getMetadataTemplateInstancesCacheKey(id));
                if (cachedMetadata && cachedMetadata.editors) {
                    cachedMetadata.editors.splice(
                        cachedMetadata.editors.findIndex(({ instance }) => instance.id === editor.instance.id),
                        1,
                        editor,
                    );
                }
                if (!suppressCallbacks) {
                    this.successHandler(editor);
                }
            }
        } catch (e) {
            if (suppressCallbacks) {
                // Let the caller decide how to handle errors (e.g., aggregate for bulk operations)
                throw e;
            }
            this.errorHandler(e);
        }
    }

    /**
     * API for bulk patching metadata on items (file/folder)
     *
     * @param {BoxItem[]} items - File/Folder object for which we are changing the description
     * @param {Object} template - Metadata template
     * @param {Array} operations - Array of JSON patch operations for each item
     * @param {Function} successCallback - Success callback
     * @param {Function} errorCallback - Error callback
     * @return {Promise}
     */
    async bulkUpdateMetadata(
        items: BoxItem[],
        template: MetadataTemplate,
        operations: JSONPatchOperations[],
        successCallback: Function,
        errorCallback: ElementsErrorCallback,
    ): Promise<void> {
        this.errorCode = ERROR_CODE_UPDATE_METADATA;
        this.successCallback = successCallback;
        this.errorCallback = errorCallback;

        try {
            const updatePromises = items.map(async (item, index) => {
                try {
                    // Suppress per-item callbacks; aggregate outcome at the bulk level only
                    await this.updateMetadata(item, template, operations[index], successCallback, errorCallback, true);
                } catch (e) {
                    // Re-throw to be caught by Promise.all and handled once below
                    throw new Error(`Failed to update metadata: ${e.message || e}`);
                }
            });

            await Promise.all(updatePromises);

            if (!this.isDestroyed()) {
                this.successHandler();
            }
        } catch (e) {
            if (!this.isDestroyed()) {
                this.errorHandler(e);
            }
        }
    }

    /**
     * API for patching metadata on file
     *
     * @param {BoxItem} file - File object for which we are changing the description
     * @param {Object} templateInstance - Metadata template instance
     * @param {Array} operations - Array of JSON patch operations
     * @param {Function} successCallback - Success callback
     * @param {Function} errorCallback - Error callback
     * @return {Promise}
     */
    async updateMetadataRedesign(
        file: BoxItem,
        templateInstance: MetadataTemplateInstance,
        operations: JSONPatchOperations,
        successCallback: Function,
        errorCallback: ElementsErrorCallback,
    ): Promise<void> {
        this.errorCode = ERROR_CODE_UPDATE_METADATA;
        this.successCallback = successCallback;
        this.errorCallback = errorCallback;

        const { id, permissions } = file;
        if (!id || !permissions) {
            this.errorHandler(getBadItemError());
            return;
        }

        const canEdit = !!permissions.can_upload;

        if (!canEdit) {
            this.errorHandler(getBadPermissionsError());
            return;
        }

        try {
            await this.xhr.put({
                url: this.getMetadataUrl(
                    id,
                    this.getScopeOrNamespace(templateInstance.scope, templateInstance.namespace),
                    templateInstance.templateKey,
                ),
                headers: this.getMetadataApiHeaders({
                    [HEADER_CONTENT_TYPE]: 'application/json-patch+json',
                }),
                id: getTypedFileId(id),
                data: operations,
            });
            if (!this.isDestroyed()) {
                const cache: APICache = this.getCache();
                const key = this.getMetadataTemplateInstancesCacheKey(id);
                const cachedMetadata = cache.get(key);
                cache.unset(this.getMetadataCacheKey(id));
                if (cachedMetadata && cachedMetadata.templateInstances) {
                    cachedMetadata.templateInstances.splice(
                        cachedMetadata.templateInstances.findIndex(
                            instance =>
                                instance.templateKey === templateInstance.templateKey &&
                                (templateInstance.scope
                                    ? instance.scope === templateInstance.scope
                                    : instance.namespace === templateInstance.namespace),
                        ),
                        1,
                        templateInstance,
                    );
                }
                this.successHandler();
            }
        } catch (e) {
            this.errorHandler(e);
        }
    }

    /**
     * API for creating metadata on file
     *
     * @param {BoxItem} file - File object for which we are changing the description
     * @param {Object} template - Metadata template
     * @param {Function} successCallback - Success callback
     * @param {Function} errorCallback - Error callback
     * @return {Promise}
     */
    async createMetadata(
        file: BoxItem,
        template: MetadataTemplate,
        successCallback: Function,
        errorCallback: ElementsErrorCallback,
    ): Promise<void> {
        this.errorCode = ERROR_CODE_CREATE_METADATA;
        if (!file || !template) {
            errorCallback(getBadItemError(), this.errorCode);
            return;
        }

        const { id, permissions, is_externally_owned }: BoxItem = file;

        if (!id || !permissions) {
            errorCallback(getBadItemError(), this.errorCode);
            return;
        }

        const canEdit = !!permissions.can_upload;
        const isProperties =
            template.templateKey === METADATA_TEMPLATE_PROPERTIES &&
            (template.scope === METADATA_SCOPE_GLOBAL || template.namespace === METADATA_NAMESPACE_GLOBAL);

        if (!canEdit || (is_externally_owned && !isProperties)) {
            errorCallback(getBadPermissionsError(), this.errorCode);
            return;
        }
        this.successCallback = successCallback;
        this.errorCallback = errorCallback;

        try {
            const headers = this.getMetadataApiHeaders();
            const metadata = await this.xhr.post({
                url: this.getMetadataUrl(
                    id,
                    this.getScopeOrNamespace(template.scope, template.namespace),
                    template.templateKey,
                ),
                id: getTypedFileId(id),
                data: {},
                ...(headers ? { headers } : {}),
            });
            if (!this.isDestroyed()) {
                const cache: APICache = this.getCache();
                const key = this.getMetadataCacheKey(id);
                const cachedMetadata = cache.get(key);
                const editor = this.createEditor(metadata.data, template, canEdit);
                cache.unset(this.getMetadataTemplateInstancesCacheKey(id));
                if (cachedMetadata && cachedMetadata.editors) {
                    cachedMetadata.editors.push(editor);
                }
                this.successHandler(editor);
            }
        } catch (e) {
            this.errorHandler(e);
        }
    }

    /**
     * API for creating metadata on file
     *
     * @param {BoxItem} file - File object for which we are changing the description
     * @param {Object} template - Metadata Redesign template
     * @param {Function} successCallback - Success callback
     * @param {Function} errorCallback - Error callback
     * @param {boolean} isBoundingBoxOrConfidenceScoreReviewEnabled - whether to include bounding box or confidence score details in the payload
     * @return {Promise}
     */
    async createMetadataRedesign(
        file: BoxItem,
        template: MetadataTemplateInstance,
        successCallback: Function,
        errorCallback: ElementsErrorCallback,
        isBoundingBoxOrConfidenceScoreReviewEnabled: boolean = false,
    ): Promise<void> {
        this.errorCode = ERROR_CODE_CREATE_METADATA;
        if (!file || !template) {
            errorCallback(getBadItemError(), this.errorCode);
            return;
        }

        const { id, permissions, is_externally_owned }: BoxItem = file;

        if (!id || !permissions) {
            errorCallback(getBadItemError(), this.errorCode);
            return;
        }

        const canEdit = !!permissions.can_upload;
        const isProperties =
            template.templateKey === METADATA_TEMPLATE_PROPERTIES &&
            (template.scope === METADATA_SCOPE_GLOBAL || template.namespace === METADATA_NAMESPACE_GLOBAL);

        if (!canEdit || (is_externally_owned && !isProperties)) {
            errorCallback(getBadPermissionsError(), this.errorCode);
            return;
        }
        this.successCallback = successCallback;
        this.errorCallback = errorCallback;

        try {
            const fieldsValues = template.fields.reduce((acc, obj) => {
                let { value } = obj;

                // API does not accept string for float type
                if (obj.type === 'float' && value) {
                    value = parseFloat(obj.value);
                }

                // API does not accept empty string for enum type
                if (obj.type === 'enum' && value && value.length === 0) {
                    value = undefined;
                }

                // API expects values as an array of strings
                if (obj.type === 'taxonomy' && value && Array.isArray(value)) {
                    value = value.map(option => option.value);
                }

                acc[obj.key] = value;

                return acc;
            }, {});

            if (isBoundingBoxOrConfidenceScoreReviewEnabled) {
                const details = template.fields.reduce((acc, field) => {
                    const entry: {
                        confidenceScore?: number,
                        confidenceLevel?: string,
                        process?: string,
                        targetLocation?: string,
                    } = {};

                    if (field.isExtracted) {
                        entry.process = AI_EXTRACTED_PROCESS;
                    }

                    const { confidenceScore } = field;
                    if (confidenceScore) {
                        entry.confidenceScore = confidenceScore.value;
                        entry.confidenceLevel = confidenceScore.level;

                        if (confidenceScore.isAccepted) {
                            entry.process = AI_ACCEPTED_PROCESS;
                        }
                    }

                    if (field.targetLocation) {
                        entry.targetLocation = JSON.stringify(field.targetLocation);
                    }

                    if (Object.keys(entry).length > 0) {
                        acc[field.key] = entry;
                    }

                    return acc;
                }, {});

                if (Object.keys(details).length > 0) {
                    fieldsValues.$details = details;
                }
            }

            const headers = this.getMetadataApiHeaders();
            const metadata = await this.xhr.post({
                url: this.getMetadataUrl(
                    id,
                    this.getScopeOrNamespace(template.scope, template.namespace),
                    template.templateKey,
                ),
                id: getTypedFileId(id),
                data: fieldsValues,
                ...(headers ? { headers } : {}),
            });

            if (!this.isDestroyed()) {
                const cache: APICache = this.getCache();
                const key = this.getMetadataTemplateInstancesCacheKey(id);
                const cachedMetadata = cache.get(key);
                cache.unset(this.getMetadataCacheKey(id));

                const templateInstance = { ...template, type: metadata.data.$type };
                if (cachedMetadata && cachedMetadata.templateInstances) {
                    cachedMetadata.templateInstances.push(templateInstance);
                }
                this.successHandler(templateInstance);
            }
        } catch (e) {
            this.errorHandler(e);
        }
    }

    /**
     * API for deleting metadata on file
     *
     * @param {BoxItem} file - File object for which we are changing the description
     * @param {string} template - Metadata template key
     * @param {Function} successCallback - Success callback
     * @param {Function} errorCallback - Error callback
     * @param isMetadataRedesign
     * @return {Promise}
     */
    async deleteMetadata(
        file: BoxItem,
        template: MetadataTemplate,
        successCallback: Function,
        errorCallback: ElementsErrorCallback,
        isMetadataRedesign: boolean = false,
    ): Promise<void> {
        this.errorCode = ERROR_CODE_DELETE_METADATA;
        if (!file || !template) {
            errorCallback(getBadItemError(), this.errorCode);
            return;
        }

        const { scope, namespace, templateKey }: MetadataTemplate = template;
        const { id, permissions }: BoxItem = file;

        if (!id || !permissions) {
            errorCallback(getBadItemError(), this.errorCode);
            return;
        }

        if (!permissions.can_upload) {
            errorCallback(getBadPermissionsError(), this.errorCode);
            return;
        }

        this.successCallback = successCallback;
        this.errorCallback = errorCallback;

        try {
            const headers = this.getMetadataApiHeaders();
            await this.xhr.delete({
                url: this.getMetadataUrl(id, this.getScopeOrNamespace(scope, namespace), templateKey),
                id: getTypedFileId(id),
                ...(headers ? { headers } : {}),
            });
            if (!this.isDestroyed()) {
                const cache: APICache = this.getCache();
                const key = isMetadataRedesign
                    ? this.getMetadataTemplateInstancesCacheKey(id)
                    : this.getMetadataCacheKey(id);
                const otherKey = isMetadataRedesign
                    ? this.getMetadataCacheKey(id)
                    : this.getMetadataTemplateInstancesCacheKey(id);
                const metadata = cache.get(key);
                cache.unset(otherKey);
                if (isMetadataRedesign) {
                    if (metadata && metadata.templateInstances) {
                        metadata.templateInstances.splice(
                            metadata.templateInstances.findIndex(
                                instance =>
                                    instance.templateKey === templateKey &&
                                    (scope ? instance.scope === scope : instance.namespace === namespace),
                            ),
                            1,
                        );
                    }
                } else if (metadata && metadata.editors) {
                    metadata.editors.splice(
                        metadata.editors.findIndex(
                            editor =>
                                editor.template.templateKey === templateKey &&
                                (scope ? editor.template.scope === scope : editor.template.namespace === namespace),
                        ),
                        1,
                    );
                }
                this.successHandler();
            }
        } catch (e) {
            this.errorHandler(e);
        }
    }

    /**
     * API URL for metadata suggestions
     *
     * @return {string} url for metadata suggestions
     */
    getMetadataSuggestionsUrl(): string {
        return `${this.getBaseApiUrl()}/metadata_instances/suggestions`;
    }

    /**
     * Gets suggestions for possible metadata key-value pairs for the given item
     *
     * @param {string} id - Id of the item to pull metadata from
     * @param {string} type - Type of item. Only "file” is supported.
     * @param {string} scope - The metadata template scope
     * @param {string} templateKey - The metadata template key to apply
     * @param {string} confidence - The confidence level the suggestion must surpass. Only “experimental” is supported.
     * @return {Array<MetadataSuggestion>} array of metadata templates
     */
    async getMetadataSuggestions(
        id: string,
        type: typeof TYPE_FILE,
        scope: string,
        templateKey: string,
        confidence: typeof METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL = METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL,
    ): Promise<Array<MetadataSuggestion>> {
        this.errorCode = ERROR_CODE_FETCH_METADATA_SUGGESTIONS;

        if (!id || type !== TYPE_FILE) {
            throw getBadItemError();
        }

        if (!scope) {
            throw new Error('Missing scope');
        }

        if (!templateKey) {
            throw new Error('Missing templateKey');
        }

        if (confidence !== METADATA_SUGGESTIONS_CONFIDENCE_EXPERIMENTAL) {
            throw new Error(`Invalid confidence level: "${confidence}"`);
        }

        let suggestionsResponse = {};
        try {
            suggestionsResponse = await this.xhr.get({
                url: this.getMetadataSuggestionsUrl(),
                id: getTypedFileId(id),
                params: {
                    item: `${type}_${id}`,
                    scope,
                    template_key: templateKey,
                    confidence,
                },
            });
        } catch (e) {
            const { status } = e;
            if (isUserCorrectableError(status)) {
                throw e;
            }
        }

        if (!isEmpty(suggestionsResponse) && getProp(suggestionsResponse, 'data.suggestions').length === 0) {
            this.errorCode = ERROR_CODE_EMPTY_METADATA_SUGGESTIONS;
            throw new Error('No suggestions found.');
        }

        return getProp(suggestionsResponse, 'data.suggestions', []);
    }

    /**
     * Build URL for metadata options associated to a taxonomy field.
     *
     * @param scope
     * @param templateKey
     * @param fieldKey
     * @returns {`${string}/metadata_templates/${string}/${string}/fields/${string}/options`}
     */
    getMetadataOptionsUrl(scope: string, templateKey: string, fieldKey: string): string {
        return `${this.getBaseApiUrl()}/metadata_templates/${scope}/${templateKey}/fields/${fieldKey}/options`;
    }

    /**
     * Gets options associated with a taxonomy field.
     *
     * @param id
     * @param scope
     * @param templateKey
     * @param fieldKey
     * @param level
     * @param options
     * @returns {Promise<MetadataOptions>}
     */
    async getMetadataOptions(
        id: string,
        scope: string,
        templateKey: string,
        fieldKey: string,
        level: number,
        options: TreeQueryInput,
    ) {
        this.errorCode = ERROR_CODE_FETCH_METADATA_OPTIONS;

        if (!id) {
            throw getBadItemError();
        }

        if (!scope) {
            throw new Error('Missing scope');
        }

        if (!templateKey) {
            throw new Error('Missing templateKey');
        }

        if (!fieldKey) {
            throw new Error('Missing fieldKey');
        }

        // 0 is a valid level value
        if (!level && level !== 0) {
            throw new Error('Missing level');
        }

        const {
            marker,
            searchInput: query,
            onlySelectableOptions,
            ancestorId: ancestor,
            level: optionsLevel,
            signal,
        } = options;

        const params: {} = {
            ...(marker ? { marker } : {}),
            ...(query ? { query } : {}),
            ...(optionsLevel ? { level: optionsLevel } : {}),
            ...(ancestor ? { ancestor } : {}),
            ...(onlySelectableOptions !== undefined ? { 'only-selectable-options': !!onlySelectableOptions } : {}),
            limit: 100,
        };

        const url = this.getMetadataOptionsUrl(scope, templateKey, fieldKey);

        if (signal) {
            signal.onabort = () => handleOnAbort(this.xhr);
        }

        const metadataOptions = await this.xhr.get({
            url,
            id: getTypedFileId(id),
            params,
        });

        return getProp(metadataOptions, 'data', {});
    }

    /**
     * Build URL for metadata taxonomy.
     *
     * @param {string} scope
     * @param {string} taxonomyKey
     * @returns {`${string}/metadata_taxonomies/${string}/${string}`}
     */
    getMetadataTaxonomyUrl(scope: string, taxonomyKey: string): string {
        return `${this.getBaseApiUrl()}/metadata_taxonomies/${scope}/${taxonomyKey}`;
    }

    /**
     * Gets taxonomy associated with a taxonomy key.
     *
     * @param {number} id
     * @param {string} scope
     * @param {string} taxonomyKey
     * @param {string} nodeID
     * @returns {Promise<MetadataTaxonomy>}
     */
    async getMetadataTaxonomy(id: string, scope: string, taxonomyKey: string) {
        this.errorCode = ERROR_CODE_FETCH_METADATA_TAXONOMY;

        if (!id) {
            throw getBadItemError();
        }

        if (!scope) {
            throw new Error('Missing scope');
        }

        if (!taxonomyKey) {
            throw new Error('Missing taxonomyKey');
        }

        const url = this.getMetadataTaxonomyUrl(scope, taxonomyKey);

        const metadataTaxonomy = await this.xhr.get({ url, id: getTypedFileId(id) });

        return getProp(metadataTaxonomy, 'data', {});
    }

    /**
     * Build URL for listing metadata taxonomies in a namespace.
     *
     * @param {string} namespace
     * @returns {`${string}/metadata_taxonomies/${string}`}
     */
    getMetadataTaxonomiesUrl(namespace: string): string {
        return `${this.getBaseApiUrl()}/metadata_taxonomies/${namespace}`;
    }

    /**
     * Lists taxonomies with marker-based pagination.
     * Mirrors admin-console taxonomy list (`limit` + `marker` → `entries` + `next_marker`).
     * For now taxonomies are not product-namespaced — pass the enterprise scope
     * (e.g. `enterprise_123`) as `namespace`.
     *
     * @param {string} id - file id (for typed request context)
     * @param {string} namespace - enterprise scope FQN
     * @param {{ limit?: number, marker?: string, signal?: AbortSignal }} params
     * @returns {Promise<{ entries: Array<Object>, next_marker?: string }>}
     */
    async getMetadataTaxonomies(
        id: string,
        namespace: string,
        params: { limit?: number, marker?: string, signal?: AbortSignal } = {},
    ) {
        this.errorCode = ERROR_CODE_FETCH_METADATA_TAXONOMIES;

        if (!id) {
            throw getBadItemError();
        }

        if (!namespace) {
            throw new Error('Missing namespace');
        }

        const { limit = 50, marker, signal } = params;
        const requestParams: { limit: number, marker?: string } = { limit };
        if (marker) {
            requestParams.marker = marker;
        }

        if (signal) {
            signal.onabort = () => handleOnAbort(this.xhr);
        }

        const url = this.getMetadataTaxonomiesUrl(namespace);
        const response = await this.xhr.get({
            url,
            id: getTypedFileId(id),
            params: requestParams,
        });

        return getProp(response, 'data', {});
    }

    /**
     * Build URL for metadata taxonomies associated to a taxonomy node ID.
     *
     * @param {string} scope
     * @param {string} taxonomyKey
     * @param {string} nodeID
     * @param {boolean} includeAncestors
     * @returns {`${string}/metadata_taxonomies/${string}/${string}/nodes/${string}`}
     */
    getMetadataTaxonomyNodeUrl(
        scope: string,
        taxonomyKey: string,
        nodeID: string,
        includeAncestors?: boolean = false,
    ): string {
        const includeAncestorsParam = includeAncestors ? '?include-ancestors=true' : '';

        return `${this.getBaseApiUrl()}/metadata_taxonomies/${scope}/${taxonomyKey}/nodes/${nodeID}${includeAncestorsParam}`;
    }

    /**
     * Gets info associated with a taxonomy node.
     *
     * @param {number} id
     * @param {string} scope
     * @param {string} taxonomyKey
     * @param {string} nodeID
     * @param {boolean} includeAncestors
     * @returns {Promise<MetadataTaxonomyNode>}
     */
    async getMetadataTaxonomyNode(
        id: string,
        scope: string,
        taxonomyKey: string,
        nodeID: string,
        includeAncestors?: boolean,
    ) {
        this.errorCode = ERROR_CODE_FETCH_METADATA_TAXONOMY_NODE;

        if (!id) {
            throw getBadItemError();
        }

        if (!nodeID) {
            throw new Error('Missing nodeID');
        }

        if (!scope) {
            throw new Error('Missing scope');
        }

        if (!taxonomyKey) {
            throw new Error('Missing taxonomyKey');
        }

        const url = this.getMetadataTaxonomyNodeUrl(scope, taxonomyKey, nodeID, includeAncestors);

        const metadataTaxonomyNode = await this.xhr.get({ url, id: getTypedFileId(id) });

        return getProp(metadataTaxonomyNode, 'data', {});
    }
}

export default Metadata;
