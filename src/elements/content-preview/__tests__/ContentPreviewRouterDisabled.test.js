import * as React from 'react';
import { shallow } from 'enzyme';
import { render } from '../../../test-utils/testing-library';
import ContentPreviewWithComparison, { ContentPreviewComponent as ContentPreview } from '../ContentPreview';
import PreviewNavigation from '../PreviewNavigation';
import { FeedEntryType, ViewType } from '../../common/types/SidebarNavigation';

jest.mock('../../common/Internationalize', () => 'mock-internationalize');

const features = { routerDisabled: { value: true } };
const commentNavigation = {
    sidebar: ViewType.ACTIVITY,
    activeFeedEntryType: FeedEntryType.COMMENTS,
    activeFeedEntryId: '1',
};
const metadataNavigation = { sidebar: ViewType.METADATA };

describe('elements/content-preview/ContentPreview with routerDisabled', () => {
    const getWrapper = (props = {}) => {
        const wrapper = shallow(
            <ContentPreview
                collection={['123', '456']}
                features={features}
                fileId="123"
                logger={{ onReadyMetric: jest.fn(), onPreviewMetric: jest.fn() }}
                {...props}
            />,
        );
        wrapper.setState({ file: { id: '123', name: 'test.pdf' } });
        return wrapper;
    };

    const getSidebar = wrapper => wrapper.find('.bcpr-body').children().at(1);

    beforeEach(() => {
        jest.spyOn(ContentPreview.prototype, 'componentDidMount').mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe('constructor()', () => {
        test('should start with an empty navigation, so that the sidebar opens its default panel', () => {
            const wrapper = getWrapper({ contentSidebarProps: { defaultView: ViewType.METADATA } });

            expect(wrapper.state('internalSidebarNavigation')).toEqual({});
        });

        test('should start with the sidebarNavigation prop', () => {
            const wrapper = getWrapper({ sidebarNavigation: commentNavigation });

            expect(wrapper.state('internalSidebarNavigation')).toEqual(commentNavigation);
        });
    });

    describe('render()', () => {
        test('should pass the navigation and its handler to PreviewNavigation', () => {
            const wrapper = getWrapper({ sidebarNavigation: commentNavigation });
            const previewNavigation = wrapper.find(PreviewNavigation);

            expect(previewNavigation.prop('routerDisabled')).toBe(true);
            expect(previewNavigation.prop('internalSidebarNavigation')).toEqual(commentNavigation);
            expect(previewNavigation.prop('internalSidebarNavigationHandler')).toBe(
                wrapper.instance().internalSidebarNavigationHandler,
            );
        });

        test('should pass the navigation, its handler and the guard of the host to the sidebar', () => {
            const sidebarNavigationGuard = jest.fn();
            const wrapper = getWrapper({ sidebarNavigation: commentNavigation, sidebarNavigationGuard });
            const sidebar = getSidebar(wrapper);

            expect(sidebar.prop('sidebarNavigation')).toEqual(commentNavigation);
            expect(sidebar.prop('sidebarNavigationGuard')).toBe(sidebarNavigationGuard);
            expect(sidebar.prop('sidebarNavigationHandler')).toBe(wrapper.instance().internalSidebarNavigationHandler);
        });

        test('should pass the guard of ContentPreview to the sidebar instead of one in contentSidebarProps', () => {
            const wrapper = getWrapper({ contentSidebarProps: { sidebarNavigationGuard: jest.fn() } });

            expect(getSidebar(wrapper).prop('sidebarNavigationGuard')).toBeUndefined();
        });

        test('should disable the router of the sidebar and keep its other features', () => {
            const sidebarFeature = { enabled: true };
            const wrapper = getWrapper({ contentSidebarProps: { features: { sidebarFeature } } });

            expect(getSidebar(wrapper).prop('features')).toEqual({
                routerDisabled: { value: true },
                sidebarFeature,
            });
        });

        test('should not change the features of the sidebar or PreviewNavigation when the router is enabled', () => {
            const sidebarFeatures = { sidebarFeature: { enabled: true } };
            const wrapper = getWrapper({ contentSidebarProps: { features: sidebarFeatures }, features: {} });

            expect(getSidebar(wrapper).prop('features')).toBe(sidebarFeatures);
            expect(wrapper.find(PreviewNavigation).prop('routerDisabled')).toBe(false);
        });
    });

    describe('internalSidebarNavigationHandler()', () => {
        test('should navigate the sidebar and notify the host', () => {
            const sidebarNavigationHandler = jest.fn();
            const wrapper = getWrapper({ sidebarNavigationHandler });

            wrapper.instance().internalSidebarNavigationHandler(commentNavigation, true, { silent: true });

            expect(wrapper.state('internalSidebarNavigation')).toEqual(commentNavigation);
            expect(getSidebar(wrapper).prop('sidebarNavigation')).toEqual(commentNavigation);
            expect(sidebarNavigationHandler).toHaveBeenCalledWith(commentNavigation, true, { silent: true });
        });

        test('should report the navigations of ContentPreview itself, without details, as not silent', () => {
            const sidebarNavigationHandler = jest.fn();
            const wrapper = getWrapper({ sidebarNavigationHandler });

            wrapper.instance().internalSidebarNavigationHandler(metadataNavigation);

            expect(sidebarNavigationHandler).toHaveBeenCalledWith(metadataNavigation, undefined, { silent: false });
        });

        test('should navigate the sidebar without a host handler', () => {
            const wrapper = getWrapper();

            wrapper.instance().internalSidebarNavigationHandler(commentNavigation);

            expect(wrapper.state('internalSidebarNavigation')).toEqual(commentNavigation);
        });
    });

    describe('getDerivedStateFromProps()', () => {
        test('should follow the sidebarNavigation prop when the host navigates', () => {
            const wrapper = getWrapper({ sidebarNavigation: commentNavigation });

            wrapper.setProps({ sidebarNavigation: metadataNavigation });

            expect(wrapper.state('internalSidebarNavigation')).toEqual(metadataNavigation);
        });

        test('should keep the internal navigation when the host passes an equal sidebarNavigation', () => {
            const wrapper = getWrapper({ sidebarNavigation: commentNavigation });

            wrapper.instance().internalSidebarNavigationHandler(metadataNavigation);
            wrapper.setProps({ sidebarNavigation: { ...commentNavigation } });

            expect(wrapper.state('internalSidebarNavigation')).toEqual(metadataNavigation);
        });

        test('should keep the internal navigation when the host removes sidebarNavigation', () => {
            const wrapper = getWrapper({ sidebarNavigation: commentNavigation });

            wrapper.instance().internalSidebarNavigationHandler(metadataNavigation);
            wrapper.setProps({ sidebarNavigation: undefined });

            expect(wrapper.state('internalSidebarNavigation')).toEqual(metadataNavigation);
        });

        test('should follow the sidebarNavigation prop again after the host removed it', () => {
            const wrapper = getWrapper({ sidebarNavigation: commentNavigation });

            wrapper.instance().internalSidebarNavigationHandler(metadataNavigation);
            wrapper.setProps({ sidebarNavigation: undefined });
            wrapper.setProps({ sidebarNavigation: commentNavigation });

            expect(wrapper.state('internalSidebarNavigation')).toEqual(commentNavigation);
        });

        test('should render the file and the navigation of the host together', () => {
            const renderedStates = [];
            const { render: renderContentPreview } = ContentPreview.prototype;
            jest.spyOn(ContentPreview.prototype, 'render').mockImplementation(function renderAndRecord() {
                renderedStates.push(this.state);
                return renderContentPreview.call(this);
            });
            const wrapper = getWrapper({ sidebarNavigation: commentNavigation });
            renderedStates.length = 0;

            wrapper.setProps({ fileId: '456', sidebarNavigation: metadataNavigation });

            // The sidebar never gets the new file with the old navigation, which would reset its navigation
            expect(renderedStates.length).toBeGreaterThan(0);
            renderedStates.forEach(({ currentFileId, internalSidebarNavigation }) => {
                expect(currentFileId).toBe('456');
                expect(internalSidebarNavigation).toEqual(metadataNavigation);
            });
        });
    });

    describe('wrappers', () => {
        const getRenderedProps = props => {
            const renderSpy = jest.spyOn(ContentPreview.prototype, 'render').mockReturnValue(null);
            render(<ContentPreviewWithComparison {...props} />);
            return renderSpy.mock.instances[0].props;
        };

        test('should not wrap ContentPreview in a router', () => {
            const renderedProps = getRenderedProps({ features, sidebarNavigation: commentNavigation });

            expect(renderedProps.history).toBeUndefined();
            expect(renderedProps.location).toBeUndefined();
            expect(renderedProps.sidebarNavigation).toEqual(commentNavigation);
        });

        test('should wrap ContentPreview in a router when the router is enabled', () => {
            const renderedProps = getRenderedProps({ features: {} });

            expect(renderedProps.history).toEqual(expect.objectContaining({ push: expect.any(Function) }));
            expect(renderedProps.location).toEqual(expect.objectContaining({ pathname: '/' }));
        });
    });
});
