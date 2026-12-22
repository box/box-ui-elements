import debounce from 'lodash/debounce';

import { isCollaboratorFilterTooLong } from '../../../api/FileCollaborators';

import type FileCollaborators from '../../../api/FileCollaborators';
import type { CollaboratorQueryOptions } from '../../../api/FileCollaborators';
import type { ElementsErrorCallback } from '../../../common/types/api';
import type { GroupMini, SelectorItems, UserMini } from '../../../common/types/core';

import { DEFAULT_COLLAB_DEBOUNCE } from '../../../constants';

export type { CollaboratorQueryOptions };

export const UNMATCHED_MENTION_SEARCH_EXPIRY_MILLISECONDS = 60000;

type UnmatchedMentionSearch = {
    normalizedSearchTerm: string;
    recordedAtMilliseconds: number;
};

type PendingCollaboratorSearch = {
    reject: (error: unknown) => void;
    resolve: (collaboratorEntries: SelectorItems<UserMini | GroupMini>) => void;
};

export type CollaboratorSearchOptions = {
    debounceWaitMilliseconds?: number;
    getCollaboratorsApi: () => Pick<FileCollaborators, 'getCollaboratorsWithQuery'>;
    getFileId: () => string | null | undefined;
    isUnmounted: () => boolean;
    onError: ElementsErrorCallback;
    queryOptions?: CollaboratorQueryOptions;
};

export type CollaboratorSearch = {
    clearUnmatchedMentionSearch: () => void;
    fetchCollaborators: (searchTerm: string) => Promise<SelectorItems<UserMini | GroupMini>>;
    resetSearchState: () => void;
};

const getActiveUnmatchedSearchTerm = (
    unmatchedMentionSearch: UnmatchedMentionSearch | null,
    currentTimeMilliseconds: number,
): string | null => {
    if (
        !unmatchedMentionSearch ||
        currentTimeMilliseconds - unmatchedMentionSearch.recordedAtMilliseconds >=
            UNMATCHED_MENTION_SEARCH_EXPIRY_MILLISECONDS
    ) {
        return null;
    }
    return unmatchedMentionSearch.normalizedSearchTerm;
};

const shouldSkipCollaboratorSearch = (
    searchTerm: string,
    isGroupSearchEnabled: boolean,
    unmatchedMentionSearch: UnmatchedMentionSearch | null,
    currentTimeMilliseconds: number,
): boolean => {
    const trimmedSearchTerm = searchTerm.trim();
    if (!trimmedSearchTerm || isCollaboratorFilterTooLong(trimmedSearchTerm, { isGroupSearchEnabled })) {
        return true;
    }
    const activeUnmatchedSearchTerm = getActiveUnmatchedSearchTerm(unmatchedMentionSearch, currentTimeMilliseconds);
    return Boolean(activeUnmatchedSearchTerm && trimmedSearchTerm.toLowerCase().startsWith(activeUnmatchedSearchTerm));
};

const getNextUnmatchedMentionSearch = (
    currentUnmatchedMentionSearch: UnmatchedMentionSearch | null,
    normalizedSearchTerm: string,
    hasCollaboratorEntries: boolean,
    isCurrentGeneration: boolean,
    currentTimeMilliseconds: number,
): UnmatchedMentionSearch | null => {
    const activeUnmatchedSearchTerm = getActiveUnmatchedSearchTerm(
        currentUnmatchedMentionSearch,
        currentTimeMilliseconds,
    );
    if (!hasCollaboratorEntries) {
        if (!normalizedSearchTerm) {
            return activeUnmatchedSearchTerm ? currentUnmatchedMentionSearch : null;
        }
        if (!activeUnmatchedSearchTerm) {
            return { normalizedSearchTerm, recordedAtMilliseconds: currentTimeMilliseconds };
        }
        if (isCurrentGeneration) {
            return normalizedSearchTerm.startsWith(activeUnmatchedSearchTerm)
                ? currentUnmatchedMentionSearch
                : { normalizedSearchTerm, recordedAtMilliseconds: currentTimeMilliseconds };
        }
        return activeUnmatchedSearchTerm.startsWith(normalizedSearchTerm)
            ? { normalizedSearchTerm, recordedAtMilliseconds: currentTimeMilliseconds }
            : currentUnmatchedMentionSearch;
    }
    if (isCurrentGeneration || !activeUnmatchedSearchTerm) {
        return null;
    }
    return currentUnmatchedMentionSearch;
};

