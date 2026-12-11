import * as React from 'react';
// Only used by the stories with the router
import { createMemoryHistory } from 'history';
import type { Meta, StoryObj } from '@storybook/react';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import ContentPreview from '../../ContentPreview';
import { SIDEBAR_FORCE_KEY, SIDEBAR_SELECTED_PANEL_KEY, SIDEBAR_WIDTH_KEY } from '../../../content-sidebar/Sidebar';
import LocalStore from '../../../../utils/LocalStore';
import { FeedEntryType, ViewType } from '../../../common/types/SidebarNavigation';
import type { SidebarNavigation, SidebarNavigationHandler } from '../../../common/types/SidebarNavigation';
import {
    annotationId,
    currentVersionId,
    fileId,
    loadMockPreviewModule,
    MockPreview,
    nextFileId,
    priorVersionId,
} from '../../__mocks__/ContentPreviewNavigation.mock';
import { contentPreviewNavigationHandlers } from '../__mocks__/ContentPreviewNavigationMocks';

// Interaction tests of the sidebar navigation of ContentPreview, run manually in the Interactions panel of Storybook.

// The stories are in two sections that share the play functions below:
// - Router disabled: ContentPreview with features.routerDisabled, without any React Router APIs
// - With router: the same play functions with the router enabled, as a baseline to compare against.
//   Remove that section with the router.

// The preview library is replaced by MockPreview, loaded as the npm module instead of the script of the CDN
const features = { useNpmBoxContentPreview: true };
const routerDisabledFeatures = { ...features, routerDisabled: { value: true } };

type Story = StoryObj<typeof ContentPreview>;
type Canvas = ReturnType<typeof within>;
type PlayContext = { canvasElement: HTMLElement };

const LOADING_TIMEOUT = { timeout: 10000 };

const expectPreview = async (canvas: Canvas, id: string, fileVersionId?: string) => {
    const text = `Preview of file ${id}${fileVersionId ? `, version ${fileVersionId}` : ''}`;
    await waitFor(() => expect(canvas.getByText(text)).toBeInTheDocument(), LOADING_TIMEOUT);
};

// Retried because panels and modals fade in, so an element can be in the document before it is visible
const expectVisible = async (getElement: () => HTMLElement) => {
    await waitFor(() => expect(getElement()).toBeVisible(), LOADING_TIMEOUT);
};

