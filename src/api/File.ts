import queryString from 'query-string';
import getProp from 'lodash/get';
import { findMissingProperties, fillMissingProperties } from '../utils/fields';
import { getTypedFileId } from '../utils/file';
import { getBadItemError, getBadPermissionsError } from '../utils/error';
import {
    CACHE_PREFIX_FILE,
    ERROR_CODE_FETCH_FILE,
    ERROR_CODE_GET_DOWNLOAD_URL,
    FIELD_AUTHENTICATED_DOWNLOAD_URL,
    FIELD_EXTENSION,
    FIELD_IS_DOWNLOAD_AVAILABLE,
    REPRESENTATIONS_RESPONSE_ERROR,
    REPRESENTATIONS_RESPONSE_SUCCESS,
    REPRESENTATIONS_RESPONSE_VIEWABLE,
    X_REP_HINTS,
} from '../constants';
import Item from './Item';
import { retryNumOfTimes } from '../utils/function';
import TokenService from '../utils/TokenService';
import type Base from './Base';
import type { RequestOptions, ElementsErrorCallback, ElementsXhrError } from '../common/types/api';
import type { BoxItem, BoxItemVersion, FileRepresentation, StringAnyMap, StringMap } from '../common/types/core';
import type APICache from '../utils/Cache';

class File extends Item {
    /** Creates a cache key for file `id`. */
    getCacheKey(id: string): string {
        return `${CACHE_PREFIX_FILE}${id}`;
    }

    /** API URL for files, or for file `id` when provided. */
    getUrl(id: string): string {
        const suffix: string = id ? `/${id}` : '';
        return `${this.getBaseApiUrl()}/files${suffix}`;
    }

    /**
     * Gets an authenticated download URL for a file or file version and passes it to `successCallback`.
     * Calls `errorCallback` when downloads are unavailable or the download URL or read token is missing.
     */
    async getDownloadUrl(
        fileId: string,
        fileOrFileVersion: BoxItem | BoxItemVersion,
        successCallback: (url: string) => void,
        errorCallback: ElementsErrorCallback,
    ): Promise<void> {
        this.errorCode = ERROR_CODE_GET_DOWNLOAD_URL;
        this.errorCallback = errorCallback;
        this.successCallback = successCallback as unknown as Base['successCallback'];

        const downloadAvailable = fileOrFileVersion[FIELD_IS_DOWNLOAD_AVAILABLE];
        const downloadUrl = fileOrFileVersion[FIELD_AUTHENTICATED_DOWNLOAD_URL];
        const token = await TokenService.getReadToken(getTypedFileId(fileId), this.options.token);

        if (!downloadAvailable || !downloadUrl || !token) {
            this.errorHandler(new Error('Download is missing required fields or token.') as ElementsXhrError);
            return;
        }

        const { query, url: downloadBaseUrl } = queryString.parseUrl(downloadUrl);
        const downloadUrlParams = { ...query, access_token: token };
        const downloadUrlQuery = queryString.stringify(downloadUrlParams);

        this.successHandler(`${downloadBaseUrl}?${downloadUrlQuery}`);
    }

    /** Whether the representation status is missing or is error, success, or viewable. */
    isRepresentationsCallComplete(response: { data: FileRepresentation }): boolean {
        const status = getProp(response, 'data.status.state');
        return (
            !status ||
            status === REPRESENTATIONS_RESPONSE_ERROR ||
            status === REPRESENTATIONS_RESPONSE_SUCCESS ||
            status === REPRESENTATIONS_RESPONSE_VIEWABLE
        );
    }

    /**
     * Polls a representation's `info.url`, attempting to generate the representation, and resolves with
     * the representation's most current status. Resolves with `representation` as-is when it has no `info.url`.
     */
    async generateRepresentation(representation: FileRepresentation): Promise<FileRepresentation> {
        const infoUrl = getProp(representation, 'info.url');

        if (!infoUrl) {
            return representation;
        }

        return retryNumOfTimes(
            (successCallback, errorCallback) =>
                this.xhr
                    .get({ successCallback, errorCallback, url: infoUrl } as { url: string })
                    .then((response: { data: FileRepresentation }) =>
                        this.isRepresentationsCallComplete(response)
                            ? successCallback(response.data)
                            : errorCallback(response.data),
                    )
                    .catch(e => {
                        errorCallback(e);
                    }),
            4,
            2000,
            2,
        ) as Promise<FileRepresentation>;
    }

