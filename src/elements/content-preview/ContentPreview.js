/**
 * @flow
 * @file Content Preview Component
 * @author Box
 */

import 'regenerator-runtime/runtime';
import * as React from 'react';
import classNames from 'classnames';
import cloneDeep from 'lodash/cloneDeep';
import flow from 'lodash/flow';
import getProp from 'lodash/get';
import isEqual from 'lodash/isEqual';
import noop from 'lodash/noop';
import omit from 'lodash/omit';
import setProp from 'lodash/set';
import throttle from 'lodash/throttle';
import uniqueid from 'lodash/uniqueId';
import { createPortal } from 'react-dom';
import Measure from 'react-measure';
import type { ContextRouter } from 'react-router-dom';
import { decode } from '../../utils/keys';
import makeResponsive from '../common/makeResponsive';
import { withNavRouter } from '../common/nav-router';
import { withRouterIfEnabled } from '../common/routing';
import Internationalize from '../common/Internationalize';
import AsyncLoad from '../common/async-load';
// $FlowFixMe TypeScript file
import ThemingStyles from '../common/theming';
// $FlowFixMe TypeScript file
import PreviewContext from './PreviewContext';
import TokenService from '../../utils/TokenService';
import { isInputElement, focus } from '../../utils/dom';
import { getTypedFileId } from '../../utils/file';
import { withAnnotations, withAnnotatorContext } from '../common/annotator-context';
import { withErrorBoundary } from '../common/error-boundary';
import CustomPreviewWrapper, { type AnnotationSelection, type ContentPreviewChildProps } from './CustomPreviewWrapper';
import { withLogger } from '../common/logger';
import { PREVIEW_FIELDS_TO_FETCH } from '../../utils/fields';
import { mark } from '../../utils/performance';
import { convertTimestampToSeconds } from '../../utils/timestamp';
import { isFeatureEnabled, withFeatureConsumer, withFeatureProvider } from '../common/feature-checking';
// $FlowFixMe
import { withBlueprintAnimations } from '../common/withBlueprintAnimations';
// $FlowFixMe
import { EVENT_JS_READY } from '../common/logger/constants';
import ReloadNotification from './ReloadNotification';
import API from '../../api';
import FileAPI from '../../api/File';
import APIContext from '../common/api-context';
import PreviewHeader from './preview-header';
import PreviewMask from './PreviewMask';
import PreviewNavigation from './PreviewNavigation';
import Providers from '../common/Providers';
import {
    DEFAULT_HOSTNAME_API,
    DEFAULT_HOSTNAME_APP,
    DEFAULT_HOSTNAME_STATIC,
    DEFAULT_PREVIEW_VERSION,
    DEFAULT_LOCALE,
    DEFAULT_PATH_STATIC_PREVIEW,
    CLIENT_NAME_CONTENT_PREVIEW,
    CLIENT_VERSION,
    ORIGIN_PREVIEW,
    ORIGIN_CONTENT_PREVIEW,
    ERROR_CODE_UNKNOWN,
    X_REP_HINT_WAVEFORM,
} from '../../constants';
import type { Annotation } from '../../common/types/feed';
import type { Target } from '../../common/types/annotations';
import type { TargetingApi } from '../../features/targeting/types';
import type { ErrorType, AdditionalVersionInfo } from '../common/flowTypes';
import type { WithLoggerProps } from '../../common/types/logging';
import type { RequestOptions, ErrorContextProps, ElementsXhrError } from '../../common/types/api';
import type { StringMap, Token, BoxItem, BoxItemVersion } from '../../common/types/core';
import type { VersionChangeCallback } from '../content-sidebar/versions';
import type { FeatureConfig } from '../common/feature-checking';
import type { WithAnnotationsProps, WithAnnotatorContextProps } from '../common/annotator-context';
import type {
    SidebarNavigation,
    SidebarNavigationDetails,
    SidebarNavigationGuard,
    SidebarNavigationHandler,
} from '../common/types/SidebarNavigation';
// $FlowFixMe TypeScript file
import type { Theme } from '../common/theming';
import type APICache from '../../utils/Cache';

import '../common/fonts.scss';
import '../common/base.scss';
import './ContentPreview.scss';

type StartAt = {
    unit: 'pages' | 'seconds',
    value: number,
};

type Props = {
    accessPattern?: 'file_list' | 'direct_link' | 'shared_link',
    advancedContentInsights: {
        isActive: boolean,
        ownerEId: number,
        userId: number,
    },
    apiHost: string,
    /**
     * Optional regional metadata API host (e.g. "https://api-jp.box.com")
     * forwarded to the metadata API client and to the embedded
     * ContentSidebar.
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
    appHost: string,
    autoFocus: boolean,
    boxAnnotations?: Object,
    cache?: APICache,
    canDownload?: boolean,
    className: string,
    clientName?: string,
    collection: Array<string | BoxItem>,
    contentAnswersProps: ContentAnswersProps,
    contentOpenWithProps: ContentOpenWithProps,
    contentSidebarProps: ContentSidebarProps,
    enableThumbnailsSidebar: boolean,
    enableBoundingBoxHighlights: boolean,
    features?: FeatureConfig,
    fileId?: string,
    fileOptions?: Object,
    getComparedPreview?: () => any,
    getInnerRef: () => ?HTMLElement,
    hasHeader?: boolean,
    hasProviders?: boolean,
    hideSidebar?: boolean,
    isComparing?: boolean,
    // Compared pane only. Do not also set isComparing — that flag drives the host layout slot.
    isComparedPreview?: boolean,
    comparedSlotRef?: (?HTMLDivElement) => mixed,
    comparedVersion?: BoxItemVersion,
    comparisonBanner?: Object,
    isLarge: boolean,
    isVeryLarge?: boolean,
    language: string,
    // Required when useNpmBoxContentPreview is on. Import loadBoxContentPreview from its own file and pass it here.
    loadPreviewModule?: () => Promise<{ Preview?: any }>,
    // Any nonzero value hides the loading indicator unless preview reports the file is still converting.
    loadingIndicatorDelayMs?: number,
    logoUrl?: string,
    measureRef: Function,
    messages?: StringMap,
    onAnnotator: Function,
    onAnnotatorEvent: Function,
    onAnnotatorUnregister: Function,
    onBeforeNavigate?: (targetFileId: string) => boolean | Promise<boolean>,
    onClose?: Function,
    onComparedAnnotationSelect: (annotation: Annotation, deferScrollToOnload?: boolean) => void,
    onContentInsightsEventReport: Function,
    onDownload: Function,
    onLoad: Function,
    onNavigate: Function,
    onVersionChange: VersionChangeCallback,
    preloadStatus?: 'hit' | 'miss',
    previewExperiences?: {
        [name: string]: TargetingApi,
    },
    previewLibraryVersion: string,
    previewMode?: 'default' | 'shared_file' | 'shared_folder' | 'editable_shared_file' | 'inline_feed',
    previewVersion?: BoxItemVersion,
    // npm path only: URL of the pdfjs worker file, resolved by the consumer's bundler.
    // Passed to box-content-preview in the show() options as `pdfjs.workerSrc`.
    pdfjsWorkerSrc?: string,
    resin?: {
        recordAction?: (data: Object) => void,
    },
    requestInterceptor?: Function,
    responseInterceptor?: Function,
    sharedLink?: string,
    sharedLinkAuth?: 'logged_in' | 'logged_out' | 'na',
    sharedLinkPassword?: string,
    showAnnotations?: boolean,
    showAnnotationsControls?: boolean,
    /** Navigation of the sidebar when the router is disabled, replaces the history and initialEntries props */
    sidebarNavigation?: SidebarNavigation,
    /** Called before the sidebar navigates when the router is disabled, false blocks the navigation */
    sidebarNavigationGuard?: SidebarNavigationGuard,
    /** Called after the sidebar navigates when the router is disabled, not for changes of sidebarNavigation */
    sidebarNavigationHandler?: SidebarNavigationHandler,
    staticHost: string,
    staticPath: string,
    theme?: Theme,
    token: Token,
    useHotkeys: boolean,
    /**
     * Optional render function for custom preview content.
     * When provided, renders custom preview implementation while preserving
     * ContentPreview layout (sidebar, navigation, header).
     *
     * The render function receives a props object with:
     * - fileId: ID of the file being previewed
     * - token: Auth token for API calls
     * - apiHost: Box API endpoint
     * - file: Current file object with full metadata
     * - onError: Optional callback for preview failures - call when content fails to load
     *            Pass error object with optional 'code' property for error categorization
     * - onLoad: Optional callback for successful load - call when content is ready
     *
     * Expected behavior:
     * - Component should call onLoad() when content is successfully rendered
     * - Component should call onError(error) on failures, where error can be:
     *   - Error instance with optional 'code' property
     *   - Object with 'code' and 'message' properties
     * - Component should handle its own loading states and error display
     * - Component should handle its own keyboard shortcuts (ContentPreview hotkeys are disabled)
     * - Component should be memoized/pure for performance
     *
     * @example
     * <ContentPreview
     *   fileId="123"
     *   token={token}
     *   renderCustomPreview={(props) => <MarkdownEditor {...props} />}
     * />
     */
    renderCustomPreview?: (props: ContentPreviewChildProps) => React.Node,
} & ErrorContextProps &
    WithLoggerProps &
    WithAnnotationsProps &
    WithAnnotatorContextProps &
    ContextRouter;

