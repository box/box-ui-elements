import { http, HttpResponse } from 'msw';
import type { HttpHandler } from 'msw';
import { DEFAULT_HOSTNAME_API } from '../../../../constants';
import { mockUserRequest } from '../../../common/__mocks__/mockRequests';
import {
    fileIdWithMetadata,
    mockEnterpriseMetadataTemplates,
    mockGlobalMetadataTemplates,
    mockMetadataInstances,
} from './MetadataSidebarRedesignedMocks';

const apiV2Path = `${DEFAULT_HOSTNAME_API}/2.0`;

export const fileId = fileIdWithMetadata;
export const currentVersionId = '780895440222';
export const priorVersionId = '439209085139';
export const firstCommentId = '306019456';
export const secondCommentId = '309278079';

const currentUser = {
    type: 'user',
    id: mockUserRequest.response.id,
    name: mockUserRequest.response.name,
    login: mockUserRequest.response.login,
};

const uploader = {
    type: 'user',
    id: '7503712462',
    name: 'Jeremy Press',
    login: 'jpress@boxdemo.com',
};

const file = {
    type: 'file',
    id: fileId,
    etag: '3',
    name: 'Document (PDF).pdf',
    size: 792687,
    extension: 'pdf',
    file_version: {
        type: 'file_version',
        id: currentVersionId,
        sha1: '9650d7a6213181771fd38e761e2c2a330848a5fc',
    },
    shared_link: null,
    permissions: {
        can_download: true,
        can_preview: true,
        can_upload: true,
        can_comment: true,
        can_rename: false,
        can_delete: false,
        can_share: false,
        can_set_share_access: false,
        can_invite_collaborator: false,
        can_annotate: false,
        can_view_annotations_all: true,
        can_view_annotations_self: true,
        can_create_annotations: true,
        can_view_annotations: true,
    },
    content_created_at: '2019-03-04T15:13:25-08:00',
    content_modified_at: '2019-03-04T15:13:25-08:00',
    created_at: '2019-03-04T15:16:01-08:00',
    created_by: uploader,
    modified_at: '2022-12-17T23:59:57-08:00',
    modified_by: uploader,
    owned_by: uploader,
    description: '',
    metadata: null,
    expires_at: null,
    version_limit: 100,
    version_number: '2',
    is_externally_owned: false,
    restored_from: null,
    authenticated_download_url: `${apiV2Path}/files/${fileId}/content`,
    is_download_available: true,
    uploader_display_name: uploader.name,
};

const version = {
    type: 'file_version',
    extension: 'pdf',
    is_download_available: true,
    modified_by: uploader,
    name: 'Document (PDF).pdf',
    permissions: {
        can_download: true,
        can_preview: true,
        can_delete: false,
        can_annotate: false,
        can_view_annotations_all: true,
        can_view_annotations_self: true,
        can_create_annotations: true,
        can_view_annotations: true,
    },
    promoted_by: null,
    restored_at: null,
    restored_by: null,
    retention: null,
    size: 792687,
    trashed_at: null,
    trashed_by: null,
    uploader_display_name: uploader.name,
};

const priorVersion = {
    ...version,
    id: priorVersionId,
    authenticated_download_url: `${apiV2Path}/files/${fileId}/content?version=${priorVersionId}`,
    created_at: '2019-03-04T15:16:01-08:00',
    modified_at: '2020-10-19T10:48:22-07:00',
    version_number: '1',
};

const currentVersion = {
    ...version,
    id: currentVersionId,
    authenticated_download_url: `${apiV2Path}/files/${fileId}/content`,
    created_at: '2020-10-23T15:38:58-07:00',
    modified_at: '2022-12-17T23:59:57-08:00',
    version_number: '2',
};

const getComment = (id: string, message: string, createdAt: string) => ({
    type: 'comment',
    id,
    created_at: createdAt,
    created_by: currentUser,
    item: { id: fileId, type: 'file' },
    message,
    modified_at: createdAt,
    parent: null,
    permissions: {
        can_change_status: true,
        can_delete: true,
        can_edit: true,
        can_reply: true,
        can_resolve: true,
    },
    replies: [],
    resolution: null,
    status: 'open',
    tagged_message: '',
    total_reply_count: 0,
});

const comments = {
    entries: [
        getComment(firstCommentId, 'The first comment on this file', '2020-02-26T13:05:19-08:00'),
        getComment(secondCommentId, 'The second comment on this file', '2020-03-13T12:55:32-07:00'),
    ],
    limit: 1000,
    next_marker: null,
};

/**
 * Mocks every API request of ContentSidebar with the activity, details and metadata sidebars.
 * Requests without a mock fail, so that the stories never reach the real API.
 */
export const contentSidebarNavigationHandlers: HttpHandler[] = [
    http.get(mockUserRequest.url, () => HttpResponse.json(mockUserRequest.response)),
    http.get(`${apiV2Path}/users/:userId/avatar`, () => new HttpResponse(null, { status: 404 })),
    http.get(`${apiV2Path}/files/${fileId}`, () => HttpResponse.json(file)),
    http.get(`${apiV2Path}/files/${fileId}/versions`, () =>
        HttpResponse.json({ entries: [priorVersion], limit: 1000, offset: 0, total_count: 1 }),
    ),
    http.get(`${apiV2Path}/files/${fileId}/versions/${currentVersionId}`, () => HttpResponse.json(currentVersion)),
    http.get(`${apiV2Path}/files/${fileId}/versions/${priorVersionId}`, () => HttpResponse.json(priorVersion)),
    http.get(`${apiV2Path}/undoc/comments`, () => HttpResponse.json(comments)),
    http.get(`${apiV2Path}/undoc/files/${fileId}/linked_tasks`, () =>
        HttpResponse.json({ entries: [], limit: 1000, next_marker: null }),
    ),
    http.get(mockMetadataInstances.url, () => HttpResponse.json(mockMetadataInstances.response)),
    http.get(mockGlobalMetadataTemplates.url, () => HttpResponse.json(mockGlobalMetadataTemplates.response)),
    http.get(mockEnterpriseMetadataTemplates.url, () => HttpResponse.json(mockEnterpriseMetadataTemplates.response)),
    http.all(`${DEFAULT_HOSTNAME_API}/*`, ({ request }) => {
        // eslint-disable-next-line no-console
        console.error(`ContentSidebar navigation stories: no mock for ${request.method} ${request.url}`);
        return HttpResponse.json({ type: 'error', status: 501, message: 'Not mocked' }, { status: 501 });
    }),
];
