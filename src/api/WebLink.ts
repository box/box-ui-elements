import Item from './Item';
import { CACHE_PREFIX_WEBLINK, ERROR_CODE_FETCH_WEBLINK } from '../constants';
import { findMissingProperties } from '../utils/fields';
import type Base from './Base';
import type { ElementsErrorCallback, RequestOptions } from '../common/types/api';
import type { StringAnyMap } from '../common/types/core';
import type APICache from '../utils/Cache';

class WebLink extends Item {
    /** Creates a cache key for web link `id`. */
    getCacheKey(id: string): string {
        return `${CACHE_PREFIX_WEBLINK}${id}`;
    }

    /** API URL for web links, or for web link `id` when provided. */
    getUrl(id: string): string {
        const suffix: string = id ? `/${id}` : '';
        return `${this.getBaseApiUrl()}/web_links${suffix}`;
    }

    /**
     * Gets a Box web link, from the cache when it already has every requested field.
     * `options.fields` optionally requests specific fields.
     */
    async getWeblink(
        id: string,
        successCallback: Function,
        errorCallback: Function,
        { fields }: RequestOptions = {},
    ): Promise<void> {
        if (this.isDestroyed()) {
            return;
        }

        const cache: APICache = this.getCache();
        const key: string = this.getCacheKey(id);
        this.errorCode = ERROR_CODE_FETCH_WEBLINK;
        this.successCallback = successCallback as Base['successCallback'];
        this.errorCallback = errorCallback as ElementsErrorCallback;

        if (cache.has(key)) {
            const missingFields: Array<string> = findMissingProperties(cache.get(key), fields);
            if (missingFields.length === 0) {
                successCallback(cache.get(key));
                return;
            }
        }

        const xhrOptions: { params?: StringAnyMap; url: string } = {
            url: this.getUrl(id),
        };

        if (fields) {
            xhrOptions.params = {
                fields: fields.toString(),
            };
        }

        try {
            const { data } = await this.xhr.get(xhrOptions);

            if (this.isDestroyed()) {
                return;
            }

            // Cache check is again done since this code is executed async
            if (cache.has(key)) {
                cache.merge(key, data);
            } else {
                // If there was nothing in the cache
                cache.set(key, data);
            }

            this.successHandler(cache.get(key));
        } catch (e) {
            this.errorHandler(e);
        }
    }
}

export default WebLink;