type State = {
    annotationSelection?: ?AnnotationSelection,
    canPrint?: boolean,
    currentFileId?: string,
    error?: ErrorType,
    file?: BoxItem,
    // Navigation of the sidebar when the router is disabled, replaces the MemoryRouter
    internalSidebarNavigation?: SidebarNavigation,
    isLoading: boolean,
    isLoadingDeferred?: boolean,
    isMetadataEditing: boolean,
    isReloadNotificationVisible: boolean,
    isThumbnailSidebarOpen: boolean,
    prevFileIdProp?: string, // the previous value of the "fileId" prop. Needed to implement getDerivedStateFromProps
    prevSidebarNavigationProp?: SidebarNavigation, // the previous value of the "sidebarNavigation" prop
    selectedVersion?: BoxItemVersion,
    startAt?: StartAt,
};

// Emitted by preview's 'load' event
type PreviewTimeMetrics = {
    conversion: number,
    preload?: number,
    rendering: number,
    total: number,
};

// Emitted by preview's 'preview_metric' event
type PreviewMetrics = {
    browser_name: string,
    client_version: string,
    content_type: string, // Sum of all available load times.
    convert_time: number,
    download_response_time: number,
    error?: Object,
    event_name?: string,
    extension: string,
    file_id: string,
    file_info_time: number,
    file_version_id: string,
    full_document_load_time: number,
    locale: string,
    logger_session_id: string,
    rep_type: string,
    timestamp: string,
    value: number,
};

type PreviewLibraryError = {
    error: ErrorType,
};

const startAtTypes: $ReadOnly<{ frame: 'seconds', page: 'pages' }> = {
    frame: 'seconds',
    page: 'pages',
};
const InvalidIdError = new Error('Invalid id for Preview!');
const PREVIEW_LOAD_METRIC_EVENT = 'load';
const MARK_NAME_JS_READY = `${ORIGIN_CONTENT_PREVIEW}_${EVENT_JS_READY}`;
const SCROLL_TO_ANNOTATION_EVENT = 'scrolltoannotation';

mark(MARK_NAME_JS_READY);

const LoadableSidebar = AsyncLoad({
    loader: () => import(/* webpackMode: "lazy", webpackChunkName: "content-sidebar" */ '../content-sidebar'),
});

const EMPTY_COLLECTION = [];

// Flow types an empty object literal as inexact, so it can't be assigned to the exact navigation type
const EMPTY_NAVIGATION: SidebarNavigation = Object.freeze({});

// Navigations without details come from ContentPreview itself (PreviewNavigation), none of them is silent
const NOT_SILENT: SidebarNavigationDetails = Object.freeze({ silent: false });

class ContentPreview extends React.PureComponent<Props, State> {
    id: string;

    props: Props;

    state: State;

    preview: any;

    npmPreviewModule: ?{ Preview: any };

    npmPreviewLoadFailed: boolean = false;

    api: API;

    // Separate from `api` because `api.getFileAPI()` destroys the File API that is fetching the current file.
    prefetchFileAPI: FileAPI;

    // Defines a generic type for ContentSidebar, since an import would interfere with code splitting
    contentSidebar: { current: null | { refresh: Function } } = React.createRef();

    previewBodyRef = React.createRef<HTMLDivElement>();

    previewContextValue = { previewBodyRef: this.previewBodyRef };

    previewContainer: ?HTMLDivElement;

    mouseMoveTimeoutID: TimeoutID;

    rootElement: HTMLElement;

    stagedFile: ?BoxItem;

    previewLibraryLoaded: boolean = false;

    updateVersionToCurrent: ?() => void;

    dynamicOnPreviewLoadAction: ?() => void;

    sidebarOpenUnsavedModal: ?(isOpen: boolean) => void = null;

    pendingNavFileId: ?string = null;

    initialState: State = {
        canPrint: false,
        error: undefined,
        isLoading: true,
        isLoadingDeferred: false,
        isMetadataEditing: false,
        isReloadNotificationVisible: false,
        isThumbnailSidebarOpen: false,
    };

    static defaultProps = {
        apiHost: DEFAULT_HOSTNAME_API,
        appHost: DEFAULT_HOSTNAME_APP,
        autoFocus: false,
        canDownload: true,
        className: '',
        collection: [],
        contentAnswersProps: {},
        contentOpenWithProps: {},
        contentSidebarProps: {},
        enableThumbnailsSidebar: false,
        enableBoundingBoxHighlights: false,
        hasHeader: false,
        hideSidebar: false,
        isComparing: false,
        language: DEFAULT_LOCALE,
        loadingIndicatorDelayMs: 0,
        onAnnotator: noop,
        onAnnotatorEvent: noop,
        onAnnotatorUnregister: noop,
        onComparedAnnotationSelect: noop,
        onContentInsightsEventReport: noop,
        onDownload: noop,
        onError: noop,
        onLoad: noop,
        onNavigate: noop,
        onPreviewDestroy: noop,
        onVersionChange: noop,
        previewLibraryVersion: DEFAULT_PREVIEW_VERSION,
        showAnnotations: false,
        staticHost: DEFAULT_HOSTNAME_STATIC,
        staticPath: DEFAULT_PATH_STATIC_PREVIEW,
        useHotkeys: true,
    };

    /**
     * @property {number}
     */
    fetchFileEndTime: ?number;

    /**
     * @property {number}
     */
    fetchFileStartTime: ?number;

    loadingWasDeferred: boolean;

    // Never resets, so a selection after a file change is still a new seq for a long-lived child.
    annotationSelectionSeq: number;

    /**
     * [constructor]
     *
     * @return {ContentPreview}
     */
    constructor(props: Props) {
        super(props);
        const {
            apiHost,
            cache,
            fileId,
            language,
            loadingIndicatorDelayMs,
            metadataApiHost,
            requestInterceptor,
            responseInterceptor,
            sharedLink,
            sharedLinkPassword,
            sidebarNavigation,
            token,
        } = props;

        this.id = uniqueid('bcpr_');
        this.annotationSelectionSeq = 0;
        this.loadingWasDeferred = false;
        this.api = new API({
            apiHost,
            cache,
            clientName: CLIENT_NAME_CONTENT_PREVIEW,
            language,
            metadataApiHost,
            requestInterceptor,
            responseInterceptor,
            sharedLink,
            sharedLinkPassword,
            token,
            version: CLIENT_VERSION,
        });
        this.prefetchFileAPI = new FileAPI(this.api.options);
        this.state = {
            ...this.initialState,
            ...(loadingIndicatorDelayMs ? { isLoadingDeferred: true } : {}),
            currentFileId: fileId,
            // Like the MemoryRouter starting at "/", the sidebar opens its default panel and ignores defaultView
            internalSidebarNavigation: sidebarNavigation || EMPTY_NAVIGATION,
            // eslint-disable-next-line react/no-unused-state
            prevFileIdProp: fileId,
            // eslint-disable-next-line react/no-unused-state
            prevSidebarNavigationProp: sidebarNavigation,
        };
        const { logger } = props;
        logger.onReadyMetric({
            endMarkName: MARK_NAME_JS_READY,
        });
    }

    /**
     * Cleanup
     *
     * @return {void}
     */
    componentWillUnmount(): void {
        // Don't destroy the cache while unmounting
        this.api.destroy(false);
        this.prefetchFileAPI.destroy();
        this.destroyPreview();
    }

    /**
     * Cleans up the preview instance.
     */
    destroyPreview(shouldReset: boolean = true) {
        const { onPreviewDestroy } = this.props;
        if (this.preview) {
            this.preview.destroy();
            this.preview.removeAllListeners();
            this.preview = undefined;

            onPreviewDestroy(shouldReset);
        }
    }

    /**
     * Ends the current loading session: reset session flag, hide loading state.
     * Call when preview has loaded, errored, or file fetch failed.
     */
    endLoadingSession = (): void => {
        this.loadingWasDeferred = false;
        this.setState({ isLoading: false, isLoadingDeferred: false });
    };

    /**
     * Shows the deferred loading indicator when preview reports a pending conversion.
     */
    revealLoadingIndicator = (): void => {
        if (!this.state.isLoadingDeferred) {
            return;
        }

        this.loadingWasDeferred = true;
        this.setState({ isLoadingDeferred: false });
    };

