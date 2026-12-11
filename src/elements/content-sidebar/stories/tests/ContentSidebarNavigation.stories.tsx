import * as React from 'react';
// Only used by the stories with the router
import { createMemoryHistory } from 'history';
import type { Meta, StoryObj } from '@storybook/react';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import ContentSidebar from '../../ContentSidebar';
import { SIDEBAR_FORCE_KEY, SIDEBAR_SELECTED_PANEL_KEY, SIDEBAR_WIDTH_KEY } from '../../Sidebar';
import LocalStore from '../../../../utils/LocalStore';
import { FeedEntryType, ViewType } from '../../../common/types/SidebarNavigation';
import type { SidebarNavigation, SidebarNavigationHandler } from '../../../common/types/SidebarNavigation';
import { fileId, priorVersionId, secondCommentId } from '../../__mocks__/ContentSidebarNavigation.mock';
import { contentSidebarNavigationHandlers } from '../__mocks__/ContentSidebarNavigationMocks';

// Interaction tests of the navigation of ContentSidebar, run manually in the Interactions panel of Storybook.
// They are not run in CI and have no screenshots: the same flows are tested in CI by
// content-sidebar/__tests__/ContentSidebarNavigation.test.tsx.
//
// The stories are in two sections that share the play functions below:
// - Router disabled: ContentSidebar with features.routerDisabled, without any React Router APIs
// - With router: the same play functions with the router enabled, as a baseline to compare against.
//   Remove that section with the router.
const features = {
    metadata: { confidenceScore: { enabled: true }, redesign: { enabled: true } },
};
const routerDisabledFeatures = { ...features, routerDisabled: { value: true } };

type Story = StoryObj<typeof ContentSidebar>;
type Canvas = ReturnType<typeof within>;
type PlayContext = { canvasElement: HTMLElement };

const LOADING_TIMEOUT = { timeout: 10000 };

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

const startMetadataEditing = async (canvas: Canvas) => {
    await expectMetadataTemplates(canvas);
    await userEvent.click(canvas.getByRole('button', { name: 'Edit My Template' }));
    await expectVisible(() => canvas.getByRole('button', { name: 'Cancel' }));
};

const switchToActivityWhileEditingMetadata = async (canvas: Canvas) => {
    await startMetadataEditing(canvas);
    await userEvent.click(canvas.getByRole('tab', { name: 'Activity' }));
    await expectVisible(() => screen.getByRole('heading', { level: 2, name: 'Unsaved Changes' }));
};

const playSwitchTabs = async ({ canvasElement }: PlayContext) => {
    const canvas = within(canvasElement);

    await expectSidebar(canvas, 'Activity');
    await userEvent.click(canvas.getByRole('tab', { name: 'Details' }));
    await expectSidebar(canvas, 'Details');
    await userEvent.click(canvas.getByRole('tab', { name: 'Activity' }));
    await expectSidebar(canvas, 'Activity');
    await userEvent.click(canvas.getByRole('tab', { name: 'Metadata' }));
    await expectMetadataTemplates(canvas);
};

