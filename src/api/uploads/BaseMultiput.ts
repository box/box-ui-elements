import BaseUpload from './BaseUpload';
import type { MultiputConfig } from '../../common/types/upload';
import type { APIOptions } from '../../common/types/api';
import type { StringAnyMap } from '../../common/types/core';

const DEFAULT_MULTIPUT_CONFIG: MultiputConfig = {
    /** How many parts past those currently uploading to precompute digest for */
    digestReadahead: 5,
    /** Base for exponential backoff on retries */
    initialRetryDelayMs: 5000,
    /** Upper bound for time between retries */
    maxRetryDelayMs: 60000,
    /** Maximum number of parts to upload at a time */
    parallelism: 4,
    /** Idle timeout on part upload, overall request timeout on other requests */
    requestTimeoutMs: 120000,
    /** How many times to retry requests such as upload part or commit. Note that total number of attempts will be retries + 1 in worst case where all attempts fail. */
    retries: 5,
};

class BaseMultiput extends BaseUpload {
    /** Multiput tuning; falls back to the default config when none is passed. */
    config: MultiputConfig;

    /** Upload session URLs keyed by action (e.g. `uploadPart`, `commit`, `logEvent`). */
    sessionEndpoints: StringAnyMap;

    /** Disables XHR retries because multiput has its own retry logic. */
    constructor(options: APIOptions, sessionEndpoints: StringAnyMap, config?: MultiputConfig) {
        super({
            ...options,
            shouldRetry: false, // disable XHR retries as there is already retry logic
        });

        this.config = config || DEFAULT_MULTIPUT_CONFIG;
        this.sessionEndpoints = sessionEndpoints;
    }

    /** POST log event */
    logEvent = (eventType: string, eventInfo?: string): Promise<StringAnyMap> => {
        const data: {
            event_info?: string;
            event_type: string;
        } = {
            event_type: eventType,
        };

        if (eventInfo) {
            data.event_info = eventInfo;
        }

        return this.xhr.post({
            url: this.sessionEndpoints.logEvent,
            data,
        });
    };
}

export default BaseMultiput;
