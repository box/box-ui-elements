import merge from 'lodash/merge';
import {
    ERROR_CODE_CREATE_ANNOTATION,
    ERROR_CODE_CREATE_REPLY,
    ERROR_CODE_DELETE_ANNOTATION,
    ERROR_CODE_EDIT_ANNOTATION,
    ERROR_CODE_FETCH_ANNOTATION,
    ERROR_CODE_FETCH_ANNOTATIONS,
    ERROR_CODE_FETCH_REPLIES,
    PERMISSION_CAN_CREATE_ANNOTATIONS,
    PERMISSION_CAN_DELETE,
    PERMISSION_CAN_EDIT,
    PERMISSION_CAN_VIEW_ANNOTATIONS,
    PERMISSION_CAN_RESOLVE,
} from '../constants';
import MarkerBasedApi from './MarkerBasedAPI';
import { formatComment } from './utils';

import type {
    Annotation,
    AnnotationPermission,
    Annotations as AnnotationsType,
    NewAnnotation,
} from '../common/types/annotations';
import type { BoxItemPermission } from '../common/types/core';
import type { ElementsXhrError } from '../common/types/api';
import type { Comment, FeedItemStatus, ThreadedComments } from '../common/types/feed';

export default class Annotations extends MarkerBasedApi {
    /** Formats the replies of an annotation from the API for use in components. */
    formatReplies(annotation: Annotation): Annotation {
        if (!annotation.replies?.length) {
            return annotation;
        }

        return {
            ...annotation,
            replies: annotation.replies.map(formatComment),
        };
    }

    /**
     * Calls `successCallback` with the formatted annotation, reply, or collection of either when the instance
     * is not destroyed. Calls it with no arguments when there is no response data, as when deleting an annotation.
     */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Responses are an annotation, a comment, a collection of either, or empty.
    successHandler = (data: any): void => {
        if (this.isDestroyed() || typeof this.successCallback !== 'function') {
            return;
        }

        // There is no response data when deleting an annotation
        if (!data) {
            this.successCallback();
            return;
        }

        // We don't have entries when updating/creating an annotation
        if (!data.entries) {
            // Check if the response is a comment (result of createAnnotationReply)
            if (data.type && data.type === 'comment') {
                this.successCallback(formatComment(data));
                return;
            }

            this.successCallback(this.formatReplies(data));
            return;
        }

        // Check if the response is the replies of an annotation (result of getAnnotationReplies)
        if (data.entries.length && data.entries[0].type === 'comment') {
            const replies = data.entries.map(formatComment);
            this.successCallback({ ...data, entries: replies });
            return;
        }

        const annotations = data.entries.map(this.formatReplies);
        this.successCallback({ ...data, entries: annotations });
    };

    /** Base URL for the annotations endpoint. */
    getUrl(): string {
        return `${this.getBaseApiUrl()}/undoc/annotations`;
    }

    /** URL for annotation `annotationId`. */
    getUrlForId(annotationId: string): string {
        return `${this.getUrl()}/${annotationId}`;
    }

    /** URL for the replies of annotation `annotationId`. */
    getUrlWithRepliesForId(annotationId: string): string {
        return `${this.getUrlForId(annotationId)}/replies`;
    }

    /**
     * Creates an annotation from `payload` on version `fileVersionId` of file `fileId`.
     * Calls `errorCallback` without a request unless `can_create_annotations` is set.
     */
    createAnnotation(
        fileId: string,
        fileVersionId: string,
        payload: NewAnnotation,
        permissions: BoxItemPermission,
        successCallback: (annotation: Annotation) => void,
        errorCallback: (e: ElementsXhrError, code: string) => void,
        shouldEnableRichText?: boolean,
    ): void {
        this.errorCode = ERROR_CODE_CREATE_ANNOTATION;

        try {
            this.checkApiCallValidity(PERMISSION_CAN_CREATE_ANNOTATIONS, permissions, fileId);
        } catch (e) {
            errorCallback(e, this.errorCode);
            return;
        }

        const defaults = {
            description: {
                type: 'reply',
            },
            file_version: {
                id: fileVersionId,
                type: 'file_version',
            },
        };

        this.post({
            id: fileId,
            data: {
                data: merge(defaults, payload),
                params: { enable_rich_text: Boolean(shouldEnableRichText) },
            },
            errorCallback,
            successCallback,
            url: this.getUrl(),
        });
    }

    /**
     * Updates the message and/or status of annotation `annotationId` on file `fileId`.
     * Calls `errorCallback` without a request unless `can_edit` is set when updating the message
     * and `can_resolve` is set when updating the status.
     */
    updateAnnotation(
        fileId: string,
        annotationId: string,
        permissions: AnnotationPermission,
        payload: { message?: string; status?: FeedItemStatus },
        successCallback: (annotation: Annotation) => void,
        errorCallback: (e: ElementsXhrError, code: string) => void,
        shouldEnableRichText?: boolean,
    ): void {
        this.errorCode = ERROR_CODE_EDIT_ANNOTATION;
        const { message, status } = payload;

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

        this.put({
            id: fileId,
            data: {
                data: {
                    description: message ? { message } : undefined,
                    status,
                },
                params: { enable_rich_text: Boolean(shouldEnableRichText) },
            },
            errorCallback,
            successCallback,
            url: this.getUrlForId(annotationId),
        });
    }