    /**
     * Destroys api instances with caches
     *
     * @private
     * @return {void}
     */
    clearCache(): void {
        this.api.destroy(true);
        this.resetPrefetchFileAPI();
    }

    /**
     * Cancels in-flight prefetches and starts a new prefetch File API on the current cache
     *
     * @return {void}
     */
    resetPrefetchFileAPI(): void {
        this.prefetchFileAPI.destroy();
        this.prefetchFileAPI = new FileAPI(this.api.options);
    }

    /**
     * Once the component mounts, load Preview assets and fetch file info.
     *
     * @return {void}
     */
    componentDidMount(): void {
        // Always load preview library assets (npm module or CDN script)
        // Even when children are provided, we need assets ready for transitions
        if (this.shouldUseNpmPreview()) {
            this.loadNpmPreview();
        } else {
            this.loadStylesheet();
            this.loadScript();
        }

        const { currentFileId } = this.state;
        this.fetchFile(currentFileId);
        this.focusPreview();
    }

    shouldUseNpmPreview(): boolean {
        return isFeatureEnabled(this.props.features, 'useNpmBoxContentPreview');
    }

    loadNpmPreview = async (): Promise<void> => {
        if (this.npmPreviewModule) {
            return;
        }

        const { loadPreviewModule } = this.props;
        if (!loadPreviewModule) {
            this.onNpmPreviewLoadError('loadPreviewModule is required when useNpmBoxContentPreview is enabled');
            return;
        }

        let previewModule;
        try {
            previewModule = await loadPreviewModule();
        } catch (error) {
            this.onNpmPreviewLoadError(
                `Failed to load the box-content-preview module: ${error?.message || String(error)}`,
            );
            return;
        }

        if (!previewModule.Preview) {
            this.onNpmPreviewLoadError('box-content-preview module has no Preview export');
            return;
        }

        this.npmPreviewModule = previewModule;
        this.loadPreview();
    };

    getNpmPreviewLocation(): { baseURI: string, locale: string, staticBaseURI: string, version: string } {
        const { language, previewLibraryVersion, staticHost, staticPath } = this.props;
        const trailingSlash = staticHost.endsWith('/') ? '' : '/';
        const staticBaseURI = `${staticHost}${trailingSlash}${staticPath}/`;
        return {
            baseURI: `${staticBaseURI}${previewLibraryVersion}/${language}/`,
            locale: language,
            staticBaseURI,
            version: previewLibraryVersion,
        };
    }

    onNpmPreviewLoadError(message: string): void {
        const { onError } = this.props;
        const error = {
            code: ERROR_CODE_UNKNOWN,
            message,
        };
        this.npmPreviewLoadFailed = true;
        this.endLoadingSession();
        this.setState({ error });
        onError(error, ERROR_CODE_UNKNOWN, { error }, ORIGIN_PREVIEW);
    }

    static getDerivedStateFromProps(props: Props, state: State) {
        const { fileId, sidebarNavigation } = props;
        let derivedState = null;

        if (fileId !== state.prevFileIdProp) {
            derivedState = {
                currentFileId: fileId,
                prevFileIdProp: fileId,
            };
        }

        // Host navigated the sidebar, derived in the same render as the file so the sidebar gets both together.
        // Removing the prop keeps the navigation, but is recorded so that the next value of the prop is applied
        if (!isEqual(sidebarNavigation, state.prevSidebarNavigationProp)) {
            derivedState = {
                ...derivedState,
                ...(sidebarNavigation ? { internalSidebarNavigation: sidebarNavigation } : {}),
                prevSidebarNavigationProp: sidebarNavigation,
            };
        }

        return derivedState;
    }

    /**
     * After component updates, load Preview if appropriate.
     *
     * @return {void}
     */
    componentDidUpdate(prevProps: Props, prevState: State): void {
        const { features, previewExperiences, renderCustomPreview, token } = this.props;
        const { features: prevFeatures, previewExperiences: prevPreviewExperiences, token: prevToken } = prevProps;
        const { currentFileId } = this.state;
        const hasFileIdChanged = prevState.currentFileId !== currentFileId;
        const hasTokenChanged = prevToken !== token;
        const haveAdvancedContentInsightsChanged = !isEqual(
            prevFeatures?.advancedContentInsights,
            features?.advancedContentInsights,
        );
        const haveExperiencesChanged = prevPreviewExperiences !== previewExperiences;
        const { loadingIndicatorDelayMs } = this.props;

        if (hasFileIdChanged) {
            this.destroyPreview();
            this.resetPrefetchFileAPI();
            this.loadingWasDeferred = false;
            this.setState({
                annotationSelection: undefined,
                isLoading: true,
                ...(loadingIndicatorDelayMs ? { isLoadingDeferred: true } : {}),
                selectedVersion: undefined,
                startAt: undefined,
            });
            this.fetchFile(currentFileId);
        } else if (this.shouldLoadPreview(prevProps, prevState)) {
            this.destroyPreview(false);
            if (!renderCustomPreview) {
                this.setState({ error: this.npmPreviewLoadFailed ? this.state.error : undefined, isLoading: true });
                this.loadPreview();
            }
        } else if (hasTokenChanged) {
            this.updatePreviewToken();
        }

        // The click that starts comparison writes selectedVersion while isComparing is still
        // false. Drop it so the left pane stays on current when comparison ends.
        if (!prevProps.isComparing && this.props.isComparing && this.state.selectedVersion) {
            this.setState({ selectedVersion: undefined });
        }

        // Comparison can start on an already-open current pane; stamp BCP without reloading.
        const comparisonFlagsChanged =
            !!prevProps.isComparing !== !!this.props.isComparing ||
            !!prevProps.isComparedPreview !== !!this.props.isComparedPreview;
        if (
            comparisonFlagsChanged &&
            this.preview &&
            this.preview.setComparisonMode &&
            !this.shouldLoadPreview(prevProps, prevState)
        ) {
            this.preview.setComparisonMode({
                isComparing: !!(this.props.isComparing || this.props.isComparedPreview),
                isComparedPreview: !!this.props.isComparedPreview,
            });
        }

        if (haveExperiencesChanged && this.preview && this.preview.updateExperiences) {
            this.preview.updateExperiences(previewExperiences);
        }

        if (
            this.preview?.updateContentInsightsOptions &&
            features?.advancedContentInsights &&
            haveAdvancedContentInsightsChanged
        ) {
            this.preview.updateContentInsightsOptions(features?.advancedContentInsights);
        }

        this.updatePreviewComparisonBanner(prevProps, prevState);
    }

    /**
     * Pushes a changed comparisonBanner into an already-shown preview without reloading.
     *
     * @param {Props} prevProps - Previous props
     * @param {State} prevState - Previous state
     */
    updatePreviewComparisonBanner(prevProps: Props, prevState: State) {
        const { comparisonBanner } = this.props;

        if (
            prevProps.comparisonBanner !== comparisonBanner &&
            this.preview &&
            this.preview.options &&
            this.preview.updateComparisonBanner &&
            !this.shouldLoadPreview(prevProps, prevState)
        ) {
            this.preview.options.comparisonBanner = comparisonBanner || {};
            this.preview.updateComparisonBanner();
        }
    }

    /**
     * Updates the access token used by preview library
     *
     * @param {boolean} shouldReload - true if preview should be reloaded
     */
    updatePreviewToken(shouldReload: boolean = false) {
        if (this.preview) {
            this.preview.updateToken(this.props.token, shouldReload);
        }
    }

    /**
     * Returns the version this instance previews.
     *
     * When isComparing is true (the main pane while comparedVersion is set), this ignores
     * state.selectedVersion and returns previewVersion. Unset previewVersion means the
     * file's current version. The compared pane is a separate instance with isComparing
     * false and previewVersion set to comparedVersion, so it uses the branch below.
     *
     * @param {Props} props - Props to derive the version from
     * @param {State} state - State to derive the version from
     * @return {BoxItemVersion | void}
     */
    getVersionToPreview(props: Props = this.props, state: State = this.state): ?BoxItemVersion {
        const { isComparing, previewVersion } = props;
        return isComparing ? previewVersion : state.selectedVersion || previewVersion;
    }

