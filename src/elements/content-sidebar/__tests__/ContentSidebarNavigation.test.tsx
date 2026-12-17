import * as React from 'react';
// Only used by the tests with the router
import { createMemoryHistory } from 'history';
import { act, render, screen, userEvent, waitFor } from '../../../test-utils/testing-library';
import ContentSidebar from '../ContentSidebar';
import Xhr from '../../../utils/Xhr';
import { FeedEntryType, ViewType } from '../../common/types/SidebarNavigation';
import type {
    SidebarNavigation,
    SidebarNavigationGuard,
    SidebarNavigationHandler,
} from '../../common/types/SidebarNavigation';
import { fileId, priorVersionId, secondCommentId } from '../__mocks__/ContentSidebarNavigation.mock';

// Serves the API responses of the mock file, other requests fail and are recorded
jest.mock('../../../utils/Xhr', () => {
    const { mockResponses } = jest.requireActual('../__mocks__/ContentSidebarNavigation.mock');
    const unhandledRequests: string[] = [];
    const MockXhr = jest.fn().mockImplementation(() => ({
        abort: jest.fn(),
        get: jest.fn(({ url }: { url: string }) => {
            const path = url.replace('https://api.box.com/2.0', '').split('?')[0];
            if (path in mockResponses) {
                return Promise.resolve({ data: JSON.parse(JSON.stringify(mockResponses[path])) });
            }
            unhandledRequests.push(`GET ${url}`);
            return Promise.reject(new Error(`No mock for GET ${url}`));
        }),
    }));
    return Object.assign(MockXhr, { unhandledRequests });
});

// The whole sidebar is rendered, including its lazily loaded panels
jest.setTimeout(20000);

// The details of the navigations the sidebar makes on its own, and of all others
const SILENT = { silent: true };
const NOT_SILENT = { silent: false };

// Without a navigation the sidebar opens its default panel and reports it, like the router redirects from "/"
const DEFAULT_PANEL_NAVIGATION = [{ sidebar: ViewType.ACTIVITY }, true, SILENT];

const LOADING_TIMEOUT = { timeout: 5000 };

const features = {
    metadata: { confidenceScore: { enabled: true }, redesign: { enabled: true } },
};

const defaultProps = {
    detailsSidebarProps: { hasProperties: true },
    fileId,
    hasActivityFeed: true,
    hasMetadata: true,
    hasVersions: true,
    metadataSidebarProps: { isFeatureEnabled: true },
    token: 'token',
};

type User = ReturnType<typeof userEvent>;

