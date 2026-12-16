import noop from 'lodash/noop';
import {
    currentVersionId,
    fileId,
    mockResponses as sidebarMockResponses,
} from '../../content-sidebar/__mocks__/ContentSidebarNavigation.mock';

export {
    currentVersionId,
    fileId,
    priorVersionId,
} from '../../content-sidebar/__mocks__/ContentSidebarNavigation.mock';

export const nextFileId = '416047501580';
export const nextFileVersionId = '440912416380';
export const annotationId = '987654321';

const user = {
    type: 'user',
    id: '7503712462',
    name: 'Jeremy Press',
    login: 'jpress@boxdemo.com',
};

const annotation = {
    type: 'annotation',
    id: annotationId,
    created_at: '2020-09-20T00:00:00Z',
    created_by: user,
    description: { message: 'An annotation on the first page', type: 'reply' },
    file_version: { id: currentVersionId, type: 'file_version' },
    modified_at: '2020-09-20T00:00:00Z',
    modified_by: user,
    permissions: { can_delete: true, can_edit: true, can_reply: true, can_resolve: true },
    replies: [],
    status: 'open',
    target: {
        location: { type: 'page', value: 1 },
        shape: { height: 10, type: 'rect', width: 10, x: 10, y: 10 },
        type: 'region',
    },
    total_reply_count: 0,
};

const nextFile = {
    ...(sidebarMockResponses[`/files/${fileId}`] as Record<string, unknown>),
    id: nextFileId,
    name: 'Next Document (PDF).pdf',
    file_version: { type: 'file_version', id: nextFileVersionId, sha1: '0123456789abcdef0123456789abcdef01234567' },
    version_number: '1',
};

const emptyCollection = { entries: [], limit: 1000, next_marker: null };

/**
 * Responses of the API requests of ContentPreview and its sidebar, for a collection of two files. They are by path
 * relative to https://api.box.com/2.0, or by path and file_id for the requests that have the file only in their query.
 */
export const mockResponses: Record<string, unknown> = {
    ...sidebarMockResponses,
    '/undoc/annotations': { entries: [annotation], limit: 1000, next_marker: null },
    [`/files/${nextFileId}`]: nextFile,
    [`/files/${nextFileId}/versions`]: { entries: [], limit: 1000, offset: 0, total_count: 0 },
    [`/files/${nextFileId}/versions/${nextFileVersionId}`]: {
        ...(sidebarMockResponses[`/files/${fileId}/versions/${currentVersionId}`] as Record<string, unknown>),
        id: nextFileVersionId,
        version_number: '1',
    },
    [`/files/${nextFileId}/metadata`]: { entries: [], limit: 100 },
    [`/undoc/files/${nextFileId}/linked_tasks`]: emptyCollection,
    [`/undoc/annotations?file_id=${nextFileId}`]: emptyCollection,
    [`/undoc/comments?file_id=${nextFileId}`]: emptyCollection,
};

/**
 * Returns the mock response of a GET request, undefined if there is none
 */
export const getMockResponse = (url: string, params: Record<string, unknown> = {}): unknown => {
    const { pathname, searchParams } = new URL(url);
    const path = pathname.replace(/^\/2\.0/, '');
    const fileIdParam = searchParams.get('file_id') || params.file_id;
    const pathWithFileId = `${path}?file_id=${fileIdParam}`;

    return pathWithFileId in mockResponses ? mockResponses[pathWithFileId] : mockResponses[path];
};

type Listener = (...args: unknown[]) => void;

type Emitter = {
    addListener: (name: string, listener: Listener) => void;
    emit: (name: string, ...args: unknown[]) => void;
    removeAllListeners: () => void;
    removeListener: (name: string, listener: Listener) => void;
};

const createEmitter = (): Emitter => {
    let listeners: Record<string, Listener[]> = {};

    return {
        addListener: (name, listener) => {
            listeners[name] = [...(listeners[name] || []), listener];
        },
        emit: (name, ...args) => (listeners[name] || []).forEach(listener => listener(...args)),
        removeAllListeners: () => {
            listeners = {};
        },
        removeListener: (name, listener) => {
            listeners[name] = (listeners[name] || []).filter(item => item !== listener);
        },
    };
};

type ShowOptions = {
    container: string;
    fileOptions?: Record<string, { fileVersionId?: string }>;
};

/**
 * Stands in for the Preview of box-content-preview: it shows which file version it previews instead of the file
 */
export class MockPreview {
    static instances: MockPreview[] = [];

    // Stands in for the annotator of the preview library, ContentPreview listens to its events
    annotator = createEmitter();

    events = createEmitter();

    fileId: string | null = null;

    fileVersionId: string | null = null;

    viewer = {
        addListener: noop,
        allowNavigationArrows: () => true,
        emit: noop,
        isDestroyed: () => false,
        isLoaded: () => true,
        removeListener: noop,
    };

    addListener = this.events.addListener;

    removeAllListeners = this.events.removeAllListeners;

    removeListener = this.events.removeListener;

    download = noop;

    prefetch = noop;

    print = noop;

    resize = noop;

    updateFileCache = noop;

    updateToken = noop;

    constructor() {
        MockPreview.instances.push(this);
    }

    show(id: string, token: unknown, { container, fileOptions = {} }: ShowOptions): void {
        this.fileId = id;
        this.fileVersionId = fileOptions[id]?.fileVersionId || null;

        const element = document.querySelector(container);
        if (element) {
            element.textContent = `Preview of file ${id}${this.fileVersionId ? `, version ${this.fileVersionId}` : ''}`;
        }

        setTimeout(() => {
            this.events.emit('annotator_create', this.annotator);
            this.events.emit('load', {});
        });
    }

    destroy(): void {
        this.events.removeAllListeners();
    }

    getCurrentViewer() {
        return this.viewer;
    }
}

/**
 * The preview module for the loadPreviewModule prop of ContentPreview, used with the useNpmBoxContentPreview feature
 */
export const loadMockPreviewModule = () => Promise.resolve({ Preview: MockPreview });
