// <reference types="Cypress" />
describe('ContentSidebar', () => {
    describe('navigation buttons', () => {
        beforeEach(() => {
            cy.visitStorybook('elements-contentsidebar-tests-e2e--basic');
        });

        it('should remain sidebar open when a user clicks sidebar tab', () => {
            // Sidebar should be open by default
            cy.getByTestId('bcs-content').should('exist');
            cy.getByTestId('sidebarskills').should('have.class', 'bcs-is-selected');

            cy.getByTestId('sidebarskills').click();
            cy.getByTestId('sidebarskills').should('have.class', 'bcs-is-selected');
            cy.getByTestId('bcs-content').should('exist');
        });

        it('should switch the sidebar panel when a user navigates between tabs', () => {
            // Sidebar should be open by default
            cy.getByTestId('bcs-content').should('exist');
            cy.getByTestId('sidebarskills').should('have.class', 'bcs-is-selected');

            cy.getByTestId('sidebaractivity').click();
            cy.getByTestId('sidebaractivity').should('have.class', 'bcs-is-selected');
            cy.getByTestId('sidebarskills').should('not.have.class', 'bcs-is-selected');
        });

        it('should switch the sidebar panel when a user navigates between tabs using keyboard', () => {
            cy.getByTestId('bcs-content').should('exist');
            cy.getByTestId('sidebarskills').should('have.class', 'bcs-is-selected');

            cy.getByTestId('sidebarskills').trigger('keydown', { key: 'ArrowDown' });
            cy.getByTestId('sidebarskills').should('not.have.class', 'bcs-is-selected');
            cy.getByTestId('sidebarmetadata').should('have.class', 'bcs-is-selected');
            cy.focused().should('have.attr', 'data-testid', 'sidebarmetadata');

            cy.getByTestId('sidebarskills').trigger('keydown', { key: 'ArrowUp' });
            cy.getByTestId('sidebarskills').should('have.class', 'bcs-is-selected');
            cy.getByTestId('sidebarmetadata').should('not.have.class', 'bcs-is-selected');
            cy.focused().should('have.attr', 'data-testid', 'sidebarskills');

            cy.getByTestId('sidebarskills').trigger('keydown', { key: 'ArrowRight' });
            cy.getByTestId('sidebarskills').should('have.class', 'bcs-is-selected');
            cy.focused().should('have.attr', 'data-testid', 'sidebarskills');
        });

        it('should toggle sidebar content when a user clicks the toggle sidebar button', () => {
            cy.getByTestId('bcs-content').should('exist');
            cy.getByTestId('sidebarskills').should('have.class', 'bcs-is-selected');

            cy.getByTestId('sidebartoggle').click();
            cy.getByTestId('sidebarskills').should('not.have.class', 'bcs-is-selected');
            cy.getByTestId('bcs-content').should('not.exist');

            cy.getByTestId('sidebartoggle').click();
            cy.getByTestId('sidebarskills').should('have.class', 'bcs-is-selected');
            cy.getByTestId('bcs-content').should('exist');
        });

        it('should toggle sidebar content when using a combination of toggle sidebar button and sidebar tab', () => {
            cy.getByTestId('bcs-content').should('exist');
            cy.getByTestId('sidebarskills').should('have.class', 'bcs-is-selected');

            cy.getByTestId('sidebartoggle').click();
            cy.getByTestId('sidebarskills').should('not.have.class', 'bcs-is-selected');
            cy.getByTestId('bcs-content').should('not.exist');

            cy.getByTestId('sidebaractivity').click();
            cy.getByTestId('sidebaractivity').should('have.class', 'bcs-is-selected');
            cy.getByTestId('sidebarskills').should('not.have.class', 'bcs-is-selected');
        });
    });

    describe('version history', () => {
        beforeEach(() => {
            cy.intercept('GET', '**/files/*', { fixture: 'content-sidebar/restored-file.json' });

            cy.visitStorybook('elements-contentsidebar-tests-e2e--file-version');
        });

        it('should show and hide when a user navigates to and from it', () => {
            cy.getByTestId('sidebardetails').click();
            cy.getByTestId('versionhistory').click();
            cy.contains('[data-testid="bcs-content"]', 'Version History').as('versionHistory');

            cy.getByTestId('versions-item-button').contains('V2').click();

            cy.getByTestId('versions-item-button').eq(-2).should('have.class', 'bcs-is-selected');

            cy.get('@versionHistory').contains('Back').click();
            cy.get('@versionHistory').should('not.exist');
        });

        it('should display the current version as restored', () => {
            cy.getByTestId('sidebardetails').click();
            cy.getByTestId('versionhistory').click();

            cy.contains('[data-testid="bcs-content"]', 'Version History').as('versionHistory');
            cy.get('@versionHistory').contains('Promoted from v6');
            cy.get('@versionHistory').contains('Restored by');
        });
    });
});