const expectSidebar = async (canvas: Canvas, name: string) => {
    await waitFor(() => {
        expect(canvas.getByRole('heading', { level: 2, name })).toBeVisible();
        expect(canvas.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
    }, LOADING_TIMEOUT);
};

const expectMetadataTemplates = async (canvas: Canvas) => {
    await expectSidebar(canvas, 'Metadata');
    await expectVisible(() => canvas.getByRole('heading', { level: 4, name: 'My Template' }));
};

const goToNextFile = async (canvas: Canvas) => {
    await expectPreview(canvas, fileId);
    await userEvent.click(canvas.getByTitle('Next File'));
    await expectPreview(canvas, nextFileId);
};

const startMetadataEditing = async (canvas: Canvas) => {
    await expectSidebar(canvas, 'Activity');
    await userEvent.click(canvas.getByRole('tab', { name: 'Metadata' }));
    await expectMetadataTemplates(canvas);
    await userEvent.click(canvas.getByRole('button', { name: 'Edit My Template' }));
    await expectVisible(() => canvas.getByRole('button', { name: 'Cancel' }));
};

const closeUnsavedChangesModal = async (name: 'Continue Editing' | 'Discard Changes') => {
    await expectVisible(() => screen.getByRole('heading', { level: 2, name: 'Unsaved Changes' }));
    await userEvent.click(screen.getByRole('button', { name }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Unsaved Changes' })).not.toBeInTheDocument());
};

const playNavigateSidebar = async ({ canvasElement }: PlayContext) => {
    const canvas = within(canvasElement);

    await expectSidebar(canvas, 'Activity');
    await userEvent.click(canvas.getByRole('tab', { name: 'Details' }));
    await expectSidebar(canvas, 'Details');
    await userEvent.click(canvas.getByRole('tab', { name: 'Metadata' }));
    await expectMetadataTemplates(canvas);
    await userEvent.click(canvas.getByRole('button', { name: 'Hide Sidebar' }));
    await waitFor(() => expect(canvas.queryByRole('heading', { level: 2, name: 'Metadata' })).not.toBeInTheDocument());
    await userEvent.click(canvas.getByRole('button', { name: 'Show Sidebar' }));
    await expectMetadataTemplates(canvas);
};

const playResetSidebarOnNextFile = async ({ canvasElement }: PlayContext) => {
    const canvas = within(canvasElement);

    await expectSidebar(canvas, 'Details');
    await goToNextFile(canvas);
    await expectSidebar(canvas, 'Activity');
};

const playKeepSidebarOnNextFile = async ({ canvasElement }: PlayContext) => {
    const canvas = within(canvasElement);

    await expectSidebar(canvas, 'Activity');
    await userEvent.click(canvas.getByRole('tab', { name: 'Details' }));
    await goToNextFile(canvas);
    await expectSidebar(canvas, 'Details');
};

const playDropDeepLinkOnNextFile = async ({ canvasElement }: PlayContext) => {
    const canvas = within(canvasElement);

    await goToNextFile(canvas);
    await expectSidebar(canvas, 'Activity');
};

const playDiscardMetadataChangesOnNextFile = async ({ canvasElement }: PlayContext) => {
    const canvas = within(canvasElement);

    await expectPreview(canvas, fileId);
    await startMetadataEditing(canvas);
    await userEvent.click(canvas.getByTitle('Next File'));
    await closeUnsavedChangesModal('Discard Changes');
    await expectPreview(canvas, nextFileId);
    await expectSidebar(canvas, 'Metadata');
};

const playContinueEditingMetadataOnNextFile = async ({ canvasElement }: PlayContext) => {
    const canvas = within(canvasElement);

    await expectPreview(canvas, fileId);
    await startMetadataEditing(canvas);
    await userEvent.click(canvas.getByTitle('Next File'));
    await closeUnsavedChangesModal('Continue Editing');
    await expectVisible(() => canvas.getByRole('button', { name: 'Cancel' }));
    expect(canvas.getByText(`Preview of file ${fileId}`)).toBeInTheDocument();
};

const playDiscardMetadataChangesOnTabSwitch = async ({ canvasElement }: PlayContext) => {
    const canvas = within(canvasElement);

    await startMetadataEditing(canvas);
    await userEvent.click(canvas.getByRole('tab', { name: 'Activity' }));
    await closeUnsavedChangesModal('Discard Changes');
    await expectSidebar(canvas, 'Activity');
};

const playSelectAnnotationInPreview = async ({ canvasElement }: PlayContext) => {
    const canvas = within(canvasElement);

    await expectPreview(canvas, fileId);
    await expectSidebar(canvas, 'Activity');
    await userEvent.click(canvas.getByRole('tab', { name: 'Details' }));
    await expectSidebar(canvas, 'Details');

    // Like the annotator of the preview library does when an annotation is selected in the preview
    const { annotator } = MockPreview.instances[MockPreview.instances.length - 1];
    annotator.emit('annotations_active_change', { annotationId, fileVersionId: currentVersionId });

    await expectSidebar(canvas, 'Activity');
    const thread = await canvas.findByText('An annotation on the first page', {}, LOADING_TIMEOUT);
    expect(thread.closest('[data-thread-highlighted]')).not.toBeNull();
};

const playPreviewPriorVersion = async ({ canvasElement }: PlayContext) => {
    const canvas = within(canvasElement);

    await expectPreview(canvas, fileId);
    await expectSidebar(canvas, 'Activity');
    await userEvent.click(canvas.getByRole('tab', { name: 'Details' }));
    await userEvent.click(await canvas.findByText('2 Saved Versions', {}, LOADING_TIMEOUT));
    await expectVisible(() => canvas.getByRole('heading', { level: 2, name: /Version History/ }));
    await userEvent.click((await canvas.findByText('V1')).closest('button') as HTMLElement);
    await expectPreview(canvas, fileId, priorVersionId);
};

// Router disabled
//
// Rendered in a host that owns the navigation, like a host application without the router: it passes its navigation
// to the preview and stores the navigation the preview reports to sidebarNavigationHandler.

type HostProps = {
    sidebarNavigation?: SidebarNavigation;
    sidebarNavigationHandler?: SidebarNavigationHandler;
};

const Host = ({ sidebarNavigation: initialSidebarNavigation, sidebarNavigationHandler, ...rest }: HostProps) => {
    const [sidebarNavigation, setSidebarNavigation] = React.useState(initialSidebarNavigation);

    const handleSidebarNavigation = React.useCallback<SidebarNavigationHandler>(
        (navigation, replace) => {
            setSidebarNavigation(navigation);
            sidebarNavigationHandler?.(navigation, replace);
        },
        [sidebarNavigationHandler],
    );

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '90vh' }}>
            <ContentPreview
                {...rest}
                sidebarNavigation={sidebarNavigation}
                sidebarNavigationHandler={handleSidebarNavigation}
            />
            <p style={{ overflowWrap: 'anywhere' }}>
                Host navigation: {sidebarNavigation ? JSON.stringify(sidebarNavigation) : 'none'}
            </p>
        </div>
    );
};