    /**
     * Returns whether or not preview should be loaded.
     *
     * @param {Props} prevProps - Previous props
     * @param {State} prevState - Previous state
     * @return {boolean}
     */
    shouldLoadPreview(prevProps: Props, prevState: State): boolean {
        const { file }: State = this.state;
        const { file: prevFile }: State = prevState;
        const prevSelectedVersionId = getProp(this.getVersionToPreview(prevProps, prevState), 'id');
        const selectedVersionId = getProp(this.getVersionToPreview(), 'id');
        const prevFileVersionId = getProp(prevFile, 'file_version.id');
        const fileVersionId = getProp(file, 'file_version.id');
        let loadPreview = false;

        // Check if preview library just became available and we haven't loaded preview yet
        // This handles cases where library loads asynchronously after file is already set
        if (!this.previewLibraryLoaded && this.isPreviewLibraryLoaded() && file && !this.preview) {
            this.previewLibraryLoaded = true;
            return true;
        }

        if (selectedVersionId !== prevSelectedVersionId) {
            const isPreviousCurrent = fileVersionId === prevSelectedVersionId || !prevSelectedVersionId;
            const isSelectedCurrent = fileVersionId === selectedVersionId || !selectedVersionId;

            // Load preview if the user has selected a non-current version of the file
            loadPreview = !isPreviousCurrent || !isSelectedCurrent;
        } else if (fileVersionId && prevFileVersionId) {
            // Load preview if the file's current version ID has changed
            loadPreview = fileVersionId !== prevFileVersionId;
        } else {
            // Load preview if file object has newly been populated in state
            loadPreview = !prevFile && !!file;
        }

        return loadPreview;
    }

    /**
     * Returns preview asset urls
     *
     * @return {string} base url
     */
    getBasePath(asset: string): string {
        const { staticHost, staticPath, language, previewLibraryVersion }: Props = this.props;
        const path: string = `${staticPath}/${previewLibraryVersion}/${language}/${asset}`;
        const suffix: string = staticHost.endsWith('/') ? path : `/${path}`;
        return `${staticHost}${suffix}`;
    }

    /**
     * Determines if preview assets are loaded
     *
     * @return {boolean} true if preview is loaded
     */
    isPreviewLibraryLoaded(): boolean {
        if (this.shouldUseNpmPreview()) {
            return !!this.npmPreviewModule;
        }
        return !!global.Box && !!global.Box.Preview;
    }

    /**
     * Loads external css by appending a <link> element
     *
     * @return {void}
     */
    loadStylesheet(): void {
        const { head } = document;
        const url: string = this.getBasePath('preview.css');

        if (!head || head.querySelector(`link[rel="stylesheet"][href="${url}"]`)) {
            return;
        }

        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.type = 'text/css';
        link.href = url;
        head.appendChild(link);
    }

    /**
     * Loads external script by appending a <script> element
     *
     * @return {void}
     */
    loadScript(): void {
        const { head } = document;
        const url: string = this.getBasePath('preview.js');

        if (!head || this.isPreviewLibraryLoaded()) {
            return;
        }

        const previewScript = head.querySelector(`script[src="${url}"]`);
        if (previewScript) {
            return;
        }

        const script = document.createElement('script');
        script.src = url;
        script.addEventListener('load', this.loadPreview);
        head.appendChild(script);
    }

    /**
     * Focuses the preview on load.
     *
     * @return {void}
     */
    focusPreview() {
        const { autoFocus, getInnerRef }: Props = this.props;
        if (autoFocus && !isInputElement(document.activeElement)) {
            focus(getInnerRef());
        }
    }

    /**
     * Updates preview cache and prefetches a file
     *
     * @param {BoxItem} file - file to prefetch
     * @return {void}
     */
    updatePreviewCacheAndPrefetch(file: BoxItem, token: Token): void {
        if (!this.preview || !file || !file.id) {
            return;
        }

        this.preview.updateFileCache([file]);
        this.preview.prefetch({ fileId: file.id, token });
    }

    /**
     * Gets the file id
     *
     * @param {string|BoxItem} file - box file or file id
     * @return {string} file id
     */
    getFileId(file?: string | BoxItem): string {
        if (typeof file === 'string') {
            return file;
        }

        if (typeof file === 'object' && !!file.id) {
            return file.id;
        }

        throw InvalidIdError;
    }

    /**
     * Prefetches the next few preview files if any
     *
     * @param {Array<string|BoxItem>} files - files to prefetch
     * @return {void}
     */
    async prefetch(files: Array<string | BoxItem>): Promise<void> {
        const { token }: Props = this.props;
        const { prefetchFileAPI } = this;
        const typedIds: string[] = files.map(file => getTypedFileId(this.getFileId(file)));
        await TokenService.cacheTokens(typedIds, token);
        if (prefetchFileAPI !== this.prefetchFileAPI || prefetchFileAPI.isDestroyed()) {
            return;
        }
        files.forEach(file => {
            const fileId = this.getFileId(file);
            prefetchFileAPI.getFile(fileId, noop, noop, this.getFetchFileOptions({ refreshCache: false }));
        });
    }

    /**
     * Calculates the total file fetch time
     *
     * @return {number} the total fetch time
     */
    getTotalFileFetchTime(): number {
        if (!this.fetchFileStartTime || !this.fetchFileEndTime) {
            return 0;
        }

        return Math.round(this.fetchFileEndTime - this.fetchFileStartTime);
    }

    /**
     * Handler for 'preview_error' preview event
     *
     * @param {PreviewLibraryError} previewError - the error data emitted from preview
     * @return {void}
     */
    onPreviewError = ({ error, ...rest }: PreviewLibraryError): void => {
        const { code = ERROR_CODE_UNKNOWN } = error;
        const { onError } = this.props;

        this.endLoadingSession();
        this.setState({ isThumbnailSidebarOpen: false });

        onError(
            error,
            code,
            {
                ...rest,
                error,
            },
            ORIGIN_PREVIEW,
        );
    };

    /**
     * Event handler 'preview_metric' which also adds in the file fetch time if it's a load event
     *
     * @param {Object} previewMetrics - the object emitted by 'preview_metric'
     * @return {void}
     */
    onPreviewMetric = (previewMetrics: PreviewMetrics): void => {
        const { logger } = this.props;
        const { event_name } = previewMetrics;
        let metrics = {
            ...previewMetrics,
        };

        // We need to add in the total file fetch time to the file_info_time and value (total)
        // as preview does not do the files call
        if (event_name === PREVIEW_LOAD_METRIC_EVENT) {
            const totalFetchFileTime = this.getTotalFileFetchTime();
            const totalTime = (previewMetrics.value || 0) + totalFetchFileTime;

            // If an unnatural load time occurs or is invalid, don't log a load event
            if (!totalTime) {
                return;
            }

            metrics = {
                ...previewMetrics,
                file_info_time: totalFetchFileTime,
                value: totalTime,
            };
        }

        logger.onPreviewMetric(metrics);
    };

    /**
     * Adds in the file fetch time to the preview metrics
     *
     * @param {Object} previewTimeMetrics - the preview time metrics
     * @return {Object} the preview time metrics merged with the files call time
     */
    addFetchFileTimeToPreviewMetrics(previewTimeMetrics: PreviewTimeMetrics): PreviewTimeMetrics {
        const totalFetchFileTime = this.getTotalFileFetchTime();
        const { rendering, conversion, preload } = previewTimeMetrics;

        // We need to add in the total file fetch time to the rendering and total as preview
        // does not do the files call. In the case the file is in the process of
        // being converted, we need to add to conversion instead of the render
        let totalConversion = conversion;
        let totalRendering = rendering;
        let totalPreload = preload;
        if (conversion) {
            totalConversion += totalFetchFileTime;
        } else {
            totalRendering += totalFetchFileTime;
        }

        if (totalPreload) {
            // Preload is optional, depending on file type
            totalPreload += totalFetchFileTime;
        }

        const previewMetrics = {
            conversion: totalConversion,
            rendering: totalRendering,
            total: totalRendering + totalConversion,
            preload: totalPreload,
        };

        return previewMetrics;
    }

    /**
     * onLoad function for preview
     *
     * @return {void}
     */
    onPreviewLoad = (data: Object): void => {
        const { onLoad, collection }: Props = this.props;
        const currentIndex = this.getFileIndex();
        const filesToPrefetch = collection.slice(currentIndex + 1, currentIndex + 5);
        const previewTimeMetrics = getProp(data, 'metrics.time');
        let loadData = data;

        if (previewTimeMetrics) {
            const totalPreviewMetrics = this.addFetchFileTimeToPreviewMetrics(previewTimeMetrics);
            loadData = {
                ...loadData,
                metrics: {
                    ...loadData.metrics,
                    time: totalPreviewMetrics,
                },
            };
        }

        onLoad(loadData);

        this.endLoadingSession();
        this.focusPreview();

        if (this.preview && filesToPrefetch.length) {
            this.prefetch(filesToPrefetch);
        }

        this.handleCanPrint();

        if (this.dynamicOnPreviewLoadAction) {
            this.dynamicOnPreviewLoadAction();
        }
    };