// The arrow keys move from the selected tab, so the stories select the activity tab with defaultView first
const playSwitchTabsWithKeyboard = async ({ canvasElement }: PlayContext) => {
    const canvas = within(canvasElement);

    await expectSidebar(canvas, 'Activity');
    canvas.getByRole('tab', { name: 'Activity' }).focus();
    await userEvent.keyboard('{ArrowDown}');
    await expectSidebar(canvas, 'Details');
    expect(canvas.getByRole('tab', { name: 'Details' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    await expectMetadataTemplates(canvas);
    await userEvent.keyboard('{ArrowUp}');
    await expectSidebar(canvas, 'Details');
    expect(canvas.getByRole('tab', { name: 'Details' })).toHaveFocus();
};

const playToggleSidebar = async ({ canvasElement }: PlayContext) => {
    const canvas = within(canvasElement);

    await expectSidebar(canvas, 'Activity');
    await userEvent.click(canvas.getByRole('button', { name: 'Hide Sidebar' }));
    await waitFor(() => {
        expect(canvas.queryByRole('heading', { level: 2, name: 'Activity' })).not.toBeInTheDocument();
        expect(canvas.getByRole('tab', { name: 'Activity' })).toHaveAttribute('aria-selected', 'false');
    });
    await userEvent.click(canvas.getByRole('button', { name: 'Show Sidebar' }));
    await expectSidebar(canvas, 'Activity');
};

const playDefaultView = async ({ canvasElement }: PlayContext) => {
    await expectMetadataTemplates(within(canvasElement));
};

const playMetadataGuardDiscard = async ({ canvasElement }: PlayContext) => {
    const canvas = within(canvasElement);

    await switchToActivityWhileEditingMetadata(canvas);
    await userEvent.click(screen.getByRole('button', { name: 'Discard Changes' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Unsaved Changes' })).not.toBeInTheDocument());
    await expectSidebar(canvas, 'Activity');
};

const playMetadataGuardContinueEditing = async ({ canvasElement }: PlayContext) => {
    const canvas = within(canvasElement);

    await switchToActivityWhileEditingMetadata(canvas);
    await userEvent.click(screen.getByRole('button', { name: 'Continue Editing' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Unsaved Changes' })).not.toBeInTheDocument());
    await expectSidebar(canvas, 'Metadata');
    await expectVisible(() => canvas.getByRole('button', { name: 'Cancel' }));
};

// Router disabled
//
// Rendered in a host that owns the navigation, like a host application without the router: it passes its navigation
// to the sidebar and stores the navigation the sidebar reports to sidebarNavigationHandler.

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
        <div style={{ display: 'flex', height: '100%' }}>
            <ContentSidebar
                {...rest}
                sidebarNavigation={sidebarNavigation}
                sidebarNavigationHandler={handleSidebarNavigation}
            />
            <div style={{ maxWidth: '400px', overflowWrap: 'anywhere', padding: '20px' }}>
                <button onClick={() => setSidebarNavigation({ sidebar: ViewType.DETAILS })} type="button">
                    Host: open details
                </button>
                <p>Host navigation: {sidebarNavigation ? JSON.stringify(sidebarNavigation) : 'none'}</p>
            </div>
        </div>
    );
};

const renderInHost = (args: HostProps) => <Host {...args} />;

// The navigations reported to the host so far, as the [navigation, replace] arguments of each handler call
const getHostNavigations = (args: Record<string, unknown>) =>
    (args.sidebarNavigationHandler as ReturnType<typeof fn>).mock.calls;

// Without a navigation the sidebar opens its default panel and reports it, like the router redirects from "/"
const DEFAULT_PANEL_NAVIGATION = [{ sidebar: ViewType.ACTIVITY }, true];

export const switchTabs: Story = {
    args: { sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async context => {
        await playSwitchTabs(context);
        expect(getHostNavigations(context.args)).toEqual([
            DEFAULT_PANEL_NAVIGATION,
            [{ sidebar: ViewType.DETAILS, open: true }, false],
            [{ sidebar: ViewType.ACTIVITY, open: true }, false],
            [{ sidebar: ViewType.METADATA, open: true }, false],
        ]);
    },
};

export const switchTabsWithKeyboard: Story = {
    args: { defaultView: ViewType.ACTIVITY, sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async context => {
        await playSwitchTabsWithKeyboard(context);
        // Pushed without open, like the router version pushes only the path
        expect(getHostNavigations(context.args)).toEqual([
            [{ sidebar: ViewType.DETAILS }, undefined],
            [{ sidebar: ViewType.METADATA }, undefined],
            [{ sidebar: ViewType.DETAILS }, undefined],
        ]);
    },
};

export const toggleSidebar: Story = {
    args: { sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async context => {
        await playToggleSidebar(context);
        // Replaced, like the router version replaces the location state
        expect(getHostNavigations(context.args)).toEqual([
            DEFAULT_PANEL_NAVIGATION,
            [{ sidebar: ViewType.ACTIVITY, open: false }, true],
            [{ sidebar: ViewType.ACTIVITY, open: true }, true],
        ]);
    },
};

export const defaultView: Story = {
    args: { defaultView: ViewType.METADATA, sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async context => {
        await playDefaultView(context);
        expect(getHostNavigations(context.args)).toEqual([]);
    },
};

export const deepLinkToComment: Story = {
    args: {
        sidebarNavigationHandler: fn(),
        sidebarNavigation: {
            sidebar: ViewType.ACTIVITY,
            activeFeedEntryType: FeedEntryType.COMMENTS,
            activeFeedEntryId: secondCommentId,
        },
    },
    render: renderInHost,
    play: async ({ args, canvasElement }) => {
        const canvas = within(canvasElement);

        await expectSidebar(canvas, 'Activity');
        const comment = await canvas.findByText('The second comment on this file', {}, LOADING_TIMEOUT);
        expect(comment.closest('[data-thread-highlighted]')).not.toBeNull();
        expect(canvas.getByText('The first comment on this file').closest('[data-thread-highlighted]')).toBeNull();
        expect(getHostNavigations(args)).toEqual([]);
    },
};

export const deepLinkToVersion: Story = {
    args: {
        sidebarNavigationHandler: fn(),
        sidebarNavigation: {
            sidebar: ViewType.ACTIVITY,
            activeFeedEntryType: FeedEntryType.VERSIONS,
            versionId: priorVersionId,
        },
    },
    render: renderInHost,
    play: async ({ args, canvasElement }) => {
        const canvas = within(canvasElement);

        await expectVisible(() => canvas.getByRole('heading', { level: 2, name: /Version History/ }));
        const version = await canvas.findByText('V1');
        await waitFor(() => expect(version.closest('button')).toHaveClass('bcs-is-selected'));
        expect(canvas.getByText('V2').closest('button')).not.toHaveClass('bcs-is-selected');
        expect(getHostNavigations(args)).toEqual([]);
    },
};

export const hostNavigation: Story = {
    args: { sidebarNavigation: { sidebar: ViewType.ACTIVITY }, sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async ({ args, canvasElement }) => {
        const canvas = within(canvasElement);

        await expectSidebar(canvas, 'Activity');

        // The sidebar follows the host, without reporting the navigation back to it
        await userEvent.click(canvas.getByRole('button', { name: 'Host: open details' }));
        await expectSidebar(canvas, 'Details');
        expect(getHostNavigations(args)).toEqual([]);

        // The host is notified when the user navigates
        await userEvent.click(canvas.getByRole('tab', { name: 'Metadata' }));
        await expectMetadataTemplates(canvas);
        expect(getHostNavigations(args)).toEqual([[{ sidebar: ViewType.METADATA, open: true }, false]]);

        // The sidebar follows the host again after the user navigated
        await userEvent.click(canvas.getByRole('button', { name: 'Host: open details' }));
        await expectSidebar(canvas, 'Details');
        expect(getHostNavigations(args)).toHaveLength(1);
    },
};

export const metadataGuardDiscard: Story = {
    args: { defaultView: ViewType.METADATA, sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async context => {
        await playMetadataGuardDiscard(context);
        // Reported once the user discards the changes
        expect(getHostNavigations(context.args)).toEqual([[{ sidebar: ViewType.ACTIVITY, open: true }, false]]);
    },
};

export const metadataGuardContinueEditing: Story = {
    args: { defaultView: ViewType.METADATA, sidebarNavigationHandler: fn() },
    render: renderInHost,
    play: async context => {
        await playMetadataGuardContinueEditing(context);
        // The blocked navigation is never reported
        expect(getHostNavigations(context.args)).toEqual([]);
    },
};

// With router, remove with the router

export const switchTabsWithRouter: Story = {
    args: { features },
    play: playSwitchTabs,
};

export const switchTabsWithKeyboardWithRouter: Story = {
    args: { defaultView: ViewType.ACTIVITY, features },
    play: playSwitchTabsWithKeyboard,
};

export const toggleSidebarWithRouter: Story = {
    args: { features },
    play: playToggleSidebar,
};

export const defaultViewWithRouter: Story = {
    args: { defaultView: ViewType.METADATA, features },
    play: playDefaultView,
};

const SidebarWithHostHistory = (props: Record<string, unknown>) => {
    const [history] = React.useState(() => createMemoryHistory());

    return <ContentSidebar {...props} history={history} />;
};

export const hostHistoryWithRouter: Story = {
    args: { features },
    render: args => <SidebarWithHostHistory {...args} />,
    play: playSwitchTabs,
};

export const metadataGuardDiscardWithRouter: Story = {
    args: { defaultView: ViewType.METADATA, features },
    play: playMetadataGuardDiscard,
};

export const metadataGuardContinueEditingWithRouter: Story = {
    args: { defaultView: ViewType.METADATA, features },
    play: playMetadataGuardContinueEditing,
};

const meta: Meta<typeof ContentSidebar> = {
    title: 'Elements/ContentSidebar/tests/navigation',
    component: ContentSidebar,
    args: {
        detailsSidebarProps: { hasProperties: true },
        features: routerDisabledFeatures,
        fileId,
        hasActivityFeed: true,
        hasMetadata: true,
        hasVersions: true,
        metadataSidebarProps: { isFeatureEnabled: true },
        token: global.TOKEN,
    },
    // The sidebar keeps its open state, width and panel in the local storage, which the stories must not share
    beforeEach: () => {
        const store = new LocalStore();
        [SIDEBAR_FORCE_KEY, SIDEBAR_SELECTED_PANEL_KEY, SIDEBAR_WIDTH_KEY].forEach(key => store.removeItem(key));
    },
    parameters: {
        msw: { handlers: contentSidebarNavigationHandlers },
    },
};

export default meta;
