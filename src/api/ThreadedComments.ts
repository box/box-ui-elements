import MarkerBasedApi from './MarkerBasedAPI';
import {
    PERMISSION_CAN_COMMENT,
    PERMISSION_CAN_DELETE,
    PERMISSION_CAN_EDIT,
    ERROR_CODE_CREATE_COMMENT,
    ERROR_CODE_UPDATE_COMMENT,
    ERROR_CODE_DELETE_COMMENT,
    ERROR_CODE_FETCH_COMMENT,
    ERROR_CODE_FETCH_COMMENTS,
    PERMISSION_CAN_RESOLVE,
    ERROR_CODE_FETCH_REPLIES,
    ERROR_CODE_CREATE_REPLY,
} from '../constants';
import { formatComment } from './utils';

import type { ElementsXhrError, ElementsErrorCallback } from '../common/types/api';
import type { BoxItem, BoxItemPermission } from '../common/types/core';
import type {
    BoxCommentPermission,
    Comment,
    FeedItemStatus,
    ThreadedComments as ThreadedCommentsType,
} from '../common/types/feed';

class ThreadedComments extends MarkerBasedApi {
    /** Base URL for threaded comments, filtered to file `fileId` when provided. */
    getUrl(fileId?: string): string {
        return `${this.getBaseApiUrl()}/undoc/comments${fileId ? `?file_id=${fileId}` : ''}`;
    }

    /** URL for threaded comment `commentId`. */
    getUrlForId(commentId: string): string {
        return `${this.getUrl()}/${commentId}`;
    }

    /** URL for the replies of threaded comment `commentId`, filtered to file `fileId` when provided. */
    getUrlWithRepliesForId(commentId: string, fileId?: string): string {
        return `${this.getUrlForId(commentId)}/replies${fileId ? `?file_id=${fileId}` : ''}`;
    }

    /**
     * Calls `successCallback` with the formatted comment or comment collection when the instance is not destroyed.
     * Calls it with no arguments when there is no response data, as when deleting a comment.
     */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Responses are a comment, a comment collection, or empty.
    successHandler = (data: any): void => {
        if (this.isDestroyed() || typeof this.successCallback !== 'function') {
            return;
        }

        // There is no response data when deleting a comment
        if (!data) {
            this.successCallback();
            return;
        }

        // We don't have entries when updating/creating a comment
        if (!data.entries) {
            this.successCallback(formatComment(data));
            return;
        }

        const comments = data.entries.map(formatComment);
        this.successCallback({ ...data, entries: comments });
    };

    /**
     * Creates a comment with `message` on `file`.
     * Calls `errorCallback` without a request unless the file's permissions include `can_comment`.
     */
    createComment({
        file,
        message,
        shouldEnableRichText,
        successCallback,
        errorCallback,
    }: {
        errorCallback: ElementsErrorCallback;
        file: BoxItem;
        message?: string;
        shouldEnableRichText?: boolean;
        successCallback: (comment: Comment) => void;
    }): void {
        this.errorCode = ERROR_CODE_CREATE_COMMENT;
        const { id, permissions } = file;

        try {
            this.checkApiCallValidity(PERMISSION_CAN_COMMENT, permissions, id);
        } catch (e) {
            errorCallback(e, this.errorCode);
            return;
        }

        this.post({
            id,
            url: this.getUrl(id),
            data: {
                data: { message },
                params: { enable_rich_text: Boolean(shouldEnableRichText) },
            },
            successCallback,
            errorCallback,
        });
    }

    /**
     * Updates the `message` and/or `status` of comment `commentId` on file `fileId`.
     * Calls `errorCallback` without a request unless the comment's `permissions` include `can_edit`
     * when `message` is set and `can_resolve` when `status` is set.
     */
    updateComment({
        fileId,
        commentId,
        status,
        message,
        permissions,
        shouldEnableRichText,
        successCallback,
        errorCallback,
    }: {
        commentId: string;
        errorCallback: ElementsErrorCallback;
        fileId: string;
        message?: string;
        permissions: BoxCommentPermission;
        shouldEnableRichText?: boolean;
        status?: FeedItemStatus;
        successCallback: (comment: Comment) => void;
    }): void {
        this.errorCode = ERROR_CODE_UPDATE_COMMENT;

        if (message) {
            try {
                this.checkApiCallValidity(PERMISSION_CAN_EDIT, permissions, fileId);
            } catch (e) {
                errorCallback(e, this.errorCode);
                return;
            }
        }

        if (status) {
            try {
                this.checkApiCallValidity(PERMISSION_CAN_RESOLVE, permissions, fileId);
            } catch (e) {
                errorCallback(e, this.errorCode);
                return;
            }
        }

        const requestData = {
            data: { status, message },
            params: { enable_rich_text: Boolean(shouldEnableRichText) },
        };

        this.put({
            id: fileId,
            url: this.getUrlForId(commentId),
            data: requestData,
            successCallback,
            errorCallback,
        });
    }

