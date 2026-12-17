import noop from 'lodash/noop';
import { digest } from '../../utils/webcrypto';
import { getFileLastModifiedAsISONoMSIfPossible } from '../../utils/uploads';
import { updateQueryParameters } from '../../utils/url';
import BaseUpload from './BaseUpload';
import type { BoxItem } from '../../common/types/core';

const CONTENT_MD5_HEADER = 'Content-MD5';

class PlainUpload extends BaseUpload {
    /** Called with the created Box file entries when the upload succeeds. */
    successCallback: (entries: BoxItem[]) => void;

    /** Called with XHR progress events while the file uploads. */
    progressCallback: (event: ProgressEvent) => void;

    /** Handles an upload success response */
    uploadSuccessHandler = ({ data }: { data: { entries: BoxItem[] } }): void => {
        const { entries } = data;
        if (this.isDestroyed()) {
            return;
        }

        if (typeof this.successCallback === 'function') {
            // Response entries are the successfully created Box File objects
            this.successCallback(entries);
        }
    };

    /** Handles an upload progress event */
    uploadProgressHandler = (event: ProgressEvent): void => {
        if (this.isDestroyed()) {
            return;
        }

        if (typeof this.progressCallback === 'function') {
            this.progressCallback(event);
        }
    };

    /**
     * Uploads a file. If a file ID is supplied, use the Upload File
     * Version API to replace the file.
     *
     * @param data.upload_url - Upload URL to use; constructed from the upload host when absent
     */
    preflightSuccessHandler = async ({ data }: { data: { upload_url?: string } }): Promise<void> => {
        if (this.isDestroyed()) {
            return;
        }

        // Use provided upload URL if passed in, otherwise construct
        let uploadUrl = data.upload_url;
        if (!uploadUrl) {
            uploadUrl = `${this.getBaseUploadUrl()}/files/content`;

            if (this.fileId) {
                uploadUrl = uploadUrl.replace('content', `${this.fileId}/content`);
            }
        }

        if (this.fields) {
            uploadUrl = updateQueryParameters(uploadUrl, { fields: this.fields.toString() });
        }

        const attributes = JSON.stringify({
            name: this.fileName,
            parent: { id: this.folderId },
            description: this.fileDescription,
            content_modified_at: getFileLastModifiedAsISONoMSIfPossible(this.file),
        });

        const options = {
            url: uploadUrl,
            data: {
                attributes,
                file: this.file,
            },
            headers: {},
            successHandler: this.uploadSuccessHandler,
            errorHandler: this.preflightErrorHandler,
            progressHandler: this.uploadProgressHandler,
        };

        // Calculate SHA1 for file consistency check
        const sha1 = await this.computeSHA1(this.file);
        if (sha1) {
            options.headers = {
                [CONTENT_MD5_HEADER]: sha1,
            };
        }

        this.xhr.uploadFile(options);
    };

    /**
     * Uploads a file. If there is a conflict and overwrite is true, replace the file.
     * Otherwise, re-upload with a different name.
     */
    upload({
        folderId,
        fileId,
        file,
        fileDescription,
        successCallback = noop,
        errorCallback = noop,
        progressCallback = noop,
        conflictCallback,
        overwrite = true,
        fields,
    }: {
        /** Function to call on conflicting file names */
        conflictCallback?: (fileName: string) => string;
        /** Function to call with errors */
        errorCallback: (error: unknown) => void;
        /** File blob object */
        file: File;
        /** Description sent with the file */
        fileDescription: string | null | undefined;
        /** Untyped file id (e.g. no "file_" prefix) */
        fileId: string | null | undefined;
        /** Untyped folder id */
        folderId: string;
        /** Should upload overwrite file with same name, throw error, or call conflictCallback to rename */
        overwrite: boolean | 'error';
        /** Function to call with progress */
        progressCallback: (event: ProgressEvent) => void;
        /** Function to call with response */
        successCallback: (entries: BoxItem[]) => void;
        /** File fields to request in the upload response */
        fields: Array<string> | null | undefined;
    }): void {
        if (this.isDestroyed()) {
            return;
        }

        // Save references
        this.folderId = folderId;
        this.fileId = fileId;
        this.file = file;
        this.fileDescription = fileDescription;
        this.fileName = this.file.name;
        this.successCallback = successCallback;
        this.errorCallback = errorCallback;
        this.progressCallback = progressCallback;
        this.overwrite = overwrite;
        this.conflictCallback = conflictCallback;
        this.fields = fields;

        this.makePreflightRequest();
    }

    /** Cancels upload of a file. */
    cancel(): void {
        if (this.isDestroyed()) {
            return;
        }

        clearTimeout(this.retryTimeout);
        this.destroy();
    }

    /** Calculates SHA1 of a file; resolves with an empty string if hashing fails. */
    async computeSHA1(file: File): Promise<string> {
        let sha1 = '';

        try {
            // Adapted from https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest
            const reader = new window.FileReader();
            const { buffer } = await this.readFile(reader, file);
            const hashBuffer: ArrayBuffer = await digest('SHA-1', buffer as ArrayBuffer);
            const hashArray = Array.from(new Uint8Array(hashBuffer));
            sha1 = hashArray.map(b => `00${b.toString(16)}`.slice(-2)).join('');
        } catch (e) {
            // Return empty sha1 if hashing fails
        }

        return sha1;
    }
}

export default PlainUpload;
