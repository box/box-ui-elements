### Demo ([Documentation](https://developer.box.com/guides/embed/ui-elements/sidebar))
```jsx
<IntlProvider locale="en">
    <ContentSidebar
        detailsSidebarProps={{
            hasProperties: true,
            hasNotices: true,
            hasAccessStats: true,
            hasClassification: true,
            hasRetentionPolicy: true,
        }}
        features={FEATURES}
        fileId={FILE_ID}
        hasActivityFeed
        hasMetadata
        hasSkills
        hasVersions
        token={TOKEN}
        {...PROPS}
    />
</IntlProvider>
```

### Screenshot
<img src="https://user-images.githubusercontent.com/1075325/50999865-3707d200-14e0-11e9-8488-81a4e2a5fe43.png" width="400" />
---

### Props
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| fileId* | string | | The id of the file to preview. |
| token* | string |  | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/sidebar#options).* |
| activitySidebarProps | ActivitySidebarProps | `{}` | *See below* |
| defaultView | string | | The panel shown first, e.g. `activity`. Deep link paths, e.g. `activity/comments/123`, are **deprecated**, use [sidebarNavigation](#navigation-without-react-router). |
| detailsSidebarProps | DetailsSidebarProps | `{}` | *See below* |
| hasActivityFeed | boolean | `false` | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/sidebar#options).* |
| hasMetadata | boolean | `false` | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/sidebar#options).* |
| hasSkills | boolean | `false` | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/sidebar#options).* |
| hasVersions | boolean | `false` | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/sidebar#options).* |
| history | History | | **Deprecated**, the React Router history the sidebar navigates with. Use [sidebarNavigation and sidebarNavigationHandler](#navigation-without-react-router). |
| language | string | `en-US` | *See the [Internationalization](../README.md#internationalization) section* |
| messages | Map<string, string> |  | *See the [Internationalization](../README.md#internationalization) section* |
| metadataSidebarProps | MetadataSidebarProps | `{}` | *See below* |
| requestInterceptor | function | | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/sidebar#options).* |
| responseInterceptor | function | | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/sidebar#options).* |
| sidebarNavigation | SidebarNavigation | | *See [Navigation without React Router](#navigation-without-react-router)* |
| sidebarNavigationHandler | function | | *See [Navigation without React Router](#navigation-without-react-router)* |
| skillsSidebarProps | SkillsSidebarProps | `{}` | *See below* |

#### ActivitySidebarProps
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| onCommentCreate | function | | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/sidebar#options).* |
| onCommentDelete | function | | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/sidebar#options).* |

#### DetailsSidebarProps
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| hasAccessStats | boolean | `false` | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/sidebar#detailssidebarprops).* |
| hasNotices | boolean | `false` | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/sidebar#detailssidebarprops).* |
| hasProperties | boolean | `false` | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/sidebar#detailssidebarprops).* |

#### MetadataSidebarProps
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| selectedTemplateKey | `string`         |  | `templateKey` for the template to show. If provided, |
|                     |                  |  | no other templates will be visible. |
| templateFilters     | `Array<string>`  |  | Template field IDs for fields that should be visible and editable. |
|                     | or `string`      |  | To show a single field, pass the ID as a string; to show multiple |
|                     |                  |  | fields, pass an array of IDs as strings. If no `templateFilters` are |
|                     |                  |  | provided, then all fields will be visible and editable. |

#### SkillsSidebarProps
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| *tbd* | - | - | - |

### Navigation without React Router
By default the sidebar switches between its panels with [React Router](https://v5.reactrouter.com/): the router of the `history` prop, or its own router that keeps the location in memory. React Router will be removed in a future major version (see [Breaking changes](#breaking-changes)). To navigate without it now, turn on the `routerDisabled` feature:

```jsx
<ContentSidebar features={{ routerDisabled: { value: true } }} {...PROPS} />
```

The sidebar then keeps its navigation in its own state, so nothing else is needed unless your app reflects the sidebar in its URL or navigates it. `defaultView` still selects the first panel, but only the panel: to open a comment, a task, an annotation or a version, use `sidebarNavigation`.

| Prop | Type | Description |
| --- | --- | --- |
| sidebarNavigation | `SidebarNavigation` | The panel and the feed entry the sidebar shows, it replaces the router location. The sidebar navigates whenever the value changes. |
| sidebarNavigationHandler | `(navigation: SidebarNavigation, replace?: boolean) => void` | Called after every navigation of the sidebar, it replaces `history.push` and `history.replace`. When `replace` is `true`, replace the current entry of your history instead of adding a new one. |

```jsx
import { ContentSidebar, ViewType } from 'box-ui-elements';

const Sidebar = ({ fileId, token }) => {
    const [navigation, setNavigation] = React.useState({ sidebar: ViewType.ACTIVITY });

    const handleNavigation = (nextNavigation, replace) => {
        setNavigation(nextNavigation);
        // To reflect the sidebar in your URL, update it here, replacing the current entry when replace is true
    };

    return (
        <ContentSidebar
            features={{ routerDisabled: { value: true } }}
            fileId={fileId}
            hasActivityFeed
            sidebarNavigation={navigation}
            sidebarNavigationHandler={handleNavigation}
            token={token}
        />
    );
};
```

#### Router paths
Each former router path has a `SidebarNavigation` counterpart. `ViewType` and `FeedEntryType` are exported from `box-ui-elements`, together with the `SidebarNavigation` and `SidebarNavigationHandler` types.

| Router path | SidebarNavigation |
| --- | --- |
| `/` | `{}`, the default panel |
| `/activity`, `/details`, `/skills`, `/boxai`, `/docgen`, `/metadata` | `{ sidebar: ViewType.ACTIVITY }`, `{ sidebar: ViewType.DETAILS }`, ... |
| `/<custom panel path>` | `{ sidebar: '<custom panel path>' }` |
| `/activity/comments/:id`, `/activity/tasks/:id` | `{ sidebar: ViewType.ACTIVITY, activeFeedEntryType: FeedEntryType.COMMENTS, activeFeedEntryId: id }`, `FeedEntryType.TASKS` for tasks |
| `/activity/annotations/:fileVersionId/:annotationId?` | `{ sidebar: ViewType.ACTIVITY, activeFeedEntryType: FeedEntryType.ANNOTATIONS, fileVersionId, activeFeedEntryId: annotationId }`, `activeFeedEntryId` is optional |
| `/activity/versions/:versionId?`, `/details/versions/:versionId?` | `{ sidebar: ViewType.ACTIVITY, activeFeedEntryType: FeedEntryType.VERSIONS, versionId }`, `ViewType.DETAILS` for details, `versionId` is optional |
| `/metadata/filteredTemplates/:ids?` | `{ sidebar: ViewType.METADATA, filteredTemplateIds: ids.split(',') }` |
| `open` in the location state | `open`, see below |

#### Things to know
- **Pass back what the handler gives you.** The sidebar applies `sidebarNavigation` only when its value changes, so store the navigation from the handler as it is, `open` included. If you don't, passing the same value again won't navigate.
- **`replace`** is `true` where the router version replaced the location: when the sidebar selects its default panel or goes back to it on a file change, when it corrects an annotation deep link to the current file version, when the toggle opens or closes the sidebar, and when the selected tab is clicked again. All other navigations add a new entry.
- **`open`** is `true` after a tab click, and `true` or `false` after the toggle. It records what the user did, not where the sidebar is (the router version keeps it in the location state, not in the path), so don't persist it, e.g. leave it out of your URL. The navigations the sidebar makes on its own have an internal `silent` mark, which is removed before the handler is called.
- **File change.** Until the user navigates the sidebar, a new `fileId` takes the sidebar back to its default panel: the handler gets `{}` and then the default panel, both with `replace` set to `true`. A `sidebarNavigation` changed together with `fileId` is applied instead.
- **Unsaved metadata.** While a metadata template is edited, navigating inside the sidebar asks the user to save or discard the changes first, as with the router. Changing `sidebarNavigation` is not blocked (the router version blocked the `history`), so leaving the metadata panel this way loses the unsaved changes. Before navigating from your app, check the editing state reported by `metadataSidebarProps.onEditingStateChange`.
- **Annotations.** If you wrap your own preview with `withAnnotations`, like ContentPreview does, pass it the same `features` and `sidebarNavigation`, so that it selects the annotation of a deep link.

#### Breaking changes
In a future major version the navigation without React Router becomes the only one:
- `react-router-dom` is removed from the peer dependencies.
- The `history` prop of ContentSidebar and ContentPreview is removed, use `sidebarNavigation` and `sidebarNavigationHandler`.
- The `routerDisabled` feature is not needed any more.
- `defaultView` selects only the panel, deep links need `sidebarNavigation`.

The props and helpers removed then are marked as deprecated already: `history`, deep link paths in `defaultView`, the `location` prop of `withAnnotations`, and `getAnnotationsPath` and `getAnnotationsMatchPath` of the annotator context.

If your app turned on `routerDisabled` in an earlier version, two fields of `SidebarNavigation` have changed:
- Versions are marked with `activeFeedEntryType: FeedEntryType.VERSIONS`, `ViewType.VERSIONS` is removed, and `versionId` is optional (the list of versions without a selected version).
- `filteredTemplateIds` is an array of template ids instead of a comma separated string.
