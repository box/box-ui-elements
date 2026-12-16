import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { http, HttpResponse } from 'msw';
import type { HttpHandler } from 'msw';
import { expect, within, waitFor } from 'storybook/test';
import { DEFAULT_HOSTNAME_API } from '../../../../constants';
import ContentSidebarComponent from '../../ContentSidebar';
import type { CustomSidebarPanel } from '../../flowTypes';
import { fileId as mockFileId, mockResponses } from '../../__mocks__/ContentSidebarNavigation.mock';
import { contentSidebarNavigationHandlers } from '../__mocks__/ContentSidebarNavigationMocks';

const MockCustomPanel = React.forwardRef<HTMLDivElement, { title: string }>(({ title }, ref) => (
    <div ref={ref} style={{ padding: '20px' }}>
        <h2>{title}</h2>
        <p>This is a custom sidebar panel content.</p>
    </div>
));
MockCustomPanel.displayName = 'MockCustomPanel';

const MockCustomBoxAIPanel = React.forwardRef<HTMLDivElement>((props, ref) => (
    <div ref={ref} style={{ padding: '20px' }} data-testid="custom-boxai-panel">
        <h2>Custom Box AI Panel</h2>
        <p>This is a custom Box AI implementation provided by the consumer.</p>
    </div>
));
MockCustomBoxAIPanel.displayName = 'MockCustomBoxAIPanel';

const MockIcon = () => <span>📋</span>;
const MockBoxAIIcon = () => <span>🤖</span>;

const DISABLED_TOOLTIP = 'Box AI is not available for this file type';

const customPanelConfig: CustomSidebarPanel = {
    id: 'customPanel',
    path: 'customPanel',
    component: MockCustomPanel,
    title: 'Custom Panel',
    icon: MockIcon,
};

const customBoxAIPanelConfig: CustomSidebarPanel = {
    id: 'boxai',
    path: 'boxai',
    component: MockCustomBoxAIPanel,
    title: 'Custom Box AI',
    icon: MockBoxAIIcon,
};

const defaultFeatures = {
    ...global.FEATURE_FLAGS,
    metadata: { redesign: { enabled: true } },
    boxai: { sidebar: { enabled: true } },
};

const meta: Meta<typeof ContentSidebarComponent> & {
    parameters: { chromatic: { disableSnapshot: boolean }; msw: { handlers: HttpHandler[] } };
} = {
    title: 'Elements/ContentSidebar/tests/visual-regression-tests',
    component: ContentSidebarComponent,
    args: {
        detailsSidebarProps: {
            hasProperties: true,
            hasNotices: true,
            hasAccessStats: true,
            hasClassification: true,
            hasRetentionPolicy: true,
        },
        features: global.FEATURE_FLAGS,
        fileId: global.FILE_ID,
        hasActivityFeed: true,
        hasMetadata: true,
        hasSkills: true,
        hasVersions: true,
        token: global.TOKEN,
    },
    parameters: {
        chromatic: {
            disableSnapshot: false,
        },
        msw: {
            handlers: [
                http.post(`${DEFAULT_HOSTNAME_API}/2.0/events`, () => HttpResponse.json({})),
                http.get(`${DEFAULT_HOSTNAME_API}/2.0/files/${mockFileId}`, () =>
                    HttpResponse.json({
                        ...(mockResponses[`/files/${mockFileId}`] as Record<string, unknown>),
                        owned_by: {
                            type: 'user',
                            id: '7503712463',
                            name: 'Darth Vader',
                            login: 'dvader@boxdemo.com',
                        },
                    }),
                ),
                http.get(`${DEFAULT_HOSTNAME_API}/2.0/file_access_stats/:fileId`, () =>
                    HttpResponse.json(
                        {
                            type: 'error',
                            status: 403,
                            code: 'access_denied_insufficient_permissions',
                            message: 'Access denied - insufficient permission',
                        },
                        { status: 403 },
                    ),
                ),
                http.get(`${DEFAULT_HOSTNAME_API}/2.0/undoc/annotations`, () =>
                    HttpResponse.json({ entries: [], limit: 1000, next_marker: null }),
                ),
                ...contentSidebarNavigationHandlers,
            ],
        },
    },
};

export default meta;

// Basic
export const ContentSidebar: StoryObj<typeof ContentSidebarComponent> = {
    args: { features: defaultFeatures },
};

export const ContentSidebarDetailsTab: StoryObj<typeof ContentSidebarComponent> = {
    args: { hasActivityFeed: false, hasMetadata: false },
};

// Custom Panels
export const WithMultipleCustomPanels: StoryObj<typeof ContentSidebarComponent> = {
    args: {
        features: defaultFeatures,
        customSidebarPanels: [
            customPanelConfig,
            {
                id: 'anotherCustomPanel',
                path: 'anotherCustomPanel',
                component: MockCustomPanel,
                title: 'Another Panel',
                icon: () => <span>📝</span>,
            },
        ],
    },
};

// Native Box AI
export const NativeBoxAIDisabled: StoryObj<typeof ContentSidebarComponent> = {
    args: {
        features: {
            ...defaultFeatures,
            boxai: { sidebar: { enabled: true, showOnlyNavButton: true, disabledTooltip: DISABLED_TOOLTIP } },
        },
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await waitFor(
            () => {
                const boxAiButton = canvas.getByTestId('sidebarboxai');
                expect(boxAiButton).toHaveAttribute('aria-disabled', 'true');
                expect(boxAiButton).toHaveClass('bdl-is-disabled');
                expect(boxAiButton).toHaveAttribute('aria-selected', 'false');
            },
            { timeout: 5000 },
        );
    },
};

// Custom Box AI Panel
export const WithCustomBoxAIPanel: StoryObj<typeof ContentSidebarComponent> = {
    args: {
        features: { ...defaultFeatures, boxai: { sidebar: { enabled: false } } },
        customSidebarPanels: [customBoxAIPanelConfig],
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await waitFor(
            () => {
                const boxAiButton = canvas.getByTestId('sidebarboxai');
                expect(boxAiButton).toHaveAttribute('aria-selected', 'true');
                expect(canvas.getByTestId('custom-boxai-panel')).toBeInTheDocument();
            },
            { timeout: 5000 },
        );
    },
};
