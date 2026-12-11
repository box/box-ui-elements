import * as React from 'react';

import LinkPrimaryButton from '../LinkPrimaryButton';
import notes from './LinkPrimaryButton.stories.md';

export const basic = () => (
    <LinkPrimaryButton href="https://www.box.com/platform">A link that looks like a PrimaryButton</LinkPrimaryButton>
);

export const large = () => (
    <LinkPrimaryButton href="https://www.box.com/platform" size="large">
        A link that looks like a PrimaryButton
    </LinkPrimaryButton>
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
        <LinkPrimaryButton href="/" component={CustomLink}>
            A link
        </LinkPrimaryButton>
    );
};

export default {
    title: 'Components/Links/LinkPrimaryButton',
    component: LinkPrimaryButton,
    parameters: {
        notes,
    },
};
