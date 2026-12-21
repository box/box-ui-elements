import { createCollaboratorSearch, UNMATCHED_MENTION_SEARCH_EXPIRY_MILLISECONDS } from '../collaboratorSearch';

import type { CollaboratorSearchOptions } from '../collaboratorSearch';

import {
    MAXIMUM_GROUP_COLLABORATOR_FILTER_LENGTH,
    MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH,
} from '../../../../api/FileCollaborators';
import { DEFAULT_COLLAB_DEBOUNCE } from '../../../../constants';

type RespondWithEntries = (collaboratorsResponse: { entries: unknown }) => void;

describe('elements/content-sidebar/utils/collaboratorSearch', () => {
    const matchingEntries = [{ id: '1', item: {}, name: 'Alice' }];

    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    const createTestSearch = (searchOptions: Partial<CollaboratorSearchOptions> = {}) => {
        const successCallbacks: RespondWithEntries[] = [];
        const getCollaboratorsWithQuery = jest.fn().mockImplementation((_fileId, successCallback) => {
            successCallbacks.push(successCallback);
        });
        const onError = jest.fn();
        let currentFileId: string | null = 'file-1';
        let isSearchUnmounted = false;

        const collaboratorSearch = createCollaboratorSearch({
            getCollaboratorsApi: () => ({ getCollaboratorsWithQuery }),
            getFileId: () => currentFileId,
            isUnmounted: () => isSearchUnmounted,
            onError,
            ...searchOptions,
        });

        const startSearch = (searchTerm: string) => {
            const search = collaboratorSearch.fetchCollaborators(searchTerm);
            jest.advanceTimersByTime(DEFAULT_COLLAB_DEBOUNCE);
            return search;
        };

        return {
            collaboratorSearch,
            failRequest: (requestIndex: number, error: unknown) => {
                const [, , errorCallback] = getCollaboratorsWithQuery.mock.calls[requestIndex];
                errorCallback(error, 'error_code', {});
            },
            getCollaboratorsWithQuery,
            onError,
            respondToRequest: (requestIndex: number, entries: unknown) => successCallbacks[requestIndex]({ entries }),
            setFileId: (nextFileId: string | null) => {
                currentFileId = nextFileId;
            },
            setIsUnmounted: (isNextUnmounted: boolean) => {
                isSearchUnmounted = isNextUnmounted;
            },
            startSearch,
        };
    };

    describe('debouncing', () => {
        test('should only fetch the last search term once typing pauses for the full wait', () => {
            const { collaboratorSearch, getCollaboratorsWithQuery } = createTestSearch();

            ['a', 'al', 'ali'].forEach(searchTerm => {
                jest.advanceTimersByTime(DEFAULT_COLLAB_DEBOUNCE - 1);
                collaboratorSearch.fetchCollaborators(searchTerm);
            });
            jest.advanceTimersByTime(DEFAULT_COLLAB_DEBOUNCE - 1);
            expect(getCollaboratorsWithQuery).not.toHaveBeenCalled();

            jest.advanceTimersByTime(1);
            expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(1);
            expect(getCollaboratorsWithQuery.mock.calls[0][3]).toBe('ali');
        });
    });

    describe('filter length limits', () => {
        test.each([
            ['users', undefined, MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH],
            ['groups', { includeGroups: true }, MAXIMUM_GROUP_COLLABORATOR_FILTER_LENGTH],
        ])(
            'should only fetch %s up to the maximum filter length',
            async (_description, queryOptions, maximumLength) => {
                const { getCollaboratorsWithQuery, respondToRequest, startSearch } = createTestSearch({ queryOptions });

                const maximumLengthSearch = startSearch('a'.repeat(maximumLength));
                respondToRequest(0, matchingEntries);

                expect(await maximumLengthSearch).toEqual(matchingEntries);
                expect(await startSearch('a'.repeat(maximumLength + 1))).toEqual([]);
                expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(1);
            },
        );

        test('should cancel the pending fetch when the next search term is too long', async () => {
            const { collaboratorSearch, getCollaboratorsWithQuery, startSearch } = createTestSearch();

            const cancelledSearch = collaboratorSearch.fetchCollaborators('alice');
            const skippedSearch = startSearch('a'.repeat(MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH + 1));

            expect(await cancelledSearch).toEqual([]);
            expect(await skippedSearch).toEqual([]);
            expect(getCollaboratorsWithQuery).not.toHaveBeenCalled();
        });

        test('should keep the query options passed at creation', () => {
            const mutableQueryOptions = { includeGroups: true };
            const { getCollaboratorsWithQuery, startSearch } = createTestSearch({ queryOptions: mutableQueryOptions });
            mutableQueryOptions.includeGroups = false;

            startSearch('design');

            expect(getCollaboratorsWithQuery).toHaveBeenCalledWith(
                'file-1',
                expect.any(Function),
                expect.any(Function),
                'design',
                { includeGroups: true },
            );
        });
    });

    describe('unmatched searches', () => {
        test('should skip longer search terms case-insensitively after an empty response', async () => {
            const { getCollaboratorsWithQuery, respondToRequest, startSearch } = createTestSearch();

            startSearch('NoMatch');
            respondToRequest(0, []);

            expect(await startSearch('nomatch still typing')).toEqual([]);
            expect(await startSearch('NOMATCH MORE')).toEqual([]);
            expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(1);
        });

        test('should fetch a shorter search term and forget the unmatched search once it matches', async () => {
            const { getCollaboratorsWithQuery, respondToRequest, startSearch } = createTestSearch();

            startSearch('alexz');
            respondToRequest(0, []);
            const shorterSearch = startSearch('alex');
            respondToRequest(1, matchingEntries);
            expect(await shorterSearch).toEqual(matchingEntries);

            startSearch('alexz');
            expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(3);
        });

        test('should widen the unmatched search when a shorter search term also returns empty', async () => {
            const { getCollaboratorsWithQuery, respondToRequest, startSearch } = createTestSearch();

            startSearch('xyz');
            respondToRequest(0, []);
            startSearch('xy');
            respondToRequest(1, []);

            expect(await startSearch('xya')).toEqual([]);
            expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(2);
        });

        test('should skip a debounced fetch when an earlier request returns empty before the timer fires', async () => {
            const { collaboratorSearch, getCollaboratorsWithQuery, respondToRequest, startSearch } = createTestSearch();

            startSearch('ab');
            const debouncedSearch = collaboratorSearch.fetchCollaborators('abc');
            respondToRequest(0, []);
            jest.advanceTimersByTime(DEFAULT_COLLAB_DEBOUNCE);

            expect(await debouncedSearch).toEqual([]);
            expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(1);
        });

        test('should fetch again once the unmatched search expires', async () => {
            const { getCollaboratorsWithQuery, respondToRequest, startSearch } = createTestSearch();

            startSearch('ghost');
            respondToRequest(0, []);
            expect(await startSearch('ghost user')).toEqual([]);
            expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(1);

            jest.advanceTimersByTime(UNMATCHED_MENTION_SEARCH_EXPIRY_MILLISECONDS);
            startSearch('ghost user');

            expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(2);
        });

        test('should keep fetching longer search terms after a malformed response', async () => {
            const { getCollaboratorsWithQuery, respondToRequest, startSearch } = createTestSearch();

            const malformedSearch = startSearch('alice');
            respondToRequest(0, null);
            expect(await malformedSearch).toEqual([]);

            startSearch('alice smith');
            expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(2);
        });
    });

    describe('out-of-order responses', () => {
        test('should resolve a superseded search to an empty result', async () => {
            const { respondToRequest, startSearch } = createTestSearch();

            const supersededSearch = startSearch('first');
            const currentSearch = startSearch('second');
            respondToRequest(0, matchingEntries);
            respondToRequest(1, matchingEntries);

            expect(await supersededSearch).toEqual([]);
            expect(await currentSearch).toEqual(matchingEntries);
        });

        test('should keep an unmatched search from an earlier request when an older request matches late', async () => {
            const { getCollaboratorsWithQuery, respondToRequest, startSearch } = createTestSearch();

            startSearch('ab');
            startSearch('abc');
            startSearch('abcd');
            respondToRequest(1, []);
            respondToRequest(0, matchingEntries);
            respondToRequest(2, []);

            expect(await startSearch('abcz')).toEqual([]);
            expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(3);
        });

        test('should ignore an empty response older than the latest match', () => {
            const { getCollaboratorsWithQuery, respondToRequest, startSearch } = createTestSearch();

            startSearch('al');
            startSearch('alice');
            respondToRequest(1, matchingEntries);
            respondToRequest(0, []);

            startSearch('alice s');
            expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(3);
        });

        test('should ignore an empty response older than a superseded match', () => {
            const { getCollaboratorsWithQuery, respondToRequest, startSearch } = createTestSearch();

            startSearch('al');
            startSearch('alice');
            startSearch('alice s');
            respondToRequest(1, matchingEntries);
            respondToRequest(2, []);
            respondToRequest(0, []);

            startSearch('alice');
            expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(4);
        });
    });

    describe('errors', () => {
        test('should report an API error, reject the search, and keep fetching longer search terms', async () => {
            const fetchError = { status: 500 };
            const { getCollaboratorsWithQuery, onError, startSearch } = createTestSearch();
            getCollaboratorsWithQuery.mockImplementationOnce((_fileId, _successCallback, errorCallback) => {
                errorCallback(fetchError, 'error_code', {});
            });

            await expect(startSearch('alice')).rejects.toBe(fetchError);
            expect(onError).toHaveBeenCalledWith(fetchError, 'error_code', {});

            startSearch('alice smith');
            expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(2);
        });

        test('should ignore an error from a superseded request', async () => {
            const { failRequest, onError, respondToRequest, startSearch } = createTestSearch();

            startSearch('al');
            const currentSearch = startSearch('alice');
            failRequest(0, { status: 500 });
            respondToRequest(1, matchingEntries);

            expect(await currentSearch).toEqual(matchingEntries);
            expect(onError).not.toHaveBeenCalled();
        });

        test('should report and reject when getCollaboratorsApi throws', async () => {
            const synchronousError = new Error('api unavailable');
            const { onError, startSearch } = createTestSearch({
                getCollaboratorsApi: () => {
                    throw synchronousError;
                },
            });

            await expect(startSearch('alice')).rejects.toBe(synchronousError);
            expect(onError).toHaveBeenCalledWith(synchronousError, '');
        });
    });

    describe('clearing, resetting, and unmounting', () => {
        test('should ignore empty responses requested before clearUnmatchedMentionSearch', async () => {
            const { collaboratorSearch, getCollaboratorsWithQuery, respondToRequest, startSearch } = createTestSearch();

            const searchBeforeClear = startSearch('nobody');
            collaboratorSearch.clearUnmatchedMentionSearch();
            respondToRequest(0, []);
            expect(await searchBeforeClear).toEqual([]);

            startSearch('nobody here');
            expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(2);
        });

        test('should cancel the debounced fetch and resolve the pending search on resetSearchState', async () => {
            const { collaboratorSearch, getCollaboratorsWithQuery } = createTestSearch();

            const pendingSearch = collaboratorSearch.fetchCollaborators('alice');
            collaboratorSearch.resetSearchState();
            jest.advanceTimersByTime(DEFAULT_COLLAB_DEBOUNCE);

            expect(await pendingSearch).toEqual([]);
            expect(getCollaboratorsWithQuery).not.toHaveBeenCalled();
        });

        test('should ignore a response from an earlier visit to the same file', () => {
            const { collaboratorSearch, getCollaboratorsWithQuery, respondToRequest, setFileId, startSearch } =
                createTestSearch();

            startSearch('ghost');
            setFileId('file-2');
            collaboratorSearch.resetSearchState();
            setFileId('file-1');
            collaboratorSearch.resetSearchState();
            respondToRequest(0, []);

            startSearch('ghost user');
            expect(getCollaboratorsWithQuery).toHaveBeenCalledTimes(2);
        });

        test('should resolve empty when the file changes before the response arrives', async () => {
            const { respondToRequest, setFileId, startSearch } = createTestSearch();

            const previousFileSearch = startSearch('alice');
            setFileId('file-2');
            respondToRequest(0, matchingEntries);

            expect(await previousFileSearch).toEqual([]);
        });

        test('should resolve empty without fetching when unmounted before the debounce elapses', async () => {
            const { collaboratorSearch, getCollaboratorsWithQuery, setIsUnmounted } = createTestSearch();

            const pendingSearch = collaboratorSearch.fetchCollaborators('alice');
            setIsUnmounted(true);
            jest.advanceTimersByTime(DEFAULT_COLLAB_DEBOUNCE);

            expect(await pendingSearch).toEqual([]);
            expect(getCollaboratorsWithQuery).not.toHaveBeenCalled();
        });
    });
});
