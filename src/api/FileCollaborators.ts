import MarkerBasedAPI from './MarkerBasedAPI';
import { DEFAULT_MAX_COLLABORATORS } from '../constants';
import type { ElementsErrorCallback } from '../common/types/api';
import type { SelectorItem, SelectorItems, UserMini, GroupMini } from '../common/types/core';

export const MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH = 100;
export const MAXIMUM_GROUP_COLLABORATOR_FILTER_LENGTH = 255;

export type CollaboratorQueryOptions = {
    includeGroups?: boolean;
    respectHiddenCollabs?: boolean;
};

/** Checks whether `searchTerm` exceeds the filter limit in Unicode code points. */
export const isCollaboratorFilterTooLong = (
    searchTerm: string,
    { isGroupSearchEnabled = false }: { isGroupSearchEnabled?: boolean } = {},
): boolean => {
    const maximumFilterLength = isGroupSearchEnabled
        ? MAXIMUM_GROUP_COLLABORATOR_FILTER_LENGTH
        : MAXIMUM_USER_COLLABORATOR_FILTER_LENGTH;

    if (searchTerm.length <= maximumFilterLength) {
        return false;
    }
    if (searchTerm.length > maximumFilterLength * 2) {
        return true;
    }
    return Array.from(searchTerm).length > maximumFilterLength;
};

type CollaboratorsAPIResponse = {
    entries: Array<GroupMini | UserMini>;
    next_marker: string | null | undefined;
};

type CollaboratorsSuccessCallback = (data: {
    entries: Array<SelectorItem<UserMini | GroupMini>>;
    next_marker: string | null | undefined;
}) => void;

/** Helper for the Box File Collaborators API. */
class FileCollaborators extends MarkerBasedAPI {
    /** API URL for collaborators on the Box file `id`; throws when `id` is missing. */
    getUrl(id: string): string {
        if (!id) {
            throw new Error('Missing file id!');
        }

        return `${this.getBaseApiUrl()}/files/${id}/collaborators`;
    }

    /** Transforms the API response entries into mention selector items. */
    successHandler = (data: CollaboratorsAPIResponse): void => {
        if (this.isDestroyed() || typeof this.successCallback !== 'function') {
            return;
        }

        // Transform into "mention selector" format:
        const collaboratorSelectorItems: SelectorItems<UserMini | GroupMini> = data.entries.map(
            (collab: UserMini | GroupMini) => {
                let item;
                if (collab.type === 'group') {
                    item = collab;
                } else {
                    item = collab; // assigned after narrowing so `item` is typed as UserMini
                    item.email = item.login; // transform user object
                }

                return {
                    id: collab.id,
                    name: collab.name,
                    item,
                };
            },
        );

        this.successCallback({ ...data, entries: collaboratorSelectorItems });
    };

    /** Fetches collaborators on a file, merging `requestData` into the query params and requesting up to `limit` collaborators per page. */
    getFileCollaborators(
        id: string,
        successCallback: CollaboratorsSuccessCallback,
        errorCallback: ElementsErrorCallback,
        requestData: object = {},
        limit: number = DEFAULT_MAX_COLLABORATORS,
    ): void {
        // NOTE: successCallback is called with the result
        // of this.successHandler, not the API response!
        this.markerGet({
            id,
            limit,
            successCallback,
            errorCallback,
            requestData,
        });
    }

    /**
     * Fetches file collaborators matching `searchStr`, ignoring empty or blank queries.
     * Calls `successCallback` synchronously with an empty result when `searchStr` exceeds the filter limit.
     */
    getCollaboratorsWithQuery = (
        fileId: string,
        successCallback: CollaboratorsSuccessCallback,
        errorCallback: ElementsErrorCallback,
        searchStr: string,
        { includeGroups = false, respectHiddenCollabs = false }: CollaboratorQueryOptions = {},
    ): void => {
        // Do not fetch without filter
        if (!searchStr || searchStr.trim() === '') {
            return;
        }

        if (isCollaboratorFilterTooLong(searchStr, { isGroupSearchEnabled: includeGroups })) {
            if (!this.isDestroyed() && typeof successCallback === 'function') {
                successCallback({ entries: [], next_marker: null });
            }
            return;
        }

        this.getFileCollaborators(fileId, successCallback, errorCallback, {
            filter_term: searchStr,
            include_groups: includeGroups,
            include_uploader_collabs: false,
            respect_hidden_collabs: respectHiddenCollabs,
        });
    };
}

export default FileCollaborators;
