export enum ViewType {
    SKILLS = 'skills',
    DETAILS = 'details',
    METADATA = 'metadata',
    METADATA_REDESIGN = 'metadata_redesign',
    BOXAI = 'boxai',
    ACTIVITY = 'activity',
    DOCGEN = 'docgen',
}

export enum FeedEntryType {
    ANNOTATIONS = 'annotations',
    COMMENTS = 'comments',
    TASKS = 'tasks',
    VERSIONS = 'versions',
}

type VersionSidebarView = {
    sidebar: ViewType.ACTIVITY | ViewType.DETAILS;
    activeFeedEntryType: FeedEntryType.VERSIONS;
    versionId?: string;
};

export type MetadataSidebarView = {
    sidebar: ViewType.METADATA | ViewType.METADATA_REDESIGN;
    filteredTemplateIds?: string[];
};

export type ActivityAnnotationsSidebarView = {
    sidebar: ViewType.ACTIVITY;
    activeFeedEntryType: FeedEntryType.ANNOTATIONS;
    fileVersionId: string;
    activeFeedEntryId?: string;
};
type ActivityCommentsSidebarView = {
    sidebar: ViewType.ACTIVITY;
    activeFeedEntryType: FeedEntryType.COMMENTS | FeedEntryType.TASKS;
    activeFeedEntryId: string;
};

export type SidebarNavigation = (
    | {
          // string allows the ids of custom sidebar panels
          sidebar?: ViewType | string;
      }
    | VersionSidebarView
    | MetadataSidebarView
    | ActivityCommentsSidebarView
    | ActivityAnnotationsSidebarView
) & {
    open?: boolean;
};

// silent marks navigations not initiated by the user, the host gets it in SidebarNavigationDetails
export type InternalSidebarNavigation = SidebarNavigation & {
    silent?: boolean;
};

export type SidebarNavigationDetails = {
    // true for the navigations the sidebar makes on its own, e.g. selecting its default panel
    silent: boolean;
};

// The sidebar always passes the details, they are optional so that existing handlers stay valid
export type SidebarNavigationHandler = (
    sidebar: SidebarNavigation,
    replace?: boolean,
    details?: SidebarNavigationDetails,
) => void;

// Called before the sidebar navigates, except for silent navigations, false blocks the navigation
export type SidebarNavigationGuard = (sidebar: SidebarNavigation, replace?: boolean) => boolean;

export type InternalSidebarNavigationHandler = (sidebar: InternalSidebarNavigation, replace?: boolean) => void;
