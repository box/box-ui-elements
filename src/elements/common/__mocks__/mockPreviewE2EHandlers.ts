import { http, HttpResponse } from 'msw';
import type { HttpHandler } from 'msw';
import { DEFAULT_HOSTNAME_API } from '../../../constants';
import { testFileIds } from '../../../../test/support/constants';
import { mockEventRequest, mockUserRequest } from './mockRequests';

const apiV2Path = `${DEFAULT_HOSTNAME_API}/2.0`;

const uploader = {
    type: 'user',
    id: '7503712462',
    name: 'Jeremy Press',
    login: 'jpress@boxdemo.com',
};

const creator = {
    type: 'user',
    id: '7505500060',
    name: 'Jared Stoffan',
    login: 'jstoffan@boxdemo.com',
};

const defaultPermissions = {
    can_download: true,
    can_preview: true,
    can_upload: true,
    can_comment: true,
    can_rename: false,
    can_delete: false,
    can_share: true,
    can_set_share_access: true,
    can_invite_collaborator: false,
    can_annotate: true,
    can_view_annotations_all: true,
    can_view_annotations_self: true,
    can_create_annotations: true,
    can_view_annotations: true,
};

const baseFile = {
    type: 'file',
    etag: '3',
    permissions: defaultPermissions,
    shared_link: null,
    sha1: '9650d7a6213181771fd38e761e2c2a330848a5fc',
    size: 792687,
    watermark_info: { is_watermarked: false },
    is_download_available: true,
    content_created_at: '2019-03-11T16:28:10-07:00',
    content_modified_at: '2019-03-26T14:29:58-07:00',
    created_at: '2019-03-11T16:28:31-07:00',
    created_by: creator,
    modified_at: '2019-06-18T12:53:38-07:00',
    modified_by: uploader,
    owned_by: uploader,
    description: '',
    metadata: null,
    expires_at: null,
    version_limit: 100,
    version_number: '1',
    is_externally_owned: false,
    restored_from: null,
    uploader_display_name: uploader.name,
};

const versionedCurrentVersionId = '465684129550';
const versionedPromotedFromId = '443582201895';

