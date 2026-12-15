import * as React from 'react';
// Only used by the tests with the router
import { createMemoryHistory } from 'history';
import { act, render, screen, userEvent, waitFor } from '../../../test-utils/testing-library';
import ContentPreview from '../ContentPreview';
import Xhr from '../../../utils/Xhr';
import { FeedEntryType, ViewType } from '../../common/types/SidebarNavigation';
import type {
    SidebarNavigation,
    SidebarNavigationGuard,
    SidebarNavigationHandler,
} from '../../common/types/SidebarNavigation';
import {
    annotationId,
    currentVersionId,
    fileId,
    loadMockPreviewModule,
    MockPreview,
    nextFileId,
    priorVersionId,
} from '../__mocks__/ContentPreviewNavigation.mock';

// Serves the API responses of the mock files, other requests fail and are recorded
jest.mock('../../../utils/Xhr', () => {
    const { getMockResponse } = jest.requireActual('../__mocks__/ContentPreviewNavigation.mock');
    const unhandledRequests: string[] = [];
    const MockXhr = jest.fn().mockImplementation(() => ({
        abort: jest.fn(),
        get: jest.fn(({ url, params }: { url: string; params?: Record<string, unknown> }) => {
            const response = getMockResponse(url, params);
            if (response) {
                return Promise.resolve({ data: JSON.parse(JSON.stringify(response)) });
            }
            unhandledRequests.push(`GET ${url}`);
            return Promise.reject(new Error(`No mock for GET ${url}`));
        }),
    }));
    return Object.assign(MockXhr, { unhandledRequests });
});

// The whole preview with its sidebar is rendered, including the lazily loaded panels
jest.setTimeout(20000);

// The details of the navigations the sidebar makes on its own, and of all others
const SILENT = { silent: true };
const NOT_SILENT = { silent: false };

// Without a navigation the sidebar opens its default panel and reports it, like the router redirects from "/"
const DEFAULT_PANEL_NAVIGATION = [{ sidebar: ViewType.ACTIVITY }, true, SILENT];

const LOADING_TIMEOUT = { timeout: 5000 };

// The preview library is replaced by MockPreview, loaded as the npm module instead of the script of the CDN
const features = { useNpmBoxContentPreview: true };

// The sidebar is not told about the router, ContentPreview disables the router of its sidebar itself
const sidebarFeatures = {
    activityFeed: { annotations: { enabled: true } },
    metadata: { confidenceScore: { enabled: true }, redesign: { enabled: true } },
};

const defaultProps = {
    collection: [fileId, nextFileId],
    contentSidebarProps: {
        detailsSidebarProps: { hasProperties: true },
        features: sidebarFeatures,
        hasActivityFeed: true,
        hasMetadata: true,
        hasVersions: true,
        metadataSidebarProps: { isFeatureEnabled: true },
    },
    fileId,
    loadPreviewModule: loadMockPreviewModule,
    showAnnotations: true,
    // Wide enough to open the sidebar by default
    size: 'large',
    token: 'token',
};

type User = ReturnType<typeof userEvent>;

const expectPreview = async (id: string, fileVersionId?: string) => {
    const text = `Preview of file ${id}${fileVersionId ? `, version ${fileVersionId}` : ''}`;
    await waitFor(() => expect(screen.getByText(text)).toBeInTheDocument(), LOADING_TIMEOUT);
};