const renderInHost = (args: HostProps) => <Host {...args} />;

// The navigations reported to the host so far, as the [navigation, replace] arguments of each handler call
const getHostNavigations = (args: Record<string, unknown>) =>
    (args.sidebarNavigationHandler as ReturnType<typeof fn>).mock.calls;

// Without a navigation the sidebar opens its default panel and reports it, like the router redirects from "/"
const DEFAULT_PANEL_NAVIGATION = [{ sidebar: ViewType.ACTIVITY }, true];

export const navigateSidebar: Story = {
    args: { sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async context => {
        await playNavigateSidebar(context);
        expect(getHostNavigations(context.args)).toEqual([
            DEFAULT_PANEL_NAVIGATION,
            [{ sidebar: ViewType.DETAILS, open: true }, false],
            [{ sidebar: ViewType.METADATA, open: true }, false],
            [{ sidebar: ViewType.METADATA, open: false }, true],
            [{ sidebar: ViewType.METADATA, open: true }, true],
        ]);
    },
};

export const resetSidebarOnNextFile: Story = {
    args: { sidebarNavigation: { sidebar: ViewType.DETAILS }, sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async context => {
        await playResetSidebarOnNextFile(context);
        expect(getHostNavigations(context.args)).toEqual([[{}, true], DEFAULT_PANEL_NAVIGATION]);
    },
};

export const keepSidebarOnNextFile: Story = {
    args: { sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async context => {
        await playKeepSidebarOnNextFile(context);
        expect(getHostNavigations(context.args)).toEqual([
            DEFAULT_PANEL_NAVIGATION,
            [{ sidebar: ViewType.DETAILS, open: true }, false],
        ]);
    },
};

export const dropDeepLinkOnNextFile: Story = {
    args: {
        sidebarNavigation: {
            sidebar: ViewType.ACTIVITY,
            activeFeedEntryType: FeedEntryType.ANNOTATIONS,
            activeFeedEntryId: annotationId,
            fileVersionId: currentVersionId,
        },
        sidebarNavigationHandler: fn(),
    },
    render: renderInHost,
    play: async context => {
        await playDropDeepLinkOnNextFile(context);
        expect(getHostNavigations(context.args)).toEqual([[{ sidebar: ViewType.ACTIVITY }, undefined]]);
    },
};

export const discardMetadataChangesOnNextFile: Story = {
    args: { sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async context => {
        await playDiscardMetadataChangesOnNextFile(context);
        expect(getHostNavigations(context.args)).toEqual([
            DEFAULT_PANEL_NAVIGATION,
            [{ sidebar: ViewType.METADATA, open: true }, false],
        ]);
    },
};

export const continueEditingMetadataOnNextFile: Story = {
    args: { sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async context => {
        await playContinueEditingMetadataOnNextFile(context);
        expect(getHostNavigations(context.args)).toEqual([
            DEFAULT_PANEL_NAVIGATION,
            [{ sidebar: ViewType.METADATA, open: true }, false],
        ]);
    },
};

export const discardMetadataChangesOnTabSwitch: Story = {
    args: { sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async context => {
        await playDiscardMetadataChangesOnTabSwitch(context);
        expect(getHostNavigations(context.args)).toEqual([
            DEFAULT_PANEL_NAVIGATION,
            [{ sidebar: ViewType.METADATA, open: true }, false],
            [{ sidebar: ViewType.ACTIVITY, open: true }, false],
        ]);
    },
};

export const selectAnnotationInPreview: Story = {
    args: { sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async context => {
        await playSelectAnnotationInPreview(context);
        expect(getHostNavigations(context.args)).toEqual([
            DEFAULT_PANEL_NAVIGATION,
            [{ sidebar: ViewType.DETAILS, open: true }, false],
            [
                {
                    sidebar: ViewType.ACTIVITY,
                    activeFeedEntryType: FeedEntryType.ANNOTATIONS,
                    activeFeedEntryId: annotationId,
                    fileVersionId: currentVersionId,
                    open: true,
                },
                undefined,
            ],
        ]);
    },
};

export const previewPriorVersion: Story = {
    args: { sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async context => {
        await playPreviewPriorVersion(context);
        const versionsNavigation = { sidebar: ViewType.DETAILS, activeFeedEntryType: FeedEntryType.VERSIONS };
        expect(getHostNavigations(context.args)).toEqual([
            DEFAULT_PANEL_NAVIGATION,
            [{ sidebar: ViewType.DETAILS, open: true }, false],
            [{ ...versionsNavigation, versionId: currentVersionId }, undefined],
            [{ ...versionsNavigation, versionId: priorVersionId }, undefined],
        ]);
    },
};

// With router, remove with the router

const PreviewWithHostHistory = ({ initialEntries, ...rest }: { initialEntries?: string[] }) => {
    const [history] = React.useState(() => createMemoryHistory({ initialEntries }));

    return <ContentPreview {...rest} history={history} />;
};

export const navigateSidebarWithRouter: Story = {
    args: { features },
    play: playNavigateSidebar,
};

export const navigateSidebarWithHostHistoryWithRouter: Story = {
    args: { features },
    render: args => <PreviewWithHostHistory {...args} />,
    play: playNavigateSidebar,
};

export const resetSidebarOnNextFileWithRouter: Story = {
    args: { features, initialEntries: ['/details'] },
    render: args => <PreviewWithHostHistory {...args} />,
    play: playResetSidebarOnNextFile,
};

export const keepSidebarOnNextFileWithRouter: Story = {
    args: { features },
    play: playKeepSidebarOnNextFile,
};

export const dropDeepLinkOnNextFileWithRouter: Story = {
    args: { features, initialEntries: [`/activity/annotations/${currentVersionId}/${annotationId}`] },
    render: args => <PreviewWithHostHistory {...args} />,
    play: playDropDeepLinkOnNextFile,
};

export const discardMetadataChangesOnNextFileWithRouter: Story = {
    args: { features },
    play: playDiscardMetadataChangesOnNextFile,
};

export const continueEditingMetadataOnNextFileWithRouter: Story = {
    args: { features },
    play: playContinueEditingMetadataOnNextFile,
};

export const discardMetadataChangesOnTabSwitchWithRouter: Story = {
    args: { features },
    play: playDiscardMetadataChangesOnTabSwitch,
};

export const selectAnnotationInPreviewWithRouter: Story = {
    args: { features },
    play: playSelectAnnotationInPreview,
};

export const previewPriorVersionWithRouter: Story = {
    args: { features },
    play: playPreviewPriorVersion,
};

const meta: Meta<typeof ContentPreview> = {
    title: 'Elements/ContentPreview/tests/navigation',
    component: ContentPreview,
    args: {
        collection: [fileId, nextFileId],
        contentSidebarProps: {
            detailsSidebarProps: { hasProperties: true },
            // The sidebar is not told about the router, ContentPreview disables the router of its sidebar itself
            features: {
                activityFeed: { annotations: { enabled: true } },
                metadata: { confidenceScore: { enabled: true }, redesign: { enabled: true } },
            },
            hasActivityFeed: true,
            hasMetadata: true,
            hasVersions: true,
            metadataSidebarProps: { isFeatureEnabled: true },
        },
        features: routerDisabledFeatures,
        fileId,
        loadPreviewModule: loadMockPreviewModule,
        showAnnotations: true,
        // Wide enough to open the sidebar by default
        size: 'large',
        token: global.TOKEN,
    },
    // The sidebar keeps its open state, width and panel in the local storage, which the stories must not share
    beforeEach: () => {
        const store = new LocalStore();
        [SIDEBAR_FORCE_KEY, SIDEBAR_SELECTED_PANEL_KEY, SIDEBAR_WIDTH_KEY].forEach(key => store.removeItem(key));
        MockPreview.instances = [];
    },
    parameters: {
        msw: { handlers: contentPreviewNavigationHandlers },
    },
};

export default meta;