    /**
     * Deletes comment or reply `commentId` on file `fileId`.
     * Calls `errorCallback` without a request unless the comment's `permissions` include `can_delete`.
     */
    deleteComment({
        fileId,
        commentId,
        permissions,
        successCallback,
        errorCallback,
    }: {
        commentId: string;
        errorCallback: ElementsErrorCallback;
        fileId: string;
        permissions: BoxCommentPermission;
        successCallback: Function;
    }): void {
        this.errorCode = ERROR_CODE_DELETE_COMMENT;

        try {
            this.checkApiCallValidity(PERMISSION_CAN_DELETE, permissions, fileId);
        } catch (e) {
            errorCallback(e, this.errorCode);
            return;
        }

        this.delete({
            id: fileId,
            url: this.getUrlForId(commentId),
            successCallback,
            errorCallback,
        });
    }

    /**
     * Fetches comment `commentId` on file `fileId`.
     * Calls `errorCallback` without a request unless the file's `permissions` include `can_comment`.
     */
    getComment({
        commentId,
        errorCallback,
        fileId,
        permissions,
        shouldEnableRichText,
        successCallback,
    }: {
        commentId: string;
        errorCallback: (e: ElementsXhrError, code: string) => void;
        fileId: string;
        permissions: BoxItemPermission;
        shouldEnableRichText?: boolean;
        successCallback: (comment: Comment) => void;
    }): void {
        this.errorCode = ERROR_CODE_FETCH_COMMENT;
        try {
            this.checkApiCallValidity(PERMISSION_CAN_COMMENT, permissions, fileId);
        } catch (e) {
            errorCallback(e, this.errorCode);
            return;
        }

        this.get({
            id: fileId,
            errorCallback,
            successCallback,
            url: this.getUrlForId(commentId),
            requestData: { params: { enable_rich_text: Boolean(shouldEnableRichText) } },
        });
    }

    /**
     * Fetches pages of `limit` comments on file `fileId` starting at `marker`. When `shouldFetchAll` is true,
     * keeps fetching until all pages are loaded before calling `successCallback`. Returns at most `repliesCount`
     * replies per comment when set, otherwise all replies.
     * Calls `errorCallback` without a request unless the file's `permissions` include `can_comment`.
     */
    getComments({
        fileId,
        permissions,
        successCallback,
        errorCallback,
        marker,
        limit,
        shouldFetchAll,
        repliesCount,
        shouldEnableRichText,
    }: {
        errorCallback: (e: ElementsXhrError, code: string) => void;
        fileId: string;
        limit?: number;
        marker?: string;
        permissions: BoxItemPermission;
        repliesCount?: number;
        shouldEnableRichText?: boolean;
        shouldFetchAll?: boolean;
        successCallback: (threadedComments: ThreadedCommentsType) => void;
    }): void {
        this.errorCode = ERROR_CODE_FETCH_COMMENTS;
        try {
            this.checkApiCallValidity(PERMISSION_CAN_COMMENT, permissions, fileId);
        } catch (e) {
            errorCallback(e, this.errorCode);
            return;
        }

        this.markerGet({
            id: fileId,
            successCallback,
            errorCallback,
            marker,
            limit,
            requestData: {
                ...(repliesCount ? { replies_count: repliesCount } : null),
                enable_rich_text: Boolean(shouldEnableRichText),
            },
            shouldFetchAll,
        });
    }

    /**
     * Fetches the replies of comment `commentId` on file `fileId`.
     * Calls `errorCallback` without a request unless the file's `permissions` include `can_comment`.
     */
    getCommentReplies({
        fileId,
        commentId,
        permissions,
        shouldEnableRichText,
        successCallback,
        errorCallback,
    }: {
        commentId: string;
        errorCallback: (e: ElementsXhrError, code: string) => void;
        fileId: string;
        permissions: BoxItemPermission;
        shouldEnableRichText?: boolean;
        successCallback: (comments: ThreadedCommentsType) => void;
    }): void {
        this.errorCode = ERROR_CODE_FETCH_REPLIES;

        try {
            this.checkApiCallValidity(PERMISSION_CAN_COMMENT, permissions, fileId);
        } catch (e) {
            errorCallback(e, this.errorCode);
            return;
        }

        this.get({
            id: fileId,
            errorCallback,
            successCallback,
            url: this.getUrlWithRepliesForId(commentId),
            requestData: { params: { enable_rich_text: Boolean(shouldEnableRichText) } },
        });
    }

    /**
     * Creates a reply with `message` to comment `commentId` on file `fileId`.
     * Calls `errorCallback` without a request unless the file's `permissions` include `can_comment`.
     */
    createCommentReply({
        fileId,
        commentId,
        permissions,
        shouldEnableRichText,
        successCallback,
        errorCallback,
        message,
    }: {
        commentId: string;
        errorCallback: (e: ElementsXhrError, code: string) => void;
        fileId: string;
        message: string;
        permissions: BoxItemPermission;
        shouldEnableRichText?: boolean;
        successCallback: (comment: Comment) => void;
    }): void {
        this.errorCode = ERROR_CODE_CREATE_REPLY;

        try {
            this.checkApiCallValidity(PERMISSION_CAN_COMMENT, permissions, fileId);
        } catch (e) {
            errorCallback(e, this.errorCode);
            return;
        }

        this.post({
            id: fileId,
            data: {
                data: { message },
                params: { enable_rich_text: Boolean(shouldEnableRichText) },
            },
            errorCallback,
            successCallback,
            url: this.getUrlWithRepliesForId(commentId, fileId),
        });
    }
}

export default ThreadedComments;