const expectSidebar = async (name: string) => {
    await waitFor(() => {
        expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
        expect(screen.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
    }, LOADING_TIMEOUT);
};

const expectMetadataTemplates = async () => {
    await expectSidebar('Metadata');
    await waitFor(
        () => expect(screen.getByRole('heading', { level: 4, name: 'My Template' })).toBeInTheDocument(),
        LOADING_TIMEOUT,
    );
};

// Steps shared by the versions with and without the router

const switchTabs = async (user: User) => {
    await expectSidebar('Activity');
    await user.click(screen.getByRole('tab', { name: 'Details' }));
    await expectSidebar('Details');
    await user.click(screen.getByRole('tab', { name: 'Activity' }));
    await expectSidebar('Activity');
    await user.click(screen.getByRole('tab', { name: 'Metadata' }));
    await expectMetadataTemplates();
};

// The arrow keys move from the selected tab, so the tests select the activity tab with defaultView first
const switchTabsWithKeyboard = async (user: User) => {
    await expectSidebar('Activity');
    act(() => screen.getByRole('tab', { name: 'Activity' }).focus());
    await user.keyboard('{ArrowDown}');
    await expectSidebar('Details');
    expect(screen.getByRole('tab', { name: 'Details' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    await expectMetadataTemplates();
    await user.keyboard('{ArrowUp}');
    await expectSidebar('Details');
    expect(screen.getByRole('tab', { name: 'Details' })).toHaveFocus();
};

const toggleSidebar = async (user: User) => {
    await expectSidebar('Activity');
    await user.click(screen.getByRole('button', { name: 'Hide Sidebar' }));
    await waitFor(() => {
        expect(screen.queryByRole('heading', { level: 2, name: 'Activity' })).not.toBeInTheDocument();
        expect(screen.getByRole('tab', { name: 'Activity' })).toHaveAttribute('aria-selected', 'false');
    });
    await user.click(screen.getByRole('button', { name: 'Show Sidebar' }));
    await expectSidebar('Activity');
};

const switchToActivityWhileEditingMetadata = async (user: User) => {
    await expectMetadataTemplates();
    await user.click(screen.getByRole('button', { name: 'Edit My Template' }));
    expect(await screen.findByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Activity' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Unsaved Changes' })).toBeInTheDocument();
};

const discardMetadataChanges = async (user: User) => {
    await switchToActivityWhileEditingMetadata(user);
    await user.click(screen.getByRole('button', { name: 'Discard Changes' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Unsaved Changes' })).not.toBeInTheDocument());
    await expectSidebar('Activity');
};

const continueEditingMetadata = async (user: User) => {
    await switchToActivityWhileEditingMetadata(user);
    await user.click(screen.getByRole('button', { name: 'Continue Editing' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Unsaved Changes' })).not.toBeInTheDocument());
    await expectSidebar('Metadata');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
};

describe('elements/content-sidebar/ContentSidebar navigation', () => {
    const { scrollIntoView } = Element.prototype;
    const { unhandledRequests } = Xhr as unknown as { unhandledRequests: string[] };

    beforeAll(() => {
        // Not implemented by jsdom, used by the activity feed and the metadata editor
        Element.prototype.scrollIntoView = jest.fn();
    });

    afterAll(() => {
        Element.prototype.scrollIntoView = scrollIntoView;
    });

    beforeEach(() => {
        // The sidebar keeps its open state, width and panel in the local storage
        localStorage.clear();
        unhandledRequests.length = 0;
    });

    afterEach(() => {
        expect(unhandledRequests).toEqual([]);
    });

    describe('with the router disabled', () => {
        type HostProps = {
            sidebarNavigation?: SidebarNavigation;
            sidebarNavigationGuard?: SidebarNavigationGuard;
            sidebarNavigationHandler: SidebarNavigationHandler;
        };

        // Owns the navigation like a host application without the router: it passes its navigation to the sidebar
        // and stores the navigation the sidebar reports to sidebarNavigationHandler
        const Host = ({
            sidebarNavigation: initialSidebarNavigation,
            sidebarNavigationHandler,
            ...rest
        }: HostProps) => {
            const [sidebarNavigation, setSidebarNavigation] = React.useState(initialSidebarNavigation);

            const handleSidebarNavigation = React.useCallback<SidebarNavigationHandler>(
                (navigation, replace, details) => {
                    setSidebarNavigation(navigation);
                    sidebarNavigationHandler(navigation, replace, details);
                },
                [sidebarNavigationHandler],
            );

            return (
                <>
                    <ContentSidebar
                        {...defaultProps}
                        features={{ ...features, routerDisabled: { value: true } }}
                        sidebarNavigation={sidebarNavigation}
                        sidebarNavigationHandler={handleSidebarNavigation}
                        {...rest}
                    />
                    <button onClick={() => setSidebarNavigation({ sidebar: ViewType.DETAILS })} type="button">
                        Host: open details
                    </button>
                </>
            );
        };

        // Returns the navigations reported to the host, as the [navigation, replace, details] arguments of each call
        const renderSidebar = (props: Partial<HostProps> & Record<string, unknown> = {}) => {
            const sidebarNavigationHandler = jest.fn();
            render(<Host sidebarNavigationHandler={sidebarNavigationHandler} {...props} />);
            return { hostNavigations: sidebarNavigationHandler.mock.calls, user: userEvent() };
        };

        test('should switch tabs with the mouse and report each navigation to the host', async () => {
            const { hostNavigations, user } = renderSidebar();

            await switchTabs(user);

            expect(hostNavigations).toEqual([
                DEFAULT_PANEL_NAVIGATION,
                [{ sidebar: ViewType.DETAILS, open: true }, false, NOT_SILENT],
                [{ sidebar: ViewType.ACTIVITY, open: true }, false, NOT_SILENT],
                [{ sidebar: ViewType.METADATA, open: true }, false, NOT_SILENT],
            ]);
        });

        test('should switch tabs with the keyboard and report each navigation to the host', async () => {
            const { hostNavigations, user } = renderSidebar({ defaultView: ViewType.ACTIVITY });

            await switchTabsWithKeyboard(user);

            // Pushed without open, like the router version pushes only the path
            expect(hostNavigations).toEqual([
                [{ sidebar: ViewType.DETAILS }, undefined, NOT_SILENT],
                [{ sidebar: ViewType.METADATA }, undefined, NOT_SILENT],
                [{ sidebar: ViewType.DETAILS }, undefined, NOT_SILENT],
            ]);
        });

        test('should toggle the sidebar and report it to the host', async () => {
            const { hostNavigations, user } = renderSidebar();

            await toggleSidebar(user);

            // Replaced, like the router version replaces the location state
            expect(hostNavigations).toEqual([
                DEFAULT_PANEL_NAVIGATION,
                [{ sidebar: ViewType.ACTIVITY, open: false }, true, NOT_SILENT],
                [{ sidebar: ViewType.ACTIVITY, open: true }, true, NOT_SILENT],
            ]);
        });

        test('should open the default view without reporting it to the host', async () => {
            const { hostNavigations } = renderSidebar({ defaultView: ViewType.METADATA });

            await expectMetadataTemplates();

            expect(hostNavigations).toEqual([]);
        });

        test('should open the comment of a deep link', async () => {
            const { hostNavigations } = renderSidebar({
                sidebarNavigation: {
                    sidebar: ViewType.ACTIVITY,
                    activeFeedEntryType: FeedEntryType.COMMENTS,
                    activeFeedEntryId: secondCommentId,
                },
            });

            await expectSidebar('Activity');
            const getThread = (message: string) => screen.getByText(message).closest('[data-thread-highlighted]');
            await waitFor(() => expect(getThread('The second comment on this file')).not.toBeNull(), LOADING_TIMEOUT);
            expect(getThread('The first comment on this file')).toBeNull();

            expect(hostNavigations).toEqual([]);
        });

        test('should open the version of a deep link', async () => {
            const { hostNavigations } = renderSidebar({
                sidebarNavigation: {
                    sidebar: ViewType.ACTIVITY,
                    activeFeedEntryType: FeedEntryType.VERSIONS,
                    versionId: priorVersionId,
                },
            });

            const getVersionButton = (name: string) => screen.getByText(name).closest('button');
            await waitFor(() => expect(getVersionButton('V1')).toHaveClass('bcs-is-selected'), LOADING_TIMEOUT);
            expect(screen.getByRole('heading', { level: 2, name: /Version History/ })).toBeInTheDocument();
            expect(getVersionButton('V2')).not.toHaveClass('bcs-is-selected');

            expect(hostNavigations).toEqual([]);
        });

        test('should follow the navigation of the host', async () => {
            const { hostNavigations, user } = renderSidebar({ sidebarNavigation: { sidebar: ViewType.ACTIVITY } });

            await expectSidebar('Activity');

            // The sidebar follows the host, without reporting the navigation back to it
            await user.click(screen.getByRole('button', { name: 'Host: open details' }));
            await expectSidebar('Details');
            expect(hostNavigations).toEqual([]);

            // The host is notified when the user navigates
            await user.click(screen.getByRole('tab', { name: 'Metadata' }));
            await expectMetadataTemplates();
            expect(hostNavigations).toEqual([[{ sidebar: ViewType.METADATA, open: true }, false, NOT_SILENT]]);

            // The sidebar follows the host again after the user navigated
            await user.click(screen.getByRole('button', { name: 'Host: open details' }));
            await expectSidebar('Details');
            expect(hostNavigations).toHaveLength(1);
        });

        test('should report the navigation away from unsaved metadata changes once they are discarded', async () => {
            const { hostNavigations, user } = renderSidebar({ defaultView: ViewType.METADATA });

            await switchToActivityWhileEditingMetadata(user);
            expect(hostNavigations).toEqual([]);

            await user.click(screen.getByRole('button', { name: 'Discard Changes' }));
            await expectSidebar('Activity');
            expect(hostNavigations).toEqual([[{ sidebar: ViewType.ACTIVITY, open: true }, false, NOT_SILENT]]);
        });

        test('should not report the navigation away from unsaved metadata changes when editing continues', async () => {
            const { hostNavigations, user } = renderSidebar({ defaultView: ViewType.METADATA });

            await continueEditingMetadata(user);

            expect(hostNavigations).toEqual([]);
        });

        test('should neither apply nor report the navigations the host guard blocks', async () => {
            const sidebarNavigationGuard = jest.fn(() => false);
            const { hostNavigations, user } = renderSidebar({ sidebarNavigationGuard });

            await expectSidebar('Activity');
            await user.click(screen.getByRole('tab', { name: 'Details' }));
            await user.click(screen.getByRole('button', { name: 'Hide Sidebar' }));

            await expectSidebar('Activity');
            expect(sidebarNavigationGuard.mock.calls).toEqual([
                [{ sidebar: ViewType.DETAILS, open: true }, false],
                [{ sidebar: ViewType.ACTIVITY, open: false }, true],
            ]);
            // The default panel is a silent navigation, the guard is not called for it
            expect(hostNavigations).toEqual([DEFAULT_PANEL_NAVIGATION]);

            // The host navigates later itself, e.g. once the user confirmed, without the guard
            await user.click(screen.getByRole('button', { name: 'Host: open details' }));
            await expectSidebar('Details');
            expect(sidebarNavigationGuard).toHaveBeenCalledTimes(2);
            expect(hostNavigations).toEqual([DEFAULT_PANEL_NAVIGATION]);
        });

        test('should call the host guard before asking about unsaved metadata changes', async () => {
            const sidebarNavigationGuard = jest.fn(() => false);
            const { hostNavigations, user } = renderSidebar({
                defaultView: ViewType.METADATA,
                sidebarNavigationGuard,
            });

            await expectMetadataTemplates();
            await user.click(screen.getByRole('button', { name: 'Edit My Template' }));
            expect(await screen.findByRole('button', { name: 'Cancel' })).toBeInTheDocument();

            // Blocked by the host, the sidebar doesn't ask about the unsaved changes
            await user.click(screen.getByRole('tab', { name: 'Activity' }));
            expect(screen.queryByRole('heading', { name: 'Unsaved Changes' })).not.toBeInTheDocument();
            expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();

            // Allowed by the host, the sidebar navigates once the unsaved changes are discarded
            sidebarNavigationGuard.mockReturnValue(true);
            await user.click(screen.getByRole('tab', { name: 'Activity' }));
            expect(await screen.findByRole('heading', { level: 2, name: 'Unsaved Changes' })).toBeInTheDocument();
            await user.click(screen.getByRole('button', { name: 'Discard Changes' }));
            await expectSidebar('Activity');

            expect(sidebarNavigationGuard).toHaveBeenCalledTimes(2);
            expect(hostNavigations).toEqual([[{ sidebar: ViewType.ACTIVITY, open: true }, false, NOT_SILENT]]);
        });
    });

    // Remove with the router
    describe('with the router', () => {
        const renderSidebar = (props: Record<string, unknown> = {}) => {
            render(<ContentSidebar {...defaultProps} features={features} {...props} />);
            return { user: userEvent() };
        };

        test('should switch tabs with the mouse', async () => {
            const { user } = renderSidebar();

            await switchTabs(user);
        });

        test('should switch tabs with the keyboard', async () => {
            const { user } = renderSidebar({ defaultView: ViewType.ACTIVITY });

            await switchTabsWithKeyboard(user);
        });

        test('should toggle the sidebar', async () => {
            const { user } = renderSidebar();

            await toggleSidebar(user);
        });

        test('should open the default view', async () => {
            renderSidebar({ defaultView: ViewType.METADATA });

            await expectMetadataTemplates();
        });

        test('should switch tabs with a history owned by the host', async () => {
            const { user } = renderSidebar({ history: createMemoryHistory() });

            await switchTabs(user);
        });

        test('should navigate away from unsaved metadata changes once they are discarded', async () => {
            const { user } = renderSidebar({ defaultView: ViewType.METADATA });

            await discardMetadataChanges(user);
        });

        test('should keep the metadata changes when editing continues', async () => {
            const { user } = renderSidebar({ defaultView: ViewType.METADATA });

            await continueEditingMetadata(user);
        });
    });
});