const baseVersion = {
    type: 'file_version',
    extension: 'pdf',
    is_download_available: true,
    modified_by: uploader,
    name: 'Document - Versioned (PDF).pdf',
    permissions: {
        can_download: true,
        can_preview: true,
        can_delete: false,
        can_annotate: true,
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

const versionedFilePriorVersions = [
    {
        ...baseVersion,
        id: '443582201890',
        version_number: '1',
        created_at: '2019-03-11T16:28:31-07:00',
        modified_at: '2019-03-11T16:28:31-07:00',
    },
    {
        ...baseVersion,
        id: '443582201891',
        version_number: '2',
        created_at: '2019-03-12T16:28:31-07:00',
        modified_at: '2019-03-12T16:28:31-07:00',
    },
    {
        ...baseVersion,
        id: '443582201892',
        version_number: '3',
        created_at: '2019-03-13T16:28:31-07:00',
        modified_at: '2019-03-13T16:28:31-07:00',
        restored_at: '2019-03-14T16:28:31-07:00',
        restored_by: uploader,
    },
    {
        ...baseVersion,
        id: versionedPromotedFromId,
        version_number: '6',
        created_at: '2019-03-16T16:28:31-07:00',
        modified_at: '2019-03-16T16:28:31-07:00',
    },
];

const versionedFileCurrentVersion = {
    ...baseVersion,
    id: versionedCurrentVersionId,
    version_number: '10',
    created_at: '2019-06-18T12:53:38-07:00',
    modified_at: '2019-06-18T12:53:38-07:00',
};

const mockFilesById: Record<string, Record<string, unknown>> = {
    [testFileIds.FILE_ID_DOC]: {
        ...baseFile,
        id: testFileIds.FILE_ID_DOC,
        name: 'Document (PDF).pdf',
        extension: 'pdf',
        file_version: {
            type: 'file_version',
            id: '780895440222',
            sha1: '9650d7a6213181771fd38e761e2c2a330848a5fc',
        },
    },
    [testFileIds.FILE_ID_VIDEO]: {
        ...baseFile,
        id: testFileIds.FILE_ID_VIDEO,
        name: 'Video.mp4',
        extension: 'mp4',
        file_version: {
            type: 'file_version',
            id: '440912416380',
            sha1: '0123456789abcdef0123456789abcdef01234567',
        },
    },
    [testFileIds.FILE_ID_SKILLS]: {
        ...baseFile,
        id: testFileIds.FILE_ID_SKILLS,
        name: 'Skills Sample.mp4',
        extension: 'mp4',
        file_version: {
            type: 'file_version',
            id: '465684129551',
            sha1: '9650d7a6213181771fd38e761e2c2a330848a5fc',
        },
        metadata: {
            global: {
                boxSkillsCards: {
                    cards: [
                        {
                            type: 'skill_card',
                            skill_card_type: 'keyword',
                            skill_card_title: {
                                code: 'skills_keywords',
                                message: 'Topics',
                            },
                            skill: {
                                id: 'keyword-skill',
                                type: 'service',
                            },
                            invocation: {
                                id: 'invocation-1',
                                type: 'skill_invocation',
                            },
                            entries: [
                                { type: 'text', text: 'Box' },
                                { type: 'text', text: 'Preview' },
                            ],
                        },
                    ],
                },
            },
        },
    },
    [testFileIds.FILE_ID_DOC_VERSIONED]: {
        ...baseFile,
        id: testFileIds.FILE_ID_DOC_VERSIONED,
        etag: '10',
        name: 'Document - Versioned (PDF).pdf',
        extension: 'pdf',
        file_version: {
            type: 'file_version',
            id: versionedCurrentVersionId,
            sha1: '9650d7a6213181771fd38e761e2c2a330848a5fc',
        },
        version_number: '10',
        restored_from: {
            id: versionedPromotedFromId,
        },
    },
    [testFileIds.FILE_ID_DOC_ANNOTATIONS]: {
        ...baseFile,
        id: testFileIds.FILE_ID_DOC_ANNOTATIONS,
        name: 'Document - Annotations (PDF).pdf',
        extension: 'pdf',
        file_version: {
            type: 'file_version',
            id: '780895440223',
            sha1: 'abcdef0123456789abcdef0123456789abcdef01',
        },
    },
};

const emptyCollection = { entries: [], limit: 1000, next_marker: null };

export const previewE2EHandlers: HttpHandler[] = [
    http.post(mockEventRequest.url, () => HttpResponse.json(mockEventRequest.response)),
    http.get(mockUserRequest.url, () => HttpResponse.json(mockUserRequest.response)),
    http.get(`${apiV2Path}/users/:userId/avatar`, () => new HttpResponse(null, { status: 404 })),
    http.get(`${apiV2Path}/files/:fileId`, ({ params }) => {
        const file = mockFilesById[String(params.fileId)];
        if (file) {
            return HttpResponse.json(file);
        }
        return HttpResponse.json({ type: 'error', status: 404, code: 'not_found', message: 'Not Found' }, { status: 404 });
    }),
    http.get(`${apiV2Path}/files/:fileId/versions`, ({ params }) => {
        if (String(params.fileId) === testFileIds.FILE_ID_DOC_VERSIONED) {
            return HttpResponse.json({
                entries: versionedFilePriorVersions,
                limit: 1000,
                offset: 0,
                total_count: versionedFilePriorVersions.length,
            });
        }
        return HttpResponse.json({ entries: [], limit: 1000, offset: 0, total_count: 0 });
    }),
    http.get(`${apiV2Path}/files/:fileId/versions/:versionId`, ({ params }) => {
        const versionId = String(params.versionId);
        if (versionId === versionedCurrentVersionId) {
            return HttpResponse.json(versionedFileCurrentVersion);
        }
        const match = versionedFilePriorVersions.find(v => v.id === versionId);
        if (match) {
            return HttpResponse.json(match);
        }
        return HttpResponse.json({
            ...baseVersion,
            id: versionId,
            version_number: '1',
            created_at: '2019-03-11T16:28:31-07:00',
            modified_at: '2019-03-11T16:28:31-07:00',
        });
    }),
    http.get(`${apiV2Path}/file_access_stats/:fileId`, () =>
        HttpResponse.json({
            type: 'file_access_stats',
            preview_count: 10,
            download_count: 2,
            comment_count: 0,
            edit_count: 0,
        }),
    ),
    http.get(`${apiV2Path}/files/:fileId/metadata`, () => HttpResponse.json({ entries: [], limit: 100 })),
    http.get(`${apiV2Path}/metadata_templates/global`, () => HttpResponse.json({ entries: [], limit: 1000 })),
    http.get(`${apiV2Path}/metadata_templates/enterprise`, () => HttpResponse.json({ entries: [], limit: 1000 })),
    http.get(`${apiV2Path}/undoc/comments`, () => HttpResponse.json(emptyCollection)),
    http.get(`${apiV2Path}/undoc/annotations`, () => HttpResponse.json(emptyCollection)),
    http.get(`${apiV2Path}/undoc/files/:fileId/linked_tasks`, () => HttpResponse.json(emptyCollection)),
    http.all(`${DEFAULT_HOSTNAME_API}/*`, ({ request }) => {
        // eslint-disable-next-line no-console
        console.error(`Preview e2e stories: no mock for ${request.method} ${request.url}`);
        return HttpResponse.json({ type: 'error', status: 501, message: 'Not mocked' }, { status: 501 });
    }),
];
