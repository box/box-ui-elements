/**
 * @flow
 * @file Content Sidebar Container
 * @author Box
 */

import 'regenerator-runtime/runtime';
import * as React from 'react';
import noop from 'lodash/noop';
import flow from 'lodash/flow';
import { TooltipProvider } from '@box/blueprint-web';
import type { RouterHistory } from 'react-router-dom';
import API from '../../api';
import APIContext from '../common/api-context';
import Internationalize from '../common/Internationalize';
import Sidebar from './Sidebar';
import NavRouter from '../common/nav-router';
import SidebarUtils from './SidebarUtils';
import {
    CLIENT_NAME_CONTENT_SIDEBAR,
    CLIENT_VERSION,
    DEFAULT_HOSTNAME_API,
    ORIGIN_CONTENT_SIDEBAR,
} from '../../constants';
import { EVENT_JS_READY } from '../common/logger/constants';
import { mark } from '../../utils/performance';
import { SIDEBAR_FIELDS_TO_FETCH, SIDEBAR_FIELDS_TO_FETCH_ARCHIVE } from '../../utils/fields';
import { withErrorBoundary } from '../common/error-boundary';
// $FlowFixMe
import { withBlueprintAnimations } from '../common/withBlueprintAnimations';
// $FlowFixMe
import {
    isFeatureEnabled as isFeatureEnabledInContext,
    withFeatureConsumer,
    withFeatureProvider,
} from '../common/feature-checking';
import { withLogger } from '../common/logger';

import type { ActivitySidebarProps } from './ActivitySidebar';
import type { BoxAISidebarProps } from './BoxAISidebar';
import type { DetailsSidebarProps } from './DetailsSidebar';
import type { DocGenSidebarProps } from './DocGenSidebar/DocGenSidebar';
import type { MetadataSidebarProps } from './MetadataSidebar';
import type { VersionsSidebarProps } from './versions';
import type { SignSidebarProps } from './SidebarNavSign';
import type { WithLoggerProps } from '../../common/types/logging';
import type { ElementsXhrError, RequestOptions, ErrorContextProps } from '../../common/types/api';
import type { MetadataEditor } from '../../common/types/metadata';
import type { StringMap, Token, User, BoxItem } from '../../common/types/core';
import type { AdditionalSidebarTab, CustomSidebarPanel } from './flowTypes';
import type { FeatureConfig } from '../common/feature-checking';
import type {
    SidebarNavigation,
    SidebarNavigationGuard,
    SidebarNavigationHandler,
} from '../common/types/SidebarNavigation';
// $FlowFixMe TypeScript file
import type { Theme } from '../common/theming';
import type APICache from '../../utils/Cache';

import '../common/fonts.scss';
import '../common/base.scss';
import '../common/modal.scss';
import './ContentSidebar.scss';

