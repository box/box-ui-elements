import flatten from '../utils/flatten';
import { getBadItemError } from '../utils/error';
import { FOLDER_FIELDS_TO_FETCH } from '../utils/fields';
import Base from './Base';
import FileAPI from './File';
import FolderAPI from './Folder';
import WebLinkAPI from './WebLink';
import {
    DEFAULT_ROOT,
    CACHE_PREFIX_RECENTS,
    ERROR_CODE_FETCH_RECENTS,
    FIELD_DATE,
    FIELD_REPRESENTATIONS,
    X_REP_HINT_HEADER_DIMENSIONS_DEFAULT,
    SORT_DESC,
} from '../constants';
import type { RequestOptions, ElementsErrorCallback, ElementsXhrError } from '../common/types/api';
import type {
    BoxItem,
    FlattenedBoxItem,
    FlattenedBoxItemCollection,
    Collection,
    Recent,
    RecentCollection,
    Crumb,
} from '../common/types/core';
import type APICache from '../utils/Cache';

type RecentsSuccessCallback = (collection: Collection) => void;

class Recents extends Base {
    /** Cache key for the current recents collection. */
    key: string;

    /** Id of the folder whose recent items are fetched. */
    id: string;

    /** Invoked with the recents collection. */
    successCallback: RecentsSuccessCallback;

    /** Invoked when the recents request fails. */
    errorCallback: ElementsErrorCallback;

    /** Creates a cache key for the recents of folder `id`. */
    getCacheKey(id: string): string {
        return `${CACHE_PREFIX_RECENTS}${id}`;
    }

    /** URL for the recents API. */
    getUrl(): string {
        return `${this.getBaseApiUrl()}/recent_items`;
    }

    /** Calls `successCallback` with the cached recents. Throws when the cached recents are malformed. */
    finish(): void {
        if (this.isDestroyed()) {
            return;
        }

        const cache: APICache = this.getCache();
        const recents: FlattenedBoxItem = cache.get(this.key);
        const { item_collection }: FlattenedBoxItem = recents;
        if (!item_collection) {
            throw getBadItemError();
        }

        const { entries }: FlattenedBoxItemCollection = item_collection;
        if (!Array.isArray(entries)) {
            throw getBadItemError();
        }

        const collection: Collection = {
            id: this.id,
            items: entries.map((key: string) => cache.get(key)),
            percentLoaded: 100,
            sortBy: FIELD_DATE, // Results are always sorted by date
            sortDirection: SORT_DESC, // Results are always sorted descending
        };
        this.successCallback(collection);
    }

    /**
     * Keeps the recent items inside folder `id` (all items for the root folder), flattens and caches them,
     * then calls `finish`.
     */
    recentsSuccessHandler = ({ data }: { data: RecentCollection }): void => {
        if (this.isDestroyed()) {
            return;
        }

        const {
            entries,
            order: { by, direction },
        }: RecentCollection = data;
        const items: BoxItem[] = [];

        entries.forEach(({ item, interacted_at }: Recent) => {
            const { path_collection }: BoxItem = item;
            const shouldInclude =
                this.id === DEFAULT_ROOT ||
                (!!path_collection && path_collection.entries.findIndex((crumb: Crumb) => crumb.id === this.id) !== -1);
            if (shouldInclude) {
                items.push(Object.assign(item, { interacted_at }));
            }
        });

        const flattenedItems: string[] = flatten(
            items,
            new FolderAPI(this.options),
            new FileAPI(this.options),
            new WebLinkAPI(this.options),
        );

        this.getCache().set(this.key, {
            item_collection: {
                entries: flattenedItems,
                order: [
                    {
                        by,
                        direction,
                    },
                ],
            },
        });
        this.finish();
    };

    /** Calls `errorCallback` with the recents error. */
    recentsErrorHandler = (error: Error): void => {
        if (this.isDestroyed()) {
            return;
        }

        this.errorCallback(error as ElementsXhrError, this.errorCode);
    };

    /** Requests the recent items, using `options.fields` or the default folder fields. Rejects when destroyed. */
    recentsRequest(options: RequestOptions = {}): Promise<void> {
        if (this.isDestroyed()) {
            return Promise.reject();
        }

        const { fields } = options;
        const requestFields = fields || FOLDER_FIELDS_TO_FETCH;

        this.errorCode = ERROR_CODE_FETCH_RECENTS;
        return this.xhr
            .get({
                url: this.getUrl(),
                params: {
                    fields: requestFields.toString(),
                },
                headers: requestFields.includes(FIELD_REPRESENTATIONS)
                    ? {
                          'X-Rep-Hints': X_REP_HINT_HEADER_DIMENSIONS_DEFAULT,
                      }
                    : {},
            })
            .then(this.recentsSuccessHandler)
            .catch(this.recentsErrorHandler);
    }

    /** Gets the recent items inside folder `id`. Uses cached results unless `options.forceFetch` is set. */
    recents(
        id: string,
        successCallback: Function,
        errorCallback: ElementsErrorCallback,
        options: RequestOptions = {},
    ): void {
        if (this.isDestroyed()) {
            return;
        }

        // Save references
        this.id = id;
        this.successCallback = successCallback as RecentsSuccessCallback;
        this.errorCallback = errorCallback;

        const cache: APICache = this.getCache();
        this.key = this.getCacheKey(this.id);

        // Clear the cache if needed
        if (options.forceFetch) {
            cache.unset(this.key);
        }

        // Return the Cache value if it exists
        if (cache.has(this.key)) {
            this.finish();
            return;
        }

        // Make the XHR request
        this.recentsRequest(options);
    }
}

export default Recents;