    /**
     * Returns whether file can be downloaded based on file properties, permissions, and user-defined options.
     *
     * @return {boolean}
     */
    canDownload(): boolean {
        const { canDownload }: Props = this.props;
        const { file }: State = this.state;
        const isFileDownloadable =
            getProp(file, 'permissions.can_download', false) && getProp(file, 'is_download_available', false);
        return isFileDownloadable && !!canDownload;
    }

    /**
     * Returns whether file can be annotated based on permissions
     *
     * @return {boolean}
     */
    canAnnotate(): boolean {
        const { showAnnotations }: Props = this.props;
        const { file }: State = this.state;
        const isFileAnnotatable = getProp(file, 'permissions.can_annotate', false);
        return !!showAnnotations && isFileAnnotatable;
    }

    /**
     * Returns whether a preview should render annotations based on permissions
     *
     * @return {boolean}
     */
    canViewAnnotations(): boolean {
        const { showAnnotations }: Props = this.props;
        const { file }: State = this.state;
        const hasViewAllPermissions = getProp(file, 'permissions.can_view_annotations_all', false);
        const hasViewSelfPermissions = getProp(file, 'permissions.can_view_annotations_self', false);
        return !!showAnnotations && (this.canAnnotate() || hasViewAllPermissions || hasViewSelfPermissions);
    }

    handleCanPrint() {
        const preview = this.getPreview();
        this.setState({ canPrint: !!preview && (!preview.canPrint || preview.canPrint()) });
    }

    /**
     * Loads preview in the component using the preview library.
     *
     * @return {void}
     */
    loadPreview = async (): Promise<void> => {
        const {
            accessPattern,
            advancedContentInsights, // will be removed once preview package will be updated to utilize feature flip for ACI
            annotatorState: { activeAnnotationId } = {},
            clientName,
            renderCustomPreview,
            enableThumbnailsSidebar,
            enableBoundingBoxHighlights,
            features,
            fileOptions,
            comparedSlotRef,
            isComparing,
            isComparedPreview,
            onAnnotatorEvent,
            onAnnotator,
            onContentInsightsEventReport,
            preloadStatus,
            previewExperiences,
            previewMode,
            previewVersion,
            sharedLinkAuth,
            showAnnotationsControls,
            token: tokenOrTokenFunction,
            ...rest
        }: Props = this.props;
        const { file, startAt }: State = this.state;
        const versionToPreview = this.getVersionToPreview();

        // Early return: Box.Preview initialization not needed when using custom render function.
        // Custom content will be rendered directly in the Measure block (see render method)
        if (renderCustomPreview) {
            return;
        }

        this.previewLibraryLoaded = this.isPreviewLibraryLoaded();

        if (!this.previewLibraryLoaded || !file || !tokenOrTokenFunction) {
            return;
        }

        const fileId = this.getFileId(file);

        if (fileId !== this.state.currentFileId) {
            return;
        }

        const fileOpts = { ...fileOptions };
        const token = typedId => TokenService.getReadTokens(typedId, tokenOrTokenFunction);

        if (versionToPreview) {
            setProp(fileOpts, [fileId, 'fileVersionId'], versionToPreview.id);
            setProp(fileOpts, [fileId, 'currentFileVersionId'], getProp(file, 'file_version.id'));
        }

        if (activeAnnotationId) {
            setProp(fileOpts, [fileId, 'annotations', 'activeId'], activeAnnotationId);
        }

        if (startAt) {
            setProp(fileOpts, [fileId, 'startAt'], startAt);
        }

        const previewOptions = {
            accessPattern,
            advancedContentInsights, // will be removed once preview package will be updated to utilize feature flip for ACI
            clientName,
            container: `#${this.id} .bcpr-content`,
            enableBoundingBoxHighlights,
            enableThumbnailsSidebar,
            features,
            fileOptions: fileOpts,
            header: 'none',
            headerElement: `#${this.id} .bcpr-PreviewHeader`,
            isComparing: !!(isComparing || isComparedPreview),
            isComparedPreview: !!isComparedPreview,
            experiences: previewExperiences,
            preloadStatus,
            previewMode,
            sharedLinkAuth,
            showAnnotations: this.canViewAnnotations(),
            showAnnotationsControls,
            showDownload: this.canDownload(),
            showLoading: false,
            showProgress: false,
            skipServerUpdate: true,
            useHotkeys: false,
            ...(this.npmPreviewModule && this.props.pdfjsWorkerSrc
                ? { pdfjs: { workerSrc: this.props.pdfjsWorkerSrc } }
                : {}),
            ...(this.npmPreviewModule ? { location: this.getNpmPreviewLocation() } : {}),
        };

        const Preview =
            this.shouldUseNpmPreview() && this.npmPreviewModule ? this.npmPreviewModule.Preview : global.Box.Preview;
        this.preview = new Preview();
        this.preview.addListener('load', this.onPreviewLoad);
        this.preview.addListener('mediaEndPlayNext', this.navigateRight);
        this.preview.addListener('preload', this.endLoadingSession);
        this.preview.addListener('conversionpending', this.revealLoadingIndicator);

        this.preview.addListener('preview_error', this.onPreviewError);
        this.preview.addListener('preview_metric', this.onPreviewMetric);
        this.preview.addListener('thumbnailsOpen', () => this.setState({ isThumbnailSidebarOpen: true }));
        this.preview.addListener('thumbnailsClose', () => this.setState({ isThumbnailSidebarOpen: false }));

        if (showAnnotationsControls || (this.canViewAnnotations() && !isComparedPreview)) {
            this.preview.addListener('annotator_create', onAnnotator);
        }

        this.preview.updateFileCache([file]);
        this.preview.show(file.id, token, {
            ...previewOptions,
            ...omit(rest, Object.keys(previewOptions)),
            annotatorToken: typeof tokenOrTokenFunction === 'function' ? tokenOrTokenFunction : undefined,
        });
        if (advancedContentInsights) {
            this.preview.addListener('advanced_insights_report', onContentInsightsEventReport);
        }
        if (startAt) {
            this.setState({ startAt: undefined });
        }
    };

    /**
     * Updates preview file from temporary staged file.
     *
     * @return {void}
     */
    loadFileFromStage = () => {
        if (this.stagedFile) {
            this.setState({ ...this.initialState, file: this.stagedFile }, () => {
                this.stagedFile = undefined;
            });
        }
    };

    /**
     * Removes the reload notification
     *
     * @return {void}
     */
    closeReloadNotification = () => {
        this.setState({ isReloadNotificationVisible: false });
    };

    /**
     * Tells the preview to resize
     *
     * @return {void}
     */
    onResize = (): void => {
        if (this.preview && this.preview.getCurrentViewer()) {
            this.preview.resize();
        }
    };

    /**
     * File fetch success callback
     *
     * @param {Object} file - Box file
     * @return {void}
     */
    fetchFileSuccessCallback = (file: BoxItem): void => {
        this.fetchFileEndTime = performance.now();

        if (this.npmPreviewLoadFailed) {
            this.setState({ file });
            return;
        }

        const { file: currentFile }: State = this.state;
        const isExistingFile = currentFile ? currentFile.id === file.id : false;
        const isWatermarked = getProp(file, 'watermark_info.is_watermarked', false);

        // If the file is watermarked or if its a new file, then update the state
        // In this case preview should reload without prompting the user
        if (isWatermarked || !isExistingFile) {
            const isDeferred = this.props.loadingIndicatorDelayMs && !this.loadingWasDeferred;
            this.setState({
                ...this.initialState,
                file,
                ...(isDeferred ? { isLoadingDeferred: true } : {}),
            });
            // $FlowFixMe file version and sha1 should exist at this point
        } else if (currentFile.file_version.sha1 !== file.file_version.sha1) {
            // If we are already prevewing the file that got updated then show the
            // user a notification to reload the file only if its sha1 changed
            this.stagedFile = file;
            this.setState({
                ...this.initialState,
                isReloadNotificationVisible: true,
            });
        }
    };

    /**
     * File fetch error callback
     *
     * @return {void}
     */
    fetchFileErrorCallback = (fileError: ElementsXhrError, code: string): void => {
        const { onError } = this.props;
        const errorCode = fileError.code || code;
        const error = {
            code: errorCode,
            message: fileError.message,
        };
        this.endLoadingSession();
        this.setState({ error, file: undefined });
        onError(fileError, errorCode, {
            error: fileError,
        });
    };

    /**
     * Fetches a file
     *
     * @param {string} id file id
     * @param {Function|void} [successCallback] - Callback after file is fetched
     * @param {Function|void} [errorCallback] - Callback after error
     * @param {Object|void} [fetchOptions] - Fetch options
     * @return {void}
     */
    fetchFile(
        id: ?string,
        successCallback?: Function,
        errorCallback?: Function,
        fetchOptions: RequestOptions = {},
    ): void {
        if (!id) {
            return;
        }

        this.fetchFileStartTime = performance.now();
        this.fetchFileEndTime = null;

        this.api
            .getFileAPI()
            .getFile(
                id,
                successCallback || this.fetchFileSuccessCallback,
                errorCallback || this.fetchFileErrorCallback,
                this.getFetchFileOptions(fetchOptions),
            );
    }