type Props = {
    activitySidebarProps: ActivitySidebarProps,
    additionalTabs?: Array<AdditionalSidebarTab>,
    apiHost: string,
    /**
     * Optional regional metadata API host (e.g. "https://api-jp.box.com")
     * forwarded to the metadata API client.
     *
     * Affects ONLY metadata *instance* endpoints (file/folder
     * `/metadata/...`). Templates, taxonomies, suggestions, options, and
     * metadata queries always use `apiHost` regardless of this value.
     *
     * Forward-compatible by design: when undefined, empty, or equal to
     * `apiHost`, the resulting URLs are identical to those produced when
     * the prop is not set. Dropping the prop later is therefore a no-op
     * for any consumer.
     *
     * Transitional: this prop lets host applications pin metadata-instance
     * traffic to a regional Box gateway while the global API host is not
     * yet regionalized end-to-end. It is expected to be retired in a
     * future major version.
     */
    metadataApiHost?: string,
    boxAISidebarProps: BoxAISidebarProps,
    cache?: APICache,
    className: string,
    clientName: string,
    currentUser?: User,
    customSidebarPanels?: Array<CustomSidebarPanel>,
    /** The panel shown first. Deep link paths (e.g. activity/comments/123) are deprecated, use sidebarNavigation */
    defaultView: string,
    detailsSidebarProps: DetailsSidebarProps,
    docGenSidebarProps?: DocGenSidebarProps,
    features: FeatureConfig,
    fileId?: string,
    getComparedPreview?: Function,
    getPreview: Function,
    getViewer: Function,
    hasActivityFeed: boolean,
    hasAdditionalTabs: boolean,
    hasMetadata: boolean,
    hasNav: boolean,
    hasSkills: boolean,
    hasVersions: boolean,
    /** @deprecated Removed together with React Router, use sidebarNavigation and sidebarNavigationHandler with the router disabled */
    history?: RouterHistory,
    isDefaultOpen?: boolean,
    language?: string,
    messages?: StringMap,
    metadataSidebarProps: MetadataSidebarProps,
    onAnnotationSelect?: Function,
    onCommentVersionSelect?: (params: { fileVersionId: string, startMs: number }) => void,
    onFetchFileSuccess?: () => void,
    onOpenChange?: (isOpen: boolean, isInitialState: boolean) => void,
    onPanelChange?: (name: string, isInitialState: boolean) => void,
    onVersionChange?: Function,
    onVersionHistoryClick?: Function,
    resin?: {
        recordAction?: (data: Object) => void,
    },
    requestInterceptor?: Function,
    responseInterceptor?: Function,
    sharedLink?: string,
    sharedLinkPassword?: string,
    /** When true, enables data fetching. When false, defers data fetching. Used to prioritize preview loading. */
    shouldFetchSidebarData?: boolean,
    /** Navigation of the sidebar when the router is disabled, replaces defaultView and the history location */
    sidebarNavigation?: SidebarNavigation,
    /** Called before the sidebar navigates when the router is disabled, false blocks the navigation */
    sidebarNavigationGuard?: SidebarNavigationGuard,
    /** Called after the sidebar navigates when the router is disabled, not for changes of sidebarNavigation */
    sidebarNavigationHandler?: SidebarNavigationHandler,
    /** Optional minimal file data to render sidebar shell immediately while fetching full data */
    minimalFile?: BoxItem,
    signSidebarProps: SignSidebarProps,
    theme?: Theme,
    token: Token,
    versionsSidebarProps: VersionsSidebarProps,
} & ErrorContextProps &
    WithLoggerProps;

type State = {
    file?: BoxItem,
    isLoading: boolean,
    metadataEditors?: Array<MetadataEditor>,
};

const MARK_NAME_JS_READY = `${ORIGIN_CONTENT_SIDEBAR}_${EVENT_JS_READY}`;

mark(MARK_NAME_JS_READY);

class ContentSidebar extends React.Component<Props, State> {
    props: Props;

    state: State = { isLoading: true };

    api: API;

    sidebarRef: Sidebar;

    static defaultProps = {
        activitySidebarProps: {},
        apiHost: DEFAULT_HOSTNAME_API,
        boxAISidebarProps: {},
        className: '',
        clientName: CLIENT_NAME_CONTENT_SIDEBAR,
        defaultView: '',
        detailsSidebarProps: {},
        docGenSidebarProps: { enabled: false },
        getPreview: noop,
        getViewer: noop,
        hasActivityFeed: false,
        hasAdditionalTabs: false,
        hasMetadata: false,
        hasNav: true,
        hasSkills: false,
        isDefaultOpen: true,
        metadataSidebarProps: {},
    };

    /**
     * [constructor]
     *
     * @private
     * @return {ContentSidebar}
     */
    constructor(props: Props) {
        super(props);
        const {
            apiHost,
            cache,
            clientName,
            language,
            metadataApiHost,
            requestInterceptor,
            responseInterceptor,
            sharedLink,
            sharedLinkPassword,
            token,
        } = props;

        this.api = new API({
            apiHost,
            cache,
            clientName,
            language,
            metadataApiHost,
            requestInterceptor,
            responseInterceptor,
            sharedLink,
            sharedLinkPassword,
            token,
            version: CLIENT_VERSION,
        });

        /* eslint-disable react/prop-types */
        const { logger } = props;
        logger.onReadyMetric({
            endMarkName: MARK_NAME_JS_READY,
        });
        /* eslint-enable react/prop-types */
    }

    /**
     * Destroys api instances with caches
     *
     * @private
     * @return {void}
     */
    clearCache(): void {
        this.api.destroy(true);
    }

    /**
     * Cleanup
     *
     * @private
     * @inheritdoc
     * @return {void}
     */
    componentWillUnmount() {
        // Don't destroy the cache while unmounting
        this.api.destroy(false);
    }