    /** Resolves with the thumbnail URL for `item`, or null when its representation, template, or read token is missing. */
    async getThumbnailUrl(item: BoxItem): Promise<string | null> {
        const entry = getProp(item, 'representations.entries[0]');
        const extension = getProp(entry, 'representation');
        const template = getProp(entry, 'content.url_template');
        const token = await TokenService.getReadToken(getTypedFileId(item.id), this.options.token);

        if (!extension || !template || !token) {
            return null;
        }

        const thumbnailUrl = template.replace('{+asset_path}', extension === 'jpg' ? '' : '1.png');
        const { query, url: thumbnailBaseUrl } = queryString.parseUrl(thumbnailUrl);
        const thumbnailUrlParams = { ...query, access_token: token };
        const thumbnailUrlQuery = queryString.stringify(thumbnailUrlParams);
        return `${thumbnailBaseUrl}?${thumbnailUrlQuery}`;
    }

    /**
     * Sets the description of `file`. Rejects when the file is missing an id or permissions, or cannot be renamed.
     * On request failure, calls `errorCallback` with the cached file reverted to its original description.
     */
    setFileDescription(
        file: BoxItem,
        description: string,
        successCallback: Function,
        errorCallback: Function,
    ): Promise<void> {
        const { id, permissions } = file;

        if (!id || !permissions) {
            errorCallback(getBadItemError());
            return Promise.reject();
        }

        if (!permissions.can_rename) {
            errorCallback(getBadPermissionsError());
            return Promise.reject();
        }

        return this.xhr
            .put({
                id: getTypedFileId(id),
                url: this.getUrl(id),
                data: { description },
            })
            .then(({ data }: { data: BoxItem }) => {
                if (!this.isDestroyed()) {
                    const updatedFile = this.merge(this.getCacheKey(id), 'description', data.description);
                    successCallback(updatedFile);
                }
            })
            .catch(() => {
                if (!this.isDestroyed()) {
                    const originalFile = this.merge(this.getCacheKey(id), 'description', file.description);
                    errorCallback(originalFile);
                }
            });
    }

    /**
     * Gets a Box file, from the cache when it already has every requested field.
     * `options.fields` optionally requests specific fields, `options.forceFetch` bypasses the cache,
     * `options.refreshCache` refetches and updates a cached file, and `options.repHints` adds to the `X-Rep-Hints` header.
     */
    async getFile(
        id: string,
        successCallback: Function,
        errorCallback: ElementsErrorCallback,
        options: RequestOptions = {},
    ): Promise<void> {
        if (this.isDestroyed()) {
            return;
        }

        const cache: APICache = this.getCache();
        const key: string = this.getCacheKey(id);
        const isCached: boolean = !options.forceFetch && cache.has(key);
        const file: BoxItem = isCached ? cache.get(key) : { id };
        let missingFields: Array<string> = findMissingProperties(file, options.fields);
        const xhrOptions: { headers: StringMap; id: string; params?: StringAnyMap; url: string } = {
            id: getTypedFileId(id),
            url: this.getUrl(id),
            headers: { 'X-Rep-Hints': `${X_REP_HINTS}${options.repHints || ''}` },
        };
        this.errorCode = ERROR_CODE_FETCH_FILE;
        this.successCallback = successCallback as Base['successCallback'];
        this.errorCallback = errorCallback;

        // If the file was cached and there are no missing fields
        // then just return the cached file and optionally refresh
        // the cache with new data if required
        if (isCached && missingFields.length === 0) {
            successCallback(file);
            missingFields = options.fields || [];
            if (!options.refreshCache) {
                return;
            }
        }

        // If there are missing fields to fetch, add it to the params
        if (missingFields.length > 0) {
            xhrOptions.params = {
                fields: missingFields.toString(),
            };
        }

        try {
            const { data } = await this.xhr.get(xhrOptions);
            if (this.isDestroyed()) {
                return;
            }

            // Merge fields that were requested but were actually not returned.
            // This part is mostly useful for metadata.foo.bar fields since the API
            // returns { metadata: null } instead of { metadata: { foo: { bar: null } } }
            const dataWithMissingFields = fillMissingProperties(data, missingFields);

            // Cache check is again done since this code is executed async
            if (cache.has(key)) {
                cache.merge(key, dataWithMissingFields);
            } else {
                // If there was nothing in the cache
                cache.set(key, dataWithMissingFields);
            }

            this.successHandler(cache.get(key));
        } catch (e) {
            this.errorHandler(e);
        }
    }

    /** Gets a Box file with only its extension field. */
    getFileExtension(id: string, successCallback: Function, errorCallback: ElementsErrorCallback): void {
        if (this.isDestroyed()) {
            return;
        }

        this.getFile(id, successCallback, errorCallback, {
            fields: [FIELD_EXTENSION],
        });
    }
}

export default File;
