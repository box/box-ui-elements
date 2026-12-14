import * as React from 'react';

import LinkButton from '../LinkButton';
import notes from './LinkButton.stories.md';

export const basic = () => <LinkButton href="https://www.box.com/platform">A link that looks like a Button</LinkButton>;

export const large = () => (
    <LinkButton href="https://www.box.com/platform" size="large">
        A link that looks like a Button
    </LinkButton>
);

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
        <LinkButton href="/" component={CustomLink}>
            A link
        </LinkButton>
    );
};

export default {
    title: 'Components/Links/LinkButton',
    component: LinkButton,
    parameters: {
        notes,
    },
};