    /**
     * Fetches the file data on load
     *
     * @private
     * @inheritdoc
     * @return {void}
     */
    componentDidMount() {
        this.fetchFile();
    }

    /**
     * Fetches new file data on update
     *
     * @private
     * @inheritdoc
     * @return {void}
     */
    componentDidUpdate(prevProps: Props): void {
        const { fileId }: Props = this.props;
        const { fileId: prevFileId }: Props = prevProps;

        if (fileId !== prevFileId) {
            this.fetchFile();
        }
    }

    /**
     * Network error callback
     *
     * @private
     * @param {Error} error - Error object
     * @param {string} code - error code
     * @return {void}
     */
    errorCallback = (error: ElementsXhrError, code: string): void => {
        /* eslint-disable no-console */
        console.error(error);
        /* eslint-enable no-console */

        /* eslint-disable react/prop-types */
        this.props.onError(error, code, {
            error,
        });
        /* eslint-enable react/prop-types */
    };

    /**
     * File fetch success callback that sets the file and view
     * Only set file if there is data to show in the sidebar.
     * Skills sidebar doesn't show when there is no data.
     *
     * @private
     * @param {Object} file - Box file
     * @return {void}
     */
    fetchMetadataSuccessCallback = ({ editors }: { editors: Array<MetadataEditor> }): void => {
        this.setState({ metadataEditors: editors });
    };

    /**
     * Fetches file metadata editors if required
     *
     * @private
     * @return {void}
     */
    fetchMetadata(): void {
        const { file }: State = this.state;
        const { metadataSidebarProps }: Props = this.props;
        const { isFeatureEnabled = true }: MetadataSidebarProps = metadataSidebarProps;

        // Only fetch metadata if we think that the file may have metadata on it
        // but currently the metadata feature is turned off. Use case of this would be a free
        // user who doesn't have the metadata feature but is collabed on a file from a user
        // who added metadata on the file. If the feature is enabled we always end up showing
        // the metadata sidebar irrespective of there being any existing metadata or not.
        const canHaveMetadataSidebar = !isFeatureEnabled && SidebarUtils.canHaveMetadataSidebar(this.props);

        if (canHaveMetadataSidebar) {
            this.api.getMetadataAPI(false).getMetadata(
                ((file: any): BoxItem),
                (metadata: { editors: Array<MetadataEditor> }) => {
                    // Ignore late responses for a file that is no longer displayed
                    if (this.state.file?.id === file?.id) {
                        this.fetchMetadataSuccessCallback(metadata);
                    }
                },
                noop,
                isFeatureEnabled,
            );
        }
    }

    /**
     * File fetch success callback that sets the file and sidebar visibility.
     * Also makes an optional request to fetch metadata editors
     *
     * @private
     * @param {Object} file - Box file
     * @return {void}
     */
    fetchFileSuccessCallback = (file: BoxItem): void => {
        const { onFetchFileSuccess }: Props = this.props;
        !!onFetchFileSuccess && onFetchFileSuccess();
        const { file: currentFile }: State = this.state;
        this.setState(
            {
                file,
                isLoading: false,
                // Drop editors from the previous file so they don't gate the new file's tab
                ...(file.id !== currentFile?.id ? { metadataEditors: undefined } : {}),
            },
            this.fetchMetadata,
        );
    };

    /**
     * Fetches a file
     *
     * @private
     * @param {Object|void} [fetchOptions] - Fetch options
     * @return {void}
     */
    fetchFile(fetchOptions: RequestOptions = {}): void {
        const { fileId, features }: Props = this.props;
        const archiveEnabled = isFeatureEnabledInContext(features, 'contentSidebar.archive.enabled');
        const fields = archiveEnabled ? SIDEBAR_FIELDS_TO_FETCH_ARCHIVE : SIDEBAR_FIELDS_TO_FETCH;

        this.setState({ isLoading: true });

        if (fileId && SidebarUtils.canHaveSidebar(this.props)) {
            this.api.getFileAPI().getFile(fileId, this.fetchFileSuccessCallback, this.errorCallback, {
                ...fetchOptions,
                fields,
            });
        }
    }

    /**
     * Refreshes the sidebar panel
     * @returns {void}
     */
    refresh(): void {
        if (this.sidebarRef) {
            this.sidebarRef.refresh();
        }
    }