/** Creates a debounced collaborator search that resolves superseded searches to [] and skips terms extending a recent unmatched search. */
export const createCollaboratorSearch = ({
    debounceWaitMilliseconds = DEFAULT_COLLAB_DEBOUNCE,
    getCollaboratorsApi,
    getFileId,
    isUnmounted,
    onError,
    queryOptions,
}: CollaboratorSearchOptions): CollaboratorSearch => {
    const resolvedQueryOptions: CollaboratorQueryOptions | undefined = queryOptions ? { ...queryOptions } : undefined;
    const isGroupSearchEnabled = Boolean(resolvedQueryOptions?.includeGroups);
    let unmatchedMentionSearch: UnmatchedMentionSearch | null = null;
    let generation = 0;
    let minimumUnmatchedSearchGeneration = 0;
    let pendingSearch: PendingCollaboratorSearch | null = null;

    const resolvePendingSearch = (collaboratorEntries: SelectorItems<UserMini | GroupMini>): void => {
        const activePendingSearch = pendingSearch;
        pendingSearch = null;
        if (activePendingSearch) {
            activePendingSearch.resolve(collaboratorEntries);
        }
    };

    // Only the latest request's response settles pendingSearch or clears an unexpired unmatchedMentionSearch.
    // A superseded empty response can still be recorded, unless a newer match, a clear, or a reset
    // has raised minimumUnmatchedSearchGeneration past it.
    const fetchCollaboratorsDebounced = debounce((searchTerm: string, requestGeneration: number) => {
        const fileId = getFileId();
        if (requestGeneration !== generation) {
            return;
        }
        if (
            isUnmounted() ||
            !fileId ||
            shouldSkipCollaboratorSearch(searchTerm, isGroupSearchEnabled, unmatchedMentionSearch, Date.now())
        ) {
            resolvePendingSearch([]);
            return;
        }

        const normalizedSearchTerm = searchTerm.toLowerCase();
        const handleSuccess = (collaboratorsResponse: { entries: SelectorItems<UserMini | GroupMini> }) => {
            const isCurrentGeneration = requestGeneration === generation;
            if (isUnmounted() || fileId !== getFileId()) {
                if (isCurrentGeneration) {
                    resolvePendingSearch([]);
                }
                return;
            }
            const hasValidCollaboratorEntries = Array.isArray(collaboratorsResponse?.entries);
            const collaboratorEntries = hasValidCollaboratorEntries ? collaboratorsResponse.entries : [];
            if (hasValidCollaboratorEntries) {
                const hasCollaboratorEntries = collaboratorEntries.length > 0;
                if (hasCollaboratorEntries) {
                    minimumUnmatchedSearchGeneration = Math.max(minimumUnmatchedSearchGeneration, requestGeneration);
                }
                if (requestGeneration >= minimumUnmatchedSearchGeneration) {
                    unmatchedMentionSearch = getNextUnmatchedMentionSearch(
                        unmatchedMentionSearch,
                        normalizedSearchTerm,
                        hasCollaboratorEntries,
                        isCurrentGeneration,
                        Date.now(),
                    );
                }
            }
            if (isCurrentGeneration) {
                resolvePendingSearch(collaboratorEntries);
            }
        };

        let hasHandledError = false;
        const handleError: ElementsErrorCallback = (error, code, contextInfo) => {
            if (requestGeneration !== generation) {
                return;
            }
            if (isUnmounted() || fileId !== getFileId()) {
                resolvePendingSearch([]);
                return;
            }
            hasHandledError = true;
            const activePendingSearch = pendingSearch;
            pendingSearch = null;
            try {
                onError(error, code, contextInfo);
            } finally {
                if (activePendingSearch) {
                    activePendingSearch.reject(error);
                }
            }
        };

        try {
            const collaboratorsApi = getCollaboratorsApi();
            if (resolvedQueryOptions) {
                collaboratorsApi.getCollaboratorsWithQuery(
                    fileId,
                    handleSuccess,
                    handleError,
                    searchTerm,
                    resolvedQueryOptions,
                );
            } else {
                collaboratorsApi.getCollaboratorsWithQuery(fileId, handleSuccess, handleError, searchTerm);
            }
        } catch (error) {
            if (hasHandledError) {
                throw error;
            }
            if (requestGeneration === generation) {
                const activePendingSearch = pendingSearch;
                pendingSearch = null;
                try {
                    onError(error as Parameters<ElementsErrorCallback>[0], '');
                } finally {
                    if (activePendingSearch) {
                        activePendingSearch.reject(error);
                    }
                }
            }
        }
    }, debounceWaitMilliseconds);

    const clearUnmatchedMentionSearch = (): void => {
        unmatchedMentionSearch = null;
        minimumUnmatchedSearchGeneration = Math.max(minimumUnmatchedSearchGeneration, generation + 1);
    };

    const resetSearchState = (): void => {
        if (typeof fetchCollaboratorsDebounced.cancel === 'function') {
            fetchCollaboratorsDebounced.cancel();
        }
        generation += 1;
        minimumUnmatchedSearchGeneration = generation + 1;
        unmatchedMentionSearch = null;
        resolvePendingSearch([]);
    };

    const fetchCollaborators = (searchTerm: string): Promise<SelectorItems<UserMini | GroupMini>> => {
        if (isUnmounted()) {
            return Promise.resolve([]);
        }

        resolvePendingSearch([]);
        generation += 1;

        const trimmedSearchTerm = typeof searchTerm === 'string' ? searchTerm.trim() : '';
        if (
            !getFileId() ||
            shouldSkipCollaboratorSearch(trimmedSearchTerm, isGroupSearchEnabled, unmatchedMentionSearch, Date.now())
        ) {
            if (typeof fetchCollaboratorsDebounced.cancel === 'function') {
                fetchCollaboratorsDebounced.cancel();
            }
            return Promise.resolve([]);
        }

        const requestGeneration = generation;
        return new Promise((resolve, reject) => {
            pendingSearch = { reject, resolve };
            fetchCollaboratorsDebounced(trimmedSearchTerm, requestGeneration);
        });
    };

    return {
        clearUnmatchedMentionSearch,
        fetchCollaborators,
        resetSearchState,
    };
};
