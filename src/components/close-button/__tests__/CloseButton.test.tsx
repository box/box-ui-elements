import * as React from 'react';

import { render, screen, fireEvent } from '@testing-library/react';

import CloseButton from '../CloseButton';

describe('components/close-button/CloseButton', () => {
    describe('render()', () => {
        test('should correctly render', () => {
            render(<CloseButton />);

            const closeButton = screen.getByRole('button');

            expect(closeButton).toHaveAttribute('type', 'button');
            expect(closeButton).toHaveClass('bdl-CloseButton');
        });

        test('should have custom className', () => {
            const customClass = 'custom-class';
            render(<CloseButton className={customClass} />);

            const closeButton = screen.getByRole('button');
            expect(closeButton).toHaveClass(customClass);
            expect(closeButton).toHaveClass('bdl-CloseButton');
        });

        test('should have an accessibility label', () => {
            render(<CloseButton />);
            const closeButton = screen.getByRole('button');
            expect(closeButton).toHaveAttribute('aria-label');
        });

        test('should forward data-target-id to the button', () => {
            render(<CloseButton data-target-id="CloseButton-close" />);
            const closeButton = screen.getByRole('button');
            expect(closeButton).toHaveAttribute('data-target-id', 'CloseButton-close');
        });

        test('should not render data-target-id when it is not provided', () => {
            render(<CloseButton />);
            const closeButton = screen.getByRole('button');
            expect(closeButton).not.toHaveAttribute('data-target-id');
        });
    });

    describe('onClick()', () => {
        test('should call custom handler when clicked', () => {
            const handleClick = jest.fn();
            render(<CloseButton onClick={handleClick} />);

            const closeButton = screen.getByRole('button');

            fireEvent.click(closeButton);

            expect(handleClick).toHaveBeenCalledTimes(1);
        });
    });
});