const expectSidebar = async (name: string, options = LOADING_TIMEOUT) => {
    await waitFor(() => {
        expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
        expect(screen.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
    }, options);
};

const expectMetadataTemplates = async () => {
    await expectSidebar('Metadata');
    await waitFor(
        () => expect(screen.getByRole('heading', { level: 4, name: 'My Template' })).toBeInTheDocument(),
        LOADING_TIMEOUT,
    );
};

// Steps shared by the versions with and without the router

const navigateSidebar = async (user: User) => {
    await expectSidebar('Activity');
    await user.click(screen.getByRole('tab', { name: 'Details' }));
    await expectSidebar('Details');
    await user.click(screen.getByRole('tab', { name: 'Metadata' }));
    await expectMetadataTemplates();
    await user.click(screen.getByRole('button', { name: 'Hide Sidebar' }));
    await waitFor(() => expect(screen.queryByRole('heading', { level: 2, name: 'Metadata' })).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Show Sidebar' }));
    await expectMetadataTemplates();
};

const goToNextFile = async (user: User) => {
    await expectPreview(fileId);
    await user.click(screen.getByTitle('Next File'));
    await expectPreview(nextFileId);
};

const startMetadataEditing = async (user: User) => {
    await expectSidebar('Activity');
    await user.click(screen.getByRole('tab', { name: 'Metadata' }));
    await expectMetadataTemplates();
    await user.click(screen.getByRole('button', { name: 'Edit My Template' }));
    expect(await screen.findByRole('button', { name: 'Cancel' })).toBeInTheDocument();
};

const expectUnsavedChangesModal = async () => {
    expect(await screen.findByRole('heading', { level: 2, name: 'Unsaved Changes' })).toBeInTheDocument();
};

const closeUnsavedChangesModal = async (user: User, name: 'Continue Editing' | 'Discard Changes') => {
    await user.click(screen.getByRole('button', { name }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Unsaved Changes' })).not.toBeInTheDocument());
};

const discardMetadataChangesOnNextFile = async (user: User) => {
    await expectPreview(fileId);
    await startMetadataEditing(user);
    await user.click(screen.getByTitle('Next File'));
    await expectUnsavedChangesModal();
    await closeUnsavedChangesModal(user, 'Discard Changes');
    await expectPreview(nextFileId);
};

const continueEditingMetadataOnNextFile = async (user: User) => {
    await expectPreview(fileId);
    await startMetadataEditing(user);
    await user.click(screen.getByTitle('Next File'));
    await expectUnsavedChangesModal();
    await closeUnsavedChangesModal(user, 'Continue Editing');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.getByText(`Preview of file ${fileId}`)).toBeInTheDocument();
};

const discardMetadataChangesOnTabSwitch = async (user: User) => {
    await startMetadataEditing(user);
    await user.click(screen.getByRole('tab', { name: 'Activity' }));
    await expectUnsavedChangesModal();
    await closeUnsavedChangesModal(user, 'Discard Changes');
    await expectSidebar('Activity');
};

const selectAnnotationInPreview = async (user: User) => {
    await expectPreview(fileId);
    await expectSidebar('Activity');
    await user.click(screen.getByRole('tab', { name: 'Details' }));
    await expectSidebar('Details');

    const { annotator } = MockPreview.instances[MockPreview.instances.length - 1];
    act(() => annotator.emit('annotations_active_change', { annotationId, fileVersionId: currentVersionId }));

    await expectSidebar('Activity');
    const getThread = (message: string) => screen.getByText(message).closest('[data-thread-highlighted]');
    await waitFor(() => expect(getThread('An annotation on the first page')).not.toBeNull(), LOADING_TIMEOUT);
};

const previewPriorVersion = async (user: User) => {
    await expectPreview(fileId);
    await expectSidebar('Activity');
    await user.click(screen.getByRole('tab', { name: 'Details' }));
    await user.click(await screen.findByText('2 Saved Versions', {}, LOADING_TIMEOUT));
    await waitFor(
        () => expect(screen.getByRole('heading', { level: 2, name: /Version History/ })).toBeInTheDocument(),
        LOADING_TIMEOUT,
    );
    await user.click((await screen.findByText('V1')).closest('button') as HTMLElement);
    await expectPreview(fileId, priorVersionId);
};

describe('elements/content-preview/ContentPreview navigation', () => {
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
        MockPreview.instances = [];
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

        // Owns the navigation like a host application without the router: it passes its navigation to the preview
        // and stores the navigation the preview reports to sidebarNavigationHandler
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
                <ContentPreview
                    {...defaultProps}
                    features={{ ...features, routerDisabled: { value: true } }}
                    sidebarNavigation={sidebarNavigation}
                    sidebarNavigationHandler={handleSidebarNavigation}
                    {...rest}
                />
            );
        };

        // Returns the navigations reported to the host, as the [navigation, replace, details] arguments of each call
        const renderPreview = (props: Partial<HostProps> = {}) => {
            const sidebarNavigationHandler = jest.fn();
            render(<Host sidebarNavigationHandler={sidebarNavigationHandler} {...props} />);
            return { hostNavigations: sidebarNavigationHandler.mock.calls, user: userEvent() };
        };

        test('should navigate the sidebar and report each navigation to the host', async () => {
            const { hostNavigations, user } = renderPreview();

            // The first test loads the lazy sidebar, which takes longer when Jest has to transform it first
            await expectSidebar('Activity', { timeout: LOADING_TIMEOUT.timeout + 5000 });
            await navigateSidebar(user);

            expect(hostNavigations).toEqual([
                DEFAULT_PANEL_NAVIGATION,
                [{ sidebar: ViewType.DETAILS, open: true }, false, NOT_SILENT],
                [{ sidebar: ViewType.METADATA, open: true }, false, NOT_SILENT],
                [{ sidebar: ViewType.METADATA, open: false }, true, NOT_SILENT],
                [{ sidebar: ViewType.METADATA, open: true }, true, NOT_SILENT],
            ]);
        });

        test('should reset the sidebar on the next file when the user has not navigated it', async () => {
            const { hostNavigations, user } = renderPreview({ sidebarNavigation: { sidebar: ViewType.DETAILS } });

            await expectSidebar('Details');
            await goToNextFile(user);
            await expectSidebar('Activity');

            expect(hostNavigations).toEqual([[{}, true, SILENT], DEFAULT_PANEL_NAVIGATION]);
        });

        test('should keep the sidebar on the next file when the user has navigated it', async () => {
            const { hostNavigations, user } = renderPreview();

            await expectSidebar('Activity');
            await user.click(screen.getByRole('tab', { name: 'Details' }));
            await goToNextFile(user);
            await expectSidebar('Details');

            expect(hostNavigations).toEqual([
                DEFAULT_PANEL_NAVIGATION,
                [{ sidebar: ViewType.DETAILS, open: true }, false, NOT_SILENT],
            ]);
        });

        const annotationNavigation: SidebarNavigation = {
            sidebar: ViewType.ACTIVITY,
            activeFeedEntryType: FeedEntryType.ANNOTATIONS,
            activeFeedEntryId: annotationId,
            fileVersionId: currentVersionId,
        };

        test('should drop the deep link of the sidebar on the next file', async () => {
            const { hostNavigations, user } = renderPreview({ sidebarNavigation: annotationNavigation });

            await goToNextFile(user);
            await expectSidebar('Activity');

            expect(hostNavigations).toEqual([[{ sidebar: ViewType.ACTIVITY }, undefined, NOT_SILENT]]);
        });

        test('should drop the deep link of the sidebar on the next file without calling the guard', async () => {
            // The deep link is dropped as part of the move to the next file, which the guard doesn't block
            const sidebarNavigationGuard = jest.fn(() => false);
            const { hostNavigations, user } = renderPreview({
                sidebarNavigation: annotationNavigation,
                sidebarNavigationGuard,
            });

            await goToNextFile(user);
            await expectSidebar('Activity');

            expect(sidebarNavigationGuard).not.toHaveBeenCalled();
            expect(hostNavigations).toEqual([[{ sidebar: ViewType.ACTIVITY }, undefined, NOT_SILENT]]);
        });

        test('should open the next file once unsaved metadata changes are discarded', async () => {
            const { hostNavigations, user } = renderPreview();

            await discardMetadataChangesOnNextFile(user);
            await expectSidebar('Metadata');

            expect(hostNavigations).toEqual([
                DEFAULT_PANEL_NAVIGATION,
                [{ sidebar: ViewType.METADATA, open: true }, false, NOT_SILENT],
            ]);
        });

        test('should stay on the file when editing unsaved metadata changes continues', async () => {
            const { hostNavigations, user } = renderPreview();

            await continueEditingMetadataOnNextFile(user);

            expect(hostNavigations).toEqual([
                DEFAULT_PANEL_NAVIGATION,
                [{ sidebar: ViewType.METADATA, open: true }, false, NOT_SILENT],
            ]);
        });

        test('should report the tab switch away from unsaved metadata changes once they are discarded', async () => {
            const { hostNavigations, user } = renderPreview();

            await discardMetadataChangesOnTabSwitch(user);

            expect(hostNavigations).toEqual([
                DEFAULT_PANEL_NAVIGATION,
                [{ sidebar: ViewType.METADATA, open: true }, false, NOT_SILENT],
                [{ sidebar: ViewType.ACTIVITY, open: true }, false, NOT_SILENT],
            ]);
        });

        test('should open the annotation selected in the preview in the sidebar', async () => {
            const { hostNavigations, user } = renderPreview();

            await selectAnnotationInPreview(user);

            expect(hostNavigations).toEqual([
                DEFAULT_PANEL_NAVIGATION,
                [{ sidebar: ViewType.DETAILS, open: true }, false, NOT_SILENT],
                [{ ...annotationNavigation, open: true }, undefined, NOT_SILENT],
            ]);
        });

        test('should preview the version selected in the sidebar', async () => {
            const { hostNavigations, user } = renderPreview();

            await previewPriorVersion(user);

            const versionsNavigation = { sidebar: ViewType.DETAILS, activeFeedEntryType: FeedEntryType.VERSIONS };
            expect(hostNavigations).toEqual([
                DEFAULT_PANEL_NAVIGATION,
                [{ sidebar: ViewType.DETAILS, open: true }, false, NOT_SILENT],
                [{ ...versionsNavigation, versionId: currentVersionId }, undefined, NOT_SILENT],
                [{ ...versionsNavigation, versionId: priorVersionId }, undefined, NOT_SILENT],
            ]);
        });

        test('should keep the preview and the sidebar on the version while the host guard blocks another one', async () => {
            // Like a host with unsaved changes in the previewed version, which blocks selecting another version
            let hasUnsavedChanges = true;
            const sidebarNavigationGuard = jest.fn(
                (navigation: SidebarNavigation) =>
                    !hasUnsavedChanges || !('versionId' in navigation) || navigation.versionId !== priorVersionId,
            );
            const { hostNavigations, user } = renderPreview({ sidebarNavigationGuard });
            const getVersionButton = (name: string) => screen.getByText(name).closest('button');

            await expectPreview(fileId);
            await expectSidebar('Activity');
            await user.click(screen.getByRole('tab', { name: 'Details' }));
            await user.click(await screen.findByText('2 Saved Versions', {}, LOADING_TIMEOUT));
            await waitFor(() => expect(getVersionButton('V2')).toHaveClass('bcs-is-selected'), LOADING_TIMEOUT);

            await user.click(getVersionButton('V1') as HTMLElement);

            const versionsNavigation = { sidebar: ViewType.DETAILS, activeFeedEntryType: FeedEntryType.VERSIONS };
            const priorVersionNavigation = { ...versionsNavigation, versionId: priorVersionId };
            expect(sidebarNavigationGuard).toHaveBeenLastCalledWith(priorVersionNavigation, undefined);
            expect(getVersionButton('V1')).not.toHaveClass('bcs-is-selected');
            expect(getVersionButton('V2')).toHaveClass('bcs-is-selected');

            // Once the host has no unsaved changes, the same selection previews the version
            hasUnsavedChanges = false;
            await user.click(getVersionButton('V1') as HTMLElement);
            await expectPreview(fileId, priorVersionId);

            expect(hostNavigations).toEqual([
                DEFAULT_PANEL_NAVIGATION,
                [{ sidebar: ViewType.DETAILS, open: true }, false, NOT_SILENT],
                [{ ...versionsNavigation, versionId: currentVersionId }, undefined, NOT_SILENT],
                [priorVersionNavigation, undefined, NOT_SILENT],
            ]);
        });
    });

    // Remove with the router
    describe('with the router', () => {
        const renderPreview = (props: Record<string, unknown> = {}) => {
            render(<ContentPreview {...defaultProps} features={features} {...props} />);
            return { user: userEvent() };
        };

        test('should navigate the sidebar', async () => {
            const { user } = renderPreview();

            await navigateSidebar(user);
        });

        test('should navigate the sidebar with a history owned by the host', async () => {
            const { user } = renderPreview({ history: createMemoryHistory() });

            await navigateSidebar(user);
        });

        test('should reset the sidebar on the next file when the user has not navigated it', async () => {
            const { user } = renderPreview({ history: createMemoryHistory({ initialEntries: ['/details'] }) });

            await expectSidebar('Details');
            await goToNextFile(user);
            await expectSidebar('Activity');
        });

        test('should keep the sidebar on the next file when the user has navigated it', async () => {
            const { user } = renderPreview();

            await expectSidebar('Activity');
            await user.click(screen.getByRole('tab', { name: 'Details' }));
            await goToNextFile(user);
            await expectSidebar('Details');
        });

        test('should drop the deep link of the sidebar on the next file', async () => {
            const { user } = renderPreview({
                history: createMemoryHistory({
                    initialEntries: [`/activity/annotations/${currentVersionId}/${annotationId}`],
                }),
            });

            await goToNextFile(user);
            await expectSidebar('Activity');
        });

        test('should open the next file once unsaved metadata changes are discarded', async () => {
            const { user } = renderPreview();

            await discardMetadataChangesOnNextFile(user);
            await expectSidebar('Metadata');
        });

        test('should stay on the file when editing unsaved metadata changes continues', async () => {
            const { user } = renderPreview();

            await continueEditingMetadataOnNextFile(user);
        });

        test('should switch the tab away from unsaved metadata changes once they are discarded', async () => {
            const { user } = renderPreview();

            await discardMetadataChangesOnTabSwitch(user);
        });

        test('should open the annotation selected in the preview in the sidebar', async () => {
            const { user } = renderPreview();

            await selectAnnotationInPreview(user);
        });

        test('should preview the version selected in the sidebar', async () => {
            const { user } = renderPreview();

            await previewPriorVersion(user);
        });
    });
});