    /**
     * Adds the preview fields and rep hints to file fetch options
     *
     * @param {Object} fetchOptions - Fetch options
     * @return {Object} fetch options for getFile
     */
    getFetchFileOptions(fetchOptions: RequestOptions = {}): RequestOptions {
        const { features }: Props = this.props;
        const repHints = isFeatureEnabled(features, 'audioPlayerV2.enabled') ? X_REP_HINT_WAVEFORM : '';

        return {
            ...fetchOptions,
            fields: PREVIEW_FIELDS_TO_FETCH,
            ...(repHints ? { repHints } : {}),
        };
    }

    /**
     * Returns the preview instance
     *
     * @return {Preview} current instance of preview
     */
    getPreview = (): any => {
        const { file }: State = this.state;
        if (!this.preview || !file) {
            return null;
        }

        return this.preview;
    };

    /**
     * Returns the viewer instance being used by preview.
     * This will let child components access the viewers.
     *
     * @return {Viewer} current instance of the preview viewer
     */
    getViewer = (): any => {
        const preview = this.getPreview();
        const viewer = preview ? preview.getCurrentViewer() : null;
        return viewer && viewer.isLoaded() && !viewer.isDestroyed() ? viewer : null;
    };

    /**
     * Finds the index of current file inside the collection
     *
     * @return {number} -1 if not indexed
     */
    getFileIndex() {
        const { currentFileId }: State = this.state;
        const { collection }: Props = this.props;
        if (!currentFileId || collection.length < 2) {
            return -1;
        }

        return collection.findIndex(item => {
            if (typeof item === 'string') {
                return item === currentFileId;
            }

            return item.id === currentFileId;
        });
    }

    handleNavigateWithGuard(fileId: string) {
        const { onBeforeNavigate, onNavigate }: Props = this.props;

        const doNavigate = () => {
            this.setState(
                {
                    currentFileId: fileId,
                },
                () => {
                    // Execute navigation callback
                    onNavigate(fileId);
                },
            );
        };

        // Call onBeforeNavigate if provided, and cancel if it returns false
        if (onBeforeNavigate) {
            try {
                const result = onBeforeNavigate(fileId);

                // Handle both sync and async guards
                if (result instanceof Promise) {
                    result
                        .then(canNavigate => {
                            if (canNavigate) {
                                doNavigate();
                            }
                        })
                        .catch(() => {
                            // If guard throws error, cancel navigation
                        });
                } else if (result) {
                    doNavigate();
                }
                // If result is false, navigation is cancelled
            } catch (error) {
                // If guard throws error synchronously, cancel navigation
            }
        } else {
            doNavigate();
        }
    }

    /**
     * Shows a preview of a file at the specified index in the current collection.
     * Calls onBeforeNavigate if provided, and cancels navigation if it returns false.
     *
     * @public
     * @param {number} index - Index of file to preview
     * @return {void}
     */
    navigateToIndex(index: number) {
        const { collection, contentSidebarProps }: Props = this.props;
        const { isMetadataEditing } = this.state;
        const { length } = collection;
        if (length < 2 || index < 0 || index > length - 1) {
            return;
        }

        const fileOrId = collection[index];
        const fileId = typeof fileOrId === 'object' ? fileOrId.id || '' : fileOrId;

        // Internal guard: delegate to sidebar's unsaved changes modal when editing
        if (
            isMetadataEditing &&
            this.sidebarOpenUnsavedModal &&
            isFeatureEnabled(contentSidebarProps.features, 'metadata.confidenceScore.enabled')
        ) {
            this.pendingNavFileId = fileId;
            this.sidebarOpenUnsavedModal(true);
            return;
        }

        this.handleNavigateWithGuard(fileId);
    }

    /**
     * Shows a preview of the previous file.
     *
     * @public
     * @return {void}
     */
    navigateLeft = () => {
        if (this.props.isComparing) {
            return;
        }

        const currentIndex = this.getFileIndex();
        const newIndex = currentIndex === 0 ? 0 : currentIndex - 1;
        if (newIndex !== currentIndex) {
            this.navigateToIndex(newIndex);
        }
    };

    /**
     * Shows a preview of the next file.
     *
     * @public
     * @return {void}
     */
    navigateRight = () => {
        const { collection, isComparing }: Props = this.props;
        if (isComparing) {
            return;
        }

        const currentIndex = this.getFileIndex();
        const newIndex = currentIndex === collection.length - 1 ? collection.length - 1 : currentIndex + 1;
        if (newIndex !== currentIndex) {
            this.navigateToIndex(newIndex);
        }
    };

    /**
     * Downloads file.
     *
     * @public
     * @return {void}
     */
    download = () => {
        const { onDownload }: Props = this.props;
        const { file }: State = this.state;
        if (this.preview) {
            this.preview.download();
            onDownload(cloneDeep(file));
        }
    };

    /**
     * Prints file.
     *
     * @public
     * @return {void}
     */
    print = () => {
        if (this.preview) {
            this.preview.print();
        }
    };

    /**
     * Mouse move handler that is throttled and show
     * the navigation arrows if applicable.
     *
     * @return {void}
     */
    onMouseMove = throttle(() => {
        const viewer = this.getViewer();
        const isPreviewing = !!viewer;
        const CLASS_NAVIGATION_VISIBILITY = 'bcpr-nav-is-visible';

        clearTimeout(this.mouseMoveTimeoutID);

        if (!this.previewContainer) {
            return;
        }

        // Always assume that navigation arrows will be hidden
        this.previewContainer.classList.remove(CLASS_NAVIGATION_VISIBILITY);

        // Only show it if either we aren't previewing or if we are then the viewer
        // is not blocking the show. If we are previewing then the viewer may choose
        // to not allow navigation arrows. This is mostly useful for videos since the
        // navigation arrows may interfere with the settings menu inside video player.
        if (this.previewContainer && (!isPreviewing || viewer.allowNavigationArrows())) {
            this.previewContainer.classList.add(CLASS_NAVIGATION_VISIBILITY);
        }

        this.mouseMoveTimeoutID = setTimeout(() => {
            if (this.previewContainer) {
                this.previewContainer.classList.remove(CLASS_NAVIGATION_VISIBILITY);
            }
        }, 1500);
    }, 1000);

    /**
     * Keyboard events
     *
     * @return {void}
     */
    onKeyDown = (event: SyntheticKeyboardEvent<HTMLElement>) => {
        const { isComparing, useHotkeys, renderCustomPreview }: Props = this.props;

        // Skip ContentPreview hotkeys when custom content is provided to prevent conflicts.
        // Custom components must implement their own keyboard shortcuts (arrow navigation, etc)
        // as ContentPreview's default handlers only work with Box.Preview viewer.
        if (!useHotkeys || renderCustomPreview) {
            return;
        }

        let consumed = false;
        const key = decode(event);
        const viewer = this.getViewer();

        // If focus was on an input or if the viewer doesn't exist
        // then don't bother doing anything further
        if (!key || !viewer || isInputElement(event.target)) {
            return;
        }

        if (typeof viewer.onKeydown === 'function') {
            consumed = !!viewer.onKeydown(key, event.nativeEvent);
        }

        if (!consumed) {
            switch (key) {
                case 'ArrowLeft':
                    if (!isComparing) {
                        this.navigateLeft();
                        consumed = true;
                    }
                    break;
                case 'ArrowRight':
                    if (!isComparing) {
                        this.navigateRight();
                        consumed = true;
                    }
                    break;
                default:
                // no-op
            }
        }

        if (consumed) {
            event.preventDefault();
            event.stopPropagation();
        }
    };

    /**
     * Handles version change events
     *
     * @param {string} [version] - The version that is now previewed
     * @param {object} [additionalVersionInfo] - extra info about the version
     */
    onVersionChange = (version?: BoxItemVersion, additionalVersionInfo: AdditionalVersionInfo = {}): void => {
        const { isComparing, onVersionChange }: Props = this.props;
        const { currentVersionId, triggeredBy } = additionalVersionInfo;
        this.updateVersionToCurrent = additionalVersionInfo.updateVersionToCurrent;

        // Back to Current version would close compare. Other-version threads still update the compared pane.
        const isBackToCurrentVersion = !version || version.id === currentVersionId;
        if (!(isComparing && triggeredBy === 'annotation' && isBackToCurrentVersion)) {
            onVersionChange(version, additionalVersionInfo);
        }
        // While comparing, the left pane stays on the current version.
        if (!isComparing) {
            this.setState({
                selectedVersion: version,
            });
        }
    };

