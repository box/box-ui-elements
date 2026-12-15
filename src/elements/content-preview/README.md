### Demo ([Documentation](https://developer.box.com/guides/embed/ui-elements/preview))
***IMPORTANT:*** The Content Preview UI Element works differently from the other UI Elements above. The React component is a wrapper for the [Preview library](https://developer.box.com/guides/embed/ui-elements/preview). It also requires a language (defaults to en-US) to be passed in since the preview library bundles are localized. Providing a language will automatically pull in the corresponding preview.js bundle and dynamically load it by adding a script tag. It will also dynamically load the additional required preview.css file by adding a link tag.

```jsx
<IntlProvider locale="en">
    <ContentPreview
        contentSidebarProps={{
            detailsSidebarProps: {
                hasAccessStats: true,
                hasClassification: true,
                hasNotices: true,
                hasProperties: true,
                hasRetentionPolicy: true,
                hasVersions: true,
            },
            features: FEATURES,
            hasActivityFeed: true,
            hasMetadata: true,
            hasSkills: true,
            hasVersions: true,
        }}
        hasHeader={true}
        features={FEATURES}
        fileId={FILE_ID}
        token={TOKEN}
        {...PROPS}
    />
</IntlProvider>
```

### Screenshot
<img src="https://user-images.githubusercontent.com/1075325/27419184-596b485c-56d4-11e7-8d42-c65328089c95.png" style="border: 1px solid #e8e8e8;" width="600" />
---

### Props
| Prop                 | Type | Default | Description                                                                                                                                                                         |
|----------------------| --- | --- |-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| fileId*              | string | | The id of the file to preview.                                                                                                                                                      |
| token*               | string |  | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/preview#options).*                                                                                     |
| canDownload          | boolean | `true` | Visually hides the download and print buttons in the preview header if this is set to `false`. *This prop has no effect when the file permission `can_download` is set to `false`.* |
| collection           | Array&lt;string&gt; | `[]` | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/preview#options).*                                                                                     |
| contentOpenWithProps | Object | `{}` | Props that can be forwarded to the Content Open With UI Element. *See them in the props section of [Content Open With UI Element](#content-open-with-documentation)*                |
| contentSidebarProps  | Object | `{}` | Props that can be forwarded to the Content Sidebar UI Element. *See them in the props section of [Content Sidebar UI Element](#content-sidebar-documentation)*                      |
| hasHeader            | boolean | `true` | Visually hides the preview header if this is set to `false`.                                                                                                                        |
| hasProviders         | boolean | `true` | Decide if it should wrap the element with the `Notification` and `Tooltip` Provider. Set this to false if you already wrap your app with both of these providers.                       |
| history              | History |  | **Deprecated**, the React Router history the sidebar navigates with. Use [sidebarNavigation and sidebarNavigationHandler](#navigation-without-react-router). |
| language             | string | `en-US` | *See the [Internationalization](../README.md#internationalization) section*                                                                                                         |
| messages             | Map<string, string> |  | *See the [Internationalization](../README.md#internationalization) section*                                                                                                         |
| onClose              | function |  | Callback function for when the file preview closes. If absent, the close button will not render in the header.                                                                      |
| onLoad               | function |  | Callback function for when a file preview loads.                                                                                                                                    |
| requestInterceptor   | function | | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/preview#options).*                                                                                     |
| responseInterceptor  | function | | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/preview#options).*                                                                                     |
| sharedLink           | string |  | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/preview#options).*                                                                                     |
| sharedLinkPassword   | string |  | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/preview#options).*                                                                                     |
| showAnnotations      | boolean | `true` | *See the [developer docs](https://developer.box.com/guides/embed/ui-elements/preview#options).*                                                                                     |
| sidebarNavigation    | SidebarNavigation |  | *See [Navigation without React Router](#navigation-without-react-router)*                                                                                                    |
| sidebarNavigationGuard | function |  | *See [Navigation without React Router](#navigation-without-react-router)*                                                                                                             |
| sidebarNavigationHandler | function |  | *See [Navigation without React Router](#navigation-without-react-router)*                                                                                                             |


***Note***: Any other option listed here https://github.com/box/box-content-preview#parameters--options, which is also not listed or overriden above as a prop, will be passed on as-is to the Preview Library.

### Navigation without React Router
By default ContentPreview gives its sidebar a [React Router](https://v5.reactrouter.com/) router: the router of the `history` prop, or its own router that keeps the location in memory. To navigate the sidebar without React Router, turn on the `routerDisabled` feature of ContentPreview. ContentPreview turns it on for the sidebar too, so `contentSidebarProps.features` doesn't need it.

```jsx
<ContentPreview
    contentSidebarProps={{ hasActivityFeed: true }}
    features={{ routerDisabled: { value: true } }}
    sidebarNavigation={navigation}
    sidebarNavigationHandler={handleNavigation}
    {...PROPS}
/>
```

`sidebarNavigation`, `sidebarNavigationGuard` and `sidebarNavigationHandler` work the same as in ContentSidebar, see [Navigation without React Router](../content-sidebar/README.md#navigation-without-react-router) there for the mapping of router paths, the things to know and the breaking changes. In ContentPreview:
- Pass them to ContentPreview, not in `contentSidebarProps`: ContentPreview passes its own navigation to the sidebar. The `history` prop is not used.
- When the user moves to another file of the `collection` with the previous or next button while the sidebar shows a comment, a task, an annotation or a version, the handler gets only the panel, e.g. `{ sidebar: ViewType.ACTIVITY }`, not silent. Filtered metadata templates are kept. The guard is not called for it, it is part of the move to the other file. The arrow keys, and the next file played at the end of a video or audio file, don't do this, as with the router: only the file change rules of ContentSidebar apply.
- The editing state of metadata is reported by `contentSidebarProps.metadataSidebarProps.onEditingStateChange`. Check it before navigating the sidebar from your app, changing `sidebarNavigation` is not blocked while a metadata template is edited.
