import { History } from 'history';
import { FeatureConfig } from '../feature-checking';

export type WithNavRouterProps = {
    features?: FeatureConfig;
    /** @deprecated Removed together with React Router, use sidebarNavigation and sidebarNavigationHandler */
    history?: History;
    /** @deprecated Removed together with React Router, use sidebarNavigation */
    initialEntries?: History.LocationDescriptor[];
};
