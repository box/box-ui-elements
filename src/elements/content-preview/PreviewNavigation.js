/**
 * @flow
 * @file Preview Navigation
 * @author Box
 */

import * as React from 'react';
import { injectIntl } from 'react-intl';
import type { IntlShape } from 'react-intl';
import { Route } from 'react-router-dom';
import IconNavigateLeft from '../../icons/general/IconNavigateLeft';
import IconNavigateRight from '../../icons/general/IconNavigateRight';
import PlainButton from '../../components/plain-button/PlainButton';
import messages from '../common/messages';
import type { BoxItem } from '../../common/types/core';
import { SIDEBAR_VIEW_METADATA } from '../../constants';
import type { SidebarNavigation, SidebarNavigationHandler } from '../common/types/SidebarNavigation';

type Props = {
    collection: Array<string | BoxItem>,
    currentIndex: number,
    intl: IntlShape,
    internalSidebarNavigation?: SidebarNavigation,
    internalSidebarNavigationHandler?: SidebarNavigationHandler,
    onNavigateLeft: Function,
    onNavigateRight: Function,
    routerDisabled?: boolean,
};

const PreviewNavigationWithRouter = ({
    collection = [],
    currentIndex,
    intl,
    onNavigateLeft,
    onNavigateRight,
}: Props) => {
    const hasLeftNavigation = collection.length > 1 && currentIndex > 0 && currentIndex < collection.length;
    const hasRightNavigation = collection.length > 1 && currentIndex > -1 && currentIndex < collection.length - 1;

    if (!hasLeftNavigation && !hasRightNavigation) {
        return null;
    }

    const goToActiveSidebarTab = (routeParams, history) => {
        if (routeParams.deeplink) {
            if (routeParams.activeTab === SIDEBAR_VIEW_METADATA) {
                history.push(`/${routeParams.activeTab}/${routeParams.deeplink}/${routeParams[0]}`);
            } else {
                history.push(`/${routeParams.activeTab}`);
            }
        }
    };

    return (
        <Route path={['/:activeTab/:deeplink/*', '/']}>
            {({ match, history }) => (
                <>
                    {hasLeftNavigation && (
                        <PlainButton
                            className="bcpr-navigate-left"
                            data-testid="preview-navigation-left"
                            onClick={() => {
                                goToActiveSidebarTab(match.params, history);
                                onNavigateLeft();
                            }}
                            title={intl.formatMessage(messages.previousFile)}
                            type="button"
                        >
                            <IconNavigateLeft />
                        </PlainButton>
                    )}
                    {hasRightNavigation && (
                        <PlainButton
                            className="bcpr-navigate-right"
                            data-testid="preview-navigation-right"
                            onClick={() => {
                                goToActiveSidebarTab(match.params, history);
                                onNavigateRight();
                            }}
                            title={intl.formatMessage(messages.nextFile)}
                            type="button"
                        >
                            <IconNavigateRight />
                        </PlainButton>
                    )}
                </>
            )}
        </Route>
    );
};

const PreviewNavigationWithoutRouter = ({
    collection = [],
    currentIndex,
    intl,
    internalSidebarNavigation,
    internalSidebarNavigationHandler,
    onNavigateLeft,
    onNavigateRight,
}: Props) => {
    const hasLeftNavigation = collection.length > 1 && currentIndex > 0 && currentIndex < collection.length;
    const hasRightNavigation = collection.length > 1 && currentIndex > -1 && currentIndex < collection.length - 1;

    if (!hasLeftNavigation && !hasRightNavigation) {
        return null;
    }

    const handleInternalNavigation = () => {
        if (internalSidebarNavigationHandler && internalSidebarNavigation && internalSidebarNavigation.sidebar) {
            // open is kept in the location state by the router version, it is not a deeplink
            const { open, sidebar, ...rest } = internalSidebarNavigation;
            const hasDeeplink = Object.keys(rest).length > 0;

            // Same as the router version, the navigation is only changed when there is a deeplink
            if (!hasDeeplink) {
                return;
            }

            if (sidebar === SIDEBAR_VIEW_METADATA) {
                internalSidebarNavigationHandler(internalSidebarNavigation);
            } else {
                internalSidebarNavigationHandler({ sidebar });
            }
        }
    };

    return (
        <>
            {hasLeftNavigation && (
                <PlainButton
                    className="bcpr-navigate-left"
                    onClick={() => {
                        handleInternalNavigation();
                        onNavigateLeft();
                    }}
                    title={intl.formatMessage(messages.previousFile)}
                    type="button"
                >
                    <IconNavigateLeft />
                </PlainButton>
            )}
            {hasRightNavigation && (
                <PlainButton
                    className="bcpr-navigate-right"
                    onClick={() => {
                        handleInternalNavigation();
                        onNavigateRight();
                    }}
                    title={intl.formatMessage(messages.nextFile)}
                    type="button"
                >
                    <IconNavigateRight />
                </PlainButton>
            )}
        </>
    );
};

const PreviewNavigation = (props: Props) => {
    const { routerDisabled = false } = props;

    if (routerDisabled) {
        return <PreviewNavigationWithoutRouter {...props} />;
    }

    return <PreviewNavigationWithRouter {...props} />;
};

export default injectIntl(PreviewNavigation);
