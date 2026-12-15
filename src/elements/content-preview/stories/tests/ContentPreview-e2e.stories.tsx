import * as React from 'react';
import type { HttpHandler } from 'msw';
import type { Meta } from '@storybook/react';
import ContentPreview from '../../ContentPreview';
import { loadMockPreviewModule } from '../../__mocks__/ContentPreviewNavigation.mock';
import { previewE2EHandlers } from '../../../common/__mocks__/mockPreviewE2EHandlers';
import { testFileIds } from '../../../../../test/support/constants';

export const fileVersion = {
    args: {
        collection: Object.values(testFileIds),
        contentSidebarProps: {
            hasActivityFeed: true,
            hasSkills: true,
            hasVersions: true,
            detailsSidebarProps: {
                hasAccessStats: true,
                hasClassification: true,
                hasNotices: true,
                hasProperties: true,
                hasRetentionPolicy: true,
                hasVersions: true,
            },
        },
        fileId: testFileIds.FILE_ID_DOC_VERSIONED,
    },
};

export const noSidebar = {
    args: {
        fileId: testFileIds.FILE_ID_SKILLS,
    },
};

export const withSidebar = {
    args: {
        collection: Object.values(testFileIds),
        contentSidebarProps: {
            hasActivityFeed: true,
            hasSkills: true,
            detailsSidebarProps: {
                hasAccessStats: true,
                hasClassification: true,
                hasNotices: true,
                hasProperties: true,
                hasRetentionPolicy: true,
                hasVersions: true,
            },
        },
        fileId: testFileIds.FILE_ID_SKILLS,
    },
};

const meta: Meta<typeof ContentPreview> & { parameters: { msw: { handlers: HttpHandler[] } } } = {
    title: 'Elements/ContentPreview/tests/e2e',
    component: ContentPreview,
    render: ({ ...args }) => <ContentPreview key={`${args.fileId}-${args.token}`} {...args} />,
    args: {
        features: { ...global.FEATURE_FLAGS, useNpmBoxContentPreview: true },
        fileId: global.FILE_ID,
        hasHeader: true,
        loadPreviewModule: loadMockPreviewModule,
        token: global.TOKEN,
    },
    parameters: {
        msw: {
            handlers: previewE2EHandlers,
        },
    },
};

export default meta;