    /** Deletes annotation `annotationId` on file `fileId`. Calls `errorCallback` without a request unless `can_delete` is set. */
    deleteAnnotation(
        fileId: string,
        annotationId: string,
        permissions: AnnotationPermission,
        successCallback: () => void,
        errorCallback: (e: ElementsXhrError, code: string) => void,
    ): void {
        this.errorCode = ERROR_CODE_DELETE_ANNOTATION;

        try {
            this.checkApiCallValidity(PERMISSION_CAN_DELETE, permissions, fileId);
        } catch (e) {
            errorCallback(e, this.errorCode);
            return;
        }

        this.delete({
            id: fileId,
            errorCallback,
            successCallback,
            url: this.getUrlForId(annotationId),
        });
    }

    /**
     * Fetches annotation `annotationId` on file `fileId`, including its replies when `shouldFetchReplies` is true.
     * Calls `errorCallback` without a request unless `can_view_annotations` is set.
     */
    getAnnotation(
        fileId: string,
        annotationId: string,
        permissions: BoxItemPermission,
        successCallback: (annotation: Annotation) => void,
        errorCallback: (e: ElementsXhrError, code: string) => void,
        shouldFetchReplies?: boolean,
        shouldEnableRichText?: boolean,
    ): void {
        this.errorCode = ERROR_CODE_FETCH_ANNOTATION;

        try {
            this.checkApiCallValidity(PERMISSION_CAN_VIEW_ANNOTATIONS, permissions, fileId);
        } catch (e) {
            errorCallback(e, this.errorCode);
            return;
        }

        const params = {
            ...(shouldFetchReplies ? { fields: 'replies' } : {}),
            enable_rich_text: Boolean(shouldEnableRichText),
        };

        this.get({
            id: fileId,
            errorCallback,
            successCallback,
            url: this.getUrlForId(annotationId),
            requestData: { params },
        });
    }

    /**
     * Fetches the annotations on version `fileVersionId` of file `fileId` in pages of `limit`, including their
     * replies when `shouldFetchReplies` is true. When `shouldFetchAll` is true, keeps fetching pages before
     * calling `successCallback`. Calls `errorCallback` without a request unless `can_view_annotations` is set.
     */
    getAnnotations(
        fileId: string,
        fileVersionId: string | undefined,
        permissions: BoxItemPermission,
        successCallback: (annotations: AnnotationsType) => void,
        errorCallback: (e: ElementsXhrError, code: string) => void,
        limit?: number,
        shouldFetchAll?: boolean,
        shouldFetchReplies?: boolean,
        shouldEnableRichText?: boolean,
    ): void {
        this.errorCode = ERROR_CODE_FETCH_ANNOTATIONS;

        try {
            this.checkApiCallValidity(PERMISSION_CAN_VIEW_ANNOTATIONS, permissions, fileId);
        } catch (e) {
            errorCallback(e, this.errorCode);
            return;
        }

        const requestData = {
            file_id: fileId,
            file_version_id: fileVersionId,
            ...(shouldFetchReplies ? { fields: 'replies' } : null),
            enable_rich_text: Boolean(shouldEnableRichText),
        };

        this.markerGet({
            id: fileId,
            errorCallback,
            limit,
            requestData,
            shouldFetchAll,
            successCallback,
        });
    }

    /**
     * Fetches the replies of annotation `annotationId` on file `fileId`.
     * Calls `errorCallback` without a request unless `can_view_annotations` is set.
     */
    getAnnotationReplies(
        fileId: string,
        annotationId: string,
        permissions: BoxItemPermission,
        successCallback: (comments: ThreadedComments) => void,
        errorCallback: (e: ElementsXhrError, code: string) => void,
        shouldEnableRichText?: boolean,
    ): void {
        this.errorCode = ERROR_CODE_FETCH_REPLIES;

        try {
            this.checkApiCallValidity(PERMISSION_CAN_VIEW_ANNOTATIONS, permissions, fileId);
        } catch (e) {
            errorCallback(e, this.errorCode);
            return;
        }

        this.get({
            id: fileId,
            errorCallback,
            successCallback,
            url: this.getUrlWithRepliesForId(annotationId),
            requestData: { params: { enable_rich_text: Boolean(shouldEnableRichText) } },
        });
    }

    /**
     * Creates a reply with `message` on annotation `annotationId` of file `fileId`.
     * Calls `errorCallback` without a request unless `can_create_annotations` is set.
     */
    createAnnotationReply(
        fileId: string,
        annotationId: string,
        permissions: BoxItemPermission,
        message: string,
        successCallback: (comment: Comment) => void,
        errorCallback: (e: ElementsXhrError, code: string) => void,
        shouldEnableRichText?: boolean,
    ): void {
        this.errorCode = ERROR_CODE_CREATE_REPLY;

        try {
            this.checkApiCallValidity(PERMISSION_CAN_CREATE_ANNOTATIONS, permissions, fileId);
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
            url: `${this.getUrlWithRepliesForId(annotationId)}?file_id=${fileId}`,
        });
    }
}
