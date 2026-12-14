import * as React from 'react';

import Link from '../Link';
import notes from './Link.stories.md';

export const basic = () => <Link href="https://www.box.com/platform">A link</Link>;

export const withCustomComponent = () => {
    // You can pass a custom component to be used instead of the default "a" tag, like the link of a router.
    // It gets the href and the other props of the link.
    const CustomLink = ({ children, href, ...rest }: React.ComponentPropsWithoutRef<'a'>) => (
        // Navigates without loading the page, like the link of a router
        <a {...rest} href={href} onClick={event => event.preventDefault()}>
            {children}
        </a>
    );

    return (
        <Link component={CustomLink} href="/">
            A link
        </Link>
    );
};

export default {
    title: 'Components/Links/Link',
    component: Link,
    parameters: {
        notes,
    },
};
