import * as React from 'react';
import noop from 'lodash/noop';
import { shallow } from 'enzyme';
import * as TokenService from '../../../utils/TokenService';
import PreviewMask from '../PreviewMask';
import PreviewHeader from '../preview-header';
import SidebarUtils from '../../content-sidebar/SidebarUtils';
import ContentPreviewWithComparison, { ContentPreviewComponent as ContentPreview } from '../ContentPreview';
import { PREVIEW_FIELDS_TO_FETCH } from '../../../utils/fields';

jest.mock('../../common/Internationalize', () => 'mock-internationalize');

describe('elements/content-preview/ContentPreview', () => {
    const getWrapper = (props = {}) =>
        shallow(<ContentPreview logger={{ onReadyMetric: jest.fn(), onPreviewMetric: jest.fn() }} {...props} />);

    const PERFORMANCE_TIME = 100;
    let props;
    let file;

    beforeEach(() => {
        global.Box = {};
        global.Box.Preview = function Preview() {
            this.updateFileCache = jest.fn();
            this.show = jest.fn();
            this.updateToken = jest.fn();
            this.addListener = jest.fn();
            this.updateExperiences = jest.fn();
            this.getThumbnail = jest.fn();
            this.updateContentInsightsOptions = jest.fn();
        };
        jest.spyOn(global, 'performance', 'get').mockReturnValue({
            now: jest.fn().mockReturnValue(PERFORMANCE_TIME),
        });
    });

    afterEach(() => {
        delete global.Box;
        jest.restoreAllMocks();
    });

    describe('constructor()', () => {
        let onReadyMetric;
        beforeEach(() => {
            const wrapper = getWrapper();
            ({ onReadyMetric } = wrapper.instance().props.logger);
        });

        test('should emit when js loaded', () => {
            expect(onReadyMetric).toHaveBeenCalledWith({
                endMarkName: expect.any(String),
            });
        });
    });

    describe('metadataApiHost prop', () => {
        // When the host app passes a regional metadataApiHost,
        // ContentPreview forwards it both into its API client and down to
        // the sidebar, so the metadata API client constructed there can
        // route instance endpoints through the regional host.
        test('should forward metadataApiHost to the API client constructed in ContentPreview', () => {
            const wrapper = getWrapper({
                token: 'token',
                fileId: '123',
                apiHost: 'https://api.box.com',
                metadataApiHost: 'https://api-jp.box.com',
            });
            const instance = wrapper.instance();
            expect(instance.api.options.metadataApiHost).toBe('https://api-jp.box.com');
        });

        test('should leave metadataApiHost unset on API client when prop is omitted', () => {
            const wrapper = getWrapper({ token: 'token', fileId: '123' });
            const instance = wrapper.instance();
            expect(instance.api.options.metadataApiHost).toBeUndefined();
        });
    });

    describe('componentDidUpdate()', () => {
        test('should not reload preview if component updates but we should not load preview', async () => {
            file = { id: '123' };

            props = {
                hasSidebar: true,
                token: 'token',
                fileId: file.id,
            };
            const wrapper = getWrapper(props);
            wrapper.setState({ file });
            const instance = wrapper.instance();
            instance.shouldLoadPreview = jest.fn().mockReturnValue(false);
            instance.loadPreview = jest.fn();

            wrapper.setProps({
                hasSidebar: false,
            });

            expect(instance.loadPreview).toHaveBeenCalledTimes(0);
        });

        test('should destroy preview before attempting to load it', () => {
            file = { id: '123' };

            const wrapper = getWrapper();
            const instance = wrapper.instance();

            instance.destroyPreview = jest.fn();
            instance.shouldLoadPreview = jest.fn().mockReturnValue(true);
            instance.loadPreview = jest.fn();

            wrapper.setState({ file });

            expect(instance.destroyPreview).toHaveBeenCalledWith(false);
            expect(instance.loadPreview).toHaveBeenCalledTimes(1);
        });

        test('should not show loading state or reload preview when a custom preview version changes', () => {
            file = { id: '123', file_version: { id: '1' } };

            const wrapper = getWrapper({ renderCustomPreview: jest.fn() });
            wrapper.setState({ file, isLoading: false });
            const instance = wrapper.instance();

            instance.destroyPreview = jest.fn();
            instance.loadPreview = jest.fn();

            wrapper.setState({ selectedVersion: { id: '2' } });

            expect(instance.destroyPreview).toHaveBeenCalledWith(false);
            expect(wrapper.state('isLoading')).toBe(false);
            expect(instance.loadPreview).not.toHaveBeenCalled();
        });

        test('should destroy preview and reset selectedVersion state on new fileId', () => {
            file = { id: '123' };

            const wrapper = getWrapper();
            const instance = wrapper.instance();

            instance.destroyPreview = jest.fn();
            instance.fetchFile = jest.fn();

            wrapper.setProps({ fileId: '456' });

            expect(instance.destroyPreview).toHaveBeenCalledWith();
            expect(wrapper.state('selectedVersion')).toBe(undefined);
            expect(instance.fetchFile).toHaveBeenCalledWith('456');
        });

        test('should update content insights options if the isActive prop changed', () => {
            file = { id: '123' };

            props = {
                features: {
                    advancedContentInsights: {
                        isActive: false,
                    },
                },
            };

            const wrapper = getWrapper(props);
            const instance = wrapper.instance();
            instance.preview = new global.Box.Preview();

            instance.destroyPreview = jest.fn();
            instance.fetchFile = jest.fn();

            const updatedContentInsightsOptions = { isActive: true };

            wrapper.setProps({ features: { advancedContentInsights: updatedContentInsightsOptions } });

            expect(instance.preview.updateContentInsightsOptions).toHaveBeenCalledWith(updatedContentInsightsOptions);
        });
    });

    describe('shouldLoadPreview()', () => {
        let wrapper;
        let instance;

        beforeEach(() => {
            wrapper = getWrapper(props);
            instance = wrapper.instance();
            file = { id: '123', file_version: { id: '1' } };
            wrapper.setState({
                file,
            });
            instance.preview = new global.Box.Preview();
        });

        test('should return true if file version ID has changed', () => {
            const oldFile = { id: '123', file_version: { id: '1234' } };
            expect(instance.shouldLoadPreview(props, { file: oldFile })).toBe(true);
        });

        test('should return true if file object has newly been populated', () => {
            wrapper.setState({ file: { id: '123' } });
            expect(instance.shouldLoadPreview(props, { file: undefined })).toBeTruthy();
        });

        test('should return false if file has not changed', () => {
            expect(instance.shouldLoadPreview(props, { file })).toBe(false);
        });

        test('should return true if the currently-selected version ID has changed', () => {
            expect(instance.shouldLoadPreview(props, { selectedVersion: { id: '12345' } })).toBe(true);
        });

        test('should return true if the selected version is missing and the previous selection was an old version', () => {
            wrapper.setState({ selectedVersion: { id: undefined } });

            expect(instance.shouldLoadPreview(props, { selectedVersion: { id: '12345' } })).toBe(true);
        });

        test('should return false if the selected version is missing but the previous selection was the current version', () => {
            wrapper.setState({ selectedVersion: { id: undefined } });

            expect(instance.shouldLoadPreview(props, { selectedVersion: { id: '1' } })).toBe(false);
        });

        test("should return true if the preview library just became available and we haven't loaded preview yet", () => {
            instance.previewLibraryLoaded = false;
            instance.isPreviewLibraryLoaded = jest.fn().mockReturnValue(true);
            instance.preview = undefined;
            expect(instance.shouldLoadPreview(props, { file })).toBe(true);
            expect(instance.previewLibraryLoaded).toBe(true);
        });

        test('should return false when comparing and the selected version changes', () => {
            const comparingProps = { ...props, isComparing: true };
            wrapper = getWrapper(comparingProps);
            instance = wrapper.instance();
            wrapper.setState({ file, selectedVersion: { id: '12345' } });
            instance.preview = new global.Box.Preview();

            expect(instance.shouldLoadPreview(comparingProps, { file })).toBe(false);
        });

        test('should return true when comparison ends while a stale selected version is held', () => {
            wrapper = getWrapper(props);
            instance = wrapper.instance();
            wrapper.setState({ file, selectedVersion: { id: '12345' } });
            instance.preview = new global.Box.Preview();

            expect(
                instance.shouldLoadPreview({ ...props, isComparing: true }, { file, selectedVersion: { id: '12345' } }),
            ).toBe(true);
        });

        test('should return false when comparison ends after selectedVersion was cleared', () => {
            wrapper = getWrapper(props);
            instance = wrapper.instance();
            wrapper.setState({ file });
            instance.preview = new global.Box.Preview();

            expect(instance.shouldLoadPreview({ ...props, isComparing: true }, { file })).toBe(false);
        });

        test('should return false when comparison first starts and the effective version has not changed', () => {
            // User was on the current version with no selectedVersion set; previewVersion is also
            // undefined (current). Both resolve to the same ID so no reload is needed.
            const comparingProps = { ...props, isComparing: true };
            wrapper = getWrapper(comparingProps);
            instance = wrapper.instance();
            wrapper.setState({ file });
            instance.preview = new global.Box.Preview();

            expect(instance.shouldLoadPreview({ ...props, isComparing: false }, { file })).toBe(false);
        });

        test('should return false when comparison first starts from an explicitly selected current version', () => {
            // Opening the versions panel selects the current version explicitly, so
            // state.selectedVersion is set even though the pane already shows current.
            // Comparison pins the pane to previewVersion, which is undefined — also current.
            const comparingProps = { ...props, isComparing: true };
            wrapper = getWrapper(comparingProps);
            instance = wrapper.instance();
            wrapper.setState({ file, selectedVersion: { id: '1' } });
            instance.preview = new global.Box.Preview();

            expect(
                instance.shouldLoadPreview({ ...props, isComparing: false }, { file, selectedVersion: { id: '1' } }),
            ).toBe(false);
        });

        test('should return true when comparison first starts and the pane was on a historical version', () => {
            // User was on v12345 (non-current); comparison pins the left pane to previewVersion
            // (current, undefined). IDs differ so a real reload is required to show current.
            const comparingProps = { ...props, isComparing: true };
            wrapper = getWrapper(comparingProps);
            instance = wrapper.instance();
            wrapper.setState({ file, selectedVersion: { id: '12345' } });
            instance.preview = new global.Box.Preview();

            expect(
                instance.shouldLoadPreview(
                    { ...props, isComparing: false },
                    { file, selectedVersion: { id: '12345' } },
                ),
            ).toBe(true);
        });

        test('should return true when the selected version changes and the host is not comparing', () => {
            expect(instance.shouldLoadPreview(props, { selectedVersion: { id: '12345' } })).toBe(true);
        });
    });

    describe('canDownload()', () => {
        let wrapper;
        let instance;

        beforeEach(() => {
            file = {
                id: '123',
                permissions: {
                    can_download: true,
                },
                is_download_available: true,
            };
        });

        test('should return true when all conditions are met', () => {
            wrapper = getWrapper(props);
            instance = wrapper.instance();
            wrapper.setState({ file });
            expect(instance.canDownload()).toBeTruthy();
        });

        test('should return false if canDownload is false', () => {
            props.canDownload = false;
            wrapper = getWrapper(props);
            instance = wrapper.instance();
            wrapper.setState({ file });
            expect(instance.canDownload()).toBeFalsy();
        });

        test('should return false if can_download is false', () => {
            props.canDownload = true;
            file.permissions.can_download = false;
            wrapper = getWrapper(props);
            instance = wrapper.instance();
            wrapper.setState({ file });
            expect(instance.canDownload()).toBeFalsy();
        });

        test('should return false if is_download_available is false', () => {
            props.canDownload = true;
            file.is_download_available = false;
            wrapper = getWrapper(props);
            instance = wrapper.instance();
            wrapper.setState({ file });
            expect(instance.canDownload()).toBeFalsy();
        });
    });

    describe('handleCanPrint()', () => {
        beforeEach(() => {
            file = {
                id: '123',
                permissions: {
                    can_download: true,
                },
                is_download_available: true,
            };
        });
        test.each([
            [true, true],
            [false, false],
        ])('should set canPrint to %s when ability to print is %s', (expected, value) => {
            const wrapper = getWrapper();
            const instance = wrapper.instance();
            const canPrintMock = jest.fn().mockReturnValue(value);

            wrapper.setState({ file });
            instance.preview = {
                canPrint: canPrintMock,
            };

            instance.handleCanPrint();

            expect(canPrintMock).toBeCalled();
            expect(wrapper.state('canPrint')).toEqual(expected);
        });

        it('should show print icon if printCheck is not available', () => {
            const wrapper = getWrapper();
            const instance = wrapper.instance();
            instance.preview = {};
            instance.destroyPreview = jest.fn();
            wrapper.setState({ file });
            instance.handleCanPrint();

            expect(wrapper.state('canPrint')).toEqual(true);
        });
    });

    describe('loadPreview()', () => {
        beforeEach(() => {
            // Fresh global preview object
            global.Box = {};
            global.Box.Preview = function Preview() {
                this.addListener = jest.fn();
                this.updateFileCache = jest.fn();
                this.show = jest.fn();
                this.removeAllListeners = jest.fn();
                this.destroy = jest.fn();
                this.pageTracker = {
                    addListener: jest.fn(),
                };
            };

            file = { id: '123' };
            props = {
                onMetric: jest.fn(),
                token: 'token',
                fileId: file.id,
            };
        });

        test('should bind onPreviewError prop to preview "preview_error" event', async () => {
            const wrapper = getWrapper({ ...props, onError: jest.fn() });
            wrapper.setState({ file });
            const instance = wrapper.instance();
            instance.onPreviewError = jest.fn();
            await instance.loadPreview();
            expect(instance.preview.addListener).toHaveBeenCalledWith('preview_error', instance.onPreviewError);
        });

        test('should bind onPreviewMetric prop to preview "preview_metric" event', async () => {
            const wrapper = getWrapper(props);
            wrapper.setState({ file });
            const instance = wrapper.instance();
            instance.onPreviewMetric = jest.fn();
            await instance.loadPreview();
            expect(instance.preview.addListener).toHaveBeenCalledWith('preview_metric', instance.onPreviewMetric);
        });

        test('should bind onPreviewLoad method to preview "load" event', async () => {
            const wrapper = getWrapper(props);
            wrapper.setState({ file });
            const instance = wrapper.instance();
            await instance.loadPreview();
            expect(instance.preview.addListener).toHaveBeenCalledWith('load', instance.onPreviewLoad);
        });

        test('should bind navigateRight to preview "mediaEndPlayNext" event', async () => {
            const wrapper = getWrapper(props);
            wrapper.setState({ file });
            const instance = wrapper.instance();
            await instance.loadPreview();
            expect(instance.preview.addListener).toHaveBeenCalledWith('mediaEndPlayNext', instance.navigateRight);
        });

        test('should bind revealLoadingIndicator to preview "conversionpending" event', async () => {
            const wrapper = getWrapper(props);
            wrapper.setState({ file });
            const instance = wrapper.instance();
            await instance.loadPreview();
            expect(instance.preview.addListener).toHaveBeenCalledWith(
                'conversionpending',
                instance.revealLoadingIndicator,
            );
        });

        test('should call preview show with correct params', async () => {
            const wrapper = getWrapper(props);
            wrapper.setState({ file });
            const instance = wrapper.instance();
            await instance.loadPreview();
            expect(instance.preview.show).toHaveBeenCalledWith(
                file.id,
                expect.any(Function),
                expect.objectContaining({
                    container: expect.stringContaining('.bcpr-content'),
                    header: 'none',
                    showDownload: false,
                    showLoading: false,
                    showProgress: false,
                    skipServerUpdate: true,
                    useHotkeys: false,
                }),
            );
        });

        test('should tell BCP the current pane is in a comparison session', async () => {
            const wrapper = getWrapper({ ...props, isComparing: true });
            wrapper.setState({ file });
            const instance = wrapper.instance();
            await instance.loadPreview();
            expect(instance.preview.show).toHaveBeenCalledWith(
                file.id,
                expect.any(Function),
                expect.objectContaining({
                    isComparing: true,
                    isComparedPreview: false,
                }),
            );
        });

        test('should tell BCP the compared pane is the older version', async () => {
            const wrapper = getWrapper({ ...props, isComparedPreview: true });
            wrapper.setState({ file });
            const instance = wrapper.instance();
            await instance.loadPreview();
            expect(instance.preview.show).toHaveBeenCalledWith(
                file.id,
                expect.any(Function),
                expect.objectContaining({
                    isComparing: true,
                    isComparedPreview: true,
                }),
            );
        });

        test('should omit annotatorToken when token is a string', async () => {
            const wrapper = getWrapper(props);
            wrapper.setState({ file });
            const instance = wrapper.instance();
            await instance.loadPreview();
            const options = instance.preview.show.mock.calls[0][2];
            expect(options.annotatorToken).toBeUndefined();
        });

        test('should forward the host token function as annotatorToken', async () => {
            const tokenFn = jest.fn();
            const wrapper = getWrapper({ ...props, token: tokenFn });
            wrapper.setState({ file });
            const instance = wrapper.instance();
            await instance.loadPreview();
            const options = instance.preview.show.mock.calls[0][2];
            expect(options.annotatorToken).toBe(tokenFn);
        });

        test('should pass enableBoundingBoxHighlights to preview options when enabled', async () => {
            const wrapper = getWrapper({ ...props, enableBoundingBoxHighlights: true });
            wrapper.setState({ file });
            const instance = wrapper.instance();
            await instance.loadPreview();
            expect(instance.preview.show).toHaveBeenCalledWith(
                file.id,
                expect.any(Function),
                expect.objectContaining({
                    enableBoundingBoxHighlights: true,
                }),
            );
        });

        test('should pass enableBoundingBoxHighlights to preview options when disabled', async () => {
            const wrapper = getWrapper({ ...props, enableBoundingBoxHighlights: false });
            wrapper.setState({ file });
            const instance = wrapper.instance();
            await instance.loadPreview();
            expect(instance.preview.show).toHaveBeenCalledWith(
                file.id,
                expect.any(Function),
                expect.objectContaining({
                    enableBoundingBoxHighlights: false,
                }),
            );
        });

        test('should default enableBoundingBoxHighlights to false in preview options', async () => {
            const wrapper = getWrapper(props);
            wrapper.setState({ file });
            const instance = wrapper.instance();
            await instance.loadPreview();
            expect(instance.preview.show).toHaveBeenCalledWith(
                file.id,
                expect.any(Function),
                expect.objectContaining({
                    enableBoundingBoxHighlights: false,
                }),
            );
        });

        test('should forward host-supplied monitoring dimensions to preview options', async () => {
            const wrapper = getWrapper({
                ...props,
                accessPattern: 'file_list',
                clientName: 'enduserapp',
                preloadStatus: 'hit',
                previewMode: 'default',
                sharedLinkAuth: 'na',
            });
            wrapper.setState({ file });
            const instance = wrapper.instance();
            await instance.loadPreview();
            expect(instance.preview.show).toHaveBeenCalledWith(
                file.id,
                expect.any(Function),
                expect.objectContaining({
                    accessPattern: 'file_list',
                    clientName: 'enduserapp',
                    preloadStatus: 'hit',
                    previewMode: 'default',
                    sharedLinkAuth: 'na',
                }),
            );
        });

        test('should pass monitoring dimensions as undefined when host omits them', async () => {
            const wrapper = getWrapper(props);
            wrapper.setState({ file });
            const instance = wrapper.instance();
            await instance.loadPreview();
            const options = instance.preview.show.mock.calls[0][2];
            expect(options.accessPattern).toBeUndefined();
            expect(options.clientName).toBeUndefined();
            expect(options.preloadStatus).toBeUndefined();
            expect(options.previewMode).toBeUndefined();
            expect(options.sharedLinkAuth).toBeUndefined();
        });

        test('should call preview show with file version params if provided', async () => {
            const wrapper = getWrapper(props);
            wrapper.setState({
                file: { ...file, file_version: { id: '67890' } },
                selectedVersion: {
                    id: '12345',
                },
            });
            const instance = wrapper.instance();
            await instance.loadPreview();
            expect(instance.preview.show).toHaveBeenCalledWith(
                file.id,
                expect.any(Function),
                expect.objectContaining({
                    container: expect.stringContaining('.bcpr-content'),
                    fileOptions: {
                        [file.id]: {
                            fileVersionId: '12345',
                            currentFileVersionId: '67890',
                        },
                    },
                    header: 'none',
                    showDownload: false,
                    showLoading: false,
                    showProgress: false,
                    skipServerUpdate: true,
                    useHotkeys: false,
                }),
            );
        });

        test('should call preview show with activeAnnotationId if provided', async () => {
            const wrapper = getWrapper({ ...props, annotatorState: { activeAnnotationId: '123' } });
            wrapper.setState({ file });
            const instance = wrapper.instance();
            await instance.loadPreview();
            expect(instance.preview.show).toHaveBeenCalledWith(
                file.id,
                expect.any(Function),
                expect.objectContaining({
                    fileOptions: {
                        [file.id]: {
                            annotations: {
                                activeId: '123',
                            },
                        },
                    },
                }),
            );
        });

        test('should call preview show with startAt params if provided', async () => {
            const wrapper = getWrapper(props);
            wrapper.setState({ file });
            wrapper.setState({
                startAt: {
                    unit: 'pages',
                    value: 3,
                },
            });
            const instance = wrapper.instance();
            await instance.loadPreview();
            expect(instance.preview.show).toHaveBeenCalledWith(
                file.id,
                expect.any(Function),
                expect.objectContaining({
                    container: expect.stringContaining('.bcpr-content'),
                    header: 'none',
                    showDownload: false,
                    skipServerUpdate: true,
                    useHotkeys: false,
                    fileOptions: {
                        [file.id]: {
                            startAt: {
                                unit: 'pages',
                                value: 3,
                            },
                        },
                    },
                }),
            );
        });

        test('should clear startAt after one load so a later load starts from the beginning', async () => {
            const wrapper = getWrapper(props);
            wrapper.setState({ file });
            wrapper.setState({ startAt: { unit: 'seconds', value: 5 } });
            const instance = wrapper.instance();

            await instance.loadPreview();
            expect(instance.preview.show).toHaveBeenCalledWith(
                file.id,
                expect.any(Function),
                expect.objectContaining({ fileOptions: { [file.id]: { startAt: { unit: 'seconds', value: 5 } } } }),
            );
            expect(wrapper.state('startAt')).toBeUndefined();

            await instance.loadPreview();
            expect(instance.preview.show).toHaveBeenCalledWith(
                file.id,
                expect.any(Function),
                expect.objectContaining({ fileOptions: {} }),
            );
        });

        test('should use boxAnnotations instance if provided', async () => {
            const boxAnnotations = jest.fn();
            const wrapper = getWrapper({ ...props, boxAnnotations });

            wrapper.setState({ file });

            const instance = wrapper.instance();

            await instance.loadPreview();

            expect(instance.preview.show).toHaveBeenCalledWith(
                file.id,
                expect.any(Function),
                expect.objectContaining({
                    boxAnnotations,
                }),
            );
        });

        test.each`
            called   | showAnnotationsControls
            ${true}  | ${true}
            ${false} | ${false}
        `(
            'should call onAnnotationCreate $called if showAnnotationsControls is $showAnnotationsControls',
            async ({ called, showAnnotationsControls }) => {
                const onAnnotator = jest.fn();
                const wrapper = getWrapper({ ...props, showAnnotationsControls, onAnnotator });

                wrapper.setState({ file });

                const instance = wrapper.instance();

                await instance.loadPreview();

                if (called) {
                    expect(instance.preview.addListener).toHaveBeenCalledWith('annotator_create', onAnnotator);
                } else {
                    expect(instance.preview.addListener).not.toHaveBeenCalledWith('annotator_create', onAnnotator);
                }
            },
        );

        test('should register the annotator when annotations are viewable without create controls', async () => {
            const onAnnotator = jest.fn();
            const wrapper = getWrapper({
                ...props,
                onAnnotator,
                showAnnotations: true,
                showAnnotationsControls: false,
            });

            wrapper.setState({
                file: {
                    ...file,
                    permissions: { can_view_annotations_all: true },
                },
            });

            const instance = wrapper.instance();
            await instance.loadPreview();

            expect(instance.preview.addListener).toHaveBeenCalledWith('annotator_create', onAnnotator);
        });

        test('should not register the annotator on the compared pane when create controls are off', async () => {
            const onAnnotator = jest.fn();
            const wrapper = getWrapper({
                ...props,
                isComparedPreview: true,
                showAnnotations: true,
                showAnnotationsControls: false,
                onAnnotator,
            });

            wrapper.setState({
                file: {
                    ...file,
                    permissions: { can_view_annotations_all: true },
                },
            });

            const instance = wrapper.instance();
            await instance.loadPreview();

            expect(instance.preview.addListener).not.toHaveBeenCalledWith('annotator_create', onAnnotator);
        });

        test.each`
            called   | advancedContentInsights
            ${true}  | ${{}}
            ${false} | ${undefined}
        `(
            'should call onContentInsightsEventReport $called if advancedContentInsights is $advancedContentInsights',
            async ({ called, advancedContentInsights }) => {
                const onContentInsightsEventReport = jest.fn();
                const wrapper = getWrapper({
                    ...props,
                    advancedContentInsights,
                    onContentInsightsEventReport,
                });

                wrapper.setState({ file });

                const instance = wrapper.instance();

                await instance.loadPreview();

                if (called) {
                    expect(instance.preview.addListener).toHaveBeenCalledWith(
                        'advanced_insights_report',
                        onContentInsightsEventReport,
                    );
                } else {
                    expect(instance.preview.addListener).not.toHaveBeenCalledWith(
                        'advanced_insights_report',
                        onContentInsightsEventReport,
                    );
                }
            },
        );

        test('should return if the preview library is not loaded', async () => {
            const wrapper = getWrapper(props);
            wrapper.setState({ file });
            const instance = wrapper.instance();
            instance.isPreviewLibraryLoaded = jest.fn().mockReturnValue(false);
            const spy = jest.spyOn(instance, 'getFileId');
            await instance.loadPreview();
            expect(spy).not.toHaveBeenCalled();
        });

        test('should return early if the file is not set', async () => {
            const wrapper = getWrapper(props);
            const instance = wrapper.instance();
            instance.isPreviewLibraryLoaded = jest.fn().mockReturnValue(true);
            const spy = jest.spyOn(instance, 'getFileId');
            await instance.loadPreview();
            expect(spy).not.toHaveBeenCalled();
        });

        test('should return if the token is not set', async () => {
            const wrapper = getWrapper({ ...props, token: undefined });
            wrapper.setState({ file });
            const instance = wrapper.instance();
            instance.isPreviewLibraryLoaded = jest.fn().mockReturnValue(true);
            const spy = jest.spyOn(instance, 'getFileId');
            await instance.loadPreview();
            expect(spy).not.toHaveBeenCalled();
        });
    });

    describe('fetchFile()', () => {
        let getFileStub;
        let instance;

        beforeEach(() => {
            file = { id: '123' };
            props = {
                token: 'token',
                fileId: file.id,
                contentSidebarProps: {
                    hasSkills: true,
                },
            };
            const wrapper = getWrapper(props);
            instance = wrapper.instance();
            getFileStub = jest.fn();
            instance.api = {
                getFileAPI: () => ({
                    getFile: getFileStub,
                }),
            };
        });

        test('should fetch the file with provided success and error callbacks', () => {
            const success = jest.fn();
            const error = jest.fn();
            SidebarUtils.canHaveSidebar = jest.fn().mockReturnValueOnce(true);
            instance.fetchFile(file.id, success, error, {
                forceFetch: false,
                refreshCache: true,
            });
            expect(getFileStub).toBeCalledWith(file.id, success, error, {
                forceFetch: false,
                refreshCache: true,
                fields: PREVIEW_FIELDS_TO_FETCH,
            });
        });

        test('should fetch the file with default success and error callback', () => {
            instance.fetchFileSuccessCallback = jest.fn();
            instance.fetchFileErrorCallback = jest.fn();
            SidebarUtils.canHaveSidebar = jest.fn().mockReturnValueOnce(true);
            instance.fetchFile(file.id);
            expect(getFileStub).toBeCalledWith(
                file.id,
                instance.fetchFileSuccessCallback,
                instance.fetchFileErrorCallback,
                {
                    fields: PREVIEW_FIELDS_TO_FETCH,
                },
            );
        });

        test('should append waveform rep hint when audio player v2 is enabled', () => {
            const wrapper = getWrapper({
                ...props,
                features: { audioPlayerV2: { enabled: true } },
            });
            const v2Instance = wrapper.instance();
            v2Instance.api = instance.api;
            v2Instance.fetchFileSuccessCallback = jest.fn();
            v2Instance.fetchFileErrorCallback = jest.fn();
            v2Instance.fetchFile(file.id);
            expect(getFileStub).toBeCalledWith(
                file.id,
                v2Instance.fetchFileSuccessCallback,
                v2Instance.fetchFileErrorCallback,
                {
                    fields: PREVIEW_FIELDS_TO_FETCH,
                    repHints: '[waveform]',
                },
            );
        });

        test('should not append waveform rep hint when audio player v2 is disabled', () => {
            const wrapper = getWrapper({
                ...props,
                features: { audioPlayerV2: { enabled: false } },
            });
            const v2Instance = wrapper.instance();
            v2Instance.api = instance.api;
            v2Instance.fetchFileSuccessCallback = jest.fn();
            v2Instance.fetchFileErrorCallback = jest.fn();
            v2Instance.fetchFile(file.id);
            expect(getFileStub).toBeCalledWith(
                file.id,
                v2Instance.fetchFileSuccessCallback,
                v2Instance.fetchFileErrorCallback,
                {
                    fields: PREVIEW_FIELDS_TO_FETCH,
                },
            );
        });

        test('should fetch the file without sidebar fields', () => {
            instance.fetchFileSuccessCallback = jest.fn();
            instance.fetchFileErrorCallback = jest.fn();
            SidebarUtils.canHaveSidebar = jest.fn().mockReturnValueOnce(false);
            instance.fetchFile(file.id);
            expect(getFileStub).toBeCalledWith(
                file.id,
                instance.fetchFileSuccessCallback,
                instance.fetchFileErrorCallback,
                {
                    fields: PREVIEW_FIELDS_TO_FETCH,
                },
            );
        });

        test('should short circuit if there is no fileId', () => {
            instance.fetchFile(null);
            expect(getFileStub).not.toBeCalled();
        });
    });

    describe('fetchFileSuccessCallback()', () => {
        let instance;

        beforeEach(() => {
            const wrapper = getWrapper(props);
            instance = wrapper.instance();
        });

        test('should set state to the new file', () => {
            instance.fetchFileSuccessCallback(file);
            expect(instance.state.file).toEqual(file);
            expect(instance.state.error).toBeUndefined();
            expect(instance.state.isReloadNotificationVisible).toEqual(false);
        });

        test('should set the state to new file if watermarked', () => {
            const newFile = { ...file };
            newFile.watermark_info = { is_watermarked: true };
            instance.setState({ file });
            instance.fetchFileSuccessCallback(newFile);

            expect(instance.state.file).toEqual(newFile);
            expect(instance.state.error).toBeUndefined();
            expect(instance.state.isReloadNotificationVisible).toEqual(false);
        });

        test('should not set new file in state if sha1 matches', () => {
            const newFile = { ...file };
            newFile.file_version = { sha1: 'sha' };
            file.file_version = { sha1: 'sha' };
            instance.setState({
                file,
            });
            instance.fetchFileSuccessCallback(newFile);

            expect(instance.state.file).toEqual(file);
        });

        test('should not set new file in state but show notification if sha1 changes', () => {
            const newFile = { ...file };
            newFile.file_version = { sha1: 'sha1' };
            file.file_version = { sha1: 'sha2' };
            instance.setState({
                file,
                isFileError: true,
                isReloadNotificationVisible: true,
            });
            instance.fetchFileSuccessCallback(newFile);

            expect(instance.stagedFile).toEqual(newFile);
            expect(instance.state.file).toEqual(file);
            expect(instance.state.error).toBeUndefined();
            expect(instance.state.isReloadNotificationVisible).toBeTruthy();
        });

        test('should keep isLoading true when loadingWasDeferred is true and new file arrives', () => {
            const delayWrapper = getWrapper({ ...props, loadingIndicatorDelayMs: 300 });
            const delayInstance = delayWrapper.instance();
            delayInstance.setState({ file: undefined, isLoading: true });
            delayInstance.loadingWasDeferred = true;
            const newFile = { id: '456', file_version: { sha1: 'sha' } };
            delayInstance.fetchFileSuccessCallback(newFile);

            expect(delayInstance.state.file).toEqual(newFile);
            expect(delayInstance.state.isLoading).toBe(true);
            expect(delayInstance.state.isLoadingDeferred).toBe(false);
        });

        test('should keep isLoadingDeferred true when spinner has not been shown yet', () => {
            const delayWrapper = getWrapper({ ...props, loadingIndicatorDelayMs: 300 });
            const delayInstance = delayWrapper.instance();
            delayInstance.setState({ file: undefined, isLoading: true, isLoadingDeferred: true });
            delayInstance.loadingWasDeferred = false;
            const newFile = { id: '456', file_version: { sha1: 'sha' } };
            delayInstance.fetchFileSuccessCallback(newFile);

            expect(delayInstance.state.file).toEqual(newFile);
            expect(delayInstance.state.isLoading).toBe(true);
            expect(delayInstance.state.isLoadingDeferred).toBe(true);
        });
    });

    describe('deferred loading indicator', () => {
        test('stays hidden however long loading takes when loadingIndicatorDelayMs is set', () => {
            jest.useFakeTimers();
            const wrapper = getWrapper({
                token: 'token',
                fileId: '123',
                loadingIndicatorDelayMs: 2000,
            });
            const instance = wrapper.instance();
            instance.loadPreview = jest.fn();

            instance.fetchFileSuccessCallback({ id: '123', file_version: { sha1: 'sha' } });
            jest.advanceTimersByTime(60000);

            expect(wrapper.state('isLoading')).toBe(true);
            expect(wrapper.state('isLoadingDeferred')).toBe(true);

            jest.useRealTimers();
        });

        test('is shown right away when loadingIndicatorDelayMs is 0', () => {
            const wrapper = getWrapper({ token: 'token', fileId: '123' });

            expect(wrapper.state('isLoading')).toBe(true);
            expect(wrapper.state('isLoadingDeferred')).toBe(false);
        });

        test('stays hidden after the file changes', () => {
            const wrapper = getWrapper({
                token: 'token',
                fileId: '123',
                loadingIndicatorDelayMs: 2000,
            });
            const instance = wrapper.instance();
            instance.fetchFile = jest.fn();
            instance.endLoadingSession();

            wrapper.setProps({ fileId: '456' });

            expect(wrapper.state('isLoading')).toBe(true);
            expect(wrapper.state('isLoadingDeferred')).toBe(true);
        });

        test('revealLoadingIndicator shows the indicator when conversion is pending', () => {
            const wrapper = getWrapper({
                token: 'token',
                fileId: '123',
                loadingIndicatorDelayMs: 2000,
            });
            const instance = wrapper.instance();

            instance.revealLoadingIndicator();

            expect(wrapper.state('isLoadingDeferred')).toBe(false);
            expect(wrapper.state('isLoading')).toBe(true);
            expect(instance.loadingWasDeferred).toBe(true);
        });

        test('revealLoadingIndicator does nothing once loading has ended', () => {
            const wrapper = getWrapper({
                token: 'token',
                fileId: '123',
                loadingIndicatorDelayMs: 2000,
            });
            const instance = wrapper.instance();
            instance.endLoadingSession();

            instance.revealLoadingIndicator();

            expect(wrapper.state('isLoading')).toBe(false);
            expect(instance.loadingWasDeferred).toBe(false);
        });
    });

    describe('fetchFileErrorCallback()', () => {
        let instance;
        let error;
        let onError;

        beforeEach(() => {
            onError = jest.fn();
            const wrapper = getWrapper({
                ...props,
                onError,
            });
            instance = wrapper.instance();
            instance.fetchFile = jest.fn();
            error = new Error('foo');
        });

        test('should set the error state from the error object', () => {
            instance.fetchFileErrorCallback(error, 'code');
            expect(instance.state.error).toEqual({ code: 'code', message: 'foo' });
            expect(instance.fetchFile).not.toBeCalled();
            expect(instance.file).toBeUndefined();
            expect(onError).toHaveBeenCalled();
        });

        test('should use the code from response if it exists', () => {
            instance.fetchFileErrorCallback({ code: 'specialCode', message: 'specialMessage' }, 'code');
            expect(instance.state.error).toEqual({ code: 'specialCode', message: 'specialMessage' });
            expect(instance.fetchFile).not.toBeCalled();
            expect(instance.file).toBeUndefined();
            expect(onError).toHaveBeenCalled();
        });

        test('should set isLoading to false', () => {
            instance.setState({ isLoading: true });
            instance.fetchFileErrorCallback({ code: 'specialCode', message: 'specialMessage' }, 'code');
            expect(instance.state.isLoading).toBe(false);
        });
    });

    describe('getTotalFileFetchTime()', () => {
        let instance;
        const startTime = 1.23;
        const endTime = 5.46;

        beforeEach(() => {
            props = {
                token: 'token',
                fileId: file.id,
            };
            const wrapper = getWrapper(props);
            instance = wrapper.instance();
            instance.fetchFileStartTime = startTime;
            instance.fetchFileEndTime = endTime;
        });

        test('should return the default if no start time', () => {
            instance.fetchFileStartTime = null;
            const totalMetrics = instance.getTotalFileFetchTime();
            expect(totalMetrics).toEqual(0);
        });

        test('should return the default if no end time', () => {
            instance.fetchFileEndTime = null;
            const totalMetrics = instance.getTotalFileFetchTime();
            expect(totalMetrics).toEqual(0);
        });

        test('should return the total fetching time', () => {
            const total = instance.getTotalFileFetchTime();
            expect(total).toEqual(4);
        });
    });

    describe('addFetchFileTimeToPreviewMetrics()', () => {
        let instance;
        const metrics = {
            conversion: 0,
            rendering: 100,
            total: 100,
        };
        const FETCHING_TIME = 200;

        beforeEach(() => {
            props = {
                token: 'token',
                fileId: file.id,
            };
            const wrapper = getWrapper(props);
            instance = wrapper.instance();
            instance.getTotalFileFetchTime = jest.fn().mockReturnValue(FETCHING_TIME);
        });

        test('should add the total file fetching time to rendering if the file was converted', () => {
            const totalMetrics = instance.addFetchFileTimeToPreviewMetrics(metrics);
            const { conversion, rendering } = metrics;
            const totalRendering = rendering + FETCHING_TIME;

            expect(instance.getTotalFileFetchTime).toBeCalled();
            expect(totalMetrics).toEqual({
                conversion,
                rendering: totalRendering,
                total: conversion + totalRendering,
                preload: undefined,
            });
        });

        test('should add the total file fetching time to conversion if the file was not converted', () => {
            const CONVERSION_TIME = 50;
            const totalMetrics = instance.addFetchFileTimeToPreviewMetrics({
                ...metrics,
                conversion: CONVERSION_TIME,
            });

            const { rendering } = metrics;
            const totalConversion = CONVERSION_TIME + FETCHING_TIME;

            expect(instance.getTotalFileFetchTime).toBeCalled();
            expect(totalMetrics).toEqual({
                conversion: totalConversion,
                rendering,
                total: rendering + totalConversion,
                preload: undefined,
            });
        });

        test('should add the total file fetching time to preload if it exists', () => {
            const PRELOAD_TIME = 20;
            const totalMetrics = instance.addFetchFileTimeToPreviewMetrics({
                ...metrics,
                preload: PRELOAD_TIME,
            });
            const { conversion, rendering } = metrics;
            const totalRendering = rendering + FETCHING_TIME;

            expect(instance.getTotalFileFetchTime).toBeCalled();
            expect(totalMetrics).toEqual({
                conversion,
                rendering: totalRendering,
                total: conversion + totalRendering,
                preload: PRELOAD_TIME + FETCHING_TIME,
            });
        });
    });

    describe('onPreviewLoad()', () => {
        let instance;
        const data = {
            foo: 'bar',
            metrics: {
                time: {
                    conversion: 5,
                    rendering: 50,
                    total: 150,
                },
            },
        };
        const totalTimeMetrics = {
            conversion: 100,
            rendering: 50,
            total: 150,
        };

        beforeEach(() => {
            props = {
                collection: [{}, {}],
                fileId: 123,
                onLoad: jest.fn(),
                token: 'token',
            };
            const wrapper = getWrapper(props);
            instance = wrapper.instance();
            instance.preview = {};
            instance.focusPreview = jest.fn();
            instance.prefetch = jest.fn();
            instance.getFileIndex = jest.fn().mockReturnValue(0);
            instance.addFetchFileTimeToPreviewMetrics = jest.fn().mockReturnValue(totalTimeMetrics);
        });

        test('should modify the timing metrics to add in the total file fetching time', () => {
            instance.onPreviewLoad(data);
            expect(instance.addFetchFileTimeToPreviewMetrics).toBeCalledWith(data.metrics.time);
            expect(props.onLoad).toBeCalledWith({
                ...data,
                metrics: {
                    time: totalTimeMetrics,
                },
            });
        });

        test('should call prefetch if filesToPrefetch is not empty', () => {
            instance.onPreviewLoad(data);
            expect(instance.prefetch).toBeCalled();
        });

        test('should set isLoading to false', () => {
            instance.onPreviewLoad(data);
            expect(instance.state.isLoading).toBe(false);
        });

        test('should call dynamicOnPreviewLoadAction if it is defined', () => {
            instance.dynamicOnPreviewLoadAction = jest.fn();
            instance.onPreviewLoad(data);
            expect(instance.dynamicOnPreviewLoadAction).toBeCalled();
        });

        test('should not call dynamicOnPreviewLoadAction if it is not defined', () => {
            expect(() => instance.onPreviewLoad(data)).not.toThrow();
        });
    });

    describe('onPreviewError()', () => {
        test('should end loading session and call onError', () => {
            const onError = jest.fn();
            const wrapper = getWrapper({ ...props, onError });
            const instance = wrapper.instance();
            instance.setState({ isLoading: true });
            const errorPayload = { error: { code: 'some_code', message: 'msg' } };
            instance.onPreviewError(errorPayload);
            expect(instance.state.isLoading).toBe(false);
            expect(onError).toHaveBeenCalledWith(
                errorPayload.error,
                'some_code',
                expect.objectContaining({ error: errorPayload.error }),
                expect.any(String),
            );
        });

        test('should leave state.error unset so the preview library renders its own error screen', () => {
            const wrapper = getWrapper({ ...props, onError: noop });
            const instance = wrapper.instance();
            const errorPayload = { error: { code: 'some_code', message: 'msg' } };
            instance.onPreviewError(errorPayload);
            expect(instance.state.error).toBeUndefined();
        });
    });

    describe('onPreviewMetric()', () => {
        let wrapper;
        let instance;
        let onPreviewMetric;
        const data = {
            foo: 'bar',
            file_info_time: 0,
            convert_time: 0,
            download_response_time: 20,
            full_document_load_time: 20,
            value: 40,
        };
        const FETCHING_TIME = 20;

        beforeEach(() => {
            props = {
                token: 'token',
                fileId: '123',
            };
            wrapper = getWrapper(props);
            instance = wrapper.instance();
            instance.getTotalFileFetchTime = jest.fn().mockReturnValue(FETCHING_TIME);
            ({ onPreviewMetric } = instance.props.logger);
        });

        test('should add in the total file fetching time to load events', () => {
            data.event_name = 'load';
            instance.onPreviewMetric(data);
            expect(onPreviewMetric).toBeCalledWith({
                ...data,
                file_info_time: FETCHING_TIME,
                value: data.value + FETCHING_TIME,
            });
        });

        test('should not emit a load time related metric if invalid load time is present', () => {
            data.event_name = 'load';
            data.value = 0;
            instance.getTotalFileFetchTime = jest.fn().mockReturnValue(0);
            instance.onPreviewMetric(data);
            expect(onPreviewMetric).not.toBeCalled();
        });
    });

    describe('render()', () => {
        test('should render PreviewMask', () => {
            const wrapper = getWrapper(props);
            expect(wrapper.find(PreviewMask).exists()).toBe(true);
        });

        test('should render PreviewMask with the current file extension if available', () => {
            const fileId = '123';
            const wrapper = getWrapper({ fileId });

            wrapper.setState({ file: { extension: 'pdf', id: fileId } });

            expect(wrapper.find(PreviewMask).prop('extension')).toBe('pdf');
        });

        test('should render PreviewMask with no extension if the file id recently changed', () => {
            const fileId = '123';
            const wrapper = getWrapper({ fileId });

            wrapper.setState({ file: { extension: 'pdf', id: fileId } });
            wrapper.setProps({ fileId: '456' }); // New file id means the internal file state is stale

            expect(wrapper.find(PreviewMask).prop('extension')).toBe('');
        });

        test('should render nothing if there is no fileId', () => {
            const wrapper = getWrapper({
                fileId: null,
            });
            expect(wrapper.getElement()).toBe(null);
        });

        test('should pass getVersionToPreview() to PreviewHeader, not raw state.selectedVersion', () => {
            const currentVersion = { id: '1' };
            const selectedVersion = { id: '99' };
            const wrapper = getWrapper({
                fileId: '123',
                hasHeader: true,
                isComparing: true,
                previewVersion: currentVersion,
            });
            wrapper.setState({
                currentFileId: '123',
                file: { id: '123', file_version: currentVersion },
                selectedVersion,
            });

            // isComparing is true, so getVersionToPreview() returns previewVersion (current),
            // not state.selectedVersion. PreviewHeader must reflect the actually-previewed version.
            expect(wrapper.find(PreviewHeader).prop('selectedVersion')).toEqual(currentVersion);
        });

        test('should not remount the main pane when comparedVersion changes', () => {
            const wrapper = shallow(
                <ContentPreviewWithComparison
                    comparedVersion={{ id: '456' }}
                    fileId="123"
                    logger={{ onReadyMetric: jest.fn(), onPreviewMetric: jest.fn() }}
                />,
            );

            // The compared instance is portaled into the slot, which exists only once the ref fires.
            wrapper.childAt(0).props().comparedSlotRef(document.createElement('div'));
            wrapper.update();

            expect(wrapper.childAt(1).props().children.key).toBe('456');

            const mainWrapper = getWrapper({ fileId: '123', isComparing: true });
            const instance = mainWrapper.instance();
            instance.loadPreview = jest.fn();

            wrapper.setProps({ comparedVersion: { id: '789' } });
            mainWrapper.setProps({
                isComparing: wrapper.childAt(0).props().isComparing,
                previewVersion: wrapper.childAt(0).props().previewVersion,
            });

            expect(wrapper.childAt(1).props().children.key).toBe('789');
            expect(instance.loadPreview).not.toHaveBeenCalled();
        });
    });

    describe('loadFileFromStage()', () => {
        test('should set new file in state if it exists', () => {
            const wrapper = getWrapper(props);
            const instance = wrapper.instance();
            instance.setState({
                isReloadNotificationVisible: true,
                isFileError: true,
            });
            file = { id: '123' };
            instance.stagedFile = file;
            instance.loadFileFromStage();
            expect(instance.state.file).toEqual(file);
            expect(instance.stagedFile).toBeUndefined();
            expect(instance.state.isReloadNotificationVisible).toBeFalsy();
            expect(instance.state.error).toBeUndefined();
        });
    });

    describe('closeReloadNotification()', () => {
        test('should set new file in state if it exists', () => {
            const wrapper = getWrapper(props);
            const instance = wrapper.instance();
            instance.setState({
                isReloadNotificationVisible: true,
            });
            instance.closeReloadNotification();
            expect(instance.state.isReloadNotificationVisible).toBeFalsy();
        });
    });

    describe('prefetch()', () => {
        let instance;
        let token;

        beforeEach(() => {
            token = jest.fn();
            instance = getWrapper({ fileId: 'foo', token }).instance();
            instance.prefetchFileAPI = { destroy: jest.fn(), getFile: jest.fn(), isDestroyed: jest.fn(() => false) };
            TokenService.default.cacheTokens = jest.fn().mockReturnValueOnce(Promise.resolve());
        });

        test('should prefetch files', async () => {
            const options = {
                fields: PREVIEW_FIELDS_TO_FETCH,
                refreshCache: false,
            };

            await instance.prefetch(['1', '2', '3']);

            expect(TokenService.default.cacheTokens).toHaveBeenCalledWith(['file_1', 'file_2', 'file_3'], token);
            expect(instance.prefetchFileAPI.getFile).toHaveBeenCalledTimes(3);
            expect(instance.prefetchFileAPI.getFile).toHaveBeenNthCalledWith(1, '1', noop, noop, options);
            expect(instance.prefetchFileAPI.getFile).toHaveBeenNthCalledWith(2, '2', noop, noop, options);
            expect(instance.prefetchFileAPI.getFile).toHaveBeenNthCalledWith(3, '3', noop, noop, options);
        });

        test('should not destroy the File API fetching the current file', async () => {
            const currentFileAPI = instance.api.getFileAPI();

            await instance.prefetch(['1', '2', '3']);

            expect(currentFileAPI.isDestroyed()).toBe(false);
        });

        test.each`
            scenario                                   | navigate
            ${'the file changed'}                      | ${() => ['other']}
            ${'the user navigated away and came back'} | ${originalFileId => ['other', originalFileId]}
        `('should skip prefetching if $scenario while tokens were fetched', async ({ navigate }) => {
            const prevPrefetchFileAPI = instance.prefetchFileAPI;
            let replacementGetFile;
            instance.fetchFile = jest.fn();
            TokenService.default.cacheTokens = jest.fn().mockImplementationOnce(() => {
                navigate(instance.state.currentFileId).forEach(currentFileId => instance.setState({ currentFileId }));
                replacementGetFile = jest.spyOn(instance.prefetchFileAPI, 'getFile').mockImplementation(noop);
                return Promise.resolve();
            });

            await instance.prefetch(['1', '2', '3']);

            expect(prevPrefetchFileAPI.getFile).not.toHaveBeenCalled();
            expect(replacementGetFile).not.toHaveBeenCalled();
        });

        test('should skip prefetching if the prefetch File API was destroyed while tokens were fetched', async () => {
            TokenService.default.cacheTokens = jest.fn().mockImplementationOnce(() => {
                instance.prefetchFileAPI.isDestroyed.mockReturnValue(true);
                return Promise.resolve();
            });

            await instance.prefetch(['1', '2', '3']);

            expect(instance.prefetchFileAPI.getFile).not.toHaveBeenCalled();
        });

        test('should not reset the fetch time of the current file', async () => {
            instance.fetchFileStartTime = 50;
            instance.fetchFileEndTime = 75;

            await instance.prefetch(['1', '2', '3']);

            expect(instance.fetchFileStartTime).toBe(50);
            expect(instance.fetchFileEndTime).toBe(75);
        });
    });

    describe('clearCache()', () => {
        test('should replace the prefetch File API so it uses the new cache', () => {
            const instance = getWrapper(props).instance();
            const prevPrefetchFileAPI = instance.prefetchFileAPI;

            instance.clearCache();

            expect(prevPrefetchFileAPI.isDestroyed()).toBe(true);
            expect(instance.prefetchFileAPI).not.toBe(prevPrefetchFileAPI);
            expect(instance.prefetchFileAPI.getCache()).toBe(instance.api.getCache());
        });
    });

    describe('updatePreviewToken()', () => {
        let instance;
        const token = 'token';
        beforeEach(() => {
            const wrapper = getWrapper({
                token,
                fileId: 'foo',
            });
            instance = wrapper.instance();
        });

        test('should update the preview token and not reload', () => {
            instance.preview = new global.Box.Preview();
            instance.updatePreviewToken();

            expect(instance.preview.updateToken).toBeCalledWith(token, false);
        });
    });

    describe('componentDidUpdate()', () => {
        let wrapper;
        let instance;
        const token = 'token';
        beforeEach(() => {
            wrapper = getWrapper({
                token,
                fileId: 'foo',
            });
            instance = wrapper.instance();
            instance.fetchFile = jest.fn();
            instance.destroyPreview = jest.fn();
            instance.shouldLoadPreview = jest.fn();
            instance.updatePreviewToken = jest.fn();
            instance.loadPreview = jest.fn();
        });

        test('should destroy preview and load the file if fileId changed', () => {
            wrapper.setProps({
                fileId: 'bar',
            });
            expect(instance.destroyPreview).toBeCalledTimes(1);
            expect(instance.fetchFile).toBeCalledTimes(1);
        });

        test('should cancel in-flight prefetches if fileId changed', () => {
            const prevPrefetchFileAPI = instance.prefetchFileAPI;

            wrapper.setProps({ fileId: 'bar' });

            expect(prevPrefetchFileAPI.isDestroyed()).toBe(true);
            expect(instance.prefetchFileAPI.isDestroyed()).toBe(false);
        });

        test('should not cancel in-flight prefetches if fileId has not changed', () => {
            const prevPrefetchFileAPI = instance.prefetchFileAPI;

            wrapper.setProps({ foo: 'bar' });

            expect(instance.prefetchFileAPI).toBe(prevPrefetchFileAPI);
            expect(prevPrefetchFileAPI.isDestroyed()).toBe(false);
        });

        test('should update the loading state if fileId changes', () => {
            wrapper.setState({ isLoading: false }); // Simulate existing preview
            wrapper.setProps({ fileId: 'bar' });

            expect(wrapper.state('isLoading')).toBe(true);
        });

        test('should drop a pending startAt if fileId changes', () => {
            wrapper.setState({ startAt: { unit: 'seconds', value: 5 } });
            wrapper.setProps({ fileId: 'bar' });

            expect(wrapper.state('startAt')).toBeUndefined();
        });

        test("should load preview if fileId hasn't changed and shouldLoadPreview returns true", () => {
            instance.shouldLoadPreview = jest.fn().mockReturnValue(true);
            wrapper.setProps({
                foo: 'bar',
            });
            expect(instance.loadPreview).toBeCalledTimes(1);
        });

        test('should set isLoading true when shouldLoadPreview returns true', () => {
            instance.shouldLoadPreview = jest.fn().mockReturnValue(true);
            wrapper.setState({ isLoading: false });
            // Trigger componentDidUpdate without changing fileId
            wrapper.setProps({ foo: 'bar' });

            expect(instance.loadPreview).toHaveBeenCalled();
            expect(instance.destroyPreview).toHaveBeenCalledWith(false);
            expect(wrapper.state('isLoading')).toBe(true);
        });

        test('should clear a previous error when a version change triggers a reload', () => {
            // Simulate a prior preview error followed by the user selecting a new version.
            // The error must be cleared before the reload so a successful load does not
            // retain the stale error in PreviewMask.
            instance.shouldLoadPreview = jest.fn().mockReturnValue(true);
            wrapper.setState({ error: { code: 'some_error' } });

            wrapper.setProps({ foo: 'bar' });

            expect(wrapper.state('error')).toBeUndefined();
        });

        test('should update the preview with the new token if it changes', () => {
            wrapper.setProps({
                token: 'bar',
            });
            expect(instance.updatePreviewToken).toBeCalledTimes(1);
        });

        test('should update experiences in preview when previewExperiences changes', async () => {
            instance.preview = new global.Box.Preview();
            wrapper.setProps({
                previewExperiences: {},
            });

            expect(instance.preview.updateExperiences).toBeCalledTimes(1);
        });

        test('should clear selectedVersion when comparison starts', () => {
            instance.shouldLoadPreview = jest.fn().mockReturnValue(false);
            wrapper.setState({ selectedVersion: { id: '12345' } });

            wrapper.setProps({ isComparing: true });

            expect(wrapper.state('selectedVersion')).toBeUndefined();
        });

        test('should stamp comparison flags on the live preview when comparison starts without a reload', () => {
            instance.shouldLoadPreview = jest.fn().mockReturnValue(false);
            instance.preview = {
                setComparisonMode: jest.fn(),
                updateExperiences: jest.fn(),
            };

            wrapper.setProps({ isComparing: true });

            expect(instance.preview.setComparisonMode).toHaveBeenCalledWith({
                isComparing: true,
                isComparedPreview: false,
            });
        });

        test('should not stamp comparison flags when the preview is reloading anyway', () => {
            instance.shouldLoadPreview = jest.fn().mockReturnValue(true);
            const livePreview = {
                destroy: jest.fn(),
                removeAllListeners: jest.fn(),
                setComparisonMode: jest.fn(),
                updateExperiences: jest.fn(),
            };
            instance.preview = livePreview;

            wrapper.setProps({ isComparing: true });

            expect(livePreview.setComparisonMode).not.toHaveBeenCalled();
        });

        describe('comparison banner', () => {
            const comparisonBanner = { onDownload: jest.fn() };

            beforeEach(() => {
                instance.shouldLoadPreview = jest.fn().mockReturnValue(false);
                instance.preview = {
                    options: {},
                    updateComparisonBanner: jest.fn(),
                };
            });

            test('should push a changed banner to the live preview', () => {
                wrapper.setProps({ comparisonBanner });

                expect(instance.preview.options.comparisonBanner).toBe(comparisonBanner);
                expect(instance.preview.updateComparisonBanner).toHaveBeenCalledTimes(1);
            });

            test('should push an empty banner when the banner is cleared', () => {
                wrapper.setProps({ comparisonBanner });
                wrapper.setProps({ comparisonBanner: undefined });

                expect(instance.preview.options.comparisonBanner).toEqual({});
                expect(instance.preview.updateComparisonBanner).toHaveBeenCalledTimes(2);
            });

            test('should not push the banner when it did not change', () => {
                wrapper.setProps({ foo: 'bar' });

                expect(instance.preview.options.comparisonBanner).toBeUndefined();
                expect(instance.preview.updateComparisonBanner).not.toHaveBeenCalled();
            });

            test('should not push the banner when the preview is reloading anyway', () => {
                instance.shouldLoadPreview = jest.fn().mockReturnValue(true);

                wrapper.setProps({ comparisonBanner });

                expect(instance.preview.options.comparisonBanner).toBeUndefined();
                expect(instance.preview.updateComparisonBanner).not.toHaveBeenCalled();
            });

            test('should not push the banner when the preview has no updateComparisonBanner', () => {
                instance.preview = { options: {} };

                wrapper.setProps({ comparisonBanner });

                expect(instance.preview.options.comparisonBanner).toBeUndefined();
            });

            test('should not push the banner when there is no live preview', () => {
                instance.preview = undefined;

                expect(() => wrapper.setProps({ comparisonBanner })).not.toThrow();
            });
        });
    });

    describe('getDerivedStateFromProps()', () => {
        let wrapper;
        const token = 'token';
        const initialFileId = 'foo';
        const newFileId = 'bar';
        const currentFileId = 'currentFileId';
        const prevFileIdProp = 'prevFileIdProp';

        beforeEach(() => {
            wrapper = getWrapper({
                token,
                fileId: initialFileId,
            });
            expect(wrapper.state(currentFileId)).toBe(initialFileId);
        });
        test('should update the currentFileId in state if the fileId prop changes', () => {
            wrapper.setProps({
                fileId: newFileId,
            });
            expect(wrapper.state(currentFileId)).toBe(newFileId);
        });

        test('should not update the currentFileId in state if the fileId prop stays the same', () => {
            wrapper.setState({
                currentFileId: newFileId,
            });
            expect(wrapper.state(currentFileId)).toBe(newFileId);
            wrapper.setProps({
                fileId: initialFileId,
                foo: 'baz',
            });
            expect(wrapper.state(currentFileId)).toBe(newFileId);
        });

        test('should update preview if navigation occurs then browser back clicked', () => {
            // navigation
            wrapper.setState({
                currentFileId: newFileId,
            });
            expect(wrapper.state(prevFileIdProp)).toBe(initialFileId);
            expect(wrapper.state(currentFileId)).toBe(newFileId);

            // URL update
            wrapper.setProps({
                fileId: newFileId,
                foo: 'baz',
            });
            expect(wrapper.state(currentFileId)).toBe(newFileId);
            expect(wrapper.state(prevFileIdProp)).toBe(newFileId);

            // browser back
            wrapper.setProps({
                fileId: initialFileId,
                foo: 'baz',
            });
            expect(wrapper.state(prevFileIdProp)).toBe(initialFileId);
            expect(wrapper.state(currentFileId)).toBe(initialFileId);
        });

        test('should have the correct state when navigation and props update', () => {
            // navigation
            wrapper.setState({
                currentFileId: newFileId,
            });
            expect(wrapper.state(prevFileIdProp)).toBe(initialFileId);
            expect(wrapper.state(currentFileId)).toBe(newFileId);

            // URL update
            wrapper.setProps({
                fileId: newFileId,
            });
            expect(wrapper.state(currentFileId)).toBe(newFileId);
            expect(wrapper.state(prevFileIdProp)).toBe(newFileId);

            // browser back
            wrapper.setProps({
                fileId: initialFileId,
            });
            expect(wrapper.state(prevFileIdProp)).toBe(initialFileId);
            expect(wrapper.state(currentFileId)).toBe(initialFileId);

            // browser forward
            wrapper.setProps({
                fileId: newFileId,
            });
            expect(wrapper.state(prevFileIdProp)).toBe(newFileId);
            expect(wrapper.state(currentFileId)).toBe(newFileId);

            // browser back
            wrapper.setProps({
                fileId: initialFileId,
            });
            expect(wrapper.state(prevFileIdProp)).toBe(initialFileId);
            expect(wrapper.state(currentFileId)).toBe(initialFileId);

            // navigation
            wrapper.setState({
                currentFileId: newFileId,
            });
            expect(wrapper.state(prevFileIdProp)).toBe(initialFileId);
            expect(wrapper.state(currentFileId)).toBe(newFileId);

            // URL update
            wrapper.setProps({
                fileId: newFileId,
            });
            expect(wrapper.state(currentFileId)).toBe(newFileId);
            expect(wrapper.state(prevFileIdProp)).toBe(newFileId);
        });
    });

    describe('canAnnotate()', () => {
        let wrapper;
        let instance;

        beforeEach(() => {
            file = {
                id: '123',
                permissions: {
                    can_annotate: true,
                },
            };
        });

        test('should return true if showAnnotations prop is true and there are annotations edit permissions', () => {
            wrapper = getWrapper({ ...props, showAnnotations: true });
            instance = wrapper.instance();
            wrapper.setState({ file });
            expect(instance.canAnnotate()).toBeTruthy();
        });

        test('should return false if showAnnotations prop is false (default is false)', () => {
            wrapper = getWrapper(props);
            instance = wrapper.instance();
            wrapper.setState({ file });
            expect(instance.canAnnotate()).toBeFalsy();
        });

        test('should return false if can_annotate permission is false', () => {
            wrapper = getWrapper({ ...props, showAnnotations: true });
            wrapper = getWrapper(props);
            instance = wrapper.instance();
            file.permissions.can_annotate = false;
            wrapper.setState({ file });
            expect(instance.canAnnotate()).toBeFalsy();
        });
    });

    describe('canViewAnnotations()', () => {
        let wrapper;
        let instance;

        beforeEach(() => {
            props.showAnnotations = true;
            file = {
                id: '123',
                permissions: {
                    can_annotate: true,
                    can_view_annotations_all: false,
                    can_view_annotations_self: false,
                },
            };
        });

        test('should return true if showAnnotations prop is true and has can_annotate permission', () => {
            wrapper = getWrapper(props);
            instance = wrapper.instance();
            instance.canAnnotate = jest.fn().mockReturnValue(true);
            wrapper.setState({ file });
            expect(instance.canViewAnnotations()).toBeTruthy();
        });

        test('should return true if showAnnotations prop is true and has can view all annotations', () => {
            file.permissions = {
                can_annotate: false,
                can_view_annotations_all: true,
                can_view_annotations_self: false,
            };
            wrapper = getWrapper(props);
            instance = wrapper.instance();
            wrapper.setState({ file });
            expect(instance.canViewAnnotations()).toBeTruthy();
        });

        test('should return true if showAnnotations prop is true and has can view self annotations', () => {
            file.permissions = {
                can_annotate: false,
                can_view_annotations_all: false,
                can_view_annotations_self: true,
            };
            wrapper = getWrapper(props);
            instance = wrapper.instance();
            wrapper.setState({ file });
            expect(instance.canViewAnnotations()).toBeTruthy();
        });

        test('should return false if showAnnotations prop is false', () => {
            props.showAnnotations = false;
            wrapper = getWrapper(props);
            instance = wrapper.instance();
            wrapper.setState({ file });
            expect(instance.canViewAnnotations()).toBeFalsy();
        });

        test('should return false if there are no view or edit permissions', () => {
            wrapper = getWrapper(props);
            props.showAnnotations = true;

            file.permissions = {
                can_annotate: false,
                can_view_annotations_all: false,
                can_view_annotations_self: false,
            };

            instance = wrapper.instance();
            wrapper.setState({ file });
            expect(instance.canViewAnnotations()).toBeFalsy();
        });
    });

    describe('componentWillUnmount()', () => {
        let wrapper;
        let instance;

        beforeEach(() => {
            wrapper = getWrapper(props, {
                disableLifecycleMethods: true,
            });
            instance = wrapper.instance();
            instance.api = {
                destroy: jest.fn(),
            };
            instance.prefetchFileAPI = {
                destroy: jest.fn(),
            };
            instance.destroyPreview = jest.fn();
        });

        test('shoud destroy the API and preview', () => {
            instance.componentWillUnmount();
            expect(instance.api.destroy).toHaveBeenCalledWith(false);
            expect(instance.prefetchFileAPI.destroy).toHaveBeenCalled();
            expect(instance.destroyPreview).toHaveBeenCalled();
        });
    });

    describe('onVersionChange()', () => {
        test('should update selectedVersion when not comparing', () => {
            const onVersionChange = jest.fn();
            const wrapper = getWrapper({ onVersionChange });
            const instance = wrapper.instance();
            const version = { id: '12345' };

            instance.onVersionChange(version);

            expect(onVersionChange).toHaveBeenCalledWith(version, {});
            expect(wrapper.state('selectedVersion')).toEqual(version);
        });

        test('should notify the host but not update selectedVersion when comparing', () => {
            const onVersionChange = jest.fn();
            const wrapper = getWrapper({ isComparing: true, onVersionChange });
            const instance = wrapper.instance();
            const version = { id: '12345' };

            instance.onVersionChange(version);

            expect(onVersionChange).toHaveBeenCalledWith(version, {});
            expect(wrapper.state('selectedVersion')).toBeUndefined();
        });

        test('should not notify the host when an annotation returns to the current version while comparing', () => {
            const onVersionChange = jest.fn();
            const wrapper = getWrapper({ isComparing: true, onVersionChange });
            const instance = wrapper.instance();
            const version = { id: '12345' };

            instance.onVersionChange(version, {
                currentVersionId: '12345',
                triggeredBy: 'annotation',
                updateVersionToCurrent: jest.fn(),
            });

            expect(onVersionChange).not.toHaveBeenCalled();
            expect(wrapper.state('selectedVersion')).toBeUndefined();
        });

        test('should notify the host for an annotation on another version so the compared pane follows', () => {
            const onVersionChange = jest.fn();
            const wrapper = getWrapper({ isComparing: true, onVersionChange });
            const instance = wrapper.instance();
            const version = { id: '999' };
            const additionalVersionInfo = { currentVersionId: '12345', triggeredBy: 'annotation' };

            instance.onVersionChange(version, additionalVersionInfo);

            expect(onVersionChange).toHaveBeenCalledWith(version, additionalVersionInfo);
            expect(wrapper.state('selectedVersion')).toBeUndefined();
        });

        test('should not notify the host for the annotation-driven version reset when comparing', () => {
            const onVersionChange = jest.fn();
            const wrapper = getWrapper({ isComparing: true, onVersionChange });
            const instance = wrapper.instance();

            instance.onVersionChange(null, { triggeredBy: 'annotation' });

            expect(onVersionChange).not.toHaveBeenCalled();
        });

        test('should notify the host for the annotation-driven version reset when not comparing', () => {
            const onVersionChange = jest.fn();
            const wrapper = getWrapper({ onVersionChange });
            const instance = wrapper.instance();

            instance.onVersionChange(null, { triggeredBy: 'annotation' });

            expect(onVersionChange).toHaveBeenCalledWith(null, { triggeredBy: 'annotation' });
        });
    });

    describe('handleAnnotationSelect while comparing', () => {
        const getAnnotation = fileVersionId => ({
            id: 'anno-1',
            file_version: { id: fileVersionId },
            target: { location: { type: 'page', value: 3 } },
        });

        const getComparingWrapper = (overrideProps = {}) => {
            const wrapper = getWrapper({ isComparing: true, ...overrideProps });
            const instance = wrapper.instance();
            instance.setState({ file: { id: '123', file_version: { id: 'CURRENT' } } });
            const emit = jest.fn();
            jest.spyOn(instance, 'getViewer').mockReturnValue({ emit });
            return { emit, instance, wrapper };
        };

        test('should scroll in this pane for an annotation on the version it previews', () => {
            const onComparedAnnotationSelect = jest.fn();
            const { emit, instance } = getComparingWrapper({ onComparedAnnotationSelect });
            const annotation = getAnnotation('CURRENT');

            instance.handleAnnotationSelect(annotation);

            expect(emit).toHaveBeenCalledWith('scrolltoannotation', { id: 'anno-1', target: annotation.target });
            expect(onComparedAnnotationSelect).not.toHaveBeenCalled();
        });

        test('should defer current-pane scroll until preview load when asked', () => {
            const { emit, instance } = getComparingWrapper();
            const annotation = {
                ...getAnnotation('CURRENT'),
                target: { location: { type: 'frame', value: 1000 } },
            };

            instance.handleAnnotationSelect(annotation, true);

            expect(emit).not.toHaveBeenCalled();
            expect(instance.dynamicOnPreviewLoadAction).toBeDefined();
        });

        test('should hand an annotation on another version to the compared pane', () => {
            const onComparedAnnotationSelect = jest.fn();
            const { emit, instance } = getComparingWrapper({ onComparedAnnotationSelect });
            const annotation = getAnnotation('OLD');

            instance.handleAnnotationSelect(annotation, true);

            expect(onComparedAnnotationSelect).toHaveBeenCalledWith(annotation, true);
            expect(emit).not.toHaveBeenCalled();
        });

        test('should not change the version this pane previews', () => {
            const { instance, wrapper } = getComparingWrapper();

            instance.handleAnnotationSelect(getAnnotation('OLD'));

            expect(wrapper.state('startAt')).toBeUndefined();
        });
    });

    describe('handleCommentVersionSelect', () => {
        test('should start the next preview load at the comment timestamp in seconds', () => {
            const wrapper = getWrapper();

            wrapper.instance().handleCommentVersionSelect({ fileVersionId: 'OLD', startMs: 4623 });

            expect(wrapper.state('startAt')).toEqual({ unit: 'seconds', value: 4.623 });
        });

        test('should not set startAt while comparing', () => {
            const wrapper = getWrapper({ isComparing: true });

            wrapper.instance().handleCommentVersionSelect({ fileVersionId: 'OLD', startMs: 4623 });

            expect(wrapper.state('startAt')).toBeUndefined();
        });
    });

    describe('handleAnnotationSelect', () => {
        test.each`
            annotationFileVersionId | selectedVersionId | locationType | setStateCount
            ${'123'}                | ${'124'}          | ${'page'}    | ${1}
            ${'124'}                | ${'124'}          | ${'page'}    | ${0}
            ${'123'}                | ${'124'}          | ${'frame'}   | ${1}
            ${'123'}                | ${'124'}          | ${''}        | ${0}
            ${undefined}            | ${'124'}          | ${'page'}    | ${0}
        `(
            'should call onVersionChange $onVersionChangeCount times and setState $setStateCount times',
            ({ annotationFileVersionId, selectedVersionId, locationType, setStateCount }) => {
                const annotation = {
                    id: '123',
                    file_version: {
                        id: annotationFileVersionId,
                    },
                    target: {
                        location: {
                            type: locationType,
                        },
                    },
                };

                const emit = jest.fn();
                const wrapper = getWrapper();
                const instance = wrapper.instance();

                jest.spyOn(instance, 'getViewer').mockReturnValue({ emit });

                wrapper.setState({ selectedVersion: { id: selectedVersionId } });
                instance.setState = jest.fn();

                instance.handleAnnotationSelect(annotation);

                expect(instance.setState).toHaveBeenCalledTimes(setStateCount);
                expect(emit).toBeCalledWith('scrolltoannotation', { id: annotation.id, target: annotation.target });
            },
        );

        test('should set startAt with seconds-converted value for cross-version frame annotations', () => {
            const annotation = {
                id: '123',
                file_version: { id: '123' },
                target: { location: { type: 'frame', value: 4623 } },
            };
            const wrapper = getWrapper();
            const instance = wrapper.instance();
            wrapper.setState({ selectedVersion: { id: '124' } });
            jest.spyOn(instance, 'getViewer').mockReturnValue({ emit: jest.fn() });
            instance.setState = jest.fn();

            instance.handleAnnotationSelect(annotation);

            expect(instance.setState).toHaveBeenCalledWith({
                startAt: { unit: 'seconds', value: 4.623 },
            });
        });

        test('should set startAt with the page number for cross-version page annotations', () => {
            const annotation = {
                id: '123',
                file_version: { id: '123' },
                target: { location: { type: 'page', value: 5 } },
            };
            const wrapper = getWrapper();
            const instance = wrapper.instance();
            wrapper.setState({ selectedVersion: { id: '124' } });
            jest.spyOn(instance, 'getViewer').mockReturnValue({ emit: jest.fn() });
            instance.setState = jest.fn();

            instance.handleAnnotationSelect(annotation);

            expect(instance.setState).toHaveBeenCalledWith({
                startAt: { unit: 'pages', value: 5 },
            });
        });

        test.each`
            annotationFileVersionId | selectedVersionId | locationType | deferScrollToOnload
            ${'123'}                | ${'124'}          | ${'frame'}   | ${true}
            ${'123'}                | ${'124'}          | ${'page'}    | ${false}
        `(
            'should not call emit scrolltoannotation if deferScrollToOnload is $deferScrollToOnload',
            ({ annotationFileVersionId, selectedVersionId, locationType, deferScrollToOnload }) => {
                const annotation = {
                    id: '123',
                    file_version: { id: annotationFileVersionId },
                    target: { location: { type: locationType } },
                };
                const wrapper = getWrapper();
                const instance = wrapper.instance();
                wrapper.setState({ selectedVersion: { id: selectedVersionId } });
                const emit = jest.fn();
                jest.spyOn(instance, 'getViewer').mockReturnValue({ emit });
                instance.setState = jest.fn();

                instance.handleAnnotationSelect(annotation, deferScrollToOnload);
                if (deferScrollToOnload) {
                    expect(emit).not.toBeCalled();
                    expect(instance.dynamicOnPreviewLoadAction).toBeDefined();
                } else {
                    expect(emit).toBeCalledWith('scrolltoannotation', { id: annotation.id, target: annotation.target });
                    expect(instance.dynamicOnPreviewLoadAction).not.toBeDefined();
                }
            },
        );
        test('should set dynamicOnPreviewLoadAction and execute scrollToFrameAnnotation properly if deferScrollToOnload is true', () => {
            const annotation = {
                id: '123',
                file_version: { id: '123' },
                target: { location: { type: 'frame' } },
            };
            const wrapper = getWrapper();
            const instance = wrapper.instance();
            wrapper.setState({ selectedVersion: { id: 123 } });
            const emit = jest.fn();
            jest.spyOn(instance, 'getViewer').mockReturnValue({ emit });
            instance.setState = jest.fn();
            instance.handleAnnotationSelect(annotation, true);
            expect(instance.dynamicOnPreviewLoadAction).toBeDefined();
            let handleLoadedData;
            const mockAddEventListener = jest.fn().mockImplementation((listener, callback) => {
                expect(listener).toBe('loadeddata');
                expect(callback).toBeDefined();
                handleLoadedData = callback;
            });
            const mockRemoveEventListener = jest.fn().mockImplementation((listener, callback) => {
                expect(listener).toBe('loadeddata');
                expect(callback).toEqual(handleLoadedData);
                handleLoadedData = null;
            });
            jest.spyOn(document, 'querySelector').mockReturnValue({
                addEventListener: mockAddEventListener,
                removeEventListener: mockRemoveEventListener,
            });
            instance.dynamicOnPreviewLoadAction();
            expect(mockAddEventListener).toBeCalledWith('loadeddata', handleLoadedData);
            handleLoadedData();
            expect(emit).toBeCalledWith('scrolltoannotation', { id: annotation.id, target: annotation.target });
            expect(instance.dynamicOnPreviewLoadAction).toBeNull();
            expect(mockRemoveEventListener).toHaveBeenCalledTimes(1);
        });

        test('dynamicOnPreviewLoadAction should return if video player does not exist', () => {
            const annotation = {
                id: '123',
                file_version: { id: '123' },
                target: { location: { type: 'frame' } },
            };
            const wrapper = getWrapper();
            const instance = wrapper.instance();
            wrapper.setState({ selectedVersion: { id: 123 } });
            const emit = jest.fn();
            jest.spyOn(instance, 'getViewer').mockReturnValue({ emit });
            instance.setState = jest.fn();
            jest.spyOn(document, 'querySelector').mockReturnValue(null);
            instance.handleAnnotationSelect(annotation, true);
            instance.dynamicOnPreviewLoadAction();
            expect(instance.dynamicOnPreviewLoadAction).toBeNull();
            expect(emit).not.toBeCalled();
        });

        test('dynamicOnPreviewLoadAction should still call emit scrolltoannotation if target location type is not frame', () => {
            const annotation = {
                id: '123',
                file_version: { id: '123' },
                target: { location: { type: 'page' } },
            };
            const wrapper = getWrapper();
            const instance = wrapper.instance();
            wrapper.setState({ selectedVersion: { id: 123 } });
            const emit = jest.fn();
            jest.spyOn(instance, 'getViewer').mockReturnValue({ emit });
            const scrollToFrameAnnotation = jest.fn();
            jest.spyOn(instance, 'scrollToFrameAnnotation').mockReturnValue(scrollToFrameAnnotation);
            instance.setState = jest.fn();
            instance.handleAnnotationSelect(annotation, true);
            instance.dynamicOnPreviewLoadAction();
            expect(scrollToFrameAnnotation).not.toBeCalled();
            expect(emit).toBeCalledWith('scrolltoannotation', { id: annotation.id, target: annotation.target });
            expect(instance.dynamicOnPreviewLoadAction).toBeNull();
        });
    });

    describe('getThumbnail()', () => {
        let instance;
        let wrapper;
        const pageNumber = 1;

        beforeEach(() => {
            wrapper = getWrapper();
            instance = wrapper.instance();
            file = {
                id: '123',
            };
        });

        test('should call the preview getThumbnail function', () => {
            const getThumbnailStub = jest.fn();
            wrapper.setState({ file });
            instance.preview = new global.Box.Preview();
            instance.preview.viewer = {
                getThumbnail: getThumbnailStub,
            };
            const pageThumbnail = instance.getThumbnail(pageNumber);
            expect(pageThumbnail).not.toBeNull();
            expect(getThumbnailStub).toBeCalledWith(pageNumber);
        });

        test('should return null if the preview viewer does not exists', () => {
            wrapper.setState({ file });
            const pageThumbnail = instance.getThumbnail(pageNumber);

            expect(pageThumbnail).toBeNull();
        });
    });

    describe('scrollToFrameAnnotation()', () => {
        let annotation;
        let addEventListener;
        let removeEventListener;
        let mockVideoPlayer;
        beforeEach(() => {
            addEventListener = jest.fn();
            removeEventListener = jest.fn();
            mockVideoPlayer = {
                addEventListener,
                removeEventListener,
                readyState: 0,
            };

            annotation = {
                id: '123',
                file_version: { id: '123' },
                target: { location: { type: 'frame' } },
            };

            jest.spyOn(document, 'querySelector').mockImplementation(selector => {
                expect(selector).toBe('.bp-media-container video');
                return mockVideoPlayer;
            });
        });

        afterEach(() => {
            jest.clearAllMocks();
        });

        test('should return if the video player does not exist', () => {
            const wrapper = getWrapper();
            const instance = wrapper.instance();
            const emit = jest.fn();
            jest.spyOn(instance, 'getViewer').mockReturnValue({ emit });
            jest.spyOn(document, 'querySelector').mockReturnValue(null);
            instance.scrollToFrameAnnotation(annotation.id, annotation.target);
            expect(instance.dynamicOnPreviewLoadAction).toBeNull();
            expect(emit).not.toBeCalled();
        });

        test('should emit scrolltoannotation if video player is ready to seek and do not set video player event listener', () => {
            const wrapper = getWrapper();
            const instance = wrapper.instance();
            const emit = jest.fn();
            jest.spyOn(instance, 'getViewer').mockReturnValue({ emit });
            mockVideoPlayer.readyState = 4;
            instance.scrollToFrameAnnotation(annotation.id, annotation.target);
            expect(emit).toBeCalledWith('scrolltoannotation', { id: annotation.id, target: annotation.target });
            expect(mockVideoPlayer.addEventListener).not.toBeCalled();
        });

        test('should not throw an error if the video player is ready to seek and the viewer is not found', () => {
            const wrapper = getWrapper();
            const instance = wrapper.instance();
            jest.spyOn(instance, 'getViewer').mockReturnValue(null);
            mockVideoPlayer.readyState = 4;
            instance.scrollToFrameAnnotation(annotation.id, annotation.target);
        });

        test('should add loadeddata event listener to video player if video player is not ready to seek', () => {
            const wrapper = getWrapper();
            const instance = wrapper.instance();
            wrapper.setState({ selectedVersion: { id: 123 } });
            const emit = jest.fn();
            jest.spyOn(instance, 'getViewer').mockReturnValue({ emit });
            mockVideoPlayer.readyState = 0;
            instance.scrollToFrameAnnotation(annotation.id, annotation.target);
            expect(emit).not.toBeCalled();
            expect(addEventListener).toBeCalledWith('loadeddata', expect.any(Function));
        });
    });

    describe('renderCustomPreview (custom preview content)', () => {
        const CustomPreview = () => <div className="custom-preview">Custom Content</div>;
        let onError;
        let onLoad;

        beforeEach(() => {
            onError = jest.fn();
            onLoad = jest.fn();
            file = {
                id: '123',
                name: 'test.md',
            };
            props = {
                token: 'token',
                fileId: file.id,
                apiHost: 'https://api.box.com',
                renderCustomPreview: childProps => <CustomPreview {...childProps} />,
                onError,
                onLoad,
            };
        });

        describe('componentDidMount()', () => {
            test('should always load preview library assets', () => {
                const loadStylesheetSpy = jest.spyOn(ContentPreview.prototype, 'loadStylesheet');
                const loadScriptSpy = jest.spyOn(ContentPreview.prototype, 'loadScript');
                getWrapper(props);
                expect(loadStylesheetSpy).toHaveBeenCalled();
                expect(loadScriptSpy).toHaveBeenCalled();
                loadStylesheetSpy.mockRestore();
                loadScriptSpy.mockRestore();
            });
        });

        describe('loadPreview()', () => {
            test('should return early without loading Box.Preview when renderCustomPreview is provided', async () => {
                const wrapper = getWrapper(props);
                wrapper.setState({ file });
                const instance = wrapper.instance();
                instance.isPreviewLibraryLoaded = jest.fn().mockReturnValue(true);
                const getFileIdSpy = jest.spyOn(instance, 'getFileId');

                await instance.loadPreview();

                expect(getFileIdSpy).not.toHaveBeenCalled();
                expect(instance.preview).toBeUndefined();
            });

            test('should return early for a compared markdown file', async () => {
                const wrapper = getWrapper({ ...props, isComparedPreview: true });
                wrapper.setState({ file: { ...file, extension: 'md' } });
                const instance = wrapper.instance();
                instance.isPreviewLibraryLoaded = jest.fn().mockReturnValue(true);
                const getFileIdSpy = jest.spyOn(instance, 'getFileId');

                await instance.loadPreview();

                expect(getFileIdSpy).not.toHaveBeenCalled();
                expect(instance.preview).toBeUndefined();
            });

            test('should return early for a compared pane when renderCustomPreview is provided', async () => {
                const wrapper = getWrapper({ ...props, isComparedPreview: true });
                wrapper.setState({ file: { ...file, extension: 'pdf', name: 'test.pdf' } });
                const instance = wrapper.instance();
                instance.isPreviewLibraryLoaded = jest.fn().mockReturnValue(true);
                const getFileIdSpy = jest.spyOn(instance, 'getFileId');

                await instance.loadPreview();

                expect(getFileIdSpy).not.toHaveBeenCalled();
                expect(instance.preview).toBeUndefined();
            });

            test('should load Box.Preview normally when renderCustomPreview is not provided', async () => {
                const propsWithoutCustom = { ...props };
                delete propsWithoutCustom.renderCustomPreview;
                const wrapper = getWrapper(propsWithoutCustom);
                wrapper.setState({ file });
                const instance = wrapper.instance();
                instance.isPreviewLibraryLoaded = jest.fn().mockReturnValue(true);

                await instance.loadPreview();

                expect(instance.preview).toBeDefined();
                expect(instance.preview.show).toHaveBeenCalled();
            });
        });

        describe('onKeyDown()', () => {
            test('should return early when renderCustomPreview is provided', () => {
                const wrapper = getWrapper({ ...props, useHotkeys: true });
                const instance = wrapper.instance();
                const event = {
                    key: 'ArrowRight',
                    preventDefault: jest.fn(),
                    stopPropagation: jest.fn(),
                };

                instance.onKeyDown(event);

                expect(event.preventDefault).not.toHaveBeenCalled();
                expect(event.stopPropagation).not.toHaveBeenCalled();
            });

            test('should not return early due to renderCustomPreview when it is not provided', () => {
                const propsWithoutCustom = { ...props, useHotkeys: true };
                delete propsWithoutCustom.renderCustomPreview;
                const wrapper = getWrapper(propsWithoutCustom);
                const instance = wrapper.instance();

                // Spy on getViewer to verify we get past the renderCustomPreview check
                const getViewerSpy = jest.spyOn(instance, 'getViewer');

                const event = {
                    key: 'ArrowRight',
                    which: 39,
                    keyCode: 39,
                    preventDefault: jest.fn(),
                    stopPropagation: jest.fn(),
                    target: document.createElement('div'),
                };

                instance.onKeyDown(event);

                // If we got past the renderCustomPreview check, getViewer should have been called
                // This proves the early return for renderCustomPreview didn't trigger
                expect(getViewerSpy).toHaveBeenCalled();
                getViewerSpy.mockRestore();
            });
        });

        describe('render()', () => {
            test('should render custom preview content inside .bcpr-content when renderCustomPreview is provided', () => {
                const wrapper = getWrapper(props);
                wrapper.setState({ file });

                // Find the Measure component and extract its render prop
                const measureComponent = wrapper.find('Measure');
                expect(measureComponent.exists()).toBe(true);

                // Get the render function (children prop) and call it with mock measureRef
                const renderProp = measureComponent.prop('children');
                const measureContent = shallow(<div>{renderProp({ measureRef: jest.fn() })}</div>);

                // Now verify CustomPreviewWrapper is rendered
                expect(measureContent.find('CustomPreviewWrapper').exists()).toBe(true);

                // Verify renderCustomPreview is passed to the wrapper
                const wrapperInstance = measureContent.find('CustomPreviewWrapper');
                expect(wrapperInstance.prop('renderCustomPreview')).toEqual(props.renderCustomPreview);
            });

            test('should render the custom preview for a compared markdown file', () => {
                const wrapper = getWrapper({ ...props, isComparedPreview: true });
                wrapper.setState({ file: { ...file, extension: 'md' } });

                const renderProp = wrapper.find('Measure').prop('children');
                const measureContent = shallow(<div>{renderProp({ measureRef: jest.fn() })}</div>);

                expect(measureContent.find('CustomPreviewWrapper').exists()).toBe(true);
            });

            test('should render the custom preview for a compared pane when renderCustomPreview is provided', () => {
                const wrapper = getWrapper({ ...props, isComparedPreview: true });
                wrapper.setState({ file: { ...file, extension: 'pdf', name: 'test.pdf' } });

                const renderProp = wrapper.find('Measure').prop('children');
                const measureContent = shallow(<div>{renderProp({ measureRef: jest.fn() })}</div>);

                expect(measureContent.find('CustomPreviewWrapper').exists()).toBe(true);
            });

            describe('annotations', () => {
                const annotation = { id: 'a1', target: { location: { type: 'page', value: 1 } } };

                test('should hand the annotator callbacks and selection to the rendered custom preview', () => {
                    const onAnnotator = jest.fn();
                    const onAnnotatorUnregister = jest.fn();
                    const wrapper = getWrapper({ ...props, onAnnotator, onAnnotatorUnregister });
                    wrapper.setState({ file });
                    wrapper.instance().handleAnnotationSelect(annotation);
                    wrapper.update();
                    const renderProp = wrapper.find('Measure').prop('children');
                    const renderedContent = shallow(<div>{renderProp({ measureRef: jest.fn() })}</div>)
                        .find('CustomPreviewWrapper')
                        .dive()
                        .find('ErrorBoundary')
                        .prop('children').props.children;

                    expect(renderedContent.props.onAnnotator).toBe(onAnnotator);
                    expect(renderedContent.props.onAnnotatorUnregister).toBe(onAnnotatorUnregister);
                    expect(renderedContent.props.annotationSelection).toEqual({ annotation, seq: 1 });
                });

                test('should not hand the annotator callbacks to a compared custom preview', () => {
                    const onAnnotator = jest.fn();
                    const onAnnotatorUnregister = jest.fn();
                    const wrapper = getWrapper({
                        ...props,
                        isComparedPreview: true,
                        onAnnotator,
                        onAnnotatorUnregister,
                    });
                    wrapper.setState({ file });
                    const renderProp = wrapper.find('Measure').prop('children');
                    const customPreview = shallow(<div>{renderProp({ measureRef: jest.fn() })}</div>).find(
                        'CustomPreviewWrapper',
                    );

                    expect(customPreview.prop('onAnnotator')).not.toBe(onAnnotator);
                    expect(customPreview.prop('onAnnotatorUnregister')).not.toBe(onAnnotatorUnregister);
                });

                test('should increment annotationSelection seq on every select, including repeats', () => {
                    const wrapper = getWrapper(props);
                    wrapper.setState({ file });

                    wrapper.instance().handleAnnotationSelect(annotation);
                    expect(wrapper.state('annotationSelection')).toEqual({ annotation, seq: 1 });
                    wrapper.instance().handleAnnotationSelect(annotation);
                    expect(wrapper.state('annotationSelection')).toEqual({ annotation, seq: 2 });
                });

                test.each([0, 100])(
                    'should clear annotationSelection on file change and keep seq increasing (delay %i)',
                    loadingIndicatorDelayMs => {
                        const wrapper = getWrapper({ ...props, loadingIndicatorDelayMs });
                        const instance = wrapper.instance();
                        instance.destroyPreview = jest.fn();
                        instance.fetchFile = jest.fn();
                        wrapper.setState({ file });

                        instance.handleAnnotationSelect(annotation);
                        wrapper.setProps({ fileId: '456' });
                        expect(wrapper.state('annotationSelection')).toBeUndefined();

                        instance.handleAnnotationSelect(annotation);
                        expect(wrapper.state('annotationSelection')).toEqual({ annotation, seq: 2 });
                    },
                );

                test('should not set annotationSelection without a custom preview', () => {
                    const { renderCustomPreview, ...propsWithoutCustom } = props;
                    const wrapper = getWrapper(propsWithoutCustom);
                    wrapper.setState({ file });
                    wrapper.instance().getViewer = jest.fn().mockReturnValue({ emit: jest.fn() });

                    wrapper.instance().handleAnnotationSelect(annotation);

                    expect(wrapper.state('annotationSelection')).toBeUndefined();
                });
            });

            test('should pass previewVersion id as fileVersionId while comparing', () => {
                const wrapper = getWrapper({ ...props, isComparing: true, previewVersion: { id: '999' } });
                wrapper.setState({ file, selectedVersion: { id: '111' } });

                const renderProp = wrapper.find('Measure').prop('children');
                const measureContent = shallow(<div>{renderProp({ measureRef: jest.fn() })}</div>);

                expect(measureContent.find('CustomPreviewWrapper').prop('fileVersionId')).toBe('999');
            });

            test('should leave fileVersionId empty on the current comparison pane', () => {
                const wrapper = getWrapper({ ...props, isComparing: true });
                wrapper.setState({ file, selectedVersion: { id: '111' } });

                const renderProp = wrapper.find('Measure').prop('children');
                const measureContent = shallow(<div>{renderProp({ measureRef: jest.fn() })}</div>);

                expect(measureContent.find('CustomPreviewWrapper').prop('fileVersionId')).toBeUndefined();
            });

            test('should pass the selected version id as fileVersionId when not comparing', () => {
                const wrapper = getWrapper(props);
                wrapper.setState({ file, selectedVersion: { id: '111' } });

                const renderProp = wrapper.find('Measure').prop('children');
                const measureContent = shallow(<div>{renderProp({ measureRef: jest.fn() })}</div>);

                expect(measureContent.find('CustomPreviewWrapper').prop('fileVersionId')).toBe('111');
            });

            test('should pass correct props to custom preview content', () => {
                const wrapper = getWrapper(props);
                wrapper.setState({ file });
                const instance = wrapper.instance();

                // Find the Measure component and extract its render prop
                const measureComponent = wrapper.find('Measure');
                const renderProp = measureComponent.prop('children');
                const measureContent = shallow(<div>{renderProp({ measureRef: jest.fn() })}</div>);

                // Find the CustomPreviewWrapper
                const wrapperInstance = measureContent.find('CustomPreviewWrapper');

                // Verify props passed to wrapper
                expect(wrapperInstance.prop('fileId')).toBe(file.id);
                expect(wrapperInstance.prop('token')).toBe(props.token);
                expect(wrapperInstance.prop('apiHost')).toBe(props.apiHost);
                expect(wrapperInstance.prop('file')).toBe(file);
                expect(wrapperInstance.prop('renderCustomPreview')).toEqual(props.renderCustomPreview);
                expect(wrapperInstance.prop('onPreviewError')).toBe(instance.onPreviewError);
                expect(wrapperInstance.prop('onPreviewLoad')).toBe(instance.onPreviewLoad);

                // Shallow dive into CustomPreviewWrapper to verify render function is called with props
                const wrapperChildren = wrapperInstance.dive();
                const errorBoundary = wrapperChildren.find('ErrorBoundary');
                expect(errorBoundary.exists()).toBe(true);

                // The rendered content is wrapped in a fragment inside ErrorBoundary
                const fragment = errorBoundary.prop('children');
                // The actual custom preview content is inside the fragment
                const renderedContent = fragment.props.children;
                expect(renderedContent.props.fileId).toBe(file.id);
                expect(renderedContent.props.token).toBe(props.token);
                expect(renderedContent.props.apiHost).toBe(props.apiHost);
                expect(renderedContent.props.file).toBe(file);
                expect(typeof renderedContent.props.onError).toBe('function');
                expect(typeof renderedContent.props.onLoad).toBe('function');
            });

            test('should not render custom preview content when file is not loaded', () => {
                const wrapper = getWrapper(props);
                // Don't set file state - file should be undefined

                // Check if Measure component exists (it may not render without file)
                const measureComponent = wrapper.find('Measure');
                if (measureComponent.exists()) {
                    const renderProp = measureComponent.prop('children');
                    const measureContent = shallow(<div>{renderProp({ measureRef: jest.fn() })}</div>);

                    expect(measureContent.find('CustomPreviewWrapper').exists()).toBe(false);
                } else {
                    // If Measure doesn't exist, custom preview definitely isn't rendered
                    expect(measureComponent.exists()).toBe(false);
                }
            });

            test('should render normal preview when renderCustomPreview is not provided', () => {
                const propsWithoutCustom = { ...props };
                delete propsWithoutCustom.renderCustomPreview;
                const wrapper = getWrapper(propsWithoutCustom);
                wrapper.setState({ file });

                // Find the Measure component and extract its render prop
                const measureComponent = wrapper.find('Measure');
                const renderProp = measureComponent.prop('children');
                const measureContent = shallow(<div>{renderProp({ measureRef: jest.fn() })}</div>);

                const bcprContent = measureContent.find('.bcpr-content');
                expect(bcprContent.exists()).toBe(true);
                // Should only have the empty div, no CustomPreviewWrapper
                expect(bcprContent.find('CustomPreviewWrapper').exists()).toBe(false);
            });
        });

        describe('onPreviewLoad()', () => {
            test('should set isLoading to false before calling onLoad callback', () => {
                const wrapper = getWrapper(props);
                const instance = wrapper.instance();
                wrapper.setState({ isLoading: true });
                instance.focusPreview = jest.fn();
                instance.addFetchFileTimeToPreviewMetrics = jest.fn().mockReturnValue({
                    conversion: 0,
                    rendering: 100,
                    total: 100,
                });

                const data = {
                    file: { id: '123' },
                    metrics: {
                        time: {
                            conversion: 0,
                            rendering: 100,
                            total: 100,
                        },
                    },
                };

                instance.onPreviewLoad(data);

                expect(wrapper.state('isLoading')).toBe(false);
                expect(onLoad).toHaveBeenCalled();
            });
        });

        describe('error handling', () => {
            test('should wrap CustomPreview in ErrorBoundary', () => {
                const wrapper = getWrapper(props);
                wrapper.setState({ file });

                // Find the Measure component and extract its render prop
                const measureComponent = wrapper.find('Measure');
                const renderProp = measureComponent.prop('children');
                const measureContent = shallow(<div>{renderProp({ measureRef: jest.fn() })}</div>);

                // Find CustomPreviewWrapper
                const wrapperInstance = measureContent.find('CustomPreviewWrapper');
                expect(wrapperInstance.exists()).toBe(true);

                // Shallow dive into CustomPreviewWrapper to verify ErrorBoundary
                const wrapperChildren = wrapperInstance.dive();
                const errorBoundary = wrapperChildren.find('ErrorBoundary');
                expect(errorBoundary.exists()).toBe(true);
                expect(errorBoundary.prop('errorOrigin')).toBe('content_preview');
            });

            test('should call onPreviewError not onError in CustomPreview', () => {
                const wrapper = getWrapper(props);
                wrapper.setState({ file });
                const instance = wrapper.instance();

                // Verify the instance has onPreviewError method
                expect(typeof instance.onPreviewError).toBe('function');

                // Verify onError doesn't exist as an instance method
                expect(instance.onError).toBeUndefined();

                // Find CustomPreviewWrapper in render output
                const measureComponent = wrapper.find('Measure');
                const renderProp = measureComponent.prop('children');
                const measureContent = shallow(<div>{renderProp({ measureRef: jest.fn() })}</div>);

                const wrapperInstance = measureContent.find('CustomPreviewWrapper');

                if (wrapperInstance.exists()) {
                    // Verify CustomPreviewWrapper receives onPreviewError
                    expect(wrapperInstance.prop('onPreviewError')).toBe(instance.onPreviewError);
                }
            });
        });
    });

    describe('navigateToIndex() with onBeforeNavigate guard', () => {
        // SYNC GUARD TESTS
        test('should navigate when sync guard returns true', () => {
            const onBeforeNavigate = jest.fn().mockReturnValue(true);
            const onNavigate = jest.fn();
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onBeforeNavigate,
                onNavigate,
                fileId: 'file1',
            });
            const instance = wrapper.instance();

            instance.navigateToIndex(1);

            expect(onBeforeNavigate).toHaveBeenCalledWith('file2');
            expect(wrapper.state('currentFileId')).toBe('file2');
            expect(onNavigate).toHaveBeenCalledWith('file2');
        });

        test('should block navigation when sync guard returns false', () => {
            const onBeforeNavigate = jest.fn().mockReturnValue(false);
            const onNavigate = jest.fn();
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onBeforeNavigate,
                onNavigate,
                fileId: 'file1',
            });
            const instance = wrapper.instance();

            instance.navigateToIndex(1);

            expect(onBeforeNavigate).toHaveBeenCalledWith('file2');
            expect(wrapper.state('currentFileId')).toBe('file1'); // Should NOT change
            expect(onNavigate).not.toHaveBeenCalled();
        });

        test('should block navigation when sync guard throws error', () => {
            const onBeforeNavigate = jest.fn().mockImplementation(() => {
                throw new Error('Validation failed');
            });
            const onNavigate = jest.fn();
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onBeforeNavigate,
                onNavigate,
                fileId: 'file1',
            });
            const instance = wrapper.instance();

            // Should not throw
            expect(() => instance.navigateToIndex(1)).not.toThrow();

            expect(wrapper.state('currentFileId')).toBe('file1'); // Should NOT change
            expect(onNavigate).not.toHaveBeenCalled();
        });

        // ASYNC GUARD TESTS
        test('should navigate when async guard resolves to true', async () => {
            const onBeforeNavigate = jest.fn().mockResolvedValue(true);
            const onNavigate = jest.fn();
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onBeforeNavigate,
                onNavigate,
                fileId: 'file1',
            });
            const instance = wrapper.instance();

            instance.navigateToIndex(1);

            expect(onBeforeNavigate).toHaveBeenCalledWith('file2');

            // Navigation happens asynchronously
            await Promise.resolve();
            await Promise.resolve(); // Extra tick for setState callback

            expect(wrapper.state('currentFileId')).toBe('file2');
            expect(onNavigate).toHaveBeenCalledWith('file2');
        });

        test('should block navigation when async guard resolves to false', async () => {
            const onBeforeNavigate = jest.fn().mockResolvedValue(false);
            const onNavigate = jest.fn();
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onBeforeNavigate,
                onNavigate,
                fileId: 'file1',
            });
            const instance = wrapper.instance();

            instance.navigateToIndex(1);
            await Promise.resolve();
            await Promise.resolve();

            expect(wrapper.state('currentFileId')).toBe('file1'); // Should NOT change
            expect(onNavigate).not.toHaveBeenCalled();
        });

        test('should block navigation when async guard rejects', async () => {
            const onBeforeNavigate = jest.fn().mockRejectedValue(new Error('Async error'));
            const onNavigate = jest.fn();
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onBeforeNavigate,
                onNavigate,
                fileId: 'file1',
            });
            const instance = wrapper.instance();

            instance.navigateToIndex(1);
            await Promise.resolve();
            await Promise.resolve();

            expect(wrapper.state('currentFileId')).toBe('file1'); // Should NOT change
            expect(onNavigate).not.toHaveBeenCalled();
        });

        // OBJECT COLLECTION TESTS
        test('should pass extracted fileId to guard when collection contains objects', () => {
            const onBeforeNavigate = jest.fn().mockReturnValue(true);
            const wrapper = getWrapper({
                collection: [{ id: 'file1' }, { id: 'file2' }],
                onBeforeNavigate,
                fileId: 'file1',
            });
            const instance = wrapper.instance();

            instance.navigateToIndex(1);

            expect(onBeforeNavigate).toHaveBeenCalledWith('file2');
        });

        // INTEGRATION TESTS
        test('should call guard when navigating left', () => {
            const onBeforeNavigate = jest.fn().mockReturnValue(false);
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onBeforeNavigate,
                fileId: 'file2',
            });
            const instance = wrapper.instance();

            instance.navigateLeft();

            expect(onBeforeNavigate).toHaveBeenCalledWith('file1');
            expect(wrapper.state('currentFileId')).toBe('file2'); // Blocked
        });

        test('should call guard when navigating right', () => {
            const onBeforeNavigate = jest.fn().mockReturnValue(false);
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onBeforeNavigate,
                fileId: 'file1',
            });
            const instance = wrapper.instance();

            instance.navigateRight();

            expect(onBeforeNavigate).toHaveBeenCalledWith('file2');
            expect(wrapper.state('currentFileId')).toBe('file1'); // Blocked
        });

        // EDGE CASES
        test('should not call guard when navigating to same index', () => {
            const onBeforeNavigate = jest.fn().mockReturnValue(true);
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onBeforeNavigate,
                fileId: 'file1',
            });
            const instance = wrapper.instance();

            // Already at index 0, navigateLeft shouldn't do anything
            instance.navigateLeft();

            expect(onBeforeNavigate).not.toHaveBeenCalled();
        });

        test('should not call guard when collection is too small', () => {
            const onBeforeNavigate = jest.fn();
            const wrapper = getWrapper({
                collection: ['file1'],
                onBeforeNavigate,
                fileId: 'file1',
            });
            const instance = wrapper.instance();

            instance.navigateToIndex(0);

            expect(onBeforeNavigate).not.toHaveBeenCalled();
        });

        test('should not call guard when index is out of bounds', () => {
            const onBeforeNavigate = jest.fn();
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onBeforeNavigate,
                fileId: 'file1',
            });
            const instance = wrapper.instance();

            instance.navigateToIndex(10);

            expect(onBeforeNavigate).not.toHaveBeenCalled();
        });

        test('should navigate without guard when onBeforeNavigate is not provided', () => {
            const onNavigate = jest.fn();
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onNavigate,
                fileId: 'file1',
            });
            const instance = wrapper.instance();

            instance.navigateToIndex(1);

            expect(wrapper.state('currentFileId')).toBe('file2');
            expect(onNavigate).toHaveBeenCalledWith('file2');
        });
    });

    describe('navigateToIndex() with metadata unsaved changes guard', () => {
        const featuresWithFlag = { metadata: { confidenceScore: { enabled: true } } };

        test('should open sidebar modal and stash fileId when metadata is editing and feature is on', () => {
            const onNavigate = jest.fn();
            const openModal = jest.fn();
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onNavigate,
                fileId: 'file1',
                contentSidebarProps: { features: featuresWithFlag },
            });
            const instance = wrapper.instance();
            wrapper.setState({ isMetadataEditing: true });
            instance.sidebarOpenUnsavedModal = openModal;

            instance.navigateToIndex(1);

            expect(openModal).toHaveBeenCalledWith(true);
            expect(instance.pendingNavFileId).toBe('file2');
            expect(wrapper.state('currentFileId')).toBe('file1');
            expect(onNavigate).not.toHaveBeenCalled();
        });

        test('should navigate normally when feature flag is off', () => {
            const onNavigate = jest.fn();
            const openModal = jest.fn();
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onNavigate,
                fileId: 'file1',
                contentSidebarProps: { features: { metadata: { confidenceScore: { enabled: false } } } },
            });
            const instance = wrapper.instance();
            wrapper.setState({ isMetadataEditing: true });
            instance.sidebarOpenUnsavedModal = openModal;

            instance.navigateToIndex(1);

            expect(openModal).not.toHaveBeenCalled();
            expect(wrapper.state('currentFileId')).toBe('file2');
        });

        test('onWarningModalDiscard should navigate to pending fileId', () => {
            const onNavigate = jest.fn();
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onNavigate,
                fileId: 'file1',
            });
            const instance = wrapper.instance();
            instance.pendingNavFileId = 'file2';

            instance.onWarningModalDiscard();

            expect(wrapper.state('currentFileId')).toBe('file2');
            expect(onNavigate).toHaveBeenCalledWith('file2');
            expect(instance.pendingNavFileId).toBeNull();
        });

        test('onWarningModalClose should clear pendingNavFileId without navigating', () => {
            const onNavigate = jest.fn();
            const wrapper = getWrapper({
                collection: ['file1', 'file2'],
                onNavigate,
                fileId: 'file1',
            });
            const instance = wrapper.instance();
            instance.pendingNavFileId = 'file2';

            instance.onWarningModalClose();

            expect(instance.pendingNavFileId).toBeNull();
            expect(onNavigate).not.toHaveBeenCalled();
            expect(wrapper.state('currentFileId')).toBe('file1');
        });

        test('registerOpenWarningModalCallback should store the provided function', () => {
            const wrapper = getWrapper({ fileId: 'file1' });
            const instance = wrapper.instance();
            const fn = jest.fn();

            instance.registerOpenWarningModalCallback(fn);

            expect(instance.sidebarOpenUnsavedModal).toBe(fn);
        });
    });

    describe('hideSidebar prop', () => {
        test('should not render sidebar components when hideSidebar is true', () => {
            const wrapper = getWrapper({
                fileId: '123',
                hideSidebar: true,
            });
            wrapper.setState({
                currentFileId: '123',
                file: { id: '123', name: 'test.pdf' },
            });

            // Check that the conditional rendering logic excludes the sidebar
            // by checking the .bcpr-body structure
            const bodyDiv = wrapper.find('.bcpr-body');
            expect(bodyDiv.exists()).toBe(true);

            // The bcpr-body should only have bcpr-container child when sidebar hidden
            expect(bodyDiv.children().length).toBe(1);
            expect(bodyDiv.find('.bcpr-container').exists()).toBe(true);
        });

        test('should render sidebar components when hideSidebar is false', () => {
            const wrapper = getWrapper({
                fileId: '123',
                hideSidebar: false,
            });
            wrapper.setState({
                currentFileId: '123',
                file: { id: '123', name: 'test.pdf' },
            });

            // Check that the conditional rendering logic includes the sidebar
            const bodyDiv = wrapper.find('.bcpr-body');
            expect(bodyDiv.exists()).toBe(true);

            // The bcpr-body should have both bcpr-container and LoadableSidebar
            expect(bodyDiv.children().length).toBe(2);
            expect(bodyDiv.find('.bcpr-container').exists()).toBe(true);
        });

        test('should pass the Resin integration to the sidebar', () => {
            const resin = { recordAction: jest.fn() };
            const wrapper = getWrapper({
                fileId: '123',
                hideSidebar: false,
                resin,
            });
            wrapper.setState({
                currentFileId: '123',
                file: { id: '123', name: 'test.pdf' },
            });

            const sidebar = wrapper.find('.bcpr-body').children().at(1);
            expect(sidebar.prop('resin')).toBe(resin);
        });

        test('should render sidebar components when hideSidebar is not provided (default)', () => {
            const wrapper = getWrapper({
                fileId: '123',
                // hideSidebar not provided, should default to false
            });
            wrapper.setState({
                currentFileId: '123',
                file: { id: '123', name: 'test.pdf' },
            });

            // Check default behavior - sidebar should render
            const bodyDiv = wrapper.find('.bcpr-body');
            expect(bodyDiv.children().length).toBe(2);
        });

        test('should hide sidebar when hideSidebar changes from false to true', () => {
            const wrapper = getWrapper({
                fileId: '123',
                hideSidebar: false,
            });
            wrapper.setState({
                currentFileId: '123',
                file: { id: '123', name: 'test.pdf' },
            });

            let bodyDiv = wrapper.find('.bcpr-body');
            expect(bodyDiv.children().length).toBe(2);

            wrapper.setProps({ hideSidebar: true });

            bodyDiv = wrapper.find('.bcpr-body');
            expect(bodyDiv.children().length).toBe(1);
        });

        test('should show sidebar when hideSidebar changes from true to false', () => {
            const wrapper = getWrapper({
                fileId: '123',
                hideSidebar: true,
            });
            wrapper.setState({
                currentFileId: '123',
                file: { id: '123', name: 'test.pdf' },
            });

            let bodyDiv = wrapper.find('.bcpr-body');
            expect(bodyDiv.children().length).toBe(1);

            wrapper.setProps({ hideSidebar: false });

            bodyDiv = wrapper.find('.bcpr-body');
            expect(bodyDiv.children().length).toBe(2);
        });
    });

    describe('comparison mode', () => {
        const collection = ['123', '456', '789'];

        test('should render a compared slot between the viewer and sidebar when isComparing', () => {
            const wrapper = getWrapper({
                fileId: '123',
                isComparing: true,
            });
            wrapper.setState({
                currentFileId: '123',
                file: { id: '123', name: 'test.pdf' },
            });

            const bodyDiv = wrapper.find('.bcpr-body');
            expect(bodyDiv.hasClass('bcpr-body--comparing')).toBe(true);
            expect(bodyDiv.children().length).toBe(3);
            expect(bodyDiv.children().at(0).hasClass('bcpr-container')).toBe(true);
            expect(bodyDiv.children().at(1).hasClass('bcpr-compared-slot')).toBe(true);
        });

        test('should not add the comparing body class when isComparing is omitted', () => {
            const wrapper = getWrapper({
                fileId: '123',
            });
            wrapper.setState({
                currentFileId: '123',
                file: { id: '123', name: 'test.pdf' },
            });

            const bodyDiv = wrapper.find('.bcpr-body');
            expect(bodyDiv.hasClass('bcpr-body--comparing')).toBe(false);
            expect(bodyDiv.children().length).toBe(2);
            expect(bodyDiv.find('.bcpr-compared-slot').exists()).toBe(false);
        });

        test('should not render PreviewNavigation when isComparing', () => {
            const wrapper = getWrapper({
                fileId: '456',
                collection,
                isComparing: true,
            });
            wrapper.setState({
                currentFileId: '456',
                file: { id: '456', name: 'test.pdf' },
            });

            expect(wrapper.find('PreviewNavigation').exists()).toBe(false);
        });

        test('should render PreviewNavigation when isComparing is omitted', () => {
            const wrapper = getWrapper({
                fileId: '456',
                collection,
            });
            wrapper.setState({
                currentFileId: '456',
                file: { id: '456', name: 'test.pdf' },
            });

            expect(wrapper.find('PreviewNavigation').exists()).toBe(true);
        });

        test('should render the compared instance with its loading indicator undeferred', () => {
            const wrapper = shallow(
                <ContentPreviewWithComparison
                    comparedVersion={{ id: '456' }}
                    fileId="123"
                    loadingIndicatorDelayMs={2000}
                    logger={{ onReadyMetric: jest.fn(), onPreviewMetric: jest.fn() }}
                />,
            );

            // The compared instance is portaled into the slot, which exists only once the ref fires.
            wrapper.childAt(0).props().comparedSlotRef(document.createElement('div'));
            wrapper.update();

            expect(wrapper.childAt(0).props().loadingIndicatorDelayMs).toBe(2000);
            expect(wrapper.childAt(1).props().children.props.loadingIndicatorDelayMs).toBe(0);
        });

        test('should inherit host annotations on the compared instance but keep create controls off', () => {
            const boxAnnotations = jest.fn();
            const wrapper = shallow(
                <ContentPreviewWithComparison
                    boxAnnotations={boxAnnotations}
                    comparedVersion={{ id: '456' }}
                    fileId="123"
                    logger={{ onReadyMetric: jest.fn(), onPreviewMetric: jest.fn() }}
                    showAnnotations
                    showAnnotationsControls
                />,
            );

            wrapper.childAt(0).props().comparedSlotRef(document.createElement('div'));
            wrapper.update();

            const comparedProps = wrapper.childAt(1).props().children.props;
            expect(comparedProps.showAnnotations).toBe(true);
            expect(comparedProps.boxAnnotations).toBe(boxAnnotations);
            expect(comparedProps.showAnnotationsControls).toBe(false);
            expect(comparedProps.enableAnnotationsDiscoverability).toBe(false);
            expect(comparedProps.showAnnotationsDrawingCreate).toBe(false);
        });

        test('should not forward the host onMetric to the compared instance', () => {
            const onMetric = jest.fn();
            const wrapper = shallow(
                <ContentPreviewWithComparison
                    comparedVersion={{ id: '456' }}
                    fileId="123"
                    logger={{ onReadyMetric: jest.fn(), onPreviewMetric: jest.fn() }}
                    onMetric={onMetric}
                />,
            );

            wrapper.childAt(0).props().comparedSlotRef(document.createElement('div'));
            wrapper.update();

            expect(wrapper.childAt(0).props().onMetric).toBe(onMetric);
            expect(wrapper.childAt(1).props().children.props.onMetric).not.toBe(onMetric);
        });

        test('should not forward the host annotator callbacks to the compared instance', () => {
            const onAnnotator = jest.fn();
            const onAnnotatorUnregister = jest.fn();
            const wrapper = shallow(
                <ContentPreviewWithComparison
                    comparedVersion={{ id: '456' }}
                    fileId="123"
                    logger={{ onReadyMetric: jest.fn(), onPreviewMetric: jest.fn() }}
                    onAnnotator={onAnnotator}
                    onAnnotatorUnregister={onAnnotatorUnregister}
                />,
            );

            wrapper.childAt(0).props().comparedSlotRef(document.createElement('div'));
            wrapper.update();

            const comparedProps = wrapper.childAt(1).props().children.props;
            expect(wrapper.childAt(0).props().onAnnotatorUnregister).toBe(onAnnotatorUnregister);
            expect(comparedProps.onAnnotator).not.toBe(onAnnotator);
            expect(comparedProps.onAnnotatorUnregister).not.toBe(onAnnotatorUnregister);
        });

        test('should call the compared pane when a compared-version annotation is selected', () => {
            const annotation = {
                id: 'anno-1',
                file_version: { id: '456' },
                target: { location: { type: 'page', value: 3 } },
            };
            const wrapper = shallow(
                <ContentPreviewWithComparison
                    comparedVersion={{ id: '456' }}
                    fileId="123"
                    logger={{ onReadyMetric: jest.fn(), onPreviewMetric: jest.fn() }}
                />,
            );

            wrapper.childAt(0).props().comparedSlotRef(document.createElement('div'));
            wrapper.update();

            const comparedPreview = { handleAnnotationSelect: jest.fn() };
            wrapper.childAt(1).props().children.props.componentRef.current = comparedPreview;
            wrapper.childAt(0).props().onComparedAnnotationSelect(annotation, true);

            expect(comparedPreview.handleAnnotationSelect).toHaveBeenCalledWith(annotation, true);
        });

        test('should keep the host renderer on the compared instance', () => {
            const renderCustomPreview = jest.fn();
            const wrapper = shallow(
                <ContentPreviewWithComparison
                    comparedVersion={{ id: '456' }}
                    fileId="123"
                    logger={{ onReadyMetric: jest.fn(), onPreviewMetric: jest.fn() }}
                    renderCustomPreview={renderCustomPreview}
                />,
            );

            wrapper.childAt(0).props().comparedSlotRef(document.createElement('div'));
            wrapper.update();

            expect(wrapper.childAt(0).props().renderCustomPreview).toBe(renderCustomPreview);
            expect(wrapper.childAt(1).props().children.props.renderCustomPreview).toBe(renderCustomPreview);
        });

        test('should stamp isComparedPreview only on the compared instance', () => {
            const wrapper = shallow(
                <ContentPreviewWithComparison
                    comparedVersion={{ id: '456' }}
                    fileId="123"
                    logger={{ onReadyMetric: jest.fn(), onPreviewMetric: jest.fn() }}
                />,
            );

            wrapper.childAt(0).props().comparedSlotRef(document.createElement('div'));
            wrapper.update();

            expect(wrapper.childAt(0).props().isComparing).toBe(true);
            expect(wrapper.childAt(0).props().isComparedPreview).toBeUndefined();
            expect(wrapper.childAt(1).props().children.props.isComparing).toBe(false);
            expect(wrapper.childAt(1).props().children.props.isComparedPreview).toBe(true);
        });

        test('should not navigate when isComparing', () => {
            const wrapper = getWrapper({
                fileId: '456',
                collection,
                isComparing: true,
            });
            wrapper.setState({ currentFileId: '456' });
            const instance = wrapper.instance();
            instance.navigateToIndex = jest.fn();

            instance.navigateLeft();
            instance.navigateRight();

            expect(instance.navigateToIndex).not.toHaveBeenCalled();
        });
    });

    describe('npm preview load path (useNpmBoxContentPreview)', () => {
        const createPreviewModule = () => ({
            Preview: function Preview() {
                this.addListener = jest.fn();
                this.destroy = jest.fn();
                this.removeAllListeners = jest.fn();
                this.show = jest.fn();
                this.updateFileCache = jest.fn();
            },
        });

        const npmProps = {
            features: { useNpmBoxContentPreview: true },
            fileId: '123',
            loadPreviewModule: () => Promise.resolve(createPreviewModule()),
            token: 'token',
        };

        beforeEach(() => {
            file = { id: '123' };
        });

        describe('componentDidMount()', () => {
            test('should inject stylesheet and script and not import the npm module when the flag is off', () => {
                const loadStylesheetSpy = jest.spyOn(ContentPreview.prototype, 'loadStylesheet');
                const loadScriptSpy = jest.spyOn(ContentPreview.prototype, 'loadScript');
                const wrapper = getWrapper({ fileId: '123', token: 'token' });
                expect(loadStylesheetSpy).toHaveBeenCalled();
                expect(loadScriptSpy).toHaveBeenCalled();
                expect(wrapper.instance().npmPreviewModule).toBeUndefined();
            });

            test('should import the npm module and not inject stylesheet or script when the flag is on', async () => {
                const loadStylesheetSpy = jest.spyOn(ContentPreview.prototype, 'loadStylesheet');
                const loadScriptSpy = jest.spyOn(ContentPreview.prototype, 'loadScript');
                const wrapper = getWrapper(npmProps);
                const instance = wrapper.instance();
                await instance.loadNpmPreview();
                expect(loadStylesheetSpy).not.toHaveBeenCalled();
                expect(loadScriptSpy).not.toHaveBeenCalled();
                expect(instance.npmPreviewModule.Preview).toBeDefined();
                expect(instance.isPreviewLibraryLoaded()).toBe(true);
            });

            test('should not treat CDN Box.Preview as loaded while the npm module is still pending', () => {
                const wrapper = getWrapper(npmProps);
                const instance = wrapper.instance();
                expect(global.Box.Preview).toBeDefined();
                expect(instance.npmPreviewModule).toBeUndefined();
                expect(instance.isPreviewLibraryLoaded()).toBe(false);
            });
        });

        describe('loadPreview()', () => {
            test('should use the npm Preview export and forward pdfjs.workerSrc and location without the CDN global', async () => {
                delete global.Box;
                const wrapper = getWrapper({
                    ...npmProps,
                    language: 'ja-JP',
                    pdfjsWorkerSrc: 'https://consumer.example.com/pdf.worker.min.mjs',
                    previewLibraryVersion: '3.61.0',
                });
                wrapper.setState({ file });
                const instance = wrapper.instance();
                await instance.loadNpmPreview();
                expect(instance.preview.show).toHaveBeenCalledWith(
                    file.id,
                    expect.any(Function),
                    expect.objectContaining({
                        location: {
                            baseURI: 'https://cdn01.boxcdn.net/platform/preview/3.61.0/ja-JP/',
                            locale: 'ja-JP',
                            staticBaseURI: 'https://cdn01.boxcdn.net/platform/preview/',
                            version: '3.61.0',
                        },
                        pdfjs: { workerSrc: 'https://consumer.example.com/pdf.worker.min.mjs' },
                    }),
                );
            });

            test('should not instantiate CDN Box.Preview when the npm flag is on even if the global exists', async () => {
                const CdnPreview = jest.fn();
                global.Box = { Preview: CdnPreview };
                const wrapper = getWrapper(npmProps);
                wrapper.setState({ file });
                await wrapper.instance().loadNpmPreview();
                expect(CdnPreview).not.toHaveBeenCalled();
                expect(wrapper.instance().preview.show).toHaveBeenCalled();
            });

            test('should not add a trailing slash to staticBaseURI when staticHost already ends with one', async () => {
                const wrapper = getWrapper({
                    ...npmProps,
                    staticHost: 'https://static.example.com/',
                    staticPath: 'preview-assets',
                });
                wrapper.setState({ file });
                const instance = wrapper.instance();
                await instance.loadNpmPreview();
                const options = instance.preview.show.mock.calls[0][2];
                expect(options.location.staticBaseURI).toBe('https://static.example.com/preview-assets/');
                expect(options.location.baseURI).toBe('https://static.example.com/preview-assets/3.79.0/en-US/');
            });

            test('should omit pdfjs from preview options when pdfjsWorkerSrc is not provided', async () => {
                const wrapper = getWrapper(npmProps);
                wrapper.setState({ file });
                const instance = wrapper.instance();
                await instance.loadNpmPreview();
                const options = instance.preview.show.mock.calls[0][2];
                expect(options.pdfjs).toBeUndefined();
            });
        });

        describe('loadNpmPreview() error handling', () => {
            test('should set error state and call onError when loadPreviewModule is omitted', async () => {
                const onError = jest.fn();
                const wrapper = getWrapper({
                    features: { useNpmBoxContentPreview: true },
                    fileId: '123',
                    onError,
                    token: 'token',
                });
                const instance = wrapper.instance();
                await instance.loadNpmPreview();

                const expectedError = {
                    code: 'unknown_error',
                    message: 'loadPreviewModule is required when useNpmBoxContentPreview is enabled',
                };
                expect(instance.npmPreviewModule).toBeUndefined();
                expect(wrapper.state('error')).toEqual(expectedError);
                expect(wrapper.state('isLoading')).toBe(false);
                expect(onError).toHaveBeenCalledWith(
                    expectedError,
                    'unknown_error',
                    { error: expectedError },
                    'preview',
                );
            });

            test('should set error state and call onError when the module has no Preview export', async () => {
                const onError = jest.fn();
                const wrapper = getWrapper({
                    ...npmProps,
                    loadPreviewModule: () => Promise.resolve({}),
                    onError,
                });
                const instance = wrapper.instance();
                await instance.loadNpmPreview();

                const expectedError = {
                    code: 'unknown_error',
                    message: 'box-content-preview module has no Preview export',
                };
                expect(instance.npmPreviewModule).toBeUndefined();
                expect(wrapper.state('error')).toEqual(expectedError);
                expect(wrapper.state('isLoading')).toBe(false);
                expect(onError).toHaveBeenCalledWith(
                    expectedError,
                    'unknown_error',
                    { error: expectedError },
                    'preview',
                );
            });

            test('should set error state and call onError when the dynamic import fails', async () => {
                const onError = jest.fn();
                const wrapper = getWrapper({
                    ...npmProps,
                    loadPreviewModule: () => Promise.reject(new Error('chunk load failed')),
                    onError,
                });
                const instance = wrapper.instance();
                await instance.loadNpmPreview();

                const expectedError = {
                    code: 'unknown_error',
                    message: 'Failed to load the box-content-preview module: chunk load failed',
                };
                expect(instance.npmPreviewModule).toBeUndefined();
                expect(wrapper.state('error')).toEqual(expectedError);
                expect(wrapper.state('isLoading')).toBe(false);
                expect(onError).toHaveBeenCalledWith(
                    expectedError,
                    'unknown_error',
                    { error: expectedError },
                    'preview',
                );
            });

            test('should keep the npm load error when file fetch later succeeds', () => {
                const onError = jest.fn();
                const wrapper = getWrapper({ fileId: '123', onError, token: 'token' });
                const instance = wrapper.instance();
                const npmError = {
                    code: 'unknown_error',
                    message: 'Failed to load the box-content-preview module: chunk load failed',
                };
                instance.npmPreviewLoadFailed = true;
                instance.setState({ error: npmError });
                instance.fetchFileSuccessCallback(file);
                expect(wrapper.state('error')).toEqual(npmError);
                expect(wrapper.state('file')).toEqual(file);
                expect(wrapper.state('isLoading')).toBe(true);
            });
        });
    });
});