    emitScrollToAnnotation = (id: string, target: Target) => {
        const newViewer = this.getViewer();
        // $FlowFixMe - Flow doesn't support optional chaining with method calls
        newViewer?.emit(SCROLL_TO_ANNOTATION_EVENT, { id, target });
    };

    /**
     * Handles scrolling to a frame-based annotation by waiting for video player to load first
     *
     * @param {string} id - The annotation ID
     * @param {object} target - The annotation target
     * @return {void}
     */
    scrollToFrameAnnotation = (id: string, target: Target): void => {
        // $FlowFixMe: querySelector('video') returns an HTMLVideoElement
        const videoPlayer: HTMLVideoElement = document.querySelector('.bp-media-container video');
        if (!videoPlayer) {
            this.dynamicOnPreviewLoadAction = null;
            return;
        }

        const videoReadyToScroll = videoPlayer.readyState === 4;
        if (videoReadyToScroll) {
            this.emitScrollToAnnotation(id, target);
            return;
        }
        const handleLoadedData = () => {
            this.emitScrollToAnnotation(id, target);
            videoPlayer.removeEventListener('loadeddata', handleLoadedData);
        };
        videoPlayer.addEventListener('loadeddata', handleLoadedData);
    };

    handleAnnotationSelect = (annotation: Annotation, deferScrollToOnload: boolean = false) => {
        const { file_version, id, target } = annotation;
        const { isComparing, onComparedAnnotationSelect }: Props = this.props;
        const { location = {} } = target;
        const { file } = this.state;
        const annotationFileVersionId = getProp(file_version, 'id');
        const currentFileVersionId = getProp(file, 'file_version.id');
        const currentPreviewFileVersionId = getProp(this.getVersionToPreview(), 'id', currentFileVersionId);
        const unit = startAtTypes[location.type];
        const viewer = this.getViewer();
        const isOtherVersion = !!annotationFileVersionId && annotationFileVersionId !== currentPreviewFileVersionId;

        // Other-version clicks go to the compared pane.
        if (isComparing && isOtherVersion) {
            onComparedAnnotationSelect(annotation, deferScrollToOnload);
            return;
        }

        if (this.props.renderCustomPreview) {
            this.annotationSelectionSeq += 1;
            this.setState({ annotationSelection: { annotation, seq: this.annotationSelectionSeq } });
        }

        if (unit && isOtherVersion) {
            // Frame.value is milliseconds; Preview SDK startAt expects seconds for video.
            const value = location.type === 'frame' ? convertTimestampToSeconds(location.value) : location.value;
            this.setState({
                startAt: {
                    unit,
                    value,
                },
            });
        }

        if (viewer && !deferScrollToOnload) {
            viewer.emit(SCROLL_TO_ANNOTATION_EVENT, { id, target });
        } else if (viewer && deferScrollToOnload) {
            this.dynamicOnPreviewLoadAction = () => {
                if (target?.location?.type === 'frame') {
                    this.scrollToFrameAnnotation(id, target);
                } else {
                    const newViewer = this.getViewer();
                    // $FlowFixMe - Flow doesn't support optional chaining with method calls
                    newViewer?.emit(SCROLL_TO_ANNOTATION_EVENT, { id, target });
                }
                this.dynamicOnPreviewLoadAction = null;
            };
        }
    };

    /**
     * Starts the next preview load at a comment's timestamp. The sidebar switches to the comment's
     * version, and that load reads startAt.
     *
     * @param {number} startMs - Comment timestamp in milliseconds
     * @return {void}
     */
    handleCommentVersionSelect = ({ startMs }: { startMs: number }): void => {
        // While comparing, the other version opens in the compared pane, which this startAt does not reach.
        if (this.props.isComparing) {
            return;
        }

        this.setState({
            startAt: {
                unit: startAtTypes.frame,
                value: convertTimestampToSeconds(startMs),
            },
        });
    };

    /**
     * Holds the reference the preview container
     *
     * @return {void}
     */
    containerRef = (container: ?HTMLDivElement) => {
        this.previewContainer = container;
    };

    /**
     * Refreshes the content sidebar panel
     *
     * @return {void}
     */
    refreshSidebar(): void {
        const { current: contentSidebar } = this.contentSidebar;

        if (contentSidebar) {
            contentSidebar.refresh();
        }
    }

    onMetadataEditingStateChange = (isEditing: boolean) => {
        this.setState({ isMetadataEditing: isEditing });
    };

    registerOpenWarningModalCallback = (fn: (isOpen: boolean) => void) => {
        this.sidebarOpenUnsavedModal = fn;
    };

    onWarningModalDiscard = () => {
        const fileId = this.pendingNavFileId;
        this.pendingNavFileId = null;
        if (fileId != null) {
            this.handleNavigateWithGuard(fileId);
        }
    };

    onWarningModalClose = () => {
        this.pendingNavFileId = null;
    };

    /**
     * Navigates the sidebar when the router is disabled, the counterpart of history.push and history.replace
     *
     * @param navigation - The new navigation of the sidebar
     * @param replace - Whether the host should replace the current navigation instead of adding a new one
     * @param details - Whether the sidebar made the navigation on its own (silent)
     */
    internalSidebarNavigationHandler: SidebarNavigationHandler = (navigation, replace, details = NOT_SILENT) => {
        const { sidebarNavigationHandler } = this.props;

        this.setState({ internalSidebarNavigation: navigation });

        if (sidebarNavigationHandler) {
            sidebarNavigationHandler(navigation, replace, details);
        }
    };

    /**
     * Fetches a thumbnail for the page given
     *
     * @return {Promise|null} - promise resolves with the image HTMLElement or null if generation is in progress
     */
    getThumbnail = (pageNumber: ?number): Promise<HTMLElement> | null => {
        const preview = this.getPreview();
        if (preview && preview.viewer) {
            return preview.viewer.getThumbnail(pageNumber);
        }

        return null;
    };

