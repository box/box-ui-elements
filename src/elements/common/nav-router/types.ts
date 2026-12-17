import { History } from 'history';
import { FeatureConfig } from '../feature-checking';

export type WithNavRouterProps = {
    features?: FeatureConfig;
    /** @deprecated Removed together with React Router, use sidebarNavigation and sidebarNavigationHandler with the router disabled */
    history?: History;
    /** @deprecated Removed together with React Router, use sidebarNavigation with the router disabled */
    initialEntries?: History.LocationDescriptor[];
};
