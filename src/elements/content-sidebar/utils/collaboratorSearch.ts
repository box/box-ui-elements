import debounce from 'lodash/debounce';

import { isCollaboratorFilterTooLong } from '../../../api/FileCollaborators';

import type FileCollaborators from '../../../api/FileCollaborators';
import type { CollaboratorQueryOptions } from '../../../api/FileCollaborators';
import type { ElementsErrorCallback } from '../../../common/types/api';
import type { GroupMini, SelectorItems, UserMini } from '../../../common/types/core';

import { DEFAULT_COLLAB_DEBOUNCE } from '../../../constants';

export type { CollaboratorQueryOptions };

export const EMPTY_MENTION_QUERY_EXPIRY_MILLISECONDS = 60000;

type EmptyMentionQuery = {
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
    clearEmptyMentionQuery: () => void;
    fetchCollaborators: (searchTerm: string) => Promise<SelectorItems<UserMini | GroupMini>>;
    resetSearchState: () => void;
};

const getActiveEmptyMentionQuery = (
    emptyMentionQuery: EmptyMentionQuery | null,
    currentTimeMilliseconds: number,
): string | null => {
    if (
        !emptyMentionQuery ||
        currentTimeMilliseconds - emptyMentionQuery.recordedAtMilliseconds >= EMPTY_MENTION_QUERY_EXPIRY_MILLISECONDS
    ) {
        return null;
    }
    return emptyMentionQuery.normalizedSearchTerm;
};

const shouldSkipCollaboratorSearch = (
    searchTerm: string,
    isGroupSearchEnabled: boolean,
    emptyMentionQuery: EmptyMentionQuery | null,
    currentTimeMilliseconds: number,
): boolean => {
    const trimmedSearchTerm = searchTerm.trim();
    if (!trimmedSearchTerm || isCollaboratorFilterTooLong(trimmedSearchTerm, { isGroupSearchEnabled })) {
        return true;
    }
    const activeEmptyMentionQuery = getActiveEmptyMentionQuery(emptyMentionQuery, currentTimeMilliseconds);
    return Boolean(activeEmptyMentionQuery && trimmedSearchTerm.toLowerCase().startsWith(activeEmptyMentionQuery));
};

const getNextEmptyMentionQuery = (
    currentEmptyMentionQuery: EmptyMentionQuery | null,
    normalizedSearchTerm: string,
    hasCollaboratorEntries: boolean,
    isCurrentGeneration: boolean,
    currentTimeMilliseconds: number,
): EmptyMentionQuery | null => {
    const activeEmptyMentionQuery = getActiveEmptyMentionQuery(currentEmptyMentionQuery, currentTimeMilliseconds);
    if (!hasCollaboratorEntries) {
        if (!normalizedSearchTerm) {
            return activeEmptyMentionQuery ? currentEmptyMentionQuery : null;
        }
        if (!activeEmptyMentionQuery) {
            return { normalizedSearchTerm, recordedAtMilliseconds: currentTimeMilliseconds };
        }
        if (isCurrentGeneration) {
            return normalizedSearchTerm.startsWith(activeEmptyMentionQuery)
                ? currentEmptyMentionQuery
                : { normalizedSearchTerm, recordedAtMilliseconds: currentTimeMilliseconds };
        }
        return activeEmptyMentionQuery.startsWith(normalizedSearchTerm)
            ? { normalizedSearchTerm, recordedAtMilliseconds: currentTimeMilliseconds }
            : currentEmptyMentionQuery;
    }
    if (isCurrentGeneration || !activeEmptyMentionQuery) {
        return null;
    }
    return currentEmptyMentionQuery;
};

/** Creates a debounced collaborator search that resolves superseded searches to [] and skips terms extending a recent empty search. */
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
    let emptyMentionQuery: EmptyMentionQuery | null = null;
    let generation = 0;
    let minimumEmptyQueryGeneration = 0;
    let pendingSearch: PendingCollaboratorSearch | null = null;

    const resolvePendingSearch = (collaboratorEntries: SelectorItems<UserMini | GroupMini>): void => {
        const activePendingSearch = pendingSearch;
        pendingSearch = null;
        if (activePendingSearch) {
            activePendingSearch.resolve(collaboratorEntries);
        }
    };

    // Only the latest request's response settles pendingSearch or clears an unexpired emptyMentionQuery.
    // A superseded empty response can still be recorded, unless a newer match, a clear, or a reset
    // has raised minimumEmptyQueryGeneration past it.
    const fetchCollaboratorsDebounced = debounce((searchTerm: string, requestGeneration: number) => {
        const fileId = getFileId();
        if (requestGeneration !== generation) {
            return;
        }
        if (
            isUnmounted() ||
            !fileId ||
            shouldSkipCollaboratorSearch(searchTerm, isGroupSearchEnabled, emptyMentionQuery, Date.now())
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
                    minimumEmptyQueryGeneration = Math.max(minimumEmptyQueryGeneration, requestGeneration);
                }
                if (requestGeneration >= minimumEmptyQueryGeneration) {
                    emptyMentionQuery = getNextEmptyMentionQuery(
                        emptyMentionQuery,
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

    const clearEmptyMentionQuery = (): void => {
        emptyMentionQuery = null;
        minimumEmptyQueryGeneration = Math.max(minimumEmptyQueryGeneration, generation + 1);
    };

    const resetSearchState = (): void => {
        if (typeof fetchCollaboratorsDebounced.cancel === 'function') {
            fetchCollaboratorsDebounced.cancel();
        }
        generation += 1;
        minimumEmptyQueryGeneration = generation + 1;
        emptyMentionQuery = null;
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
            shouldSkipCollaboratorSearch(trimmedSearchTerm, isGroupSearchEnabled, emptyMentionQuery, Date.now())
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
        clearEmptyMentionQuery,
        fetchCollaborators,
        resetSearchState,
    };
};