    /**
     * Renders the file preview
     *
     * @inheritdoc
     * @return {Element}
     */
    render() {
        const {
            apiHost,
            collection,
            token,
            language,
            messages,
            metadataApiHost,
            className,
            contentAnswersProps,
            contentOpenWithProps,
            contentSidebarProps,
            features,
            hasHeader,
            hasProviders,
            hideSidebar,
            comparedSlotRef,
            isComparing,
            history,
            isLarge,
            isVeryLarge,
            logoUrl,
            onClose,
            measureRef,
            sharedLink,
            sharedLinkPassword,
            requestInterceptor,
            resin,
            responseInterceptor,
            sidebarNavigationGuard,
            theme,
        }: Props = this.props;

        const {
            canPrint,
            currentFileId,
            error,
            file,
            internalSidebarNavigation,
            isLoading,
            isLoadingDeferred,
            isReloadNotificationVisible,
            isThumbnailSidebarOpen,
        }: State = this.state;

        const isRouterDisabled = isFeatureEnabled(features, 'routerDisabled.value');
        const hostOnEditingStateChange = contentSidebarProps.metadataSidebarProps?.onEditingStateChange;
        const mergedContentSidebarProps = {
            ...contentSidebarProps,
            // Without the router of ContentPreview, the sidebar can't use the router either
            ...(isRouterDisabled
                ? { features: { ...contentSidebarProps.features, routerDisabled: { value: true } } }
                : {}),
            metadataSidebarProps: {
                ...contentSidebarProps.metadataSidebarProps,
                onEditingStateChange: (isEditing: boolean) => {
                    this.onMetadataEditingStateChange(isEditing);
                    hostOnEditingStateChange?.(isEditing);
                },
                registerOpenWarningModalCallback: this.registerOpenWarningModalCallback,
                onWarningModalDiscard: this.onWarningModalDiscard,
                onWarningModalClose: this.onWarningModalClose,
            },
        };

        const styleClassName = classNames(
            'be bcpr',
            {
                'bcpr-thumbnails-open': isThumbnailSidebarOpen,
            },
            className,
        );

        if (!currentFileId) {
            return null;
        }

        const errorCode = getProp(error, 'code');
        const currentExtension = getProp(file, 'id') === currentFileId ? getProp(file, 'extension') : '';
        const currentVersionId = getProp(file, 'file_version.id');
        const versionToPreview = this.getVersionToPreview();
        const selectedVersionId = getProp(versionToPreview, 'id', currentVersionId);
        const onHeaderClose = currentVersionId === selectedVersionId ? onClose : this.updateVersionToCurrent;

        /* eslint-disable jsx-a11y/no-static-element-interactions */
        /* eslint-disable jsx-a11y/no-noninteractive-tabindex */
        return (
            <Internationalize language={language} messages={messages}>
                <APIContext.Provider value={(this.api: API)}>
                    <PreviewContext.Provider value={this.previewContextValue}>
                        <Providers hasProviders={hasProviders}>
                            <div
                                id={this.id}
                                className={styleClassName}
                                ref={measureRef}
                                onKeyDown={this.onKeyDown}
                                tabIndex={0}
                            >
                                <ThemingStyles theme={theme} />
                                {hasHeader && (
                                    <PreviewHeader
                                        file={file}
                                        logoUrl={logoUrl}
                                        token={token}
                                        onClose={onHeaderClose}
                                        onPrint={this.print}
                                        canDownload={this.canDownload()}
                                        canPrint={canPrint}
                                        onDownload={this.download}
                                        contentAnswersProps={contentAnswersProps}
                                        contentOpenWithProps={contentOpenWithProps}
                                        canAnnotate={this.canAnnotate()}
                                        selectedVersion={versionToPreview}
                                    />
                                )}
                                <div
                                    className={classNames('bcpr-body', {
                                        'bcpr-body--comparing': isComparing,
                                    })}
                                    ref={this.previewBodyRef}
                                >
                                    <div
                                        className="bcpr-container"
                                        onMouseMove={this.onMouseMove}
                                        ref={this.containerRef}
                                    >
                                        {file && (
                                            <Measure bounds onResize={this.onResize}>
                                                {({ measureRef: previewRef }) => {
                                                    const {
                                                        isComparedPreview,
                                                        renderCustomPreview,
                                                        logger,
                                                        onAnnotator,
                                                        onAnnotatorUnregister,
                                                    } = this.props;
                                                    const { annotationSelection } = this.state;

                                                    return (
                                                        <div ref={previewRef} className="bcpr-content">
                                                            {renderCustomPreview ? (
                                                                <CustomPreviewWrapper
                                                                    renderCustomPreview={renderCustomPreview}
                                                                    fileId={currentFileId}
                                                                    token={token}
                                                                    apiHost={apiHost}
                                                                    file={file}
                                                                    logger={logger}
                                                                    annotationSelection={annotationSelection}
                                                                    // withAnnotations replaces the compared pane's noop callbacks
                                                                    onAnnotator={isComparedPreview ? noop : onAnnotator}
                                                                    onAnnotatorUnregister={
                                                                        isComparedPreview ? noop : onAnnotatorUnregister
                                                                    }
                                                                    onPreviewError={this.onPreviewError}
                                                                    onPreviewLoad={this.onPreviewLoad}
                                                                    fileVersionId={getProp(versionToPreview, 'id')}
                                                                />
                                                            ) : null}
                                                        </div>
                                                    );
                                                }}
                                            </Measure>
                                        )}
                                        <PreviewMask
                                            errorCode={errorCode}
                                            extension={currentExtension}
                                            isLoading={isLoading}
                                            isLoadingDeferred={isLoadingDeferred}
                                        />
                                        {!isComparing && (
                                            <PreviewNavigation
                                                collection={collection}
                                                currentIndex={this.getFileIndex()}
                                                internalSidebarNavigation={internalSidebarNavigation}
                                                internalSidebarNavigationHandler={this.internalSidebarNavigationHandler}
                                                onNavigateLeft={this.navigateLeft}
                                                onNavigateRight={this.navigateRight}
                                                routerDisabled={isRouterDisabled}
                                            />
                                        )}
                                    </div>
                                    {isComparing && <div className="bcpr-compared-slot" ref={comparedSlotRef} />}
                                    {file && !hideSidebar && (
                                        <LoadableSidebar
                                            {...mergedContentSidebarProps}
                                            apiHost={apiHost}
                                            metadataApiHost={metadataApiHost}
                                            token={token}
                                            cache={this.api.getCache()}
                                            fileId={currentFileId}
                                            getComparedPreview={this.props.getComparedPreview}
                                            getPreview={this.getPreview}
                                            getViewer={this.getViewer}
                                            history={history}
                                            isDefaultOpen={isLarge || isVeryLarge}
                                            language={language}
                                            ref={this.contentSidebar}
                                            resin={resin}
                                            sharedLink={sharedLink}
                                            sharedLinkPassword={sharedLinkPassword}
                                            sidebarNavigation={internalSidebarNavigation}
                                            sidebarNavigationGuard={sidebarNavigationGuard}
                                            sidebarNavigationHandler={this.internalSidebarNavigationHandler}
                                            requestInterceptor={requestInterceptor}
                                            responseInterceptor={responseInterceptor}
                                            onAnnotationSelect={this.handleAnnotationSelect}
                                            onCommentVersionSelect={this.handleCommentVersionSelect}
                                            onVersionChange={this.onVersionChange}
                                        />
                                    )}
                                </div>
                                {isReloadNotificationVisible && (
                                    <ReloadNotification
                                        onClose={this.closeReloadNotification}
                                        onClick={this.loadFileFromStage}
                                    />
                                )}
                            </div>
                        </Providers>
                    </PreviewContext.Provider>
                </APIContext.Provider>
            </Internationalize>
        );
        /* eslint-enable jsx-a11y/no-static-element-interactions */
        /* eslint-enable jsx-a11y/no-noninteractive-tabindex */
    }
}

export type ContentPreviewProps = Props;
export type { ContentPreviewChildProps };
export { ContentPreview as ContentPreviewComponent };

const ConnectedContentPreview = flow([
    makeResponsive,
    withAnnotatorContext,
    withAnnotations,
    withRouterIfEnabled,
    withNavRouter,
    withFeatureConsumer,
    withFeatureProvider,
    withBlueprintAnimations,
    withLogger(ORIGIN_CONTENT_PREVIEW),
    withErrorBoundary(ORIGIN_CONTENT_PREVIEW),
])(ContentPreview);

const MemoConnectedContentPreview = React.memo(ConnectedContentPreview);

function ContentPreviewWithComparison(props: ContentPreviewProps) {
    const { comparedVersion, ...rest } = props;
    const [comparedSlot, setComparedSlot] = React.useState<?HTMLDivElement>(null);
    const comparedPreviewRef = React.useRef<?ContentPreview>(null);
    const comparedVersionId = comparedVersion && comparedVersion.id;
    const isComparing = comparedVersionId != null && comparedVersionId !== '';

    const handleComparedAnnotationSelect = React.useCallback((annotation, deferScrollToOnload) => {
        const comparedPreview = comparedPreviewRef.current;
        if (comparedPreview) {
            comparedPreview.handleAnnotationSelect(annotation, deferScrollToOnload);
        }
    }, []);

    const getComparedPreview = React.useCallback(() => {
        const comparedPreview = comparedPreviewRef.current;
        return comparedPreview ? comparedPreview.getPreview() : null;
    }, []);

    return (
        <React.Fragment>
            <MemoConnectedContentPreview
                {...rest}
                collection={isComparing ? EMPTY_COLLECTION : rest.collection}
                comparedSlotRef={setComparedSlot}
                getComparedPreview={isComparing ? getComparedPreview : undefined}
                isComparing={isComparing}
                onComparedAnnotationSelect={handleComparedAnnotationSelect}
            />
            {comparedSlot && isComparing
                ? createPortal(
                      <MemoConnectedContentPreview
                          {...rest}
                          key={comparedVersionId}
                          accessPattern={undefined}
                          advancedContentInsights={undefined}
                          autoFocus={false}
                          collection={EMPTY_COLLECTION}
                          componentRef={comparedPreviewRef}
                          comparedSlotRef={undefined}
                          contentAnswersProps={undefined}
                          contentOpenWithProps={undefined}
                          contentSidebarProps={undefined}
                          // Show existing threads; do not allow creating new ones.
                          // TODO: Scope annotation fetch errors by file version. The shared
                          // event bus can show a current-pane error when the old version fails.
                          enableAnnotationsDiscoverability={false}
                          enableAnnotationsImageDiscoverability={false}
                          enableAnnotationsOnlyControls={false}
                          hasHeader={false}
                          hideSidebar
                          isComparing={false}
                          isComparedPreview
                          // Hosts defer the indicator to let a preloaded image show through instead.
                          // Nothing preloads the compared version, so deferring leaves this pane blank.
                          loadingIndicatorDelayMs={0}
                          metadataApiHost={undefined}
                          onAnnotator={noop}
                          onAnnotatorEvent={noop}
                          onAnnotatorUnregister={noop}
                          onBeforeNavigate={undefined}
                          onContentInsightsEventReport={noop}
                          onError={noop}
                          onLoad={noop}
                          onMetric={noop}
                          onNavigate={noop}
                          onPreviewDestroy={noop}
                          onVersionChange={noop}
                          preloadStatus={undefined}
                          previewVersion={comparedVersion}
                          resin={undefined}
                          showAnnotationsControls={false}
                          showAnnotationsDrawingCreate={false}
                      />,
                      comparedSlot,
                  )
                : null}
        </React.Fragment>
    );
}

export default ContentPreviewWithComparison;