    /**
     * Renders the sidebar
     *
     * @private
     * @inheritdoc
     * @return {Element}
     */
    render() {
        const {
            activitySidebarProps,
            additionalTabs,
            boxAISidebarProps,
            className,
            currentUser,
            customSidebarPanels,
            defaultView,
            shouldFetchSidebarData,
            detailsSidebarProps,
            docGenSidebarProps,
            features,
            fileId,
            getComparedPreview,
            getPreview,
            getViewer,
            hasAdditionalTabs,
            hasActivityFeed,
            hasMetadata,
            hasNav,
            hasSkills,
            hasVersions,
            history,
            isDefaultOpen,
            language,
            messages,
            metadataSidebarProps,
            onAnnotationSelect,
            onCommentVersionSelect,
            onOpenChange,
            onPanelChange,
            onVersionChange,
            onVersionHistoryClick,
            resin,
            sidebarNavigation,
            sidebarNavigationGuard,
            sidebarNavigationHandler,
            signSidebarProps,
            theme,
            versionsSidebarProps,
            minimalFile,
        }: Props = this.props;
        const { file, isLoading, metadataEditors }: State = this.state;
        const initialPath = defaultView.charAt(0) === '/' ? defaultView : `/${defaultView}`;
        // Without the router defaultView selects only the initial sidebar, deep links need sidebarNavigation
        const [, defaultSidebar] = initialPath.split('/');
        const initialSidebarNavigation = defaultSidebar ? { sidebar: defaultSidebar } : {};

        const displayFile = file || minimalFile;

        if (!displayFile || !fileId || !SidebarUtils.shouldRenderSidebar(this.props, displayFile, metadataEditors)) {
            return null;
        }

        return (
            <Internationalize language={language} messages={messages}>
                <APIContext.Provider value={(this.api: any)}>
                    <NavRouter history={history} initialEntries={[initialPath]} features={features}>
                        <TooltipProvider>
                            <Sidebar
                                activitySidebarProps={activitySidebarProps}
                                additionalTabs={additionalTabs}
                                boxAISidebarProps={boxAISidebarProps}
                                className={className}
                                currentUser={currentUser}
                                shouldFetchSidebarData={shouldFetchSidebarData}
                                customSidebarPanels={customSidebarPanels}
                                detailsSidebarProps={detailsSidebarProps}
                                docGenSidebarProps={docGenSidebarProps}
                                file={displayFile}
                                fileId={fileId}
                                getComparedPreview={getComparedPreview}
                                getPreview={getPreview}
                                getViewer={getViewer}
                                hasActivityFeed={hasActivityFeed}
                                hasAdditionalTabs={hasAdditionalTabs}
                                hasNav={hasNav}
                                hasMetadata={hasMetadata}
                                hasSkills={hasSkills}
                                hasVersions={hasVersions}
                                isDefaultOpen={isDefaultOpen}
                                isLoading={isLoading || !file}
                                metadataEditors={metadataEditors}
                                metadataSidebarProps={metadataSidebarProps}
                                onAnnotationSelect={onAnnotationSelect}
                                onCommentVersionSelect={onCommentVersionSelect}
                                onOpenChange={onOpenChange}
                                onPanelChange={onPanelChange}
                                onVersionChange={onVersionChange}
                                onVersionHistoryClick={onVersionHistoryClick}
                                resin={resin}
                                sidebarNavigation={sidebarNavigation || initialSidebarNavigation}
                                sidebarNavigationGuard={sidebarNavigationGuard}
                                sidebarNavigationHandler={sidebarNavigationHandler}
                                signSidebarProps={signSidebarProps}
                                theme={theme}
                                versionsSidebarProps={versionsSidebarProps}
                                wrappedComponentRef={ref => {
                                    this.sidebarRef = ref;
                                }}
                            />
                        </TooltipProvider>
                    </NavRouter>
                </APIContext.Provider>
            </Internationalize>
        );
    }
}

export type ContentSidebarProps = Props;
export { ContentSidebar as ContentSidebarComponent };
export default flow([
    withFeatureConsumer,
    withFeatureProvider,
    withBlueprintAnimations,
    withLogger(ORIGIN_CONTENT_SIDEBAR),
    withErrorBoundary(ORIGIN_CONTENT_SIDEBAR),
])(ContentSidebar);
